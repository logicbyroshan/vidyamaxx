"""
Regression tests for Staging HTTPS readiness, PostgreSQL connection/pooler
configuration, auth refresh cookie cross-subdomain settings, S3 private ACLs,
and the disposable PostgreSQL backup/restore verification command.
"""

from __future__ import annotations

import importlib
from io import StringIO
import sys
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from django.core.exceptions import ImproperlyConfigured
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, force_authenticate

from core.authentication.views import LoginView, LogoutView, _set_refresh_cookie


def _import_or_reload(module_name: str):
    if module_name in sys.modules:
        return importlib.reload(sys.modules[module_name])
    return importlib.import_module(module_name)


def _reload_settings(module_name: str):
    _import_or_reload("config.settings.base")
    if module_name == "config.settings.base":
        return sys.modules["config.settings.base"]
    if module_name == "config.settings.staging":
        _import_or_reload("config.settings.production")
    return _import_or_reload(module_name)


# ─── 1. Base Settings: DATABASE_URL, Pooler, and CSV Helpers ──────────────────


def test_base_database_url_parsing_and_pooler_options(monkeypatch):
    for key in (
        "POSTGRES_DB",
        "POSTGRES_HOST",
        "POSTGRES_USER",
        "POSTGRES_PASSWORD",
        "POSTGRES_PORT",
        "POSTGRES_SSL_MODE",
        "PG_CONN_MAX_AGE",
        "USE_TRANSACTION_POOLER",
        "PG_CONNECT_TIMEOUT",
    ):
        monkeypatch.delenv(key, raising=False)

    monkeypatch.setenv(
        "DATABASE_URL",
        "postgresql://stage_user:s3cr3t%21pass@pg-staging.internal:6432/vidyafloww_stage?sslmode=verify-full",
    )
    monkeypatch.setenv("USE_TRANSACTION_POOLER", "1")
    monkeypatch.setenv("CSRF_TRUSTED_ORIGINS", "https://staging.vidyafloww.com, https://admin.staging.vidyafloww.com ")

    base = _reload_settings("config.settings.base")
    db_cfg = base.DATABASES["default"]

    assert db_cfg["NAME"] == "vidyafloww_stage"
    assert db_cfg["USER"] == "stage_user"
    assert db_cfg["PASSWORD"] == "s3cr3t!pass"
    assert db_cfg["HOST"] == "pg-staging.internal"
    assert db_cfg["PORT"] == "6432"
    assert db_cfg["CONN_HEALTH_CHECKS"] is True
    assert db_cfg["CONN_MAX_AGE"] == 0
    assert db_cfg["DISABLE_SERVER_SIDE_CURSORS"] is True
    assert db_cfg["OPTIONS"]["sslmode"] == "verify-full"
    assert db_cfg["OPTIONS"]["connect_timeout"] == 5
    assert base.CSRF_TRUSTED_ORIGINS == [
        "https://staging.vidyafloww.com",
        "https://admin.staging.vidyafloww.com",
    ]


def test_base_explicit_postgres_env_overrides_database_url(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgres://url_user:url_pass@url-host:5432/url_db")
    monkeypatch.setenv("POSTGRES_DB", "explicit_db")
    monkeypatch.setenv("POSTGRES_HOST", "explicit-host")
    monkeypatch.setenv("POSTGRES_USER", "explicit_user")
    monkeypatch.setenv("POSTGRES_PASSWORD", "explicit_pass")
    monkeypatch.setenv("PG_CONN_MAX_AGE", "120")
    monkeypatch.setenv("USE_TRANSACTION_POOLER", "0")

    base = _reload_settings("config.settings.base")
    db_cfg = base.DATABASES["default"]

    assert db_cfg["NAME"] == "explicit_db"
    assert db_cfg["HOST"] == "explicit-host"
    assert db_cfg["USER"] == "explicit_user"
    assert db_cfg["PASSWORD"] == "explicit_pass"
    assert db_cfg["CONN_MAX_AGE"] == 120
    assert db_cfg["CONN_HEALTH_CHECKS"] is True
    assert "DISABLE_SERVER_SIDE_CURSORS" not in db_cfg


# ─── 2. Production & Staging Settings Hardening ───────────────────────────────


def test_production_fails_fast_on_default_postgres_password(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("POSTGRES_DB", raising=False)
    monkeypatch.delenv("POSTGRES_HOST", raising=False)
    monkeypatch.setenv("USE_SQLITE", "false")
    monkeypatch.setenv("POSTGRES_PASSWORD", "password")

    with patch("sentry_sdk.init"):
        with pytest.raises(ImproperlyConfigured):
            _reload_settings("config.settings.production")


def test_production_ssl_csrf_cookies_and_s3_private_storages(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("POSTGRES_SSL_MODE", raising=False)
    monkeypatch.setenv("USE_SQLITE", "false")
    monkeypatch.setenv("POSTGRES_PASSWORD", "prod-nondefault-secret")
    monkeypatch.setenv("DJANGO_SECRET_KEY", "prod-django-secret")
    monkeypatch.setenv("DJANGO_ALLOWED_HOSTS", "api.vidyafloww.com, school.vidyafloww.com")
    monkeypatch.setenv("CSRF_TRUSTED_ORIGINS", "https://vidyafloww.com,https://school.vidyafloww.com")
    monkeypatch.setenv("SESSION_COOKIE_SAMESITE", "None")
    monkeypatch.setenv("SESSION_COOKIE_DOMAIN", ".vidyafloww.com")
    monkeypatch.setenv("AWS_STORAGE_BUCKET_NAME", "vidyafloww-prod-private")

    with patch("sentry_sdk.init") as mock_sentry:
        prod = _reload_settings("config.settings.production")

    assert prod.DEBUG is False
    assert prod.DATABASES["default"]["OPTIONS"]["sslmode"] == "require"
    assert prod.SECURE_REDIRECT_EXEMPT == [r"^api/v1/health/$"]
    assert prod.CSRF_TRUSTED_ORIGINS == ["https://vidyafloww.com", "https://school.vidyafloww.com"]
    assert prod.SESSION_COOKIE_SAMESITE == "None"
    assert prod.SESSION_COOKIE_DOMAIN == ".vidyafloww.com"
    assert prod.AWS_DEFAULT_ACL == "private"
    assert prod.AWS_QUERYSTRING_AUTH is True
    assert prod.AWS_QUERYSTRING_EXPIRE == 300
    assert prod.AWS_S3_OBJECT_PARAMETERS == {"CacheControl": "private, no-store"}
    assert prod.STORAGES["default"]["BACKEND"] == "storages.backends.s3.S3Storage"
    mock_sentry.assert_called_once()
    assert mock_sentry.call_args.kwargs["environment"] == "production"


def test_staging_settings_avoids_hsts_pinning_and_configures_staging_env(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("SECURE_HSTS_INCLUDE_SUBDOMAINS", raising=False)
    monkeypatch.delenv("SECURE_HSTS_PRELOAD", raising=False)
    monkeypatch.delenv("SECURE_SSL_REDIRECT", raising=False)
    monkeypatch.delenv("SENTRY_ENVIRONMENT", raising=False)
    monkeypatch.setenv("USE_SQLITE", "false")
    monkeypatch.setenv("POSTGRES_PASSWORD", "staging-nondefault-secret")
    monkeypatch.setenv("DJANGO_ALLOWED_HOSTS", "api.staging.vidyafloww.com,staging.vidyafloww.com")
    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "https://staging.vidyafloww.com,https://school.staging.vidyafloww.com")
    monkeypatch.setenv("CSRF_TRUSTED_ORIGINS", "https://staging.vidyafloww.com,https://school.staging.vidyafloww.com")

    with patch("sentry_sdk.init") as mock_sentry:
        staging = _reload_settings("config.settings.staging")

    assert staging.DEBUG is False
    assert staging.SENTRY_ENVIRONMENT == "staging"
    assert staging.SECURE_HSTS_INCLUDE_SUBDOMAINS is False
    assert staging.SECURE_HSTS_PRELOAD is False
    assert staging.SECURE_SSL_REDIRECT is True
    assert staging.SECURE_REDIRECT_EXEMPT == [r"^api/v1/health/$"]
    assert staging.ALLOWED_HOSTS == ["api.staging.vidyafloww.com", "staging.vidyafloww.com"]
    assert staging.CORS_ALLOWED_ORIGINS == [
        "https://staging.vidyafloww.com",
        "https://school.staging.vidyafloww.com",
    ]
    assert staging.CSRF_TRUSTED_ORIGINS == [
        "https://staging.vidyafloww.com",
        "https://school.staging.vidyafloww.com",
    ]
    assert mock_sentry.call_args_list[-1].kwargs["environment"] == "staging"


def test_development_razorpay_test_mode_flag_consistency(monkeypatch):
    monkeypatch.setenv("RAZORPAY_TEST_MODE_ENABLED", "1")
    monkeypatch.delenv("RAZORPAY_PROVIDER_TEST_MODE", raising=False)
    dev = _reload_settings("config.settings.development")
    assert dev.PAYMENT_SANDBOX_ENABLED is True
    assert dev.RAZORPAY_TEST_MODE_ENABLED is True

    monkeypatch.delenv("RAZORPAY_TEST_MODE_ENABLED", raising=False)
    monkeypatch.setenv("RAZORPAY_PROVIDER_TEST_MODE", "1")
    dev = _reload_settings("config.settings.development")
    assert dev.RAZORPAY_TEST_MODE_ENABLED is True


# ─── 3. Auth Refresh Cookie Staging Compatibility ─────────────────────────────


def test_set_refresh_cookie_defaults_and_staging_overrides():
    with override_settings(DEBUG=True):
        resp = Response()
        _set_refresh_cookie(resp, "tok-default")
        cookie = resp.cookies["vidyafloww_refresh"]
        assert cookie["samesite"] == "Lax"
        assert cookie["domain"] == ""
        assert cookie["httponly"] is True
        assert cookie["secure"] == ""
        assert cookie["path"] == "/api/v1/auth/"

    with override_settings(
        DEBUG=False,
        AUTH_COOKIE_SAMESITE="None",
        AUTH_COOKIE_DOMAIN=".staging.vidyafloww.com",
    ):
        resp = Response()
        _set_refresh_cookie(resp, "tok-staging")
        cookie = resp.cookies["vidyafloww_refresh"]
        assert cookie["samesite"] == "None"
        assert cookie["domain"] == ".staging.vidyafloww.com"
        assert cookie["httponly"] is True
        assert cookie["secure"] is True
        assert cookie["path"] == "/api/v1/auth/"


@pytest.mark.django_db
def test_logout_deletes_refresh_cookie_with_configured_domain_and_samesite(saas_ecosystem):
    factory = APIRequestFactory()
    with override_settings(
        DEBUG=False,
        AUTH_COOKIE_SAMESITE="None",
        AUTH_COOKIE_DOMAIN=".staging.vidyafloww.com",
    ):
        login_req = factory.post(
            "/api/v1/auth/login/",
            {"identifier": "admin.a@springfield.edu.in", "password": "StrongPassword!123"},
            format="json",
        )
        login_resp = LoginView.as_view()(login_req)
        assert login_resp.status_code == 200
        assert login_resp.cookies["vidyafloww_refresh"]["domain"] == ".staging.vidyafloww.com"
        assert login_resp.cookies["vidyafloww_refresh"]["samesite"] == "None"

        logout_req = factory.post(
            "/api/v1/auth/logout/",
            {"refresh": login_resp.cookies["vidyafloww_refresh"].value},
            format="json",
        )
        force_authenticate(logout_req, user=saas_ecosystem["school_admin_a"])
        logout_resp = LogoutView.as_view()(logout_req)
        assert logout_resp.status_code == 200
        deleted = logout_resp.cookies["vidyafloww_refresh"]
        assert deleted["domain"] == ".staging.vidyafloww.com"
        assert deleted["samesite"] == "None"
        assert deleted["max-age"] == 0


# ─── 4. PostgreSQL Disposable Backup/Restore Verification Command ─────────────


@pytest.mark.parametrize(
    "protected_name",
    ["postgres", "template0", "template1", "vidyafloww_db", "production", "POSTGRES"],
)
def test_verify_postgres_backup_refuses_protected_databases(protected_name):
    with pytest.raises(CommandError, match="protected/non-disposable"):
        call_command(
            "verify_postgres_backup",
            source_db="vidyafloww_staging",
            restored_db=protected_name,
            confirm_disposable=True,
        )


def test_verify_postgres_backup_refuses_source_db_and_unconfirmed_targets():
    with pytest.raises(CommandError, match="source database"):
        call_command(
            "verify_postgres_backup",
            source_db="vidyafloww_staging",
            restored_db="vidyafloww_staging",
            confirm_disposable=True,
        )

    with pytest.raises(CommandError, match="confirm-disposable"):
        call_command(
            "verify_postgres_backup",
            source_db="vidyafloww_staging",
            restored_db="custom_target_db",
        )


def test_verify_postgres_backup_dry_run_accepts_disposable_name():
    out = StringIO()
    call_command(
        "verify_postgres_backup",
        source_db="vidyafloww_staging",
        restored_db="vidyafloww_restore_test",
        dry_run=True,
        stdout=out,
    )
    assert "[dry-run]" in out.getvalue()
    assert "7 critical tables" in out.getvalue()


def test_verify_postgres_backup_mocked_dump_restore_and_parity(tmp_path):
    dump_file = tmp_path / "staging.dump"
    expected_counts = {
        "School": 2,
        "User": 14,
        "Membership": 16,
        "Student": 120,
        "StudentFeeInvoice": 85,
        "JournalEntry": 42,
        "StoredFile": 9,
    }

    def fake_connect(**kwargs):
        db = kwargs["dbname"]
        counts = dict(expected_counts)

        class FakeCursor:
            def __init__(self):
                self._table = ""

            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def execute(self, query):
                self._table = str(query)

            def fetchone(self):
                from core.organizations.management.commands.verify_postgres_backup import CRITICAL_MODELS

                for label, model in CRITICAL_MODELS:
                    if model._meta.db_table in self._table:
                        return (counts[label],)
                return (0,)

        class FakeConn:
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def cursor(self):
                return FakeCursor()

        assert db in ("vidyafloww_staging", "vidyafloww_disposable_verify")
        return FakeConn()

    executed_cmds = []

    def fake_run(cmd, env=None, capture_output=True, text=True, check=False):
        executed_cmds.append((cmd, env))
        assert env.get("PGPASSWORD") == "top-secret-db-pass"
        assert "top-secret-db-pass" not in " ".join(cmd)
        return SimpleNamespace(returncode=0, stdout="", stderr="")

    out = StringIO()
    with (
        patch.dict("os.environ", {"PGPASSWORD": "top-secret-db-pass"}),
        patch("shutil.which", return_value="/usr/bin/pg_tool"),
        patch("subprocess.run", side_effect=fake_run),
        patch("psycopg.connect", side_effect=fake_connect),
    ):
        call_command(
            "verify_postgres_backup",
            source_db="vidyafloww_staging",
            restored_db="vidyafloww_disposable_verify",
            dump_path=str(dump_file),
            host="127.0.0.1",
            port="5432",
            user="vf_backup",
            stdout=out,
        )

    assert len(executed_cmds) == 2
    dump_cmd, _ = executed_cmds[0]
    restore_cmd, _ = executed_cmds[1]
    assert dump_cmd[0] == "pg_dump" and "-Fc" in dump_cmd
    assert restore_cmd[0] == "pg_restore" and "--no-owner" in restore_cmd and "--no-acl" in restore_cmd
    assert "--single-transaction" in restore_cmd and "--exit-on-error" in restore_cmd
    assert "--clean" not in restore_cmd
    output_text = out.getvalue()
    assert "top-secret-db-pass" not in output_text
    assert "parity verified across 7 critical tables" in output_text


def test_verify_postgres_backup_fails_on_row_count_mismatch(tmp_path):
    dump_file = tmp_path / "staging.dump"
    cmd_instance = MagicMock()

    with (
        patch("shutil.which", return_value="/usr/bin/pg_tool"),
        patch("subprocess.run", return_value=SimpleNamespace(returncode=0, stdout="", stderr="")),
        patch(
            "core.organizations.management.commands.verify_postgres_backup.Command._fetch_table_counts",
            side_effect=[
                {
                    "School": 2,
                    "User": 14,
                    "Membership": 16,
                    "Student": 120,
                    "StudentFeeInvoice": 85,
                    "JournalEntry": 42,
                    "StoredFile": 9,
                },
                {
                    "School": 2,
                    "User": 14,
                    "Membership": 16,
                    "Student": 119,
                    "StudentFeeInvoice": 85,
                    "JournalEntry": 42,
                    "StoredFile": 9,
                },
            ],
        ),
    ):
        with pytest.raises(CommandError, match="Student \\(120 != 119\\)"):
            call_command(
                "verify_postgres_backup",
                source_db="vidyafloww_staging",
                restored_db="vidyafloww_disposable_verify",
                dump_path=str(dump_file),
                confirm_disposable=True,
            )
