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
