"""
VidyaFloww File Storage Service (Validation + Malware Scan + Quarantine + Presigned Access)
"""

from dataclasses import dataclass
import hashlib
import os
import socket
import struct
import uuid
from typing import Optional
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.utils import timezone
from rest_framework import status

from common.exceptions import VidyaFlowError
from common.validators import validate_uploaded_file
from platform_services.audit.models import AuditEvent
from platform_services.audit.services import record_audit_event
from .models import StoredFile

DEFAULT_ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".csv", ".xlsx"}
DEFAULT_ALLOWED_MIMES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/csv",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}

PRIVATE_DEFAULT_CATEGORIES = {
    StoredFile.Category.DOCUMENT,
    StoredFile.Category.LEAVE_PROOF,
    StoredFile.Category.REPORT,
    StoredFile.Category.CERTIFICATE,
}

EICAR_SIGNATURE = rb"X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
MACHO_MAGICS = (
    b"\xfe\xed\xfa\xce",
    b"\xce\xfa\xed\xfe",
    b"\xfe\xed\xfa\xcf",
    b"\xcf\xfa\xed\xfe",
)


@dataclass(frozen=True)
class ScanResult:
    scan_status: str
    scan_engine: str
    reason: str = ""


class FileQuarantinedError(VidyaFlowError):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    default_code = "FILE_QUARANTINED"

    def __init__(self, stored_file: StoredFile, message: Optional[str] = None):
        self.stored_file = stored_file
        super().__init__(
            message=message or "Uploaded file failed security scanning and was quarantined.",
            code="FILE_QUARANTINED",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )


def raise_storage_validation_error(exc: DjangoValidationError) -> None:
    """Convert DjangoValidationError to VidyaFlowError preserving specific codes like FILE_EMPTY."""
    code = getattr(exc, "code", None) or "FILE_VALIDATION_ERROR"
    message = exc.messages[0] if getattr(exc, "messages", None) else str(exc)
    raise VidyaFlowError(message=message, code=code) from exc


def quarantined_response_payload(exc: FileQuarantinedError) -> dict:
    """Build standardized 422 payload for quarantined upload responses."""
    return {
        "success": False,
        "code": exc.code_str,
        "message": exc.message_str,
        "errors": {},
        "quarantined_file_id": str(exc.stored_file.id),
    }


def resolve_upload_visibility(
    *,
    category: str,
    requested_visibility: Optional[str] = None,
    is_confidential: bool = False,
) -> str:
    """Resolve upload visibility safely: sensitive categories & confidential docs default to PRIVATE."""
    if requested_visibility is None or str(requested_visibility).strip() == "":
        if is_confidential or category in PRIVATE_DEFAULT_CATEGORIES:
            return StoredFile.Visibility.PRIVATE
        return StoredFile.Visibility.SCHOOL

    vis = str(requested_visibility).strip()
    if vis not in StoredFile.Visibility.values:
        raise VidyaFlowError(message="Invalid file visibility.", code="VALIDATION_ERROR")
    if is_confidential and vis == StoredFile.Visibility.PUBLIC:
        raise VidyaFlowError(
            message="Confidential files cannot have PUBLIC visibility.",
            code="VALIDATION_ERROR",
        )
    return vis


def _scan_with_clamd(content_bytes: bytes, *, host: str, port: int, timeout: float = 5.0) -> ScanResult:
    """Stream bytes to ClamAV daemon via TCP INSTREAM; fail-closed to PENDING if unreachable."""
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.settimeout(timeout)
            sock.sendall(b"zINSTREAM\0")
            chunk_size = 8192
            for offset in range(0, len(content_bytes), chunk_size):
                chunk = content_bytes[offset : offset + chunk_size]
                sock.sendall(struct.pack("!I", len(chunk)) + chunk)
            sock.sendall(struct.pack("!I", 0))

            chunks = []
            while True:
                data = sock.recv(4096)
                if not data:
                    break
                chunks.append(data)
                if b"\0" in data:
                    break

        response = b"".join(chunks).rstrip(b"\0").decode("utf-8", errors="replace").strip()
        if "FOUND" in response:
            return ScanResult(
                scan_status=StoredFile.ScanStatus.QUARANTINED,
                scan_engine="clamav-instream",
                reason=f"ClamAV signature match: {response[:180]}",
            )
        if response.endswith("OK"):
            return ScanResult(
                scan_status=StoredFile.ScanStatus.CLEAN,
                scan_engine="clamav-instream",
            )
        return ScanResult(
            scan_status=StoredFile.ScanStatus.PENDING,
            scan_engine="clamav-instream",
            reason=f"Unexpected ClamAV response: {response[:180]}",
        )
    except (OSError, ValueError) as exc:
        return ScanResult(
            scan_status=StoredFile.ScanStatus.PENDING,
            scan_engine="clamav-instream",
            reason=f"ClamAV daemon unreachable ({type(exc).__name__}); held pending scan.",
        )


def scan_uploaded_bytes(content_bytes: bytes, filename: str = "") -> ScanResult:
    """
    Scan raw uploaded bytes for EICAR, embedded PE/ELF/Mach-O/script payloads,
    and optionally stream to ClamAV (`CLAMD_HOST`/`CLAMD_PORT`).
    """
    if EICAR_SIGNATURE in content_bytes:
        return ScanResult(
            scan_status=StoredFile.ScanStatus.QUARANTINED,
            scan_engine="vidyafloww-builtin-av",
            reason="EICAR test malware signature detected.",
        )

    if (
        content_bytes.startswith(b"MZ")
        or b"MZ\x90\x00" in content_bytes
        or (b"PE\x00\x00" in content_bytes and b"This program cannot be run in DOS mode" in content_bytes)
    ):
        return ScanResult(
            scan_status=StoredFile.ScanStatus.QUARANTINED,
            scan_engine="vidyafloww-builtin-av",
            reason="Embedded PE executable payload detected.",
        )

    if b"\x7fELF" in content_bytes:
        return ScanResult(
            scan_status=StoredFile.ScanStatus.QUARANTINED,
            scan_engine="vidyafloww-builtin-av",
            reason="Embedded ELF executable payload detected.",
        )

    if content_bytes[:4] == b"\xca\xfe\xba\xbe" or any(sig in content_bytes for sig in MACHO_MAGICS):
        return ScanResult(
            scan_status=StoredFile.ScanStatus.QUARANTINED,
            scan_engine="vidyafloww-builtin-av",
            reason="Embedded Mach-O executable payload detected.",
        )

    lower_bytes = content_bytes.lower()
    if (
        content_bytes.lstrip().startswith(b"#!")
        or b"<script" in lower_bytes
        or b"</script>" in lower_bytes
        or b"<?php" in lower_bytes
    ):
        return ScanResult(
            scan_status=StoredFile.ScanStatus.QUARANTINED,
            scan_engine="vidyafloww-builtin-av",
            reason="Embedded script payload detected.",
        )

    clamd_host = os.getenv("CLAMD_HOST", "").strip()
    if clamd_host:
        try:
            clamd_port = int(os.getenv("CLAMD_PORT", "3310"))
        except ValueError:
            clamd_port = 3310
        return _scan_with_clamd(content_bytes, host=clamd_host, port=clamd_port)

    return ScanResult(
        scan_status=StoredFile.ScanStatus.CLEAN,
        scan_engine="vidyafloww-builtin-av",
    )


def store_uploaded_file(
    *,
    uploaded_file,
    school,
    branch=None,
    uploaded_by_id: Optional[uuid.UUID] = None,
    category: str = StoredFile.Category.DOCUMENT,
    visibility: Optional[str] = None,
    is_confidential: bool = False,
    title: str = "",
    document_category: str = "",
    student=None,
    staff_profile=None,
    applicant=None,
    max_size_bytes: int = 10 * 1024 * 1024,
    quarantine_on_detection: bool = True,
) -> StoredFile:
    resolved_visibility = resolve_upload_visibility(
        category=category,
        requested_visibility=visibility,
        is_confidential=is_confidential,
    )

    safe_name = validate_uploaded_file(
        uploaded_file,
        allowed_extensions=DEFAULT_ALLOWED_EXTENSIONS,
        allowed_mimes=DEFAULT_ALLOWED_MIMES,
        max_size_bytes=max_size_bytes,
    )

    content_bytes = uploaded_file.read()
    if not content_bytes:
        raise DjangoValidationError("Uploaded file is empty.", code="FILE_EMPTY")

    sha256_hex = hashlib.sha256(content_bytes).hexdigest()
    file_id = uuid.uuid4()
    now = timezone.now()
    scan_result = scan_uploaded_bytes(content_bytes, safe_name)

    if scan_result.scan_status == StoredFile.ScanStatus.QUARANTINED:
        storage_key = f"quarantine/schools/{school.id}/{file_id}_{safe_name}"
        saved_path = default_storage.save(storage_key, ContentFile(content_bytes))
        stored = StoredFile.objects.create(
            id=file_id,
            school=school,
            branch=branch,
            created_by_id=uploaded_by_id,
            uploaded_by_id=uploaded_by_id,
            original_name=safe_name,
            storage_key=saved_path,
            content_type=getattr(uploaded_file, "content_type", "application/octet-stream"),
            size_bytes=len(content_bytes),
            sha256_checksum=sha256_hex,
            visibility=StoredFile.Visibility.PRIVATE,
            category=category,
            title=title[:255] if title else safe_name,
            document_category=(document_category or category)[:80],
            is_confidential=is_confidential,
            student=student,
            staff_profile=staff_profile,
            applicant=applicant,
            scan_status=StoredFile.ScanStatus.QUARANTINED,
            scanned_at=now,
            quarantined_at=now,
            scan_engine=scan_result.scan_engine[:60],
            quarantine_reason=scan_result.reason[:255],
        )
        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=uploaded_by_id,
            category=AuditEvent.Category.STORAGE,
            action="FILE_QUARANTINED",
            status=AuditEvent.Status.BLOCKED,
            target_type="StoredFile",
            target_id=str(stored.id),
            metadata={
                "filename": safe_name,
                "category": category,
                "size_bytes": stored.size_bytes,
                "scan_engine": scan_result.scan_engine,
                "reason": scan_result.reason,
                "storage_key": saved_path,
            },
        )
        if quarantine_on_detection:
            raise FileQuarantinedError(
                stored_file=stored,
                message=f"Uploaded file was quarantined by security scan: {scan_result.reason}",
            )
        return stored

    date_prefix = now.strftime("%Y/%m")
    storage_key = f"schools/{school.id}/{category}/{date_prefix}/{file_id}_{safe_name}"
    saved_path = default_storage.save(storage_key, ContentFile(content_bytes))
    scanned_at = now if scan_result.scan_status == StoredFile.ScanStatus.CLEAN else None

    stored = StoredFile.objects.create(
        id=file_id,
        school=school,
        branch=branch,
        created_by_id=uploaded_by_id,
        uploaded_by_id=uploaded_by_id,
        original_name=safe_name,
        storage_key=saved_path,
        content_type=getattr(uploaded_file, "content_type", "application/octet-stream"),
        size_bytes=len(content_bytes),
        sha256_checksum=sha256_hex,
        visibility=resolved_visibility,
        category=category,
        title=title[:255],
        document_category=document_category[:80],
        is_confidential=is_confidential,
        student=student,
        staff_profile=staff_profile,
        applicant=applicant,
        scan_status=scan_result.scan_status,
        scanned_at=scanned_at,
        quarantined_at=None,
        scan_engine=scan_result.scan_engine[:60],
        quarantine_reason=scan_result.reason[:255],
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=uploaded_by_id,
        category=AuditEvent.Category.STORAGE,
        action="FILE_UPLOADED",
        target_type="StoredFile",
        target_id=str(stored.id),
        metadata={
            "filename": safe_name,
            "category": category,
            "visibility": resolved_visibility,
            "size_bytes": stored.size_bytes,
            "scan_status": stored.scan_status,
            "scan_engine": stored.scan_engine,
        },
    )
    return stored


def release_quarantined_file(*, stored_file: StoredFile, actor_user_id: Optional[uuid.UUID]) -> StoredFile:
    """Re-scan a quarantined file and release it to active storage only if scan returns CLEAN."""
    if stored_file.scan_status != StoredFile.ScanStatus.QUARANTINED:
        raise VidyaFlowError(message="File is not currently quarantined.", code="FILE_NOT_QUARANTINED")
    if not default_storage.exists(stored_file.storage_key):
        raise VidyaFlowError(
            message="Quarantined file object not found on disk.",
            code="FILE_NOT_FOUND",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    with default_storage.open(stored_file.storage_key, "rb") as fh:
        content_bytes = fh.read()

    now = timezone.now()
    scan_result = scan_uploaded_bytes(content_bytes, stored_file.original_name)
    if scan_result.scan_status == StoredFile.ScanStatus.QUARANTINED:
        stored_file.scanned_at = now
        stored_file.scan_engine = scan_result.scan_engine[:60]
        stored_file.quarantine_reason = scan_result.reason[:255]
        stored_file.save(update_fields=["scanned_at", "scan_engine", "quarantine_reason", "updated_at"])
        record_audit_event(
            school_id=stored_file.school_id,
            tenant_id=stored_file.school.tenant_id,
            actor_user_id=actor_user_id,
            category=AuditEvent.Category.STORAGE,
            action="FILE_QUARANTINE_RELEASE_DENIED",
            status=AuditEvent.Status.BLOCKED,
            target_type="StoredFile",
            target_id=str(stored_file.id),
            metadata={"filename": stored_file.original_name, "reason": scan_result.reason},
        )
        raise VidyaFlowError(
            message=f"File failed security rescan and remains quarantined: {scan_result.reason}",
            code="FILE_QUARANTINED",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    if scan_result.scan_status != StoredFile.ScanStatus.CLEAN:
        stored_file.scan_status = StoredFile.ScanStatus.PENDING
        stored_file.scanned_at = None
        stored_file.scan_engine = scan_result.scan_engine[:60]
        stored_file.quarantine_reason = scan_result.reason[:255]
        stored_file.save(update_fields=["scan_status", "scanned_at", "scan_engine", "quarantine_reason", "updated_at"])
        raise VidyaFlowError(
            message="Security scanner unavailable; quarantined file cannot be released.",
            code="FILE_NOT_SCANNED",
            status_code=status.HTTP_409_CONFLICT,
        )

    old_key = stored_file.storage_key
    date_prefix = now.strftime("%Y/%m")
    new_key = f"schools/{stored_file.school_id}/{stored_file.category}/{date_prefix}/{stored_file.id}_{stored_file.original_name}"
    saved_path = default_storage.save(new_key, ContentFile(content_bytes))
    if old_key != saved_path and default_storage.exists(old_key):
        default_storage.delete(old_key)

    stored_file.storage_key = saved_path
    stored_file.scan_status = StoredFile.ScanStatus.CLEAN
    stored_file.scanned_at = now
    stored_file.quarantined_at = None
    stored_file.scan_engine = scan_result.scan_engine[:60]
    stored_file.quarantine_reason = ""
    stored_file.save(
        update_fields=[
            "storage_key",
            "scan_status",
            "scanned_at",
            "quarantined_at",
            "scan_engine",
            "quarantine_reason",
            "updated_at",
        ]
    )
    record_audit_event(
        school_id=stored_file.school_id,
        tenant_id=stored_file.school.tenant_id,
        actor_user_id=actor_user_id,
        category=AuditEvent.Category.STORAGE,
        action="FILE_QUARANTINE_RELEASED",
        status=AuditEvent.Status.SUCCESS,
        target_type="StoredFile",
        target_id=str(stored_file.id),
        metadata={"filename": stored_file.original_name, "storage_key": saved_path},
    )
    return stored_file


def purge_quarantined_file(*, stored_file: StoredFile, actor_user_id: Optional[uuid.UUID]) -> str:
    """Permanently delete a quarantined binary and its StoredFile record with audit logging."""
    if stored_file.scan_status != StoredFile.ScanStatus.QUARANTINED:
        raise VidyaFlowError(message="Only quarantined files can be purged via quarantine.", code="FILE_NOT_QUARANTINED")

    file_id = str(stored_file.id)
    school_id = stored_file.school_id
    tenant_id = stored_file.school.tenant_id
    filename = stored_file.original_name
    storage_key = stored_file.storage_key
    reason = stored_file.quarantine_reason

    if default_storage.exists(storage_key):
        default_storage.delete(storage_key)
    stored_file.delete()

    record_audit_event(
        school_id=school_id,
        tenant_id=tenant_id,
        actor_user_id=actor_user_id,
        category=AuditEvent.Category.STORAGE,
        action="FILE_QUARANTINE_PURGED",
        status=AuditEvent.Status.SUCCESS,
        target_type="StoredFile",
        target_id=file_id,
        metadata={"filename": filename, "storage_key": storage_key, "reason": reason},
    )
    return file_id


def get_secure_download_info(stored_file: StoredFile) -> dict:
    """
    Returns either a short-lived S3 presigned URL (production S3)
    or indicates local streaming through the RBAC-protected download endpoint.
    Never exposes a download URL or path unless scan_status == CLEAN.
    """
    if stored_file.scan_status != StoredFile.ScanStatus.CLEAN:
        return {
            "mode": "blocked",
            "scan_status": stored_file.scan_status,
            "reason": stored_file.quarantine_reason or "File has not passed security scanning.",
        }
    use_s3 = bool(os.getenv("AWS_STORAGE_BUCKET_NAME") and not settings.DEBUG and hasattr(default_storage, "bucket"))
    if use_s3:
        url = default_storage.url(stored_file.storage_key)
        return {"mode": "presigned_url", "url": url, "expires_in": 300}
    return {
        "mode": "stream",
        "path": f"/api/v1/storage/files/{stored_file.id}/download/",
    }


def get_storage_and_scan_status() -> dict:
    """
    Report non-secret storage backend and ClamAV malware scanner readiness.
    Explicitly labels local heuristic scanning vs real ClamAV daemon vs private S3.
    """
    clamd_host = os.getenv("CLAMD_HOST", "").strip()
    clamd_configured = bool(clamd_host)
    clamd_reachable = False
    clamd_blocker = (
        "CLAMD_HOST is not configured; malware screening uses local deterministic "
        "EICAR and executable/script signature checks only (simulated ClamAV fallback)."
    )

    if clamd_configured:
        try:
            clamd_port = int(os.getenv("CLAMD_PORT", "3310"))
        except ValueError:
            clamd_port = 3310
        try:
            with socket.create_connection((clamd_host, clamd_port), timeout=2.0) as sock:
                sock.settimeout(2.0)
                sock.sendall(b"zPING\0")
                pong = sock.recv(64)
                clamd_reachable = b"PONG" in pong
            clamd_blocker = (
                ""
                if clamd_reachable
                else f"Configured ClamAV daemon at port {clamd_port} did not return PONG; uploads fail closed to PENDING."
            )
        except OSError as exc:
            clamd_reachable = False
            clamd_blocker = (
                f"Configured ClamAV daemon is unreachable ({type(exc).__name__}); uploads fail closed to PENDING."
            )

    bucket_configured = bool((getattr(settings, "AWS_STORAGE_BUCKET_NAME", "") or os.getenv("AWS_STORAGE_BUCKET_NAME", "")).strip())
    s3_active = bool(bucket_configured and not settings.DEBUG and hasattr(default_storage, "bucket"))
    storage_blocker = (
        ""
        if s3_active
        else (
            "S3 bucket configured, awaiting non-DEBUG S3 storage backend initialization."
            if bucket_configured
            else "AWS_STORAGE_BUCKET_NAME is not configured; protected files stream locally via RBAC FileDownloadView."
        )
    )

    return {
        "scan_mode": "clamav_daemon" if clamd_configured else "local_heuristic_simulation",
        "is_simulated_scanner": not clamd_configured,
        "clamav_configured": clamd_configured,
        "clamav_reachable": clamd_reachable,
        "clamav_blocker": clamd_blocker,
        "storage_mode": "s3_presigned_private" if s3_active else "local_rbac_stream",
        "s3_private_storage_configured": bucket_configured,
        "s3_private_storage_active": s3_active,
        "storage_blocker": storage_blocker,
        "quarantine_enforced": True,
        "private_download_headers": [
            "Cache-Control: private, no-store",
            "X-Content-Type-Options: nosniff",
        ],
    }
