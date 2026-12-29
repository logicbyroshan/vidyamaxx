"""
VidyaFloww Circulars & Broadcast Models (Work Division #21 Communication)
"""

from django.db import models
from common.models import TenantScopedModel


class CircularBroadcast(TenantScopedModel):
    circular_number = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    audience = models.CharField(max_length=80, default="All Parents & Faculty")
    channel = models.CharField(max_length=40, default="In-App + WhatsApp + Email")
    message_body = models.TextField()
    status = models.CharField(max_length=25, default="Published")

    class Meta:
        db_table = "communication_circular_broadcast"
        ordering = ["-created_at"]


class FamilyThread(TenantScopedModel):
    family = models.ForeignKey("core_users.Membership", on_delete=models.PROTECT)
    subject = models.CharField(max_length=160)

    class Meta:
        ordering = ["-updated_at"]


class ThreadMessage(TenantScopedModel):
    thread = models.ForeignKey(FamilyThread, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey("core_users.Membership", on_delete=models.PROTECT)
    body = models.TextField(max_length=3000)

    class Meta:
        ordering = ["created_at", "id"]


class MessageTemplate(TenantScopedModel):
    """Reusable school-scoped group/message template with placeholder tokens."""

    class Channel(models.TextChoices):
        IN_APP = "in_app", "In-App"
        WHATSAPP = "whatsapp", "WhatsApp"
        SMS = "sms", "SMS"
        EMAIL = "email", "Email"

    code = models.CharField(max_length=50, db_index=True)
    name = models.CharField(max_length=150)
    category = models.CharField(max_length=50, default="General", db_index=True)
    channel = models.CharField(max_length=30, choices=Channel.choices, default=Channel.IN_APP)
    audience_group = models.CharField(max_length=60, default="All")
    subject = models.CharField(max_length=200, blank=True, default="")
    body = models.TextField(max_length=3000)
    placeholders_json = models.JSONField(default=list, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "communication_message_template"
        ordering = ["category", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "code"],
                name="uq_comm_msg_template_school_code",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.channel})"
