"""
VidyaFloww StoredFile Metadata Model (Local / S3 Storage Abstraction)
"""

from django.db import models
from common.models import TenantScopedModel


class StoredFile(TenantScopedModel):
    """
    Tracks uploaded documents, photos, certificates, and generated exports.
    Large binaries are never stored in PostgreSQL; binaries live in protected local media or S3.
    """

    class Visibility(models.TextChoices):
        PRIVATE = "PRIVATE", "Private"
        SCHOOL = "SCHOOL", "School Internal"
        PUBLIC = "PUBLIC", "Public Asset"

    class ScanStatus(models.TextChoices):
        PENDING = "PENDING", "Pending Scan"
        CLEAN = "CLEAN", "Clean"
        QUARANTINED = "QUARANTINED", "Quarantined"

    class Category(models.TextChoices):
        AVATAR = "avatar", "Avatar Photo"
        DOCUMENT = "document", "Document"
        CERTIFICATE = "certificate", "Certificate"
        HOMEWORK = "homework", "Homework"
        LEAVE_PROOF = "leave_proof", "Leave Proof"
        REPORT = "report", "Generated Report"
        SCHOOL_LOGO = "school_logo", "School Logo"

    original_name = models.CharField(max_length=255)
    storage_key = models.CharField(max_length=512, unique=True)
    content_type = models.CharField(max_length=120)
    size_bytes = models.PositiveBigIntegerField()
    sha256_checksum = models.CharField(max_length=64, db_index=True)
    visibility = models.CharField(max_length=20, choices=Visibility.choices, default=Visibility.PRIVATE)
    category = models.CharField(max_length=30, choices=Category.choices, default=Category.DOCUMENT)
    scan_status = models.CharField(
        max_length=20,
        choices=ScanStatus.choices,
        default=ScanStatus.PENDING,
        db_index=True,
    )
    scanned_at = models.DateTimeField(null=True, blank=True)
    quarantined_at = models.DateTimeField(null=True, blank=True)
    scan_engine = models.CharField(max_length=60, blank=True, default="")
    quarantine_reason = models.CharField(max_length=255, blank=True, default="")
    title = models.CharField(max_length=255, blank=True, default="")
    document_category = models.CharField(max_length=80, blank=True, default="")
    is_confidential = models.BooleanField(default=False)
    student = models.ForeignKey(
        "students.Student",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="stored_documents",
    )
    staff_profile = models.ForeignKey(
        "hr.StaffProfile",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="stored_documents",
    )
    applicant = models.ForeignKey(
        "admissions.AdmissionApplication",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="stored_documents",
    )
    uploaded_by_id = models.UUIDField(null=True, blank=True)
    retention_until = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "platform_stored_file"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.original_name} ({self.size_bytes}B)"
