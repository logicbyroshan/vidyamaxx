"""
Safe, non-destructive PostgreSQL backup and restore parity verification command.

Runs pg_dump (-Fc) from a source database and pg_restore (--no-owner --no-acl)
into a disposable target database, then compares row counts across critical tables.
"""

from __future__ import annotations

import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
import psycopg
from psycopg import sql

from core.accounts.models import User
from core.organizations.models import School
from core.users.models import Membership
from modules.accounting.models import JournalEntry
from modules.finance.models import StudentFeeInvoice
from modules.students.models import Student
from platform_services.storage.models import StoredFile

PROTECTED_DB_NAMES = frozenset(
    {
        "postgres",
        "template0",
        "template1",
        "vidyafloww_db",
        "production",
        "prod",
        "staging",
        "vidyafloww",
        "vidyafloww_prod",
        "vidyafloww_production",
    }
)

DISPOSABLE_NAME_MARKERS = ("disposable", "restore_test", "backup_verify", "verify_tmp", "scratch", "_tmp", "_test", "_verify")

CRITICAL_MODELS = (
    ("School", School),
    ("User", User),
    ("Membership", Membership),
    ("Student", Student),
    ("StudentFeeInvoice", StudentFeeInvoice),
    ("JournalEntry", JournalEntry),
    ("StoredFile", StoredFile),
)


def is_protected_db_name(db_name: str) -> bool:
    """Return True if db_name is a system, primary, or production database name."""
    return db_name.strip().lower() in PROTECTED_DB_NAMES


def is_disposable_db_name(db_name: str) -> bool:
    """Return True if db_name clearly indicates a disposable verification database."""
    normalized = db_name.strip().lower()
    if not normalized or is_protected_db_name(normalized):
        return False
    return any(marker in normalized for marker in DISPOSABLE_NAME_MARKERS)


def validate_target_databases(source_db: str, restored_db: str, confirm_disposable: bool) -> None:
    """Enforce safety guards preventing destructive restores against non-disposable databases."""
    src = (source_db or "").strip()
    dst = (restored_db or "").strip()
    if not src:
        raise CommandError("--source-db is required (or configure DATABASES['default']['NAME']).")
    if not dst:
        raise CommandError("--restored-db is required.")
    if src == dst:
        raise CommandError(f"Refusing to restore into the source database '{dst}'.")
    if is_protected_db_name(dst):
        raise CommandError(
            f"Refusing to restore into protected/non-disposable database '{dst}'."
        )
    if not confirm_disposable and not is_disposable_db_name(dst):
        raise CommandError(
            f"Refusing to restore into '{dst}' without --confirm-disposable or a disposable name "
            f"(e.g. containing one of: {', '.join(DISPOSABLE_NAME_MARKERS)})."
        )


def get_critical_tables() -> list[tuple[str, str]]:
    """Return (label, db_table) pairs for critical domain models."""
    return [(label, model._meta.db_table) for label, model in CRITICAL_MODELS]


class Command(BaseCommand):
    help = (
        "Safely verify PostgreSQL backup/restore parity using pg_dump (-Fc) and "
        "pg_restore (--no-owner --no-acl) into a disposable target database."
    )

    def add_arguments(self, parser):
        default_db = settings.DATABASES.get("default", {})
        parser.add_argument(
            "--source-db",
            default=default_db.get("NAME", ""),
            help="Source PostgreSQL database name to dump from (defaults to DATABASES['default']['NAME']).",
        )
        parser.add_argument(
            "--restored-db",
            required=True,
            help="Name of a pre-created, empty, disposable target PostgreSQL database.",
        )
        parser.add_argument(
            "--dump-path",
            default="",
            help="Optional path for the .dump file. Uses a temporary directory when omitted.",
        )
        parser.add_argument(
            "--confirm-disposable",
            action="store_true",
            help="Explicitly confirm that --restored-db is a disposable database.",
        )
        parser.add_argument(
            "--host",
            default=default_db.get("HOST") or "localhost",
            help="PostgreSQL host.",
        )
        parser.add_argument(
            "--port",
            default=str(default_db.get("PORT") or "5432"),
            help="PostgreSQL port.",
        )
        parser.add_argument(
            "--user",
            default=default_db.get("USER") or "vidyafloww",
            help="PostgreSQL user.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Validate safety checks and print planned commands without executing.",
        )

    def _build_pg_env(self, password: str) -> dict[str, str]:
        env = os.environ.copy()
        if password:
            env["PGPASSWORD"] = password
        return env

    def _run_subprocess(self, cmd: list[str], env: dict[str, str], step_label: str) -> None:
        try:
            proc = subprocess.run(cmd, env=env, capture_output=True, text=True, check=False)
        except FileNotFoundError as exc:
            raise CommandError(f"{step_label} binary not found ({cmd[0]}): {exc}") from exc
        if proc.returncode != 0:
            stderr_summary = (proc.stderr or "").strip() or f"exit code {proc.returncode}"
            raise CommandError(f"{step_label} failed: {stderr_summary}")

    def _fetch_table_counts(
        self,
        *,
        db_name: str,
        host: str,
        port: str,
        user: str,
        password: str,
        tables: list[tuple[str, str]],
    ) -> dict[str, int]:
        conn_kwargs = {
            "dbname": db_name,
            "host": host,
            "port": port,
            "user": user,
        }
        if password:
            conn_kwargs["password"] = password

        counts: dict[str, int] = {}
        with psycopg.connect(**conn_kwargs) as conn:
            with conn.cursor() as cursor:
                for label, table_name in tables:
                    query = sql.SQL("SELECT COUNT(*) FROM {}").format(sql.Identifier(table_name))
                    cursor.execute(query)
                    row = cursor.fetchone()
                    counts[label] = int(row[0]) if row else 0
        return counts

    def handle(self, *args, **options):
        source_db = str(options["source_db"] or "").strip()
        restored_db = str(options["restored_db"] or "").strip()
        confirm_disposable = bool(options["confirm_disposable"])
        host = str(options["host"] or "localhost")
        port = str(options["port"] or "5432")
        user = str(options["user"] or "vidyafloww")
        dry_run = bool(options["dry_run"])
        dump_path_opt = str(options["dump_path"] or "").strip()

        validate_target_databases(source_db, restored_db, confirm_disposable)

        default_db = settings.DATABASES.get("default", {})
        password = str(default_db.get("PASSWORD") or os.getenv("PGPASSWORD") or "")
        tables = get_critical_tables()

        if dry_run:
            self.stdout.write(
                f"[dry-run] Validated disposable restore target '{restored_db}' from '{source_db}' "
                f"({len(tables)} critical tables)."
            )
            return

        for binary in ("pg_dump", "pg_restore"):
            if shutil.which(binary) is None:
                raise CommandError(f"Required PostgreSQL client tool '{binary}' is not installed on PATH.")

        env = self._build_pg_env(password)
        temp_dir_ctx = None if dump_path_opt else tempfile.TemporaryDirectory(prefix="vf_pg_verify_")
        try:
            if dump_path_opt:
                dump_file = Path(dump_path_opt)
                dump_file.parent.mkdir(parents=True, exist_ok=True)
            else:
                assert temp_dir_ctx is not None
                dump_file = Path(temp_dir_ctx.name) / f"{source_db}.dump"

            dump_cmd = [
                "pg_dump",
                "-Fc",
                "--no-owner",
                "--no-acl",
                "-h",
                host,
                "-p",
                port,
                "-U",
                user,
                "-f",
                str(dump_file),
                source_db,
            ]
            restore_cmd = [
                "pg_restore",
                "--no-owner",
                "--no-acl",
                "--single-transaction",
                "--exit-on-error",
                "-h",
                host,
                "-p",
                port,
                "-U",
                user,
                "-d",
                restored_db,
                str(dump_file),
            ]

            self.stdout.write(f"Dumping '{source_db}' to custom archive...")
            self._run_subprocess(dump_cmd, env, "pg_dump")

            self.stdout.write(f"Restoring archive into disposable database '{restored_db}'...")
            self._run_subprocess(restore_cmd, env, "pg_restore")

            source_counts = self._fetch_table_counts(
                db_name=source_db, host=host, port=port, user=user, password=password, tables=tables
            )
            restored_counts = self._fetch_table_counts(
                db_name=restored_db, host=host, port=port, user=user, password=password, tables=tables
            )

            mismatches: list[str] = []
            for label, table_name in tables:
                src_count = source_counts.get(label, 0)
                dst_count = restored_counts.get(label, 0)
                status_text = "MATCH" if src_count == dst_count else "MISMATCH"
                self.stdout.write(
                    f"  {label} ({table_name}): source={src_count}, restored={dst_count} [{status_text}]"
                )
                if src_count != dst_count:
                    mismatches.append(f"{label} ({src_count} != {dst_count})")

            if mismatches:
                raise CommandError(
                    f"Backup verification failed with row count mismatches: {', '.join(mismatches)}"
                )

            self.stdout.write(
                self.style.SUCCESS(
                    f"PostgreSQL backup/restore parity verified across {len(tables)} critical tables."
                )
            )
        finally:
            if temp_dir_ctx is not None:
                temp_dir_ctx.cleanup()
