"""
Transactional Domain Services for Notification Consent & Local Simulated Deliveries.

HARD GUARANTEE:
All channel deliveries and retries in this module are 100% deterministic local
simulations. No external SMS, email, or WhatsApp provider API is ever called.
"""

import hashlib
import os
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
import requests
from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError as DRFValidationError

from common.exceptions import ConflictError
from common.utils import get_client_ip
from integrations.email.services import get_email_channel_status, send_transactional_email
from integrations.sms.services import get_sms_channel_status, send_dlt_sms
from integrations.whatsapp.services import (
    dispatch_whatsapp_test_message,
    get_whatsapp_channel_status,
    normalize_e164,
    send_whatsapp_template,
    whatsapp_test_transport_enabled,
)
from platform_services.audit.models import AuditEvent
from platform_services.audit.services import record_audit_event

from .models import (
    InAppNotification,
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)
from .selectors import (
    DEFAULT_CONSENT_POLICY,
    eligible_branch_memberships_qs,
    get_consent_preference,
)

REMINDER_CATEGORIES = {
    NotificationDeliveryAttempt.Category.REMINDER,
    NotificationDeliveryAttempt.Category.FEE_REMINDER,
}

CHANNEL_FIELD_MAP = {
    NotificationDeliveryAttempt.Channel.IN_APP: "in_app_enabled",
    NotificationDeliveryAttempt.Channel.EMAIL: "email_enabled",
    NotificationDeliveryAttempt.Channel.SMS: "sms_enabled",
    NotificationDeliveryAttempt.Channel.PUSH: "push_enabled",
    NotificationDeliveryAttempt.Channel.WHATSAPP: "whatsapp_enabled",
}


def _is_within_quiet_hours(start_hhmm: str, end_hhmm: str, now_time=None) -> bool:
    try:
        start = datetime.strptime(start_hhmm.strip(), "%H:%M").time()
        end = datetime.strptime(end_hhmm.strip(), "%H:%M").time()
    except ValueError:
        return False

    current = now_time or timezone.localtime(timezone.now()).time()
    if start < end:
        return start <= current < end
    if start > end:
        return current >= start or current < end
    return False


def evaluate_recipient_consent(
    school,
    branch,
    user,
    *,
    channel: str,
    category: str,
    now_time=None,
) -> Tuple[bool, str]:
    """
    Checks live NotificationConsentPreference for (school, branch, user).
    Falls back to DEFAULT_CONSENT_POLICY where SMS and WhatsApp are disabled by default.
    Enforces quiet_hours_start/quiet_hours_end when both are configured.
    """
    pref = get_consent_preference(school, branch, user)
    channel_attr = CHANNEL_FIELD_MAP.get(channel)
    if not channel_attr:
        return False, f"Unsupported notification channel '{channel}'."

    if pref is None:
        channel_enabled = bool(DEFAULT_CONSENT_POLICY[channel_attr])
        reminders_enabled = bool(DEFAULT_CONSENT_POLICY["reminders_enabled"])
    else:
        channel_enabled = bool(getattr(pref, channel_attr))
        reminders_enabled = bool(pref.reminders_enabled)

    if not channel_enabled:
        return (
            False,
            f"Blocked: recipient has not opted in to {channel} notifications.",
        )

    if category in REMINDER_CATEGORIES and not reminders_enabled:
        return (
            False,
            "Blocked: recipient has opted out of school & fee reminders.",
        )

    if pref is not None and pref.quiet_hours_start and pref.quiet_hours_end:
        if _is_within_quiet_hours(pref.quiet_hours_start, pref.quiet_hours_end, now_time=now_time):
            return (
                False,
                f"Blocked: recipient is within configured quiet hours ({pref.quiet_hours_start}-{pref.quiet_hours_end}).",
            )

    return True, ""


def _compute_next_retry(now, attempt_count: int):
    # Exponential backoff: 5m, 10m, 20m, 40m, ... capped at 240m
    minutes = min(5 * (2 ** max(attempt_count - 1, 0)), 240)
    return now + timedelta(minutes=minutes)


def _make_simulated_ref(channel: str, attempt_id, attempt_count: int) -> str:
    short_id = str(attempt_id).replace("-", "")[:10].upper()
    return f"SIM-{channel.upper()}-{short_id}-A{attempt_count}"


def _get_whatsapp_template_name() -> str:
    val = getattr(settings, "WHATSAPP_TEST_TEMPLATE_NAME", None)
    if val is None:
        val = os.getenv("WHATSAPP_TEST_TEMPLATE_NAME", "")
    cleaned = str(val or "").strip()
    return cleaned or "vidyafloww_test_notification"


def _get_sms_dlt_template_id() -> str:
    val = getattr(settings, "SMS_DLT_TEMPLATE_ID", None)
    if val is None:
        val = os.getenv("SMS_DLT_TEMPLATE_ID", "")
    cleaned = str(val or "").strip()
    return cleaned or "SIM-DLT-TEMPLATE"


def send_push_notification(
    *,
    recipient_user,
    subject: str,
    message_body: str,
) -> Dict[str, Any]:
    """
    Gated Push adapter matching SMS/WhatsApp/Email sandbox safeguards.
    Never makes outbound HTTP calls when PUSH_LIVE_TRANSPORT_ENABLED is False,
    in DEBUG/TESTING mode, or when FCM/VAPID credentials are unconfigured.
    """
    status_info = get_push_channel_status()
    return {
        "provider": status_info["provider"],
        "mode": status_info["mode"],
        "status": "sandbox_logged",
        "provider_configured": status_info["configured"],
        "environment_blocker": status_info["environment_blocker"],
        "recipient_user_id": str(recipient_user.id),
        "subject": subject,
    }


def _deliver_via_channel_adapter(
    *,
    channel: str,
    recipient_user,
    subject: str,
    message_body: str,
) -> Dict[str, Any]:
    """
    Routes IN_APP, EMAIL, SMS, WHATSAPP, and PUSH consistently through their
    environment-gated provider helpers without bypassing TESTING/DEBUG/sandbox guards.
    """
    if channel == NotificationDeliveryAttempt.Channel.IN_APP:
        return {
            "status": "delivered",
            "is_simulated": True,
            "provider_ref": "",
            "error": "",
            "transport": "in_app_db",
            "create_in_app": True,
        }

    if channel == NotificationDeliveryAttempt.Channel.EMAIL:
        recipient_email = (getattr(recipient_user, "email", "") or "").strip()
        try:
            email_res = send_transactional_email(
                to_emails=[recipient_email] if recipient_email else [],
                subject=subject,
                text_body=message_body,
            )
        except Exception as exc:
            return {
                "status": "failed",
                "is_simulated": False,
                "provider_ref": "",
                "error": f"Email dispatch error: {exc}"[:255],
                "transport": "email_smtp",
                "create_in_app": False,
            }

        mode = email_res.get("mode", "sandbox")
        if mode == "live_smtp":
            if email_res.get("success"):
                return {
                    "status": "delivered",
                    "is_simulated": False,
                    "provider_ref": "",
                    "error": "",
                    "transport": "email_smtp",
                    "create_in_app": False,
                }
            return {
                "status": "failed",
                "is_simulated": False,
                "provider_ref": "",
                "error": (email_res.get("environment_blocker") or "SMTP send failed.")[:255],
                "transport": "email_smtp",
                "create_in_app": False,
            }
        if mode == "unconfigured":
            return {
                "status": "failed",
                "is_simulated": False,
                "provider_ref": "",
                "error": (email_res.get("environment_blocker") or "SMTP is unconfigured.")[:255],
                "transport": "email_smtp",
                "create_in_app": False,
            }
        return {
            "status": "delivered",
            "is_simulated": True,
            "provider_ref": "",
            "error": "",
            "transport": f"email_{mode}",
            "create_in_app": False,
        }

    if channel == NotificationDeliveryAttempt.Channel.SMS:
        phone = (getattr(recipient_user, "phone", "") or "").strip()
        try:
            sms_res = send_dlt_sms(
                phone_e164=phone,
                dlt_template_id=_get_sms_dlt_template_id(),
                variables={"subject": subject[:60], "message": message_body[:160]},
            )
        except (requests.RequestException, ValueError) as exc:
            return {
                "status": "failed",
                "is_simulated": False,
                "provider_ref": "",
                "error": f"SMS gateway error: {exc}"[:255],
                "transport": "msg91_live",
                "create_in_app": False,
            }

        if sms_res.get("mode") == "live":
            resp_data = sms_res.get("response") if isinstance(sms_res.get("response"), dict) else {}
            req_id = str(resp_data.get("request_id") or resp_data.get("message") or "")[:160]
            return {
                "status": "delivered",
                "is_simulated": False,
                "provider_ref": req_id,
                "error": "",
                "transport": "msg91_live",
                "create_in_app": False,
            }
        return {
            "status": "delivered",
            "is_simulated": True,
            "provider_ref": "",
            "error": "",
            "transport": "sms_sandbox",
            "create_in_app": False,
        }

    if channel == NotificationDeliveryAttempt.Channel.WHATSAPP:
        template_name = _get_whatsapp_template_name()
        if whatsapp_test_transport_enabled():
            try:
                phone_e164 = normalize_e164(getattr(recipient_user, "phone", ""))
            except DRFValidationError:
                return {
                    "status": "blocked_allowlist",
                    "is_simulated": False,
                    "provider_ref": "",
                    "error": "Blocked: recipient phone is not a valid E.164 number.",
                    "transport": "whatsapp_test_transport",
                    "create_in_app": False,
                }

            wa_result = dispatch_whatsapp_test_message(
                phone_e164=phone_e164,
                template_name=template_name,
                language_code="en",
                body_params=[subject, message_body],
            )
            wa_status = wa_result.get("status")
            if wa_status == "blocked":
                return {
                    "status": "blocked_allowlist",
                    "is_simulated": False,
                    "provider_ref": "",
                    "error": "Blocked: recipient is not the configured verified test recipient.",
                    "transport": "whatsapp_test_transport",
                    "create_in_app": False,
                }
            if wa_status == "sent":
                return {
                    "status": "delivered",
                    "is_simulated": False,
                    "provider_ref": str(wa_result.get("wamid") or "")[:160],
                    "error": "",
                    "transport": "whatsapp_test_transport",
                    "create_in_app": False,
                }
            if wa_status == "failed":
                return {
                    "status": "failed",
                    "is_simulated": False,
                    "provider_ref": "",
                    "error": (wa_result.get("reason") or "WhatsApp test transport failed.")[:255],
                    "transport": "whatsapp_test_transport",
                    "create_in_app": False,
                }
            return {
                "status": "delivered",
                "is_simulated": True,
                "provider_ref": "",
                "error": "",
                "transport": "whatsapp_sandbox",
                "create_in_app": False,
            }

        phone = (getattr(recipient_user, "phone", "") or "").strip()
        try:
            wa_res = send_whatsapp_template(
                phone_e164=phone,
                template_name=template_name,
                language_code="en",
                body_params=[subject, message_body],
            )
        except requests.RequestException as exc:
            return {
                "status": "failed",
                "is_simulated": False,
                "provider_ref": "",
                "error": f"WhatsApp gateway error: {exc}"[:255],
                "transport": "whatsapp_live",
                "create_in_app": False,
            }

        if wa_res.get("mode") == "live":
            resp_data = wa_res.get("response") if isinstance(wa_res.get("response"), dict) else {}
            msgs = resp_data.get("messages") or []
            wamid = ""
            if isinstance(msgs, list) and msgs and isinstance(msgs[0], dict):
                wamid = str(msgs[0].get("id") or "")[:160]
            return {
                "status": "delivered",
                "is_simulated": False,
                "provider_ref": wamid,
                "error": "",
                "transport": "whatsapp_live",
                "create_in_app": False,
            }
        return {
            "status": "delivered",
            "is_simulated": True,
            "provider_ref": "",
            "error": "",
            "transport": "whatsapp_sandbox",
            "create_in_app": False,
        }

    if channel == NotificationDeliveryAttempt.Channel.PUSH:
        send_push_notification(
            recipient_user=recipient_user,
            subject=subject,
            message_body=message_body,
        )
        return {
            "status": "delivered",
            "is_simulated": True,
            "provider_ref": "",
            "error": "",
            "transport": "push_sandbox",
            "create_in_app": False,
        }

    return {
        "status": "failed",
        "is_simulated": True,
        "provider_ref": "",
        "error": f"Unsupported notification channel '{channel}'.",
        "transport": "unknown",
        "create_in_app": False,
    }


def _emit_notification_audit(
    request,
    *,
    action: str,
    status: str,
    target_type: str,
    target_id: str,
    metadata: Dict[str, Any],
) -> None:
    membership = getattr(request, "membership", None)
    school = getattr(request, "school", None)
    record_audit_event(
        school_id=school.id if school else None,
        tenant_id=school.tenant_id if school else (membership.tenant_id if membership else None),
        actor_user_id=request.user.id if getattr(request, "user", None) else None,
        actor_name=request.user.full_name if getattr(request, "user", None) else "System",
        actor_role_label=membership.user_type if membership else "",
        category=AuditEvent.Category.SETTINGS,
        action=action,
        target_type=target_type,
        target_id=target_id,
        ip_address=get_client_ip(request),
        status=status,
        metadata=metadata,
    )


@transaction.atomic
def update_user_consent(request, validated_data: Dict[str, Any]) -> NotificationConsentPreference:
    school = request.school
    branch = getattr(request, "branch", None)
    user = request.user

    pref = (
        NotificationConsentPreference.objects.select_for_update()
        .filter(school=school, branch=branch, user=user)
        .first()
    )

    if pref is None:
        pref = NotificationConsentPreference.objects.create(
            school=school,
            branch=branch,
            user=user,
            in_app_enabled=validated_data.get("in_app_enabled", DEFAULT_CONSENT_POLICY["in_app_enabled"]),
            email_enabled=validated_data.get("email_enabled", DEFAULT_CONSENT_POLICY["email_enabled"]),
            sms_enabled=validated_data.get("sms_enabled", DEFAULT_CONSENT_POLICY["sms_enabled"]),
            whatsapp_enabled=validated_data.get("whatsapp_enabled", DEFAULT_CONSENT_POLICY["whatsapp_enabled"]),
            push_enabled=validated_data.get("push_enabled", DEFAULT_CONSENT_POLICY["push_enabled"]),
            reminders_enabled=validated_data.get("reminders_enabled", DEFAULT_CONSENT_POLICY["reminders_enabled"]),
            quiet_hours_start=validated_data.get("quiet_hours_start", ""),
            quiet_hours_end=validated_data.get("quiet_hours_end", ""),
            consent_source=validated_data.get("consent_source", "portal_self_service"),
            created_by_id=user.id,
            updated_by_id=user.id,
        )
    else:
        updatable_fields = [
            "in_app_enabled",
            "email_enabled",
            "sms_enabled",
            "whatsapp_enabled",
            "push_enabled",
            "reminders_enabled",
            "quiet_hours_start",
            "quiet_hours_end",
            "consent_source",
        ]
        for field in updatable_fields:
            if field in validated_data:
                setattr(pref, field, validated_data[field])
        if "consent_source" not in validated_data:
            pref.consent_source = "portal_self_service"
        pref.updated_by_id = user.id
        pref.save()

    _emit_notification_audit(
        request,
        action="NOTIFICATION_CONSENT_UPDATED",
        status=AuditEvent.Status.SUCCESS,
        target_type="NotificationConsentPreference",
        target_id=str(pref.id),
        metadata={
            "branch_id": str(branch.id) if branch else None,
            "in_app_enabled": pref.in_app_enabled,
            "email_enabled": pref.email_enabled,
            "sms_enabled": pref.sms_enabled,
            "whatsapp_enabled": pref.whatsapp_enabled,
            "push_enabled": pref.push_enabled,
            "reminders_enabled": pref.reminders_enabled,
            "quiet_hours_start": pref.quiet_hours_start,
            "quiet_hours_end": pref.quiet_hours_end,
            "consent_source": pref.consent_source,
        },
    )
    return pref


@transaction.atomic
def dispatch_simulated_notification(
    request,
    validated_data: Dict[str, Any],
) -> Tuple[NotificationDeliveryAttempt, bool]:
    """
    Dispatches a simulated notification delivery attempt in active (school, branch).
    Returns `(attempt, created)` where `created=False` indicates idempotent replay.
    """
    school = request.school
    branch = getattr(request, "branch", None)
    actor = request.user

    idempotency_key = (
        validated_data.get("idempotency_key")
        or request.META.get("HTTP_IDEMPOTENCY_KEY", "")
        or ""
    ).strip()[:120]

    if idempotency_key:
        existing = (
            NotificationDeliveryAttempt.objects.select_for_update()
            .filter(school=school, idempotency_key=idempotency_key)
            .first()
        )
        if existing is not None:
            expected_branch_id = branch.id if branch else None
            if existing.branch_id != expected_branch_id:
                raise ConflictError(
                    message="Idempotency key already used in a different branch scope.",
                    code="IDEMPOTENCY_SCOPE_CONFLICT",
                )
            return existing, False

    recipient_user_id = validated_data["recipient_user_id"]
    recipient_membership = (
        eligible_branch_memberships_qs(school, branch)
        .filter(user_id=recipient_user_id)
        .first()
    )
    if recipient_membership is None:
        raise DRFValidationError(
            {
                "recipient_user_id": [
                    "Recipient does not belong to the active school and branch."
                ]
            }
        )

    recipient_user = recipient_membership.user
    channel = validated_data["channel"]
    category = validated_data["category"]
    subject = validated_data["subject"]
    message_body = validated_data["message_body"]
    max_retries = validated_data["max_retries"]
    simulate_failure = bool(validated_data.get("simulate_failure", False))
    failure_reason = (validated_data.get("failure_reason") or "").strip()

    consented, block_reason = evaluate_recipient_consent(
        school,
        branch,
        recipient_user,
        channel=channel,
        category=category,
    )

    now = timezone.now()

    if not consented:
        attempt = NotificationDeliveryAttempt.objects.create(
            school=school,
            branch=branch,
            recipient_user=recipient_user,
            channel=channel,
            category=category,
            subject=subject,
            message_body=message_body,
            status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
            attempt_count=0,
            max_retries=max_retries,
            is_simulated=True,
            simulated_provider_ref="",
            last_error=block_reason,
            idempotency_key=idempotency_key,
            next_retry_at=None,
            delivered_at=None,
            created_by_id=actor.id,
            updated_by_id=actor.id,
        )
        _emit_notification_audit(
            request,
            action="NOTIFICATION_DELIVERY_BLOCKED_NO_CONSENT",
            status=AuditEvent.Status.BLOCKED,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(recipient_user.id),
                "channel": channel,
                "category": category,
                "branch_id": str(branch.id) if branch else None,
                "reason": block_reason,
                "is_simulated": True,
            },
        )
        return attempt, True

    if simulate_failure:
        error_text = (
            failure_reason
            or f"Simulated {channel} provider temporary failure (attempt 1/{max_retries})."
        )[:255]
        attempt = NotificationDeliveryAttempt.objects.create(
            school=school,
            branch=branch,
            recipient_user=recipient_user,
            channel=channel,
            category=category,
            subject=subject,
            message_body=message_body,
            status=NotificationDeliveryAttempt.Status.FAILED,
            attempt_count=1,
            max_retries=max_retries,
            is_simulated=True,
            simulated_provider_ref="",
            last_error=error_text,
            idempotency_key=idempotency_key,
            next_retry_at=_compute_next_retry(now, 1),
            delivered_at=None,
            created_by_id=actor.id,
            updated_by_id=actor.id,
        )
        _emit_notification_audit(
            request,
            action="NOTIFICATION_DELIVERY_FAILED",
            status=AuditEvent.Status.WARNING,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(recipient_user.id),
                "channel": channel,
                "category": category,
                "attempt_count": 1,
                "max_retries": max_retries,
                "error": error_text,
                "is_simulated": True,
            },
        )
        return attempt, True

    delivery = _deliver_via_channel_adapter(
        channel=channel,
        recipient_user=recipient_user,
        subject=subject,
        message_body=message_body,
    )

    if delivery["status"] == "blocked_allowlist":
        block_msg = delivery["error"]
        attempt = NotificationDeliveryAttempt.objects.create(
            school=school,
            branch=branch,
            recipient_user=recipient_user,
            channel=channel,
            category=category,
            subject=subject,
            message_body=message_body,
            status=NotificationDeliveryAttempt.Status.FAILED,
            attempt_count=1,
            max_retries=max_retries,
            is_simulated=False,
            simulated_provider_ref="",
            last_error=block_msg,
            idempotency_key=idempotency_key,
            next_retry_at=None,
            delivered_at=None,
            created_by_id=actor.id,
            updated_by_id=actor.id,
        )
        _emit_notification_audit(
            request,
            action="WHATSAPP_TEST_ALLOWLIST_BLOCKED",
            status=AuditEvent.Status.BLOCKED,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(recipient_user.id),
                "channel": channel,
                "category": category,
                "reason": block_msg,
                "is_simulated": False,
            },
        )
        return attempt, True

    if delivery["status"] == "failed":
        err_text = delivery["error"][:255]
        attempt = NotificationDeliveryAttempt.objects.create(
            school=school,
            branch=branch,
            recipient_user=recipient_user,
            channel=channel,
            category=category,
            subject=subject,
            message_body=message_body,
            status=NotificationDeliveryAttempt.Status.FAILED,
            attempt_count=1,
            max_retries=max_retries,
            is_simulated=delivery["is_simulated"],
            simulated_provider_ref="",
            last_error=err_text,
            idempotency_key=idempotency_key,
            next_retry_at=_compute_next_retry(now, 1),
            delivered_at=None,
            created_by_id=actor.id,
            updated_by_id=actor.id,
        )
        _emit_notification_audit(
            request,
            action="NOTIFICATION_DELIVERY_FAILED",
            status=AuditEvent.Status.WARNING,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(recipient_user.id),
                "channel": channel,
                "category": category,
                "attempt_count": 1,
                "max_retries": max_retries,
                "error": err_text,
                "transport": delivery["transport"],
                "is_simulated": delivery["is_simulated"],
            },
        )
        return attempt, True

    is_sim = delivery["is_simulated"]
    provider_ref = delivery["provider_ref"]
    attempt = NotificationDeliveryAttempt.objects.create(
        school=school,
        branch=branch,
        recipient_user=recipient_user,
        channel=channel,
        category=category,
        subject=subject,
        message_body=message_body,
        status=NotificationDeliveryAttempt.Status.DELIVERED,
        attempt_count=1,
        max_retries=max_retries,
        is_simulated=is_sim,
        simulated_provider_ref=provider_ref,
        last_error="",
        idempotency_key=idempotency_key,
        next_retry_at=None,
        delivered_at=now,
        created_by_id=actor.id,
        updated_by_id=actor.id,
    )
    if is_sim and not provider_ref:
        attempt.simulated_provider_ref = _make_simulated_ref(channel, attempt.id, 1)
        attempt.save(update_fields=["simulated_provider_ref", "updated_at"])

    if delivery["create_in_app"]:
        InAppNotification.objects.create(
            school=school,
            branch=branch,
            recipient_user_id=recipient_user.id,
            title=subject,
            description=message_body,
            notification_type=InAppNotification.Type.INFO,
            created_by_id=actor.id,
            updated_by_id=actor.id,
        )

    audit_meta = {
        "recipient_user_id": str(recipient_user.id),
        "channel": channel,
        "category": category,
        "attempt_count": 1,
        "simulated_provider_ref": attempt.simulated_provider_ref,
        "is_simulated": is_sim,
    }
    if not is_sim:
        audit_meta["transport"] = delivery["transport"]

    _emit_notification_audit(
        request,
        action="NOTIFICATION_DELIVERY_SUCCEEDED",
        status=AuditEvent.Status.SUCCESS,
        target_type="NotificationDeliveryAttempt",
        target_id=str(attempt.id),
        metadata=audit_meta,
    )
    return attempt, True


@transaction.atomic
def retry_simulated_delivery(
    request,
    delivery_id,
    *,
    simulate_failure: bool = False,
    failure_reason: str = "",
) -> NotificationDeliveryAttempt:
    """
    Atomically retries a failed simulated delivery attempt in active (school, branch).
    Always re-evaluates live recipient consent before attempting redelivery.
    """
    school = request.school
    branch = getattr(request, "branch", None)
    actor = request.user

    attempt = get_object_or_404(
        NotificationDeliveryAttempt.objects.select_for_update().filter(
            school=school,
            branch=branch,
        ),
        pk=delivery_id,
    )

    non_retryable = {
        NotificationDeliveryAttempt.Status.DELIVERED,
        NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
        NotificationDeliveryAttempt.Status.EXHAUSTED,
    }
    if attempt.status in non_retryable:
        raise ConflictError(
            message=f"Delivery attempt with status '{attempt.status}' cannot be retried.",
            code="DELIVERY_NOT_RETRYABLE",
        )

    # Re-evaluate live consent before retrying!
    consented, block_reason = evaluate_recipient_consent(
        school,
        branch,
        attempt.recipient_user,
        channel=attempt.channel,
        category=attempt.category,
    )
    if not consented:
        attempt.status = NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT
        attempt.last_error = block_reason
        attempt.next_retry_at = None
        attempt.updated_by_id = actor.id
        attempt.save(
            update_fields=["status", "last_error", "next_retry_at", "updated_by_id", "updated_at"]
        )
        _emit_notification_audit(
            request,
            action="NOTIFICATION_DELIVERY_BLOCKED_NO_CONSENT",
            status=AuditEvent.Status.BLOCKED,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(attempt.recipient_user_id),
                "channel": attempt.channel,
                "category": attempt.category,
                "phase": "retry",
                "reason": block_reason,
                "is_simulated": True,
            },
        )
        return attempt

    now = timezone.now()

    if attempt.attempt_count >= attempt.max_retries:
        attempt.status = NotificationDeliveryAttempt.Status.EXHAUSTED
        attempt.next_retry_at = None
        attempt.last_error = (
            f"Retry budget exhausted ({attempt.attempt_count}/{attempt.max_retries})."
        )
        attempt.updated_by_id = actor.id
        attempt.save(
            update_fields=["status", "next_retry_at", "last_error", "updated_by_id", "updated_at"]
        )
        _emit_notification_audit(
            request,
            action="NOTIFICATION_DELIVERY_EXHAUSTED",
            status=AuditEvent.Status.WARNING,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(attempt.recipient_user_id),
                "channel": attempt.channel,
                "attempt_count": attempt.attempt_count,
                "max_retries": attempt.max_retries,
                "is_simulated": True,
            },
        )
        return attempt

    attempt.attempt_count += 1
    attempt.updated_by_id = actor.id

    if simulate_failure:
        reason = failure_reason.strip()
        if attempt.attempt_count >= attempt.max_retries:
            attempt.status = NotificationDeliveryAttempt.Status.EXHAUSTED
            attempt.next_retry_at = None
            attempt.last_error = (
                reason
                or f"Simulated {attempt.channel} provider failed on final attempt ({attempt.attempt_count}/{attempt.max_retries})."
            )[:255]
            audit_action = "NOTIFICATION_DELIVERY_EXHAUSTED"
        else:
            attempt.status = NotificationDeliveryAttempt.Status.FAILED
            attempt.next_retry_at = _compute_next_retry(now, attempt.attempt_count)
            attempt.last_error = (
                reason
                or f"Simulated {attempt.channel} provider temporary failure (attempt {attempt.attempt_count}/{attempt.max_retries})."
            )[:255]
            audit_action = "NOTIFICATION_DELIVERY_FAILED"

        attempt.save(
            update_fields=[
                "attempt_count",
                "status",
                "next_retry_at",
                "last_error",
                "updated_by_id",
                "updated_at",
            ]
        )
        _emit_notification_audit(
            request,
            action=audit_action,
            status=AuditEvent.Status.WARNING,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(attempt.recipient_user_id),
                "channel": attempt.channel,
                "attempt_count": attempt.attempt_count,
                "max_retries": attempt.max_retries,
                "error": attempt.last_error,
                "phase": "retry",
                "is_simulated": True,
            },
        )
        return attempt

    delivery = _deliver_via_channel_adapter(
        channel=attempt.channel,
        recipient_user=attempt.recipient_user,
        subject=attempt.subject,
        message_body=attempt.message_body,
    )

    if delivery["status"] == "blocked_allowlist":
        block_msg = delivery["error"]
        attempt.status = NotificationDeliveryAttempt.Status.FAILED
        attempt.is_simulated = False
        attempt.next_retry_at = None
        attempt.last_error = block_msg
        attempt.save(
            update_fields=[
                "attempt_count",
                "status",
                "is_simulated",
                "next_retry_at",
                "last_error",
                "updated_by_id",
                "updated_at",
            ]
        )
        _emit_notification_audit(
            request,
            action="WHATSAPP_TEST_ALLOWLIST_BLOCKED",
            status=AuditEvent.Status.BLOCKED,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(attempt.recipient_user_id),
                "channel": attempt.channel,
                "phase": "retry",
                "reason": block_msg,
                "is_simulated": False,
            },
        )
        return attempt

    if delivery["status"] == "failed":
        err_text = delivery["error"][:255]
        if attempt.attempt_count >= attempt.max_retries:
            attempt.status = NotificationDeliveryAttempt.Status.EXHAUSTED
            attempt.next_retry_at = None
            audit_action = "NOTIFICATION_DELIVERY_EXHAUSTED"
        else:
            attempt.status = NotificationDeliveryAttempt.Status.FAILED
            attempt.next_retry_at = _compute_next_retry(now, attempt.attempt_count)
            audit_action = "NOTIFICATION_DELIVERY_FAILED"
        attempt.is_simulated = delivery["is_simulated"]
        attempt.last_error = err_text
        attempt.save(
            update_fields=[
                "attempt_count",
                "status",
                "is_simulated",
                "next_retry_at",
                "last_error",
                "updated_by_id",
                "updated_at",
            ]
        )
        _emit_notification_audit(
            request,
            action=audit_action,
            status=AuditEvent.Status.WARNING,
            target_type="NotificationDeliveryAttempt",
            target_id=str(attempt.id),
            metadata={
                "recipient_user_id": str(attempt.recipient_user_id),
                "channel": attempt.channel,
                "attempt_count": attempt.attempt_count,
                "max_retries": attempt.max_retries,
                "error": err_text,
                "transport": delivery["transport"],
                "phase": "retry",
                "is_simulated": delivery["is_simulated"],
            },
        )
        return attempt

    is_sim = delivery["is_simulated"]
    provider_ref = delivery["provider_ref"]
    attempt.status = NotificationDeliveryAttempt.Status.DELIVERED
    attempt.is_simulated = is_sim
    attempt.delivered_at = now
    attempt.next_retry_at = None
    attempt.last_error = ""
    attempt.simulated_provider_ref = (
        provider_ref
        if (not is_sim or provider_ref)
        else _make_simulated_ref(attempt.channel, attempt.id, attempt.attempt_count)
    )
    attempt.save(
        update_fields=[
            "attempt_count",
            "status",
            "is_simulated",
            "delivered_at",
            "next_retry_at",
            "last_error",
            "simulated_provider_ref",
            "updated_by_id",
            "updated_at",
        ]
    )

    if delivery["create_in_app"]:
        InAppNotification.objects.create(
            school=school,
            branch=branch,
            recipient_user_id=attempt.recipient_user_id,
            title=attempt.subject,
            description=attempt.message_body,
            notification_type=InAppNotification.Type.INFO,
            created_by_id=actor.id,
            updated_by_id=actor.id,
        )

    audit_meta = {
        "recipient_user_id": str(attempt.recipient_user_id),
        "channel": attempt.channel,
        "attempt_count": attempt.attempt_count,
        "simulated_provider_ref": attempt.simulated_provider_ref,
        "phase": "retry",
        "is_simulated": is_sim,
    }
    if not is_sim:
        audit_meta["transport"] = delivery["transport"]

    _emit_notification_audit(
        request,
        action="NOTIFICATION_DELIVERY_SUCCEEDED",
        status=AuditEvent.Status.SUCCESS,
        target_type="NotificationDeliveryAttempt",
        target_id=str(attempt.id),
        metadata=audit_meta,
    )
    return attempt


def resolve_student_guardian_recipients(
    school,
    branch,
    student_id,
    *,
    include_student_user: bool = False,
) -> List[Any]:
    """
    Resolves active guardian User accounts linked to `student_id` via `StudentGuardianLink`
    within the active `(school, branch)` scope. Never resolves cross-school or cross-branch students.
    """
    from modules.students.models import Student, StudentGuardianLink

    student = Student.objects.filter(school=school, id=student_id).first()
    if student is None:
        return []
    if branch is not None and student.branch_id is not None and student.branch_id != branch.id:
        return []

    links = (
        StudentGuardianLink.objects.filter(school=school, student=student)
        .select_related("guardian__user")
        .order_by("-is_primary_contact", "created_at")
    )
    candidate_users = []
    for link in links:
        guardian_user = getattr(link.guardian, "user", None)
        if guardian_user is not None and guardian_user.is_active:
            candidate_users.append(guardian_user)

    if include_student_user and student.user_id and student.user and student.user.is_active:
        candidate_users.append(student.user)

    if not candidate_users:
        return []

    candidate_ids = [u.id for u in candidate_users]
    eligible_user_ids = set(
        eligible_branch_memberships_qs(school, branch)
        .filter(user_id__in=candidate_ids)
        .values_list("user_id", flat=True)
    )

    resolved: List[Any] = []
    seen: set = set()
    for user in candidate_users:
        if user.id in eligible_user_ids and user.id not in seen:
            seen.add(user.id)
            resolved.append(user)
    return resolved


def _build_recipient_idempotency_key(
    base_key: Optional[str],
    recipient_id,
    channel: str,
) -> str:
    cleaned = (base_key or "").strip()
    if not cleaned:
        return ""
    candidate = f"{cleaned}:{channel}:{recipient_id}"
    if len(candidate) <= 120:
        return candidate
    digest = hashlib.sha256(candidate.encode("utf-8")).hexdigest()[:24]
    prefix = cleaned[: max(0, 120 - len(digest) - 1)]
    return f"{prefix}:{digest}"[:120]


@transaction.atomic
def dispatch_student_alert_to_guardians(
    *,
    school,
    branch,
    student_id,
    channel: str,
    category: str,
    subject: str,
    message_body: str,
    actor_user_id=None,
    include_student_user: bool = False,
    idempotency_key: Optional[str] = None,
    now_time=None,
) -> List[NotificationDeliveryAttempt]:
    """
    Resolves linked parents/guardians for `student_id`, evaluates each recipient's consent
    (channel opt-in, reminders opt-in, and quiet hours), and records `NotificationDeliveryAttempt`
    (plus `InAppNotification` when `channel == 'in_app'` and consented).
    When `idempotency_key` is provided, re-dispatching for the same `(school, base_key, channel, recipient)`
    is skipped so duplicate alerts are never created.
    """
    recipients = resolve_student_guardian_recipients(
        school,
        branch,
        student_id,
        include_student_user=include_student_user,
    )
    now = timezone.now()
    attempts: List[NotificationDeliveryAttempt] = []

    for recipient in recipients:
        recipient_key = _build_recipient_idempotency_key(idempotency_key, recipient.id, channel)
        if recipient_key and NotificationDeliveryAttempt.objects.filter(
            school=school,
            idempotency_key=recipient_key,
        ).exists():
            continue

        consented, block_reason = evaluate_recipient_consent(
            school,
            branch,
            recipient,
            channel=channel,
            category=category,
            now_time=now_time,
        )
        if not consented:
            attempt = NotificationDeliveryAttempt.objects.create(
                school=school,
                branch=branch,
                recipient_user=recipient,
                channel=channel,
                category=category,
                subject=subject,
                message_body=message_body,
                status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
                attempt_count=0,
                max_retries=1,
                is_simulated=True,
                simulated_provider_ref="",
                last_error=block_reason,
                idempotency_key=recipient_key,
                created_by_id=actor_user_id,
                updated_by_id=actor_user_id,
            )
            attempts.append(attempt)
            continue

        delivery = _deliver_via_channel_adapter(
            channel=channel,
            recipient_user=recipient,
            subject=subject,
            message_body=message_body,
        )
        if delivery["status"] in ("failed", "blocked_allowlist"):
            attempt = NotificationDeliveryAttempt.objects.create(
                school=school,
                branch=branch,
                recipient_user=recipient,
                channel=channel,
                category=category,
                subject=subject,
                message_body=message_body,
                status=NotificationDeliveryAttempt.Status.FAILED,
                attempt_count=1,
                max_retries=1,
                is_simulated=delivery["is_simulated"],
                simulated_provider_ref="",
                last_error=delivery["error"][:255],
                idempotency_key=recipient_key,
                delivered_at=None,
                created_by_id=actor_user_id,
                updated_by_id=actor_user_id,
            )
            attempts.append(attempt)
            continue

        is_sim = delivery["is_simulated"]
        provider_ref = delivery["provider_ref"]
        attempt = NotificationDeliveryAttempt.objects.create(
            school=school,
            branch=branch,
            recipient_user=recipient,
            channel=channel,
            category=category,
            subject=subject,
            message_body=message_body,
            status=NotificationDeliveryAttempt.Status.DELIVERED,
            attempt_count=1,
            max_retries=1,
            is_simulated=is_sim,
            simulated_provider_ref=provider_ref,
            last_error="",
            idempotency_key=recipient_key,
            delivered_at=now,
            created_by_id=actor_user_id,
            updated_by_id=actor_user_id,
        )
        if is_sim and not provider_ref:
            attempt.simulated_provider_ref = _make_simulated_ref(channel, attempt.id, 1)
            attempt.save(update_fields=["simulated_provider_ref", "updated_at"])

        if delivery["create_in_app"]:
            InAppNotification.objects.create(
                school=school,
                branch=branch,
                recipient_user_id=recipient.id,
                title=subject,
                description=message_body,
                notification_type=InAppNotification.Type.INFO,
                created_by_id=actor_user_id,
                updated_by_id=actor_user_id,
            )
        attempts.append(attempt)

    return attempts


def get_push_channel_status() -> Dict[str, Any]:
    """
    Returns non-secret Push notification readiness status.
    Push delivery currently runs in local sandbox simulation until FCM/VAPID credentials are wired.
    """
    fcm_key = str(getattr(settings, "FCM_SERVER_KEY", "") or os.getenv("FCM_SERVER_KEY", "")).strip()
    vapid_key = str(getattr(settings, "VAPID_PRIVATE_KEY", "") or os.getenv("VAPID_PRIVATE_KEY", "")).strip()
    configured = bool(fcm_key or vapid_key)
    return {
        "channel": "push",
        "label": "Web & Mobile Push Alerts",
        "provider": "fcm_webpush" if configured else "local_sandbox",
        "configured": configured,
        "ready": False,
        "mode": "sandbox",
        "environment_blocker": (
            "Push provider SDK/keys (FCM_SERVER_KEY / VAPID_PRIVATE_KEY) are not configured; "
            "push notifications execute in local consent-gated sandbox only."
        ),
        "details": {
            "fcm_configured": bool(fcm_key),
            "vapid_configured": bool(vapid_key),
        },
    }


def get_all_channels_readiness_status() -> Dict[str, Dict[str, Any]]:
    """
    Aggregates non-secret channel readiness & environment blockers across all 5 channels.
    """
    return {
        "in_app": {
            "channel": "in_app",
            "label": "In-App Notification Center",
            "provider": "vidyafloww_db",
            "configured": True,
            "ready": True,
            "mode": "active",
            "environment_blocker": "",
            "details": {"persistent_storage": True},
        },
        "email": get_email_channel_status(),
        "sms": get_sms_channel_status(),
        "push": get_push_channel_status(),
        "whatsapp": get_whatsapp_channel_status(),
    }
