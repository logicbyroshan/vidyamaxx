"""
VidyaFloww Confidential Counselling & Support Models (Work Division #20)
"""

from django.db import models
from django.utils import timezone
from common.models import TenantScopedModel


class CounsellingRecord(TenantScopedModel):
    """
    Confidential student counselling dossier.
    Protected by `HasWorkDivisionAccess` on both GET and POST so general STAFF without
    `counselling_support` responsibility cannot read confidential notes.
    """

    admission_number = models.CharField(max_length=50, db_index=True)
    student_name = models.CharField(max_length=150)
    counsellor_name = models.CharField(max_length=150)
    session_date = models.DateField(default=timezone.localdate)
    category = models.CharField(max_length=80, default="Academic Stress & Wellbeing")
    confidential_notes = models.TextField()
    follow_up_date = models.DateField(null=True, blank=True)
    is_strictly_confidential = models.BooleanField(default=True)

    class Meta:
        db_table = "welfare_counselling_record"
        ordering = ["-session_date", "-created_at"]


class StaffLeave(TenantScopedModel):
    class Status(models.TextChoices):
        PENDING = "pending"
        APPROVED = "approved"
        REJECTED = "rejected"

    employee = models.ForeignKey("core_users.Membership", on_delete=models.PROTECT)
    start = models.DateField()
    end = models.DateField()
    reason = models.CharField(max_length=500)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    remarks = models.CharField(max_length=255, blank=True)
    decided_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(end__gte=models.F("start")), name="valid_staff_leave_range")
        ]
