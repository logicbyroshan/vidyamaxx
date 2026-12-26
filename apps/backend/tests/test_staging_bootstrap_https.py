"""
Automated tests for repeatable ephemeral HTTPS staging bootstrap and settings.
"""

import importlib
import subprocess
from pathlib import Path

import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from core.accounts.models import User
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType


def test_staging_settings_sqlite_opt_in_and_secure_flags(monkeypatch, tmp_path):
    sqlite_path = tmp_path / "ephemeral_staging.sqlite3"
    monkeypatch.setenv("DJANGO_SECRET_KEY", "synthetic-staging-secret-key-0123456789")
    monkeypatch.setenv("USE_SQLITE", "true")
    monkeypatch.setenv("VIDYAFLOWW_DEV_SQLITE_PATH", str(sqlite_path))
    monkeypatch.setenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "https://localhost:3443")
    monkeypatch.setenv("CSRF_TRUSTED_ORIGINS", "https://localhost:3443")

    import config.settings.staging as staging_mod

    mod = importlib.reload(staging_mod)
    assert mod.DEBUG is False
    assert mod.SESSION_COOKIE_SECURE is True
    assert mod.CSRF_COOKIE_SECURE is True
    assert mod.SECURE_SSL_REDIRECT is True
    assert mod.SECURE_HSTS_INCLUDE_SUBDOMAINS is False
    assert mod.SECURE_HSTS_PRELOAD is False
    assert mod.DATABASES["default"]["ENGINE"] == "django.db.backends.sqlite3"
    assert mod.DATABASES["default"]["NAME"] == str(sqlite_path)


@pytest.mark.django_db
def test_health_exempt_from_ssl_redirect_and_login_sets_secure_cookie_behind_https_proxy():
    client = APIClient()

    health_http = client.get("/api/v1/health/")
    assert health_http.status_code == 200
    assert health_http.json()["status"] == "ok"

    user = User.objects.create_user(
        email="staging.admin@synthetic.local",
        phone="+919911000011",
        full_name="Staging Admin",
        password="SyntheticPass#2026",
        is_verified=True,
    )
    tenant = CustomerTenant.objects.create(name="Staging Trust", slug="staging-trust-boot", owner_user=user)
    school = School.objects.create(tenant=tenant, short_code="STG-01", name="Staging School")
    Membership.objects.create(user=user, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN)

    with override_settings(DEBUG=False, SECURE_PROXY_SSL_HEADER=("HTTP_X_FORWARDED_PROTO", "https")):
        resp = client.post(
            "/api/v1/auth/login/",
            {"identifier": user.email, "password": "SyntheticPass#2026"},
            format="json",
            HTTP_X_FORWARDED_PROTO="https",
        )
        assert resp.status_code == 200
        cookie = resp.cookies.get("vidyafloww_refresh")
        assert cookie is not None
        assert bool(cookie["secure"]) is True


def test_staging_bootstrap_script_syntax_and_help():
    repo_root = Path(__file__).resolve().parents[3]
    script = repo_root / "scripts" / "staging-https-bootstrap.mjs"
    assert script.exists()

    syntax = subprocess.run(["node", "--check", str(script)], capture_output=True, text=True, check=False)
    assert syntax.returncode == 0, syntax.stderr

    help_run = subprocess.run(["node", str(script), "--help"], capture_output=True, text=True, check=False)
    assert help_run.returncode == 0, help_run.stderr
    assert "--self-test" in help_run.stdout
    assert "--restricted-plan" in help_run.stdout
