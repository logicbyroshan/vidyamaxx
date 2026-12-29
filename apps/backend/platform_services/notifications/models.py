"""
VidyaFloww Notification Models:
- InAppNotification (backs NotificationsPanel.tsx)
- NotificationConsentPreference (per-user channel & reminder opt-in consent)
- NotificationDeliveryAttempt (local simulated channel dispatch & retry ledger)
"""

from django.conf import settings
from django.db import models
from django.db.models import Q

from common.models import TenantScopedModel


class InAppNotification(TenantScopedModel):
    class Type(models.TextChoices):
        SUCCESS = "success", "Success"
        ERROR = "error", "Error"
        WARNING = "warning", "Warning"
        INFO = "info", "Info"

    recipient_user_id = models.UUIDField(db_index=True)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    notification_type = models.CharField(max_length=20, choices=Type.choices, default=Type.INFO)
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    action_url = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "platform_inapp_notification"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["school", "recipient_user_id", "is_read"], name="idx_notif_school_user_read")
        ]


class NotificationConsentPreference(TenantScopedModel):
    """
    Per-user notification channel opt-in/opt-out preferences scoped to (school, branch, user).
    SMS, WhatsApp, and Push require explicit opt-in (default False).
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notification_consents",
    )
    in_app_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    sms_enabled = models.BooleanField(default=False)
    whatsapp_enabled = models.BooleanField(default=False)
    push_enabled = models.BooleanField(default=False)
    reminders_enabled = models.BooleanField(default=True)
    quiet_hours_start = models.CharField(max_length=5, blank=True, default="")
    quiet_hours_end = models.CharField(max_length=5, blank=True, default="")
    consent_source = models.CharField(max_length=40, default="portal_self_service")
    consent_updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "platform_notification_consent"
        ordering = ["-consent_updated_at"]
        indexes = [
            models.Index(fields=["school", "branch", "user"], name="idx_notif_consent_scope"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "user"],
                condition=Q(branch__isnull=False),
                name="uq_notif_consent_school_branch_user",
            ),
            models.UniqueConstraint(
                fields=["school", "user"],
                condition=Q(branch__isnull=True),
                name="uq_notif_consent_school_user_nobranch",
            ),
        ]

    def __str__(self):
        return f"Consent({self.user_id} @ {self.school_id})"


class NotificationDeliveryAttempt(TenantScopedModel):
    """
    Auditable simulated notification delivery & retry ledger.
    Strictly local deterministic simulation — never invokes external SMS/Email/WhatsApp APIs.
    """

    class Channel(models.TextChoices):
        IN_APP = "in_app", "In-App"
        EMAIL = "email", "Email"
        SMS = "sms", "SMS"
        PUSH = "push", "Push"
        WHATSAPP = "whatsapp", "WhatsApp"

    class Category(models.TextChoices):
        REMINDER = "reminder", "Reminder"
        CIRCULAR = "circular", "Circular"
        MESSAGE_ALERT = "message_alert", "Message Alert"
        FEE_REMINDER = "fee_reminder", "Fee Reminder"
        ATTENDANCE_ALERT = "attendance_alert", "Attendance Alert"

    class Status(models.TextChoices):
        QUEUED = "queued", "Queued"
        DELIVERED = "delivered", "Delivered"
        FAILED = "failed", "Failed"
        BLOCKED_NO_CONSENT = "blocked_no_consent", "Blocked (No Consent)"
        EXHAUSTED = "exhausted", "Exhausted"

    recipient_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="notification_deliveries",
    )
    channel = models.CharField(max_length=20, choices=Channel.choices, db_index=True)
    category = models.CharField(
        max_length=30,
        choices=Category.choices,
        default=Category.REMINDER,
        db_index=True,
    )
    subject = models.CharField(max_length=200)
    message_body = models.TextField(max_length=2000)
    status = models.CharField(
        max_length=30,
        choices=Status.choices,
        default=Status.QUEUED,
        db_index=True,
    )
    attempt_count = models.PositiveSmallIntegerField(default=0)
    max_retries = models.PositiveSmallIntegerField(default=3)
    is_simulated = models.BooleanField(default=True)
    simulated_provider_ref = models.CharField(max_length=160, blank=True, default="", db_index=True)
    last_error = models.CharField(max_length=255, blank=True, default="")
    idempotency_key = models.CharField(max_length=120, blank=True, default="")
    next_retry_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "platform_notification_delivery_attempt"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["school", "branch", "status", "created_at"],
                name="idx_notif_deliv_scope_status",
            ),
            models.Index(
                fields=["school", "recipient_user", "created_at"],
                name="idx_notif_deliv_recipient",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(max_retries__gte=1),
                name="chk_notif_delivery_max_retries_gte_1",
            ),
            models.UniqueConstraint(
                fields=["school", "idempotency_key"],
                condition=~Q(idempotency_key=""),
                name="uq_notif_delivery_school_idempotency",
            ),
        ]

    def __str__(self):
        return f"Delivery({self.channel}:{self.status} -> {self.recipient_user_id})"
