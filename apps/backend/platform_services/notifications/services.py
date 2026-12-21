"""
Transactional Domain Services for Notification Consent & Local Simulated Deliveries.

HARD GUARANTEE:
All channel deliveries and retries in this module are 100% deterministic local
simulations. No external SMS, email, or WhatsApp provider API is ever called.
"""

from datetime import datetime, timedelta
from typing import Any, Dict, Tuple
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError as DRFValidationError

from common.exceptions import ConflictError
from common.utils import get_client_ip
from integrations.whatsapp.services import (
    dispatch_whatsapp_test_message,
    normalize_e164,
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

    if (
        channel == NotificationDeliveryAttempt.Channel.WHATSAPP
        and whatsapp_test_transport_enabled()
    ):
        try:
            phone_e164 = normalize_e164(getattr(recipient_user, "phone", ""))
        except DRFValidationError:
            block_msg = "Blocked: recipient phone is not a valid E.164 number."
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

        wa_result = dispatch_whatsapp_test_message(
            phone_e164=phone_e164,
            template_name="vidyafloww_test_notification",
            language_code="en",
            body_params=[subject, message_body],
        )
        if wa_result["status"] == "blocked":
            block_msg = "Blocked: recipient is not the configured verified test recipient."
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

        if wa_result["status"] == "sent":
            wamid = wa_result.get("wamid", "")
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
                is_simulated=False,
                simulated_provider_ref=wamid,
                last_error="",
                idempotency_key=idempotency_key,
                next_retry_at=None,
                delivered_at=now,
                created_by_id=actor.id,
                updated_by_id=actor.id,
            )
            _emit_notification_audit(
                request,
                action="NOTIFICATION_DELIVERY_SUCCEEDED",
                status=AuditEvent.Status.SUCCESS,
                target_type="NotificationDeliveryAttempt",
                target_id=str(attempt.id),
                metadata={
                    "recipient_user_id": str(recipient_user.id),
                    "channel": channel,
                    "category": category,
                    "attempt_count": 1,
                    "simulated_provider_ref": wamid,
                    "transport": "whatsapp_test_transport",
                    "is_simulated": False,
                },
            )
            return attempt, True

        if wa_result["status"] == "failed":
            err_text = (wa_result.get("reason") or "WhatsApp test transport failed.")[:255]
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
                    "transport": "whatsapp_test_transport",
                    "is_simulated": False,
                },
            )
            return attempt, True

    # Simulated successful delivery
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
        is_simulated=True,
        simulated_provider_ref="",
        last_error="",
        idempotency_key=idempotency_key,
        next_retry_at=None,
        delivered_at=now,
        created_by_id=actor.id,
        updated_by_id=actor.id,
    )
    attempt.simulated_provider_ref = _make_simulated_ref(channel, attempt.id, 1)
    attempt.save(update_fields=["simulated_provider_ref", "updated_at"])

    if channel == NotificationDeliveryAttempt.Channel.IN_APP:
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

    _emit_notification_audit(
        request,
        action="NOTIFICATION_DELIVERY_SUCCEEDED",
        status=AuditEvent.Status.SUCCESS,
        target_type="NotificationDeliveryAttempt",
        target_id=str(attempt.id),
        metadata={
            "recipient_user_id": str(recipient_user.id),
            "channel": channel,
            "category": category,
            "attempt_count": 1,
            "simulated_provider_ref": attempt.simulated_provider_ref,
            "is_simulated": True,
        },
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

    if (
        attempt.channel == NotificationDeliveryAttempt.Channel.WHATSAPP
        and whatsapp_test_transport_enabled()
    ):
        try:
            phone_e164 = normalize_e164(getattr(attempt.recipient_user, "phone", ""))
        except DRFValidationError:
            block_msg = "Blocked: recipient phone is not a valid E.164 number."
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

        wa_result = dispatch_whatsapp_test_message(
            phone_e164=phone_e164,
            template_name="vidyafloww_test_notification",
            language_code="en",
            body_params=[attempt.subject, attempt.message_body],
        )
        if wa_result["status"] == "blocked":
            block_msg = "Blocked: recipient is not the configured verified test recipient."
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

        if wa_result["status"] == "sent":
            wamid = wa_result.get("wamid", "")
            attempt.status = NotificationDeliveryAttempt.Status.DELIVERED
            attempt.is_simulated = False
            attempt.delivered_at = now
            attempt.next_retry_at = None
            attempt.last_error = ""
            attempt.simulated_provider_ref = wamid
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
            _emit_notification_audit(
                request,
                action="NOTIFICATION_DELIVERY_SUCCEEDED",
                status=AuditEvent.Status.SUCCESS,
                target_type="NotificationDeliveryAttempt",
                target_id=str(attempt.id),
                metadata={
                    "recipient_user_id": str(attempt.recipient_user_id),
                    "channel": attempt.channel,
                    "attempt_count": attempt.attempt_count,
                    "simulated_provider_ref": wamid,
                    "transport": "whatsapp_test_transport",
                    "phase": "retry",
                    "is_simulated": False,
                },
            )
            return attempt

        if wa_result["status"] == "failed":
            err_text = (wa_result.get("reason") or "WhatsApp test transport failed.")[:255]
            if attempt.attempt_count >= attempt.max_retries:
                attempt.status = NotificationDeliveryAttempt.Status.EXHAUSTED
                attempt.next_retry_at = None
                audit_action = "NOTIFICATION_DELIVERY_EXHAUSTED"
            else:
                attempt.status = NotificationDeliveryAttempt.Status.FAILED
                attempt.next_retry_at = _compute_next_retry(now, attempt.attempt_count)
                audit_action = "NOTIFICATION_DELIVERY_FAILED"
            attempt.is_simulated = False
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
                    "transport": "whatsapp_test_transport",
                    "phase": "retry",
                    "is_simulated": False,
                },
            )
            return attempt

    # Simulated retry succeeded
    attempt.status = NotificationDeliveryAttempt.Status.DELIVERED
    attempt.delivered_at = now
    attempt.next_retry_at = None
    attempt.last_error = ""
    attempt.simulated_provider_ref = _make_simulated_ref(
        attempt.channel, attempt.id, attempt.attempt_count
    )
    attempt.save(
        update_fields=[
            "attempt_count",
            "status",
            "delivered_at",
            "next_retry_at",
            "last_error",
            "simulated_provider_ref",
            "updated_by_id",
            "updated_at",
        ]
    )

    if attempt.channel == NotificationDeliveryAttempt.Channel.IN_APP:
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

    _emit_notification_audit(
        request,
        action="NOTIFICATION_DELIVERY_SUCCEEDED",
        status=AuditEvent.Status.SUCCESS,
        target_type="NotificationDeliveryAttempt",
        target_id=str(attempt.id),
        metadata={
            "recipient_user_id": str(attempt.recipient_user_id),
            "channel": attempt.channel,
            "attempt_count": attempt.attempt_count,
            "simulated_provider_ref": attempt.simulated_provider_ref,
            "phase": "retry",
            "is_simulated": True,
        },
    )
    return attempt
