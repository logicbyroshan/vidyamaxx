"""
VidyaFloww Student 360° Master, Guardian & Immutable Per-Session Enrollment Models
"""

from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone

from common.models import ActiveTenantManager, SoftDeleteMixin, TenantManager, TenantScopedModel


class Student(TenantScopedModel, SoftDeleteMixin):
    """
    Canonical student identity record.
    Historical class/section progression is stored in `StudentEnrollment` (1 row per AcademicSession)
    so promoting a student never overwrites past session history.
    """

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        INACTIVE = "inactive", "Inactive"
        GRADUATED = "graduated", "Graduated"
        SUSPENDED = "suspended", "Suspended"
        WITHDRAWN = "withdrawn", "Withdrawn"
        TRANSFERRED = "transferred", "Transferred"

    class Gender(models.TextChoices):
        MALE = "male", "Male"
        FEMALE = "female", "Female"
        OTHER = "other", "Other"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="student_profiles",
    )
    admission_number = models.CharField(max_length=50, db_index=True)
    full_name = models.CharField(max_length=150, db_index=True)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=15, choices=Gender.choices, default=Gender.MALE)
    blood_group = models.CharField(max_length=10, blank=True, default="O+")
    category_quota = models.CharField(max_length=30, default="General")
    aadhaar_masked = models.CharField(max_length=25, blank=True, default="")
    avatar_url = models.URLField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    joined_date = models.DateField(default=timezone.localdate)

    # Current active session denormalized pointers for fast directory queries
    current_academic_session = models.ForeignKey(
        "academics.AcademicSession", on_delete=models.SET_NULL, null=True, blank=True
    )
    current_grade_class = models.ForeignKey(
        "academics.GradeClass", on_delete=models.SET_NULL, null=True, blank=True, related_name="current_students"
    )
    current_section = models.ForeignKey(
        "academics.Section", on_delete=models.SET_NULL, null=True, blank=True, related_name="current_students"
    )
    current_roll_number = models.CharField(max_length=20, blank=True, default="")
    class_section_label = models.CharField(max_length=40, blank=True, default="10-A")
    house_name = models.CharField(max_length=60, blank=True, default="Ashoka")
    class_teacher_name = models.CharField(max_length=120, blank=True, default="")

    # Family & contact summary
    primary_guardian_name = models.CharField(max_length=150, blank=True, default="")
    mother_name = models.CharField(max_length=150, blank=True, default="")
    guardian_phone = models.CharField(max_length=25, blank=True, default="", db_index=True)
    guardian_email = models.EmailField(blank=True, default="")
    guardian_occupation = models.CharField(max_length=120, blank=True, default="")
    address = models.TextField(blank=True, default="")
    city = models.CharField(max_length=100, blank=True, default="")

    # Operational & academic summary indicators
    transport_route_label = models.CharField(max_length=120, blank=True, default="Self / Private")
    bus_stop_label = models.CharField(max_length=120, blank=True, default="")
    transport_opted = models.BooleanField(default=False)
    student_type = models.ForeignKey(
        "students.StudentTypeMaster",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="students",
    )
    religion = models.CharField(max_length=80, blank=True, default="")
    subcategory = models.CharField(max_length=80, blank=True, default="")
    guardian_qualification = models.CharField(max_length=120, blank=True, default="")
    fee_status = models.CharField(max_length=30, default="Paid")
    fee_dues_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    attendance_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("95.00"))
    gpa = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("3.80"))
    medical_notes = models.TextField(blank=True, default="No known allergies")
    custom_fields_json = models.JSONField(default=dict, blank=True)

    objects = ActiveTenantManager()
    all_objects = TenantManager()

    class Meta:
        db_table = "students_student"
        ordering = ["admission_number"]
        indexes = [
            models.Index(fields=["school", "status", "current_grade_class", "current_section"], name="idx_stu_school_stat_cls"),
            models.Index(fields=["school", "class_section_label"], name="idx_stu_school_cls_lbl"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "admission_number"], name="uq_student_school_admno"
            )
        ]

    def __str__(self):
        return f"{self.full_name} ({self.admission_number})"


class StudentEnrollment(TenantScopedModel):
    """
    Immutable per-session academic enrollment record.
    Moving a student to a new AcademicSession inserts a new row and marks the prior row PROMOTED,
    preserving full longitudinal academic history.
    """

    class EnrollmentStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        PROMOTED = "PROMOTED", "Promoted"
        DETAINED = "DETAINED", "Detained"
        TRANSFERRED = "TRANSFERRED", "Transferred"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"
        GRADUATED = "GRADUATED", "Graduated"

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="enrollments")
    academic_session = models.ForeignKey(
        "academics.AcademicSession", on_delete=models.PROTECT, related_name="student_enrollments"
    )
    grade_class = models.ForeignKey(
        "academics.GradeClass", on_delete=models.PROTECT, related_name="student_enrollments"
    )
    section = models.ForeignKey(
        "academics.Section",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="student_enrollments",
    )
    roll_number = models.CharField(max_length=20, blank=True, default="")
    house_name = models.CharField(max_length=60, blank=True, default="")
    enrollment_status = models.CharField(
        max_length=20, choices=EnrollmentStatus.choices, default=EnrollmentStatus.ACTIVE
    )
    promoted_from = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="promoted_to"
    )
    final_gpa = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    final_attendance_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    remarks = models.TextField(blank=True, default="")

    class Meta:
        db_table = "students_enrollment"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "academic_session"], name="uq_student_enrollment_per_session"
            )
        ]


class Guardian(TenantScopedModel):
    """Parent or legal guardian profile (may be linked to multiple siblings)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="guardian_profiles",
    )
    full_name = models.CharField(max_length=150)
    relationship = models.CharField(max_length=30, default="father")
    phone = models.CharField(max_length=25, db_index=True)
    email = models.EmailField(blank=True, default="")
    occupation = models.CharField(max_length=120, blank=True, default="")
    annual_income_inr = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    is_emergency_contact = models.BooleanField(default=True)

    class Meta:
        db_table = "students_guardian"


class StudentGuardianLink(TenantScopedModel):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="guardian_links")
    guardian = models.ForeignKey(Guardian, on_delete=models.CASCADE, related_name="student_links")
    relationship = models.CharField(max_length=30, default="father")
    is_primary_contact = models.BooleanField(default=True)

    class Meta:
        db_table = "students_guardian_link"
        constraints = [
            models.UniqueConstraint(fields=["student", "guardian"], name="uq_student_guardian_pair")
        ]


class StudentLifecycleEvent(TenantScopedModel):
    """Append-only lifecycle audit log for promotions, transfers, withdrawals, and re-admissions."""

    class EventType(models.TextChoices):
        ENROLLED = "ENROLLED", "Enrolled"
        PROMOTED = "PROMOTED", "Promoted"
        TRANSFERRED = "TRANSFERRED", "Transferred"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"
        READMITTED = "READMITTED", "Re-Admitted"
        GRADUATED = "GRADUATED", "Graduated"
        REMARK = "REMARK", "Remark"
        DOCUMENT_UPLOADED = "DOCUMENT_UPLOADED", "Document Uploaded"
        DISCIPLINE_NOTE = "DISCIPLINE_NOTE", "Discipline Note"

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="lifecycle_events")
    event_type = models.CharField(max_length=25, choices=EventType.choices)
    from_session_label = models.CharField(max_length=50, blank=True, default="")
    to_session_label = models.CharField(max_length=50, blank=True, default="")
    from_class_label = models.CharField(max_length=60, blank=True, default="")
    to_class_label = models.CharField(max_length=60, blank=True, default="")
    reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "students_lifecycle_event"
        ordering = ["-created_at"]


class AlumniRecord(TenantScopedModel):
    class Outcome(models.TextChoices):
        UNKNOWN = "unknown", "Unknown"
        SEEKING = "seeking", "Seeking work"
        STUDYING = "studying", "Further studies"
        PLACED = "placed", "Employed"

    student = models.OneToOneField(Student, on_delete=models.PROTECT, related_name="alumni_record")
    graduated_on = models.DateField()
    final_class = models.CharField(max_length=100, blank=True)
    outcome = models.CharField(max_length=16, choices=Outcome.choices, default=Outcome.UNKNOWN)
    organization = models.CharField(max_length=150, blank=True)
    position = models.CharField(max_length=120, blank=True)
    verified_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="alumni_profiles",
    )
    identity_verified_at = models.DateTimeField(null=True, blank=True)
    identity_verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_alumni_records",
    )

    class Meta(TenantScopedModel.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["school", "verified_user"],
                condition=models.Q(verified_user__isnull=False),
                name="uq_alumni_verified_user_per_school",
            ),
        ]


class AlumniJob(TenantScopedModel):
    title = models.CharField(max_length=120)
    organization = models.CharField(max_length=150)
    location = models.CharField(max_length=120, blank=True)
    description = models.TextField(blank=True, max_length=4000)
    closes_on = models.DateField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "pk"]
        indexes = [models.Index(fields=["school", "branch", "-created_at"], name="alumni_job_scope_recent_idx")]
        constraints = [
            models.CheckConstraint(condition=models.Q(branch__isnull=False), name="alumni_job_requires_branch"),
        ]


class AlumniJobApplication(TenantScopedModel):
    class Status(models.TextChoices):
        SUBMITTED = "submitted", "Submitted"
        SHORTLISTED = "shortlisted", "Shortlisted"
        ACCEPTED = "accepted", "Accepted"
        DECLINED = "declined", "Declined"
        WITHDRAWN = "withdrawn", "Withdrawn"

    job = models.ForeignKey(AlumniJob, on_delete=models.PROTECT, related_name="applications")
    alumnus = models.ForeignKey(AlumniRecord, on_delete=models.PROTECT, related_name="job_applications")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.SUBMITTED)
    notes = models.TextField(blank=True, max_length=2000)

    class Meta:
        ordering = ["-created_at", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["job", "alumnus"], name="unique_alumni_job_application"),
            models.CheckConstraint(
                condition=models.Q(branch__isnull=False), name="alumni_application_requires_branch",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["submitted", "shortlisted", "accepted", "declined", "withdrawn"]),
                name="valid_alumni_application_status",
            ),
        ]


class StudentDossierFieldConfig(TenantScopedModel):
    """Customizable Student 360° dossier fields per school (backs /students field configurator)."""

    field_key = models.CharField(max_length=60)
    label = models.CharField(max_length=120)
    category = models.CharField(max_length=30, default="personal")  # personal | family | operations
    field_type = models.CharField(max_length=20, default="text")
    is_visible = models.BooleanField(default=True)
    is_custom = models.BooleanField(default=True)

    class Meta:
        db_table = "students_dossier_field_config"
        constraints = [
            models.UniqueConstraint(fields=["school", "field_key"], name="uq_student_dossier_school_key")
        ]


class StudentIdCardState(TenantScopedModel):
    """Server-persisted ID card workflow stage per student (replaces localStorage + plaintext apiKey)."""

    class Stage(models.TextChoices):
        PENDING = "pending", "Pending"
        VERIFIED = "verified", "Verified"
        APPROVED = "approved", "Approved"
        PRINTED = "printed", "Printed"

    class Source(models.TextChoices):
        INTERNAL = "internal", "Internal Roster"
        ADARSH_CSV = "adarsh_csv", "CSV Import"

    student = models.OneToOneField(
        Student, on_delete=models.CASCADE, related_name="id_card_state"
    )
    stage = models.CharField(max_length=20, choices=Stage.choices, default=Stage.PENDING, db_index=True)
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.INTERNAL)
    updated_by_id = models.UUIDField(null=True, blank=True)

    class Meta:
        db_table = "students_id_card_state"


class StudentTypeMaster(TenantScopedModel):
    """School-scoped Student Type master (e.g. Regular, Day Scholar, Boarder, RTE, Staff Ward)."""

    code = models.CharField(max_length=40)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=255, blank=True, default="")
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "students_type_master"
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint(fields=["school", "code"], name="uq_student_type_school_code")
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


class StudentReferenceValue(TenantScopedModel):
    """
    School-scoped reference-value master for:
    - Religion
    - Subcategory
    - Guardian Qualifications
    - Guardian Occupations
    """

    class Category(models.TextChoices):
        RELIGION = "religion", "Religion"
        SUBCATEGORY = "subcategory", "Subcategory"
        GUARDIAN_QUALIFICATION = "guardian_qualification", "Guardian Qualification"
        GUARDIAN_OCCUPATION = "guardian_occupation", "Guardian Occupation"

    category = models.CharField(max_length=32, choices=Category.choices, db_index=True)
    code = models.CharField(max_length=40)
    label = models.CharField(max_length=120)
    description = models.CharField(max_length=255, blank=True, default="")
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "students_reference_value"
        ordering = ["category", "sort_order", "label"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "category", "code"],
                name="uq_student_ref_school_cat_code",
            )
        ]

    def __str__(self):
        return f"{self.category}: {self.label}"


class StudentGatePass(TenantScopedModel):
    """Student early-exit / temporary gate pass with issue, exit, and return timestamps."""

    class PassType(models.TextChoices):
        EARLY_EXIT = "early_exit", "Early Exit"
        TEMPORARY_LEAVE = "temporary_leave", "Temporary Leave"
        MEDICAL = "medical", "Medical"
        OFFICIAL_DUTY = "official_duty", "Official Duty"

    class Status(models.TextChoices):
        ISSUED = "issued", "Issued"
        EXITED = "exited", "Exited"
        RETURNED = "returned", "Returned"
        CANCELLED = "cancelled", "Cancelled"

    pass_number = models.CharField(max_length=40, db_index=True)
    student = models.ForeignKey(Student, on_delete=models.PROTECT, related_name="gate_passes")
    pass_type = models.CharField(max_length=24, choices=PassType.choices, default=PassType.EARLY_EXIT)
    reason = models.TextField(max_length=1000)
    pickup_person_name = models.CharField(max_length=150)
    pickup_relation = models.CharField(max_length=60, blank=True, default="")
    pickup_phone = models.CharField(max_length=25, blank=True, default="")
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="issued_student_gate_passes",
    )
    issued_by_name = models.CharField(max_length=150, blank=True, default="")
    issue_date = models.DateField(default=timezone.localdate, db_index=True)
    expected_exit_at = models.DateTimeField(null=True, blank=True)
    expected_return_at = models.DateTimeField(null=True, blank=True)
    actual_exit_at = models.DateTimeField(null=True, blank=True)
    actual_return_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ISSUED, db_index=True)
    remarks = models.TextField(blank=True, default="", max_length=1000)

    class Meta:
        db_table = "students_gate_pass"
        ordering = ["-issue_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["school", "pass_number"], name="uq_student_gate_pass_no")
        ]

    def __str__(self):
        return f"{self.pass_number} - {self.student_id}"


class StudentSuspensionRecord(TenantScopedModel):
    """
    Disciplinary suspension letter issuance linked to modules.certificates.IssuedCertificate.
    Keeps modules/events untouched while providing a dedicated disciplinary workflow under /api/v1/students/.
    """

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        LIFTED = "lifted", "Lifted"
        COMPLETED = "completed", "Completed"
        REVOKED = "revoked", "Revoked"

    student = models.ForeignKey(Student, on_delete=models.PROTECT, related_name="suspension_records")
    certificate = models.ForeignKey(
        "certificates.IssuedCertificate",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="suspension_records",
    )
    serial_number = models.CharField(max_length=60, db_index=True)
    reason = models.CharField(max_length=255)
    incident_summary = models.TextField(blank=True, default="", max_length=2000)
    incident_date = models.DateField(default=timezone.localdate)
    effective_from = models.DateField(default=timezone.localdate)
    effective_until = models.DateField(null=True, blank=True)
    duration_days = models.PositiveSmallIntegerField(default=1)
    conditions = models.TextField(blank=True, default="", max_length=1000)
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="issued_student_suspensions",
    )
    issued_by_name = models.CharField(max_length=150, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    lifted_at = models.DateTimeField(null=True, blank=True)
    lift_remarks = models.TextField(blank=True, default="", max_length=1000)
    previous_student_status = models.CharField(max_length=20, blank=True, default="active")

    class Meta:
        db_table = "students_suspension_record"
        ordering = ["-effective_from", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "serial_number"], name="uq_student_suspension_school_serial"
            )
        ]

    def __str__(self):
        return f"{self.serial_number} - {self.student_id}"
