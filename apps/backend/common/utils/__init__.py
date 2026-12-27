"""
VidyaFloww Shared Security & Helper Utilities
"""

import hashlib
import ipaddress
import secrets
from typing import Any, Optional


def generate_numeric_otp(digits: int = 6) -> str:
    """Generate a cryptographically secure N-digit OTP string."""
    upper = 10**digits
    code = secrets.randbelow(upper)
    return f"{code:0{digits}d}"


def hash_value(raw: str, salt: str = "") -> str:
    """SHA-256 hex digest for OTP codes, token hashes, and lookup fingerprints."""
    payload = f"{salt}:{raw}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def sanitize_csv_cell(value: Any) -> Any:
    """Prevent spreadsheet formula injection in exported CSV cells."""
    if isinstance(value, str) and (
        value.startswith(("\t", "\r", "\n"))
        or value.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return "'" + value
    return value


def _ip_in_cidrs(ip_str: str, cidrs: list[str]) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    for raw in cidrs:
        try:
            if addr in ipaddress.ip_network(raw.strip(), strict=False):
                return True
        except ValueError:
            continue
    return False


def get_client_ip(request) -> Optional[str]:
    """Extract client IP safely; only trust X-Forwarded-For from configured trusted proxies."""
    from django.conf import settings

    remote_addr = (request.META.get("REMOTE_ADDR") or "").strip()
    trusted_proxies = getattr(settings, "TRUSTED_PROXIES", ["127.0.0.1/32", "::1/128"])
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff and remote_addr and _ip_in_cidrs(remote_addr, trusted_proxies):
        hops = [h.strip() for h in xff.split(",") if h.strip()]
        for hop in reversed(hops):
            if not _ip_in_cidrs(hop, trusted_proxies):
                return hop
        if hops:
            return hops[0]
    return remote_addr or None
