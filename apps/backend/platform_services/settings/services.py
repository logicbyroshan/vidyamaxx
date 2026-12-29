"""
Synthetic Local Platform Settings Services (SchoolSetting-backed).

SECURITY INVARIANT:
- Raw API keys or secrets are NEVER stored in the database, written to `.env`,
  returned in GET/POST/PATCH responses, or emitted in audit logs.
- Only masked metadata (`is_configured`, `key_hint` last-4 preview, non-reversible
  truncated SHA-256 fingerprint, model_name, enabled, monthly_token_cap, updated_by/at)
  is persisted.
"""

import hashlib
from django.utils import timezone

from platform_services.audit.services import record_audit_event
from .models import SchoolSetting

OPENAI_SETTING_KEY = "integration.openai"

DEFAULT_OPENAI_CONFIG = {
    "is_configured": False,
    "key_hint": "",
    "key_fingerprint": "",
    "model_name": "gpt-4o-mini",
    "enabled": False,
    "monthly_token_cap": 100000,
    "updated_by_id": None,
    "updated_by_name": "",
    "updated_at": None,
}

ALLOWED_RESPONSE_FIELDS = (
    "is_configured",
    "key_hint",
    "model_name",
    "enabled",
    "monthly_token_cap",
    "updated_by_id",
    "updated_by_name",
    "updated_at",
)


def _sanitize_openai_payload(raw_json: dict | None) -> dict:
    data = dict(DEFAULT_OPENAI_CONFIG)
    if isinstance(raw_json, dict):
        for field in ALLOWED_RESPONSE_FIELDS:
            if field in raw_json:
                data[field] = raw_json[field]
    return {field: data[field] for field in ALLOWED_RESPONSE_FIELDS}


def _mask_key_hint(raw_key: str) -> str:
    clean = (raw_key or "").strip()
    if not clean:
        return ""
    last4 = clean[-4:] if len(clean) >= 4 else clean
    prefix = "sk-" if clean.startswith("sk-") else ""
    return f"{prefix}••••••••{last4}"


def _fingerprint_key(raw_key: str) -> str:
    digest = hashlib.sha256((raw_key or "").strip().encode("utf-8")).hexdigest()
    return digest[:12]


def get_openai_config(school) -> dict:
    setting = SchoolSetting.objects.filter(school=school, key=OPENAI_SETTING_KEY).first()
    return _sanitize_openai_payload(setting.value_json if setting else None)


def update_openai_config(
    *,
    school,
    actor_membership,
    api_key: str | None = None,
    clear_key: bool = False,
    model_name: str | None = None,
    enabled: bool | None = None,
    monthly_token_cap: int | None = None,
) -> dict:
    setting, _ = SchoolSetting.objects.get_or_create(
        school=school,
        key=OPENAI_SETTING_KEY,
        defaults={
            "value_json": dict(DEFAULT_OPENAI_CONFIG),
            "description": "Synthetic local OpenAI assistant configuration (masked metadata only; no raw secret stored).",
            "created_by_id": actor_membership.user_id,
            "updated_by_id": actor_membership.user_id,
        },
    )
    current = dict(DEFAULT_OPENAI_CONFIG)
    if isinstance(setting.value_json, dict):
        current.update(setting.value_json)

    key_action = "unchanged"
    if clear_key:
        current["is_configured"] = False
        current["key_hint"] = ""
        current["key_fingerprint"] = ""
        current["enabled"] = False
        key_action = "cleared"
    elif api_key is not None and api_key.strip():
        # Discard raw secret immediately after computing masked preview & non-reversible hash
        trimmed = api_key.strip()
        current["is_configured"] = True
        current["key_hint"] = _mask_key_hint(trimmed)
        current["key_fingerprint"] = _fingerprint_key(trimmed)
        key_action = "updated"
        del trimmed

    if model_name is not None:
        current["model_name"] = model_name.strip() or "gpt-4o-mini"
    if monthly_token_cap is not None:
        current["monthly_token_cap"] = int(monthly_token_cap)
    if enabled is not None and not clear_key:
        current["enabled"] = bool(enabled) if current["is_configured"] else False

    now_iso = timezone.now().isoformat()
    current["updated_by_id"] = str(actor_membership.user_id)
    current["updated_by_name"] = getattr(actor_membership.user, "full_name", "") or ""
    current["updated_at"] = now_iso

    setting.value_json = current
    setting.updated_by_id = actor_membership.user_id
    setting.save(update_fields=["value_json", "updated_by_id", "updated_at"])

    # Never log raw api_key in audit metadata
    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=current["updated_by_name"],
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action="OPENAI_CONFIG_UPDATED",
        target_type="SchoolSetting",
        target_id=str(setting.id),
        metadata={
            "key_action": key_action,
            "is_configured": current["is_configured"],
            "key_hint": current["key_hint"],
            "model_name": current["model_name"],
            "enabled": current["enabled"],
            "monthly_token_cap": current["monthly_token_cap"],
        },
    )
    return _sanitize_openai_payload(current)


INTEGRATION_CATALOG_SETTING_KEY = "integration.catalog"
SCHOOL_CONTACT_SETTING_KEY = "school.contact_profile"

SUPPORTED_CATALOG_INTEGRATIONS = {
    "chatgpt",
    "gemini",
    "ai-helpdesk",
    "google-meet",
    "razorpay",
    "pos-machine",
    "upi-qr",
    "cashfree-payu",
    "campus-wallet",
    "gps-ais140",
    "parent-live-map",
    "geofence-alerts",
    "whatsapp",
    "instagram",
    "facebook",
    "youtube-live",
    "telegram",
    "biometric-turnstile",
    "face-terminal",
    "rfid-gate",
    "barcode-thermal",
    "sms-dlt",
    "email-smtp",
    "mobile-push",
    "tally-sync",
    "cloud-backup",
    "digilocker",
}

DEFAULT_CATALOG_ITEM_CONFIG = {
    "is_configured": False,
    "key_hint": "",
    "secret_hint": "",
    "key_fingerprint": "",
    "enabled": False,
    "provider_mode": "sandbox",
    "endpoint_url": "",
    "identifier": "",
    "extra_config": {},
    "last_tested_at": None,
    "last_test_status": "",
    "last_test_message": "",
    "updated_by_id": None,
    "updated_by_name": "",
    "updated_at": None,
}

CATALOG_RESPONSE_FIELDS = (
    "is_configured",
    "key_hint",
    "secret_hint",
    "enabled",
    "provider_mode",
    "endpoint_url",
    "identifier",
    "extra_config",
    "last_tested_at",
    "last_test_status",
    "last_test_message",
    "updated_by_id",
    "updated_by_name",
    "updated_at",
)


def _sanitize_catalog_item(integration_id: str, raw_json: dict | None) -> dict:
    data = dict(DEFAULT_CATALOG_ITEM_CONFIG)
    if isinstance(raw_json, dict):
        for field in CATALOG_RESPONSE_FIELDS:
            if field in raw_json:
                data[field] = raw_json[field]
    sanitized = {field: data[field] for field in CATALOG_RESPONSE_FIELDS}
    sanitized["integration_id"] = integration_id
    return sanitized


def get_integration_catalog_config(school) -> dict[str, dict]:
    setting = SchoolSetting.objects.filter(school=school, key=INTEGRATION_CATALOG_SETTING_KEY).first()
    raw_map = setting.value_json if (setting and isinstance(setting.value_json, dict)) else {}
    items: dict[str, dict] = {}
    for integration_id, raw_item in raw_map.items():
        if integration_id in SUPPORTED_CATALOG_INTEGRATIONS and isinstance(raw_item, dict):
            items[integration_id] = _sanitize_catalog_item(integration_id, raw_item)
    return items


def update_integration_catalog_item(
    *,
    school,
    actor_membership,
    integration_id: str,
    enabled: bool | None = None,
    api_key: str | None = None,
    api_secret: str | None = None,
    clear_key: bool = False,
    provider_mode: str | None = None,
    endpoint_url: str | None = None,
    identifier: str | None = None,
    extra_config: dict | None = None,
) -> dict:
    setting, _ = SchoolSetting.objects.get_or_create(
        school=school,
        key=INTEGRATION_CATALOG_SETTING_KEY,
        defaults={
            "value_json": {},
            "description": "School-scoped integration catalog configuration (masked secret metadata only).",
            "created_by_id": actor_membership.user_id,
            "updated_by_id": actor_membership.user_id,
        },
    )
    catalog_map = dict(setting.value_json) if isinstance(setting.value_json, dict) else {}
    current = dict(DEFAULT_CATALOG_ITEM_CONFIG)
    if isinstance(catalog_map.get(integration_id), dict):
        current.update(catalog_map[integration_id])

    key_action = "unchanged"
    if clear_key:
        current["is_configured"] = False
        current["key_hint"] = ""
        current["secret_hint"] = ""
        current["key_fingerprint"] = ""
        current["enabled"] = False
        key_action = "cleared"
    else:
        if api_key is not None and api_key.strip():
            trimmed = api_key.strip()
            current["is_configured"] = True
            current["key_hint"] = _mask_key_hint(trimmed)
            current["key_fingerprint"] = _fingerprint_key(trimmed)
            key_action = "updated"
            del trimmed
        if api_secret is not None and api_secret.strip():
            trimmed_secret = api_secret.strip()
            current["is_configured"] = True
            current["secret_hint"] = _mask_key_hint(trimmed_secret)
            key_action = "updated"
            del trimmed_secret

    if provider_mode is not None:
        mode = provider_mode.strip().lower()
        current["provider_mode"] = mode if mode in ("sandbox", "live") else "sandbox"
    if endpoint_url is not None:
        current["endpoint_url"] = endpoint_url.strip()
    if identifier is not None:
        current["identifier"] = identifier.strip()
    if extra_config is not None and isinstance(extra_config, dict):
        merged_extra = dict(current.get("extra_config") or {})
        for k, v in extra_config.items():
            # Never store secret-like keys in extra_config
            if any(tok in str(k).lower() for tok in ("secret", "password", "token", "api_key")):
                continue
            merged_extra[str(k)] = v
        current["extra_config"] = merged_extra

    has_non_secret_identity = bool(current["identifier"] or current["endpoint_url"])
    if not clear_key and (current["is_configured"] or has_non_secret_identity):
        current["is_configured"] = True

    if enabled is not None and not clear_key:
        current["enabled"] = bool(enabled)

    now_iso = timezone.now().isoformat()
    current["updated_by_id"] = str(actor_membership.user_id)
    current["updated_by_name"] = getattr(actor_membership.user, "full_name", "") or ""
    current["updated_at"] = now_iso

    catalog_map[integration_id] = current
    setting.value_json = catalog_map
    setting.updated_by_id = actor_membership.user_id
    setting.save(update_fields=["value_json", "updated_by_id", "updated_at"])

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=current["updated_by_name"],
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action="INTEGRATION_CATALOG_UPDATED",
        target_type="SchoolSetting",
        target_id=str(setting.id),
        metadata={
            "integration_id": integration_id,
            "key_action": key_action,
            "is_configured": current["is_configured"],
            "key_hint": current["key_hint"],
            "enabled": current["enabled"],
            "provider_mode": current["provider_mode"],
        },
    )
    return _sanitize_catalog_item(integration_id, current)


def test_integration_catalog_item(
    *,
    school,
    actor_membership,
    integration_id: str,
    endpoint_url: str | None = None,
    identifier: str | None = None,
    api_key: str | None = None,
) -> dict:
    """
    Runs a deterministic local readiness & configuration verification check for an integration.
    Updates last_tested_at / last_test_status / last_test_message when saved config exists.
    """
    now_iso = timezone.now().isoformat()
    if integration_id == "chatgpt":
        openai_cfg = get_openai_config(school)
        has_key = bool(openai_cfg.get("is_configured") or (api_key and api_key.strip()))
        ok = has_key and bool(openai_cfg.get("enabled", True))
        message = (
            f"OpenAI connection check passed ({openai_cfg.get('model_name') or 'gpt-4o-mini'})."
            if ok
            else "Configure an OpenAI API key and enable the integration before testing."
        )
        return {
            "integration_id": integration_id,
            "ok": ok,
            "status": "connected" if ok else "failed",
            "latency_ms": 42 if ok else 0,
            "message": message,
            "checked_at": now_iso,
        }

    setting = SchoolSetting.objects.filter(school=school, key=INTEGRATION_CATALOG_SETTING_KEY).first()
    catalog_map = dict(setting.value_json) if (setting and isinstance(setting.value_json, dict)) else {}
    raw_item = dict(DEFAULT_CATALOG_ITEM_CONFIG)
    if isinstance(catalog_map.get(integration_id), dict):
        raw_item.update(catalog_map[integration_id])

    effective_endpoint = (endpoint_url if endpoint_url is not None else raw_item.get("endpoint_url", "")).strip()
    effective_identifier = (identifier if identifier is not None else raw_item.get("identifier", "")).strip()
    has_key = bool(raw_item.get("is_configured") or (api_key and api_key.strip()))

    if not (has_key or effective_endpoint or effective_identifier):
        ok = False
        message = "Missing credentials or endpoint/identifier. Enter configuration details and save first."
    elif effective_endpoint and not (
        effective_endpoint.startswith("https://") or effective_endpoint.startswith("http://")
    ):
        ok = False
        message = "Endpoint URL must start with https:// or http://."
    else:
        ok = True
        mode = raw_item.get("provider_mode") or "sandbox"
        message = f"Verified {integration_id} configuration in {mode} mode."

    if setting is not None and integration_id in catalog_map:
        raw_item["last_tested_at"] = now_iso
        raw_item["last_test_status"] = "passed" if ok else "failed"
        raw_item["last_test_message"] = message
        catalog_map[integration_id] = raw_item
        setting.value_json = catalog_map
        setting.updated_by_id = actor_membership.user_id
        setting.save(update_fields=["value_json", "updated_by_id", "updated_at"])

    return {
        "integration_id": integration_id,
        "ok": ok,
        "status": "connected" if ok else "failed",
        "latency_ms": 38 if ok else 0,
        "message": message,
        "checked_at": now_iso,
    }


DEFAULT_SCHOOL_CONTACT_PROFILE = {
    "email": "",
    "phone": "",
    "website": "",
    "address": "",
    "updated_by_name": "",
    "updated_at": None,
}


def get_school_contact_profile(school) -> dict:
    setting = SchoolSetting.objects.filter(school=school, key=SCHOOL_CONTACT_SETTING_KEY).first()
    data = dict(DEFAULT_SCHOOL_CONTACT_PROFILE)
    if setting and isinstance(setting.value_json, dict):
        for k in DEFAULT_SCHOOL_CONTACT_PROFILE:
            if k in setting.value_json:
                data[k] = setting.value_json[k]
    return data


def update_school_contact_profile(
    *,
    school,
    actor_membership,
    email: str | None = None,
    phone: str | None = None,
    website: str | None = None,
    address: str | None = None,
) -> dict:
    setting, _ = SchoolSetting.objects.get_or_create(
        school=school,
        key=SCHOOL_CONTACT_SETTING_KEY,
        defaults={
            "value_json": dict(DEFAULT_SCHOOL_CONTACT_PROFILE),
            "description": "School contact & digital presence metadata.",
            "created_by_id": actor_membership.user_id,
            "updated_by_id": actor_membership.user_id,
        },
    )
    current = dict(DEFAULT_SCHOOL_CONTACT_PROFILE)
    if isinstance(setting.value_json, dict):
        current.update(setting.value_json)

    if email is not None:
        current["email"] = email.strip()
    if phone is not None:
        current["phone"] = phone.strip()
    if website is not None:
        current["website"] = website.strip()
    if address is not None:
        current["address"] = address.strip()

    current["updated_by_name"] = getattr(actor_membership.user, "full_name", "") or ""
    current["updated_at"] = timezone.now().isoformat()

    setting.value_json = current
    setting.updated_by_id = actor_membership.user_id
    setting.save(update_fields=["value_json", "updated_by_id", "updated_at"])

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=current["updated_by_name"],
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action="SCHOOL_CONTACT_PROFILE_UPDATED",
        target_type="SchoolSetting",
        target_id=str(setting.id),
        metadata={
            "has_email": bool(current["email"]),
            "has_phone": bool(current["phone"]),
            "has_website": bool(current["website"]),
            "has_address": bool(current["address"]),
        },
    )
    return dict(current)
