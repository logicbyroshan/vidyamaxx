"""
VidyaFloww Domain Validators (India-First + File Security)
"""

import re
from django.core.exceptions import ValidationError

INDIAN_MOBILE_REGEX = re.compile(r"^(?:\+91[\-\s]?)?([6-9]\d{9})$")
INDIAN_PINCODE_REGEX = re.compile(r"^[1-9][0-9]{5}$")
SAFE_FILENAME_REGEX = re.compile(r"[^a-zA-Z0-9._\-]")

# Magic signatures for file-type validation
MAGIC_SIGNATURES = {
    "application/pdf": [b"%PDF-"],
    "image/png": [b"\x89PNG\r\n\x1a\n"],
    "image/jpeg": [b"\xff\xd8\xff"],
    "image/webp": [b"RIFF"],
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [b"PK\x03\x04"],
}

EXTENSION_ALLOWED_MIMES = {
    ".pdf": {"application/pdf"},
    ".png": {"image/png"},
    ".jpg": {"image/jpeg", "image/jpg"},
    ".jpeg": {"image/jpeg", "image/jpg"},
    ".webp": {"image/webp"},
    ".xlsx": {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
    ".csv": {"text/csv", "application/csv", "text/plain"},
}

BINARY_MAGIC_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".xlsx"}


def normalize_indian_phone(value: str) -> str:
    """Normalize an Indian 10-digit mobile number to E.164 (+91XXXXXXXXXX)."""
    cleaned = re.sub(r"[\s\-()]+", "", value.strip())
    match = INDIAN_MOBILE_REGEX.match(cleaned)
    if not match:
        raise ValidationError("Enter a valid 10-digit Indian mobile number (optionally prefixed with +91).")
    return f"+91{match.group(1)}"


def validate_indian_pincode(value: str) -> str:
    cleaned = value.strip()
    if not INDIAN_PINCODE_REGEX.match(cleaned):
        raise ValidationError("Enter a valid 6-digit Indian PIN code.")
    return cleaned


def sanitize_filename(filename: str) -> str:
    base = filename.rsplit("/", 1)[-1].rsplit("\\", 1)[-1]
    return SAFE_FILENAME_REGEX.sub("_", base)[:180] or "upload.bin"


def _matches_magic_for_extension(ext: str, data: bytes) -> bool:
    if ext == ".pdf":
        return data.startswith(b"%PDF-")
    if ext == ".png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in {".jpg", ".jpeg"}:
        return data.startswith(b"\xff\xd8\xff")
    if ext == ".webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if ext == ".xlsx":
        return data.startswith(b"PK\x03\x04")
    return True


def _validate_csv_payload(data: bytes) -> None:
    if b"\x00" in data:
        raise ValidationError("CSV files must not contain null bytes.")
    stripped = data.lstrip(b"\xef\xbb\xbf \t\r\n")
    if stripped.startswith((b"MZ", b"#!", b"\x7fELF")) or b"\x7fELF" in data:
        raise ValidationError("Executable payloads are not permitted inside CSV uploads.")
    if b"<script" in data.lower():
        raise ValidationError("Script payloads are not permitted inside CSV uploads.")


def validate_uploaded_file(
    uploaded_file,
    *,
    allowed_extensions: set[str],
    allowed_mimes: set[str],
    max_size_bytes: int = 10 * 1024 * 1024,
) -> str:
    """
    Validate file non-emptiness, size, extension, declared MIME family,
    leading magic bytes (enforced by extension regardless of Content-Type),
    and CSV payload safety. Returns normalized safe filename.
    """
    file_size = getattr(uploaded_file, "size", None)
    if file_size == 0:
        raise ValidationError("Uploaded file is empty.", code="FILE_EMPTY")
    if file_size is not None and file_size > max_size_bytes:
        raise ValidationError(f"File exceeds maximum allowed size of {max_size_bytes // (1024 * 1024)} MB.")

    safe_name = sanitize_filename(getattr(uploaded_file, "name", "file"))
    ext = ("." + safe_name.rsplit(".", 1)[-1].lower()) if "." in safe_name else ""
    if ext not in allowed_extensions:
        raise ValidationError(f"File extension '{ext}' is not allowed.")

    raw_content_type = getattr(uploaded_file, "content_type", "") or ""
    content_type = raw_content_type.split(";", 1)[0].strip().lower()
    if allowed_mimes and content_type not in allowed_mimes:
        raise ValidationError(f"Content type '{content_type}' is not allowed.")

    expected_mimes = EXTENSION_ALLOWED_MIMES.get(ext)
    if expected_mimes is not None and content_type not in expected_mimes:
        raise ValidationError(
            f"Content type '{content_type}' is not valid for '{ext}' files."
        )

    pos = uploaded_file.tell() if hasattr(uploaded_file, "tell") else 0
    data = uploaded_file.read(max_size_bytes + 1)
    if hasattr(uploaded_file, "seek"):
        uploaded_file.seek(pos)

    if not data:
        raise ValidationError("Uploaded file is empty.", code="FILE_EMPTY")
    if len(data) > max_size_bytes:
        raise ValidationError(f"File exceeds maximum allowed size of {max_size_bytes // (1024 * 1024)} MB.")

    if ext in BINARY_MAGIC_EXTENSIONS and not _matches_magic_for_extension(ext, data):
        raise ValidationError("Uploaded file signature does not match its file extension.")

    if content_type in MAGIC_SIGNATURES:
        if not any(data.startswith(sig) for sig in MAGIC_SIGNATURES[content_type]):
            raise ValidationError("Uploaded file signature does not match its declared content type.")
        if content_type == "image/webp" and (len(data) < 12 or data[8:12] != b"WEBP"):
            raise ValidationError("Uploaded file signature does not match its declared content type.")

    if ext == ".csv":
        _validate_csv_payload(data)

    return safe_name
