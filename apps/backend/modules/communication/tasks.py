"""
Celery background tasks for institutional communication delivery (In-App Notifications, Email, SMS, WhatsApp).
"""

from __future__ import annotations

import logging
from celery import shared_task
from django.db.models import Q
from django.utils import timezone

logger = logging.getLogger("vidyafloww.communication.tasks")


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def dispatch_circular_notifications_task(self, circular_id: str) -> dict:
    from core.users.models import Membership
    from integrations.email.services import send_transactional_email
    from modules.communication.models import CircularBroadcast
    from platform_services.notifications.models import (
        InAppNotification,
        NotificationDeliveryAttempt,
    )
    from platform_services.notifications.services import evaluate_recipient_consent

    circular = (
        CircularBroadcast.objects.select_related("school", "branch")
        .filter(id=circular_id)
        .first()
    )
    if not circular:
        return {"success": False, "error": "Circular not found", "circular_id": circular_id}

    memberships_qs = Membership.objects.select_related("user", "default_branch").filter(
        school_id=circular.school_id,
        is_active=True,
    )
    if circular.branch_id:
        memberships_qs = memberships_qs.filter(
            Q(default_branch_id=circular.branch_id) | Q(default_branch__isnull=True)
        )

    seen_user_ids = set()
    unique_memberships = []
    for m in memberships_qs.order_by("id"):
        if m.user_id not in seen_user_ids and m.user.is_active:
            seen_user_ids.add(m.user_id)
            unique_memberships.append(m)

    channel_lower = (circular.channel or "").lower()
    send_in_app = any(tok in channel_lower for tok in ("app", "in_app", "in-app")) or not channel_lower
    send_email = "email" in channel_lower

    subject_line = f"Circular {circular.circular_number}: {circular.title}"
    short_desc = circular.message_body[:240]
    now = timezone.now()

    notifications_to_create: list[InAppNotification] = []
    delivery_attempts_to_create: list[NotificationDeliveryAttempt] = []
    consented_email_recipients: list = []
    blocked_count = 0

    for m in unique_memberships:
        consent_branch = circular.branch if circular.branch_id else m.default_branch

        if send_in_app:
            in_app_ok, in_app_reason = evaluate_recipient_consent(
                circular.school,
                consent_branch,
                m.user,
                channel=NotificationDeliveryAttempt.Channel.IN_APP,
                category=NotificationDeliveryAttempt.Category.CIRCULAR,
            )
            if in_app_ok:
                notifications_to_create.append(
                    InAppNotification(
                        school_id=circular.school_id,
                        branch_id=circular.branch_id,
                        recipient_user_id=m.user_id,
                        title=subject_line,
                        description=short_desc,
                        notification_type=InAppNotification.Type.INFO,
                        action_url="/communication",
                    )
                )
                delivery_attempts_to_create.append(
                    NotificationDeliveryAttempt(
                        school_id=circular.school_id,
                        branch_id=circular.branch_id,
                        recipient_user=m.user,
                        channel=NotificationDeliveryAttempt.Channel.IN_APP,
                        category=NotificationDeliveryAttempt.Category.CIRCULAR,
                        subject=subject_line[:200],
                        message_body=circular.message_body[:2000],
                        status=NotificationDeliveryAttempt.Status.DELIVERED,
                        attempt_count=1,
                        max_retries=1,
                        is_simulated=True,
                        simulated_provider_ref=f"CIRC-INAPP-{str(circular.id)[:8].upper()}",
                        delivered_at=now,
                    )
                )
            else:
                blocked_count += 1
                delivery_attempts_to_create.append(
                    NotificationDeliveryAttempt(
                        school_id=circular.school_id,
                        branch_id=circular.branch_id,
                        recipient_user=m.user,
                        channel=NotificationDeliveryAttempt.Channel.IN_APP,
                        category=NotificationDeliveryAttempt.Category.CIRCULAR,
                        subject=subject_line[:200],
                        message_body=circular.message_body[:2000],
                        status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
                        attempt_count=0,
                        max_retries=1,
                        is_simulated=True,
                        last_error=in_app_reason[:255],
                    )
                )

        if send_email and m.user.email:
            email_ok, email_reason = evaluate_recipient_consent(
                circular.school,
                consent_branch,
                m.user,
                channel=NotificationDeliveryAttempt.Channel.EMAIL,
                category=NotificationDeliveryAttempt.Category.CIRCULAR,
            )
            if email_ok:
                consented_email_recipients.append(m.user)
            else:
                blocked_count += 1
                delivery_attempts_to_create.append(
                    NotificationDeliveryAttempt(
                        school_id=circular.school_id,
                        branch_id=circular.branch_id,
                        recipient_user=m.user,
                        channel=NotificationDeliveryAttempt.Channel.EMAIL,
                        category=NotificationDeliveryAttempt.Category.CIRCULAR,
                        subject=subject_line[:200],
                        message_body=circular.message_body[:2000],
                        status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
                        attempt_count=0,
                        max_retries=1,
                        is_simulated=True,
                        last_error=email_reason[:255],
                    )
                )

    if notifications_to_create:
        InAppNotification.objects.bulk_create(notifications_to_create)
    created_count = len(notifications_to_create)

    email_result = None
    if consented_email_recipients:
        target_users = consented_email_recipients[:200]
        emails = [u.email for u in target_users if u.email]
        email_result = send_transactional_email(
            to_emails=emails,
            subject=f"[VidyaFloww] {circular.title}",
            text_body=circular.message_body,
        )
        email_succeeded = bool(email_result and email_result.get("success"))
        email_mode = (email_result or {}).get("mode", "sandbox")
        email_blocker = (email_result or {}).get("environment_blocker", "")
        is_sim_email = email_mode != "live_smtp"
        for u in target_users:
            delivery_attempts_to_create.append(
                NotificationDeliveryAttempt(
                    school_id=circular.school_id,
                    branch_id=circular.branch_id,
                    recipient_user=u,
                    channel=NotificationDeliveryAttempt.Channel.EMAIL,
                    category=NotificationDeliveryAttempt.Category.CIRCULAR,
                    subject=subject_line[:200],
                    message_body=circular.message_body[:2000],
                    status=(
                        NotificationDeliveryAttempt.Status.DELIVERED
                        if email_succeeded
                        else NotificationDeliveryAttempt.Status.FAILED
                    ),
                    attempt_count=1,
                    max_retries=1,
                    is_simulated=is_sim_email,
                    simulated_provider_ref=(
                        f"CIRC-EMAIL-{str(circular.id)[:8].upper()}" if email_succeeded else ""
                    ),
                    last_error="" if email_succeeded else (email_blocker or "Email dispatch failed.")[:255],
                    delivered_at=now if email_succeeded else None,
                )
            )

    if delivery_attempts_to_create:
        NotificationDeliveryAttempt.objects.bulk_create(delivery_attempts_to_create)

    logger.info(
        "circular_dispatched id=%s notifications=%d blocked=%d",
        circular_id,
        created_count,
        blocked_count,
    )
    return {
        "success": True,
        "circular_id": str(circular.id),
        "notifications_created": created_count,
        "blocked_count": blocked_count,
        "email_result": email_result,
    }
