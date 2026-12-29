"""
Help desk tickets and consent-based support access grants.
"""

import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from common.models import TimestampedModel


def _new_ticket_number() -> str:
    return f"TKT-{timezone.now():%y%m%d}-{uuid.uuid4().hex[:5].upper()}"


class SupportTicket(TimestampedModel):
    class Category(models.TextChoices):
        BUG = "bug", "Something is not working"
        HOW_TO = "how_to", "How do I...?"
        ACCOUNT = "account", "Account & Login"
        BILLING = "billing", "Billing & Licence"
        INTEGRATION = "integration", "Integration setup"
        FEATURE = "feature", "Feature request"
        OTHER = "other", "Other"

    class Priority(models.TextChoices):
        LOW = "low", "Low"
        NORMAL = "normal", "Normal"
        HIGH = "high", "High"
        URGENT = "urgent", "Urgent"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        IN_PROGRESS = "in_progress", "In progress"
        WAITING_ON_USER = "waiting_on_user", "Waiting on you"
        RESOLVED = "resolved", "Resolved"
        CLOSED = "closed", "Closed"

    ticket_number = models.CharField(max_length=24, unique=True, default=_new_ticket_number)
    tenant_id = models.UUIDField(null=True, blank=True, db_index=True)
    school_id = models.UUIDField(null=True, blank=True, db_index=True)
    school_name = models.CharField(max_length=200, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="support_tickets"
    )
    created_by_name = models.CharField(max_length=150, blank=True, default="")
    created_by_email = models.CharField(max_length=254, blank=True, default="")
    created_by_role = models.CharField(max_length=40, blank=True, default="")
    subject = models.CharField(max_length=200)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.BUG, db_index=True)
    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.NORMAL)
    description = models.TextField(max_length=5000)
    page_url = models.CharField(max_length=300, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN, db_index=True)
    assigned_to_id = models.UUIDField(null=True, blank=True)
    assigned_to_name = models.CharField(max_length=150, blank=True, default="")
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "platform_support_ticket"
        ordering = ["-created_at"]


class SupportTicketMessage(TimestampedModel):
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name="messages")
    author_id = models.UUIDField(null=True, blank=True)
    author_name = models.CharField(max_length=150, blank=True, default="")
    is_staff = models.BooleanField(default=False)
    is_internal = models.BooleanField(default=False)
    body = models.TextField(max_length=5000)

    class Meta:
        db_table = "platform_support_ticket_message"
        ordering = ["created_at"]


def _attachment_path(instance, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"support/{timezone.now():%Y/%m}/{uuid.uuid4().hex}.{ext}"


class SupportTicketAttachment(TimestampedModel):
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name="attachments")
    message = models.ForeignKey(
        SupportTicketMessage, on_delete=models.CASCADE, null=True, blank=True, related_name="attachments"
    )
    file = models.FileField(upload_to=_attachment_path)
    original_name = models.CharField(max_length=255)
    content_type = models.CharField(max_length=120)
    size_bytes = models.PositiveIntegerField()
    uploaded_by_id = models.UUIDField(null=True, blank=True)

    class Meta:
        db_table = "platform_support_ticket_attachment"
        ordering = ["created_at"]


class SupportAccessGrant(TimestampedModel):
    """
    A user-issued, time-boxed permission for platform support staff to operate the user's account.
    The one-time code is only ever shown to the user once; only its hash is stored.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for support"
        ACTIVE = "active", "Support session active"
        ENDED = "ended", "Ended"
        REVOKED = "revoked", "Revoked by you"
        EXPIRED = "expired", "Expired"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="support_access_grants"
    )
    tenant_id = models.UUIDField(null=True, blank=True, db_index=True)
    school_id = models.UUIDField(null=True, blank=True, db_index=True)
    school_name = models.CharField(max_length=200, blank=True, default="")
    code_hash = models.CharField(max_length=64)
    code_expires_at = models.DateTimeField()
    duration_minutes = models.PositiveSmallIntegerField()
    note = models.CharField(max_length=200, blank=True, default="")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    redeemed_by_id = models.UUIDField(null=True, blank=True)
    redeemed_by_name = models.CharField(max_length=150, blank=True, default="")
    redeemed_at = models.DateTimeField(null=True, blank=True)
    access_ends_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "platform_support_access_grant"
        ordering = ["-created_at"]
