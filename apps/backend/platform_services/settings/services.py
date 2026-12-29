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
