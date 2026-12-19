"""
VidyaFloww Hostel Room & Boarding Allocation Summary Models (Work Division #15)
"""

from django.db import models
from common.models import TenantScopedModel


class HostelAllocationRecord(TenantScopedModel):
    hostel_block = models.CharField(max_length=80, default="Tagore Boys Hostel")
    room_number = models.CharField(max_length=30)
    admission_number = models.CharField(max_length=50, db_index=True)
    student_name = models.CharField(max_length=150)
    warden_name = models.CharField(max_length=120, default="Mr. S. K. Sharma")
    status = models.CharField(max_length=25, default="Occupied")

    class Meta:
        db_table = "hostel_allocation_record"
        ordering = ["hostel_block", "room_number"]


class HostelBed(TenantScopedModel):
    block = models.CharField(max_length=80)
    room = models.CharField(max_length=30)
    label = models.CharField(max_length=30)

    class Meta:
        ordering = ["block", "room", "label"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "block", "room", "label"], name="unique_branch_bed"
            ),
            models.UniqueConstraint(
                fields=["school", "block", "room", "label"],
                condition=models.Q(branch__isnull=True), name="unique_school_bed",
            ),
        ]


class HostelStay(TenantScopedModel):
    bed = models.ForeignKey(HostelBed, on_delete=models.PROTECT, related_name="stays")
    student = models.ForeignKey("students.Student", on_delete=models.PROTECT)
    released_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=[field], condition=models.Q(released_at__isnull=True),
                                    name=f"unique_active_hostel_{field}")
            for field in ("bed", "student")
        ]
