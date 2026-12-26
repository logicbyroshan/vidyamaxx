"""
VidyaFloww TRAI DLT-Compliant SMS Adapter (MSG91 / Kaleyra)

Requires valid `pe_id` (Principal Entity ID) and `dlt_template_id`.
Executes real HTTP dispatch ONLY when `MSG91_AUTH_KEY` + `TRAI_DLT_PE_ID` are configured,
`SMS_LIVE_TRANSPORT_ENABLED=1` is explicitly enabled, AND running outside DEBUG/TESTING mode.
Otherwise returns explicit sandbox / unconfigured readiness metadata without calling external APIs.
"""

import logging
import os
from typing import Any, Dict

import requests
from django.conf import settings

logger = logging.getLogger("vidyafloww.integrations.sms")


def _get_setting_or_env(name: str, default: str = "") -> str:
    if hasattr(settings, name):
        val = getattr(settings, name)
        return str(val) if val is not None else default
    return os.getenv(name, default) or default


def _as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def get_sms_channel_status() -> Dict[str, Any]:
    """
    Returns non-secret SMS (MSG91 / TRAI DLT) readiness status & explicit environment blocker.
    Never exposes MSG91_AUTH_KEY or TRAI_DLT_PE_ID values.
    """
    entity_id = _get_setting_or_env("TRAI_DLT_PE_ID", "").strip()
    auth_key = _get_setting_or_env("MSG91_AUTH_KEY", "").strip()
    sender_id = _get_setting_or_env("MSG91_SENDER_ID", "VFLOWW").strip()
    live_flag = _as_bool(_get_setting_or_env("SMS_LIVE_TRANSPORT_ENABLED", False))
    is_testing = bool(getattr(settings, "TESTING", False))
    is_debug = bool(getattr(settings, "DEBUG", False))

    provider_configured = bool(auth_key and entity_id)
    live_enabled = provider_configured and live_flag and not is_testing and not is_debug

    missing_parts = []
    if not auth_key:
        missing_parts.append("MSG91_AUTH_KEY")
    if not entity_id:
        missing_parts.append("TRAI_DLT_PE_ID")

    if missing_parts:
        blocker = (
            f"Missing {', '.join(missing_parts)}. "
            "SMS dispatch runs in local sandbox only until TRAI DLT & MSG91 credentials are configured."
        )
        mode = "sandbox" if (is_testing or is_debug) else "unconfigured"
    elif is_testing or is_debug or not live_flag:
        blocker = (
            "Live SMS transport is blocked unless SMS_LIVE_TRANSPORT_ENABLED=1 "
            "and both DEBUG=False and TESTING=False."
        )
        mode = "sandbox"
    else:
        blocker = ""
        mode = "live"

    return {
        "channel": "sms",
        "label": "SMS (TRAI DLT / MSG91)",
        "provider": "msg91",
        "configured": provider_configured,
        "ready": live_enabled,
        "mode": mode,
        "environment_blocker": blocker,
        "details": {
            "auth_key_configured": bool(auth_key),
            "dlt_pe_id_configured": bool(entity_id),
            "sender_id_configured": bool(sender_id),
            "live_transport_flag": live_flag,
        },
    }


def send_dlt_sms(
    *,
    phone_e164: str,
    dlt_template_id: str,
    variables: Dict[str, str],
    pe_id: str | None = None,
) -> Dict[str, Any]:
    entity_id = (pe_id or _get_setting_or_env("TRAI_DLT_PE_ID", "")).strip()
    auth_key = _get_setting_or_env("MSG91_AUTH_KEY", "").strip()
    sender_id = _get_setting_or_env("MSG91_SENDER_ID", "VFLOWW").strip() or "VFLOWW"
    live_flag = _as_bool(_get_setting_or_env("SMS_LIVE_TRANSPORT_ENABLED", False))
    is_testing = bool(getattr(settings, "TESTING", False))
    is_debug = bool(getattr(settings, "DEBUG", False))

    if not dlt_template_id:
        raise ValueError("TRAI DLT template ID is required for Indian SMS dispatch.")

    provider_configured = bool(auth_key and entity_id)
    can_send_live = provider_configured and live_flag and not is_testing and not is_debug

    if can_send_live:
        clean_mobile = phone_e164.lstrip("+")
        resp = requests.post(
            "https://control.msg91.com/api/v5/flow/",
            headers={"authkey": auth_key, "content-type": "application/json"},
            json={
                "template_id": dlt_template_id,
                "sender": sender_id,
                "short_url": "0",
                "pe_id": entity_id,
                "recipients": [
                    {
                        "mobiles": clean_mobile,
                        **variables,
                    }
                ],
            },
            timeout=10,
        )
        resp.raise_for_status()
        return {
            "provider": "msg91",
            "mode": "live",
            "status": "queued",
            "provider_configured": True,
            "environment_blocker": "",
            "response": resp.json(),
        }

    if not provider_configured:
        blocker = "MSG91_AUTH_KEY and/or TRAI_DLT_PE_ID are not configured."
        if not is_testing and not is_debug:
            logger.warning("DLT SMS unconfigured blocker=%s template=%s", blocker, dlt_template_id)
            return {
                "provider": "msg91",
                "mode": "unconfigured",
                "status": "unconfigured",
                "provider_configured": provider_configured,
                "environment_blocker": blocker,
                "dlt_template_id": dlt_template_id,
                "recipient_suffix": phone_e164[-4:],
            }
    else:
        blocker = (
            "Live SMS transport is blocked unless SMS_LIVE_TRANSPORT_ENABLED=1 "
            "and both DEBUG=False and TESTING=False."
        )
        if not is_testing and not is_debug:
            logger.info(
                "DLT SMS blocked by sandbox safeguard (SMS_LIVE_TRANSPORT_ENABLED=0) template=%s phone_suffix=%s",
                dlt_template_id,
                phone_e164[-4:],
            )
            return {
                "provider": "msg91",
                "mode": "sandbox",
                "status": "sandbox_blocked",
                "provider_configured": provider_configured,
                "environment_blocker": blocker,
                "dlt_template_id": dlt_template_id,
                "recipient_suffix": phone_e164[-4:],
            }

    logger.info(
        "DLT SMS queued in sandbox mode template=%s phone_suffix=%s",
        dlt_template_id,
        phone_e164[-4:],
    )
    return {
        "provider": "msg91",
        "mode": "sandbox",
        "status": "sandbox_logged" if not provider_configured else "sandbox_blocked",
        "provider_configured": provider_configured,
        "environment_blocker": blocker,
        "dlt_template_id": dlt_template_id,
        "recipient_suffix": phone_e164[-4:],
    }
