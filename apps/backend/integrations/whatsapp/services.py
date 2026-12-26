"""
WhatsApp Cloud API Test Transport & Meta Webhook Verification/Status Processing.

SAFETY GUARANTEES:
1. Disabled by default (`WHATSAPP_TEST_TRANSPORT_ENABLED` defaults to False).
2. When enabled, strictly enforces a single verified E.164 test-recipient allowlist
   (`WHATSAPP_TEST_RECIPIENT_E164`). Comma-separated lists, wildcards, or empty values
   are rejected.
3. Never makes outbound network calls when `TESTING=True` unless explicitly bypassed
   via test mocking of `is_testing_environment` or `override_settings(TESTING=False)`.
4. Never exposes secrets, tokens, or full allowlisted phone numbers in API responses/logs.
"""

import hashlib
import logging
import hmac
import os
import re
from typing import Any, Dict, List, Optional

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError as DRFValidationError

from platform_services.notifications.models import NotificationDeliveryAttempt

E164_PATTERN = re.compile(r"^\+[1-9]\d{7,14}$")
META_GRAPH_API_VERSION = "v21.0"


def _get_setting_or_env(name: str, default: Any = None) -> Any:
    if hasattr(settings, name):
        return getattr(settings, name)
    return os.getenv(name, default)


def _as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def is_testing_environment() -> bool:
    return bool(getattr(settings, "TESTING", False))


def normalize_e164(phone: Optional[str]) -> str:
    """
    Strips whitespace and dashes, validates strict E.164 format (`+[1-9]\\d{7,14}`),
    and raises ValidationError if invalid.
    """
    cleaned = re.sub(r"[\s\-]+", "", (phone or "").strip())
    if not E164_PATTERN.match(cleaned):
        raise DRFValidationError(
            "Phone number must be in valid E.164 format (e.g. +919999900001)."
        )
    return cleaned


def whatsapp_test_transport_enabled() -> bool:
    """
    Strictly False by default. Only True when WHATSAPP_TEST_TRANSPORT_ENABLED is truthy.
    """
    return _as_bool(_get_setting_or_env("WHATSAPP_TEST_TRANSPORT_ENABLED", False))


def get_verified_test_recipient_e164() -> Optional[str]:
    """
    Reads `WHATSAPP_TEST_RECIPIENT_E164` from settings or environment.
    Must be a single valid E.164 phone number. Rejects comma-separated lists,
    wildcards, or empty strings by returning None.
    """
    raw = _get_setting_or_env("WHATSAPP_TEST_RECIPIENT_E164", "")
    if not raw:
        return None
    raw_str = str(raw).strip()
    if not raw_str or any(ch in raw_str for ch in (",", ";", "*", " ")):
        return None
    try:
        return normalize_e164(raw_str)
    except DRFValidationError:
        return None


def get_whatsapp_test_transport_status() -> Dict[str, Any]:
    """
    Returns non-secret operational summary for Notification Delivery ledger UI.
    Never exposes tokens or the full allowlisted phone number.
    """
    enabled = whatsapp_test_transport_enabled()
    allowlisted = get_verified_test_recipient_e164()
    return {
        "enabled": enabled,
        "allowlist_configured": bool(allowlisted),
        "allowlist_suffix": allowlisted[-4:] if allowlisted else "",
    }


def get_whatsapp_channel_status() -> Dict[str, Any]:
    """
    Returns non-secret WhatsApp Cloud API readiness status & explicit environment blocker.
    Never exposes tokens, app secrets, or full allowlisted numbers.
    """
    access_token = (
        _get_setting_or_env("WHATSAPP_ACCESS_TOKEN", "")
        or _get_setting_or_env("WHATSAPP_CLOUD_TOKEN", "")
        or ""
    ).strip()
    phone_number_id = str(_get_setting_or_env("WHATSAPP_PHONE_NUMBER_ID", "") or "").strip()
    test_enabled = whatsapp_test_transport_enabled()
    allowlisted = get_verified_test_recipient_e164()
    live_flag = _as_bool(_get_setting_or_env("WHATSAPP_LIVE_TRANSPORT_ENABLED", False))
    is_testing = is_testing_environment()
    is_debug = bool(getattr(settings, "DEBUG", False))

    credentials_configured = bool(access_token and phone_number_id)
    test_ready = test_enabled and bool(allowlisted) and credentials_configured and not is_testing
    live_ready = credentials_configured and live_flag and not is_testing and not is_debug

    missing = []
    if not access_token:
        missing.append("WHATSAPP_ACCESS_TOKEN")
    if not phone_number_id:
        missing.append("WHATSAPP_PHONE_NUMBER_ID")

    if test_enabled:
        if not allowlisted:
            blocker = "WHATSAPP_TEST_TRANSPORT_ENABLED=1 requires a single valid E.164 WHATSAPP_TEST_RECIPIENT_E164."
            mode = "unconfigured"
        elif missing:
            blocker = f"Missing {', '.join(missing)} for WhatsApp test transport."
            mode = "unconfigured"
        elif is_testing:
            blocker = "External WhatsApp HTTP calls are guarded while TESTING=True."
            mode = "sandbox"
        else:
            blocker = ""
            mode = "test_transport"
    elif missing:
        blocker = (
            f"Missing {', '.join(missing)}. "
            "WhatsApp delivery runs in local sandbox only until Meta Cloud API credentials are configured."
        )
        mode = "sandbox" if (is_testing or is_debug) else "unconfigured"
    elif is_testing or is_debug or not live_flag:
        blocker = (
            "Live WhatsApp transport is disabled; enable WHATSAPP_TEST_TRANSPORT_ENABLED=1 (with single E.164 allowlist) "
            "for sandboxed testing or WHATSAPP_LIVE_TRANSPORT_ENABLED=1 in production."
        )
        mode = "sandbox"
    else:
        blocker = ""
        mode = "live"

    return {
        "channel": "whatsapp",
        "label": "WhatsApp Cloud API",
        "provider": "meta_whatsapp_cloud",
        "configured": credentials_configured,
        "ready": test_ready or live_ready,
        "mode": mode,
        "environment_blocker": blocker,
        "details": {
            "credentials_configured": credentials_configured,
            "test_transport_enabled": test_enabled,
            "allowlist_configured": bool(allowlisted),
            "allowlist_suffix": allowlisted[-4:] if allowlisted else "",
            "live_transport_flag": live_flag,
        },
    }


def dispatch_whatsapp_test_message(
    *,
    phone_e164: str,
    template_name: str,
    language_code: str = "en",
    body_params: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Dispatches a single Meta Cloud API v21.0 template message ONLY when:
    1. `WHATSAPP_TEST_TRANSPORT_ENABLED` is True
    2. `phone_e164` exactly matches the single configured `WHATSAPP_TEST_RECIPIENT_E164`
    3. Access token (`WHATSAPP_ACCESS_TOKEN` or `WHATSAPP_CLOUD_TOKEN`) and
       `WHATSAPP_PHONE_NUMBER_ID` are configured
    4. Not running under `TESTING=True` (unless explicitly overridden/mocked in tests)
    """
    normalized_phone = normalize_e164(phone_e164)

    if not whatsapp_test_transport_enabled():
        return {
            "mode": "sandbox",
            "status": "sandbox_logged",
            "recipient_e164": normalized_phone,
            "wamid": "",
        }

    allowlisted_e164 = get_verified_test_recipient_e164()
    if not allowlisted_e164 or normalized_phone != allowlisted_e164:
        return {
            "mode": "blocked_allowlist",
            "status": "blocked",
            "reason": "Recipient is not the configured verified test recipient.",
            "wamid": "",
        }

    access_token = (
        _get_setting_or_env("WHATSAPP_ACCESS_TOKEN", "")
        or _get_setting_or_env("WHATSAPP_CLOUD_TOKEN", "")
        or ""
    ).strip()
    phone_number_id = str(_get_setting_or_env("WHATSAPP_PHONE_NUMBER_ID", "") or "").strip()

    if not access_token or not phone_number_id:
        return {
            "mode": "unconfigured",
            "status": "failed",
            "reason": "WhatsApp Cloud API credentials are not configured.",
            "wamid": "",
        }

    if is_testing_environment():
        return {
            "mode": "testing_guarded",
            "status": "sandbox_logged",
            "reason": "External WhatsApp HTTP calls are disabled when TESTING=True.",
            "wamid": "",
        }

    template_obj: Dict[str, Any] = {
        "name": template_name,
        "language": {"code": language_code},
    }
    if body_params:
        template_obj["components"] = [
            {
                "type": "body",
                "parameters": [{"type": "text", "text": str(p)} for p in body_params],
            }
        ]

    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": normalized_phone.lstrip("+"),
        "type": "template",
        "template": template_obj,
    }
    url = f"https://graph.facebook.com/{META_GRAPH_API_VERSION}/{phone_number_id}/messages"
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }

    try:
        response = requests.post(url, json=payload, headers=headers, timeout=10)
    except requests.RequestException as exc:
        return {
            "mode": "test_transport",
            "status": "failed",
            "reason": f"WhatsApp network error: {exc.__class__.__name__}",
            "wamid": "",
        }

    if response.status_code >= 400:
        return {
            "mode": "test_transport",
            "status": "failed",
            "reason": f"WhatsApp API error (HTTP {response.status_code}).",
            "wamid": "",
        }

    data = response.json() if response.content else {}
    messages = data.get("messages") or []
    wamid = ""
    if isinstance(messages, list) and messages and isinstance(messages[0], dict):
        wamid = str(messages[0].get("id") or "")

    return {
        "mode": "test_transport",
        "status": "sent",
        "wamid": wamid,
    }


def verify_webhook_challenge(mode: str, token: str) -> bool:
    """
    Verifies Meta webhook subscription challenge using constant-time comparison.
    """
    expected_token = str(_get_setting_or_env("WHATSAPP_VERIFY_TOKEN", "") or "").strip()
    if mode != "subscribe" or not expected_token or not token:
        return False
    return hmac.compare_digest(token, expected_token)


def verify_webhook_signature(raw_body: bytes, signature_header: str) -> bool:
    """
    Verifies `X-Hub-Signature-256` (`sha256=<hex>`) using `WHATSAPP_APP_SECRET`
    with constant-time `hmac.compare_digest`.
    """
    app_secret = str(_get_setting_or_env("WHATSAPP_APP_SECRET", "") or "").strip()
    if not app_secret or not signature_header or not signature_header.startswith("sha256="):
        return False
    expected_digest = hmac.new(
        app_secret.encode("utf-8"),
        raw_body or b"",
        hashlib.sha256,
    ).hexdigest()
    expected_header = f"sha256={expected_digest}"
    return hmac.compare_digest(signature_header, expected_header)


@transaction.atomic
def process_whatsapp_webhook_statuses(payload: Dict[str, Any]) -> Dict[str, int]:
    """
    Parses Meta `entry[].changes[].value.statuses[]` and atomically updates matching
    `NotificationDeliveryAttempt` records (`simulated_provider_ref=wamid`).
    """
    processed = 0
    updated = 0
    unmatched = 0

    entries = payload.get("entry") if isinstance(payload, dict) else None
    if not isinstance(entries, list):
        return {"processed": 0, "updated": 0, "unmatched": 0}

    now = timezone.now()

    for entry in entries:
        if not isinstance(entry, dict):
            continue
        changes = entry.get("changes") or []
        if not isinstance(changes, list):
            continue
        for change in changes:
            if not isinstance(change, dict):
                continue
            value = change.get("value") or {}
            if not isinstance(value, dict):
                continue
            statuses = value.get("statuses") or []
            if not isinstance(statuses, list):
                continue

            for item in statuses:
                if not isinstance(item, dict):
                    continue
                wamid = str(item.get("id") or "").strip()
                wa_status = str(item.get("status") or "").strip().lower()
                if not wamid:
                    continue

                processed += 1
                attempt = (
                    NotificationDeliveryAttempt.objects.select_for_update()
                    .filter(simulated_provider_ref=wamid)
                    .first()
                )
                if attempt is None:
                    unmatched += 1
                    continue

                if wa_status in ("delivered", "read"):
                    attempt.status = NotificationDeliveryAttempt.Status.DELIVERED
                    if attempt.delivered_at is None:
                        attempt.delivered_at = now
                    attempt.last_error = ""
                    attempt.next_retry_at = None
                    attempt.save(
                        update_fields=[
                            "status",
                            "delivered_at",
                            "last_error",
                            "next_retry_at",
                            "updated_at",
                        ]
                    )
                    updated += 1
                elif wa_status == "failed":
                    errors = item.get("errors") or []
                    err_msg = "WhatsApp webhook reported delivery failure."
                    if isinstance(errors, list) and errors and isinstance(errors[0], dict):
                        first_err = errors[0]
                        title = first_err.get("title") or first_err.get("message") or ""
                        code = first_err.get("code")
                        if title and code:
                            err_msg = f"WhatsApp error {code}: {title}"
                        elif title:
                            err_msg = str(title)
                    attempt.status = NotificationDeliveryAttempt.Status.FAILED
                    attempt.delivered_at = None
                    attempt.last_error = err_msg[:255]
                    attempt.save(
                        update_fields=[
                            "status",
                            "delivered_at",
                            "last_error",
                            "updated_at",
                        ]
                    )
                    updated += 1
                elif wa_status == "sent":
                    # Accepted by Meta; keep existing status (or mark queued->delivered if needed).
                    updated += 1

    return {"processed": processed, "updated": updated, "unmatched": unmatched}


logger = logging.getLogger(__name__)


def send_whatsapp_template(
    *,
    phone_e164: str,
    template_name: str,
    language_code: str = "en",
    body_params: List[str] | None = None,
) -> Dict[str, Any]:
    """
    Legacy WhatsApp template adapter gated behind test-transport / non-production safeguards.
    Never makes outbound HTTP calls when TESTING=True, DEBUG=True, or credentials/flags are missing.
    """
    if whatsapp_test_transport_enabled():
        return dispatch_whatsapp_test_message(
            phone_e164=phone_e164,
            template_name=template_name,
            language_code=language_code,
            body_params=body_params,
        )

    token = (
        _get_setting_or_env("WHATSAPP_ACCESS_TOKEN", "")
        or _get_setting_or_env("WHATSAPP_CLOUD_TOKEN", "")
        or ""
    ).strip()
    phone_number_id = str(_get_setting_or_env("WHATSAPP_PHONE_NUMBER_ID", "") or "").strip()
    live_flag = _as_bool(_get_setting_or_env("WHATSAPP_LIVE_TRANSPORT_ENABLED", False))
    is_testing = is_testing_environment()
    is_debug = bool(getattr(settings, "DEBUG", False))
    provider_configured = bool(token and phone_number_id)

    can_send_live = provider_configured and live_flag and not is_testing and not is_debug
    if can_send_live:
        url = f"https://graph.facebook.com/{META_GRAPH_API_VERSION}/{phone_number_id}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "to": phone_e164.lstrip("+"),
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": language_code},
                "components": [
                    {
                        "type": "body",
                        "parameters": [{"type": "text", "text": str(p)} for p in (body_params or [])],
                    }
                ],
            },
        }
        resp = requests.post(
            url,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json=payload,
            timeout=10,
        )
        resp.raise_for_status()
        return {
            "provider": "whatsapp_cloud",
            "mode": "live",
            "status": "sent",
            "provider_configured": True,
            "environment_blocker": "",
            "response": resp.json(),
        }

    if not provider_configured:
        blocker = "WHATSAPP_ACCESS_TOKEN / WHATSAPP_CLOUD_TOKEN and WHATSAPP_PHONE_NUMBER_ID are not configured."
    elif is_testing or is_debug:
        blocker = "External WhatsApp HTTP calls are blocked in DEBUG/TESTING mode; enable WHATSAPP_TEST_TRANSPORT_ENABLED=1 with a single E.164 allowlist outside TESTING."
    else:
        blocker = "WHATSAPP_LIVE_TRANSPORT_ENABLED=1 is required for live production WhatsApp template dispatch."

    if not is_testing and not is_debug:
        logger.warning("WhatsApp template dispatch unconfigured/blocked: %s", blocker)
        return {
            "provider": "whatsapp_cloud",
            "mode": "unconfigured",
            "status": "unconfigured",
            "provider_configured": provider_configured,
            "environment_blocker": blocker,
            "template_name": template_name,
            "recipient_suffix": phone_e164[-4:],
        }

    logger.info("WhatsApp HSM template logged in sandbox mode template=%s", template_name)
    return {
        "provider": "whatsapp_cloud",
        "mode": "sandbox",
        "status": "sandbox_logged",
        "provider_configured": provider_configured,
        "environment_blocker": blocker,
        "template_name": template_name,
        "recipient_suffix": phone_e164[-4:],
    }
