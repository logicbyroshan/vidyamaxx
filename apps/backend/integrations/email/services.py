"""
VidyaFloww Transactional Email Service Adapter.
Uses Django's configured EMAIL_BACKEND (SMTP in production, locmem/console in dev/test).
Distinguishes local dev/test sandbox (`console`/`locmem`) from unconfigured SMTP (`EMAIL_HOST` missing).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Iterable

from django.conf import settings
from django.core.mail import EmailMultiAlternatives

logger = logging.getLogger("vidyafloww.integrations.email")


def get_email_channel_status() -> Dict[str, Any]:
    """
    Returns non-secret transactional email readiness status & explicit environment blocker.
    Never exposes EMAIL_HOST_PASSWORD or credential strings.
    """
    backend_path = str(getattr(settings, "EMAIL_BACKEND", "") or "")
    backend_lower = backend_path.lower()
    email_host = str(getattr(settings, "EMAIL_HOST", "") or "").strip()
    email_user = str(getattr(settings, "EMAIL_HOST_USER", "") or "").strip()
    email_pass = str(getattr(settings, "EMAIL_HOST_PASSWORD", "") or "").strip()
    is_testing = bool(getattr(settings, "TESTING", False))

    is_smtp = "smtp" in backend_lower
    if "locmem" in backend_lower:
        backend_type = "locmem"
    elif "console" in backend_lower:
        backend_type = "console"
    elif is_smtp:
        backend_type = "smtp"
    else:
        backend_type = "other"

    configured = is_smtp and bool(email_host)
    if configured:
        mode = "live_smtp"
        blocker = ""
    elif is_smtp and not email_host:
        mode = "unconfigured"
        blocker = "EMAIL_HOST is not configured for the SMTP backend."
    elif is_testing or backend_type == "locmem":
        mode = "test_backend"
        blocker = "Using local in-memory test email backend (locmem); configure SMTP EMAIL_HOST for live email delivery."
    else:
        mode = "sandbox"
        blocker = (
            f"Using local sandbox email backend ({backend_type}); "
            "configure production SMTP EMAIL_HOST, EMAIL_HOST_USER, and EMAIL_HOST_PASSWORD for live delivery."
        )

    return {
        "channel": "email",
        "label": "Transactional Email (SMTP)",
        "provider": "django_smtp" if is_smtp else f"django_{backend_type}",
        "configured": configured,
        "ready": configured,
        "mode": mode,
        "environment_blocker": blocker,
        "details": {
            "backend_type": backend_type,
            "host_configured": bool(email_host),
            "credentials_configured": bool(email_user and email_pass),
        },
    }


def send_transactional_email(
    *,
    to_emails: Iterable[str],
    subject: str,
    text_body: str,
    html_body: str | None = None,
    from_email: str | None = None,
) -> dict:
    recipients = [e.strip() for e in to_emails if e and e.strip()]
    if not recipients:
        return {
            "success": False,
            "mode": "validation_error",
            "configured": False,
            "environment_blocker": "No valid recipients supplied.",
            "error": "No valid recipients supplied.",
        }

    sender = from_email or getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@vidyafloww.com")
    backend_path = str(getattr(settings, "EMAIL_BACKEND", "") or "")
    email_host = str(getattr(settings, "EMAIL_HOST", "") or "").strip()
    is_smtp_backend = "smtp" in backend_path.lower()
    is_testing = bool(getattr(settings, "TESTING", False))
    is_live_smtp = is_smtp_backend and bool(email_host)

    if is_smtp_backend and not email_host and not is_testing:
        blocker = "EMAIL_HOST is not configured for the SMTP email backend."
        logger.warning("email_unconfigured blocker=%s subject=%s", blocker, subject)
        return {
            "success": False,
            "mode": "unconfigured",
            "configured": False,
            "environment_blocker": blocker,
            "recipients": recipients,
            "subject": subject,
            "sent_count": 0,
        }

    msg = EmailMultiAlternatives(subject=subject, body=text_body, from_email=sender, to=recipients)
    if html_body:
        msg.attach_alternative(html_body, "text/html")

    if not is_live_smtp and not is_testing:
        logger.info("email_sandbox_dispatch recipients=%s subject=%s", recipients, subject)
        return {
            "success": True,
            "mode": "sandbox",
            "configured": False,
            "environment_blocker": "Using local sandbox email backend (console/locmem); configure SMTP EMAIL_HOST for live delivery.",
            "recipients": recipients,
            "subject": subject,
            "sent_count": len(recipients),
        }

    sent_count = msg.send(fail_silently=False)
    return {
        "success": sent_count > 0,
        "mode": "live_smtp" if is_live_smtp else "test_backend",
        "configured": is_live_smtp,
        "environment_blocker": "" if is_live_smtp else "Test email backend (locmem) active; no external SMTP messages sent.",
        "recipients": recipients,
        "subject": subject,
        "sent_count": sent_count,
    }
