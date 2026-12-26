"""
VidyaFloww Unified Staff Master & Academic Allocation Models
"""

from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone

from common.models import ActiveTenantManager, SoftDeleteMixin, TenantManager, TenantScopedModel


class StaffProfile(TenantScopedModel, SoftDeleteMixin):
    """
    Canonical employee record for all teaching and non-teaching staff.
    Links to `accounts.User` and a `Membership(user_type=TEACHER)`.
    Never uses job-title auth roles; capabilities come from `StaffResponsibilityAssignment`.
    """

    class EmploymentStatus(models.TextChoices):
        ACTIVE = "Active", "Active"
        ON_LEAVE = "On Leave", "On Leave"
        PROBATION = "Probation", "Probation"
        RESIGNED = "Resigned", "Resigned"
        EXITED = "Exited", "Exited"

    class ExitType(models.TextChoices):
        RESIGNATION = "Resignation", "Resignation"
        RETIREMENT = "Retirement", "Retirement"
        CONTRACT_END = "Contract End", "Contract End"
        TERMINATION = "Termination", "Termination"

    class ClearanceStatus(models.TextChoices):
        PENDING = "Pending", "Pending"
        CLEARED = "Cleared", "Cleared"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="staff_profiles",
    )
    membership = models.OneToOneField(
        "core_users.Membership",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="staff_profile",
    )
    employee_code = models.CharField(max_length=40, db_index=True)
    full_name = models.CharField(max_length=150)
    avatar_url = models.URLField(blank=True, default="")
    designation_title = models.CharField(max_length=120, default="Faculty")
    department_name = models.CharField(max_length=120, default="Academics")
    primary_subject = models.CharField(max_length=120, blank=True, default="")
    secondary_subject = models.CharField(max_length=120, blank=True, default="")
    qualification = models.CharField(max_length=180, blank=True, default="")
    experience_years = models.PositiveSmallIntegerField(default=1)
    joining_date = models.DateField(default=timezone.localdate)
    phone = models.CharField(max_length=25, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    class_mentor_label = models.CharField(max_length=60, blank=True, default="")
    room_number = models.CharField(max_length=40, blank=True, default="")
    weekly_periods_load = models.PositiveSmallIntegerField(default=24)
    max_weekly_periods = models.PositiveSmallIntegerField(default=30)
    employment_status = models.CharField(
        max_length=20, choices=EmploymentStatus.choices, default=EmploymentStatus.ACTIVE
    )
    exit_type = models.CharField(max_length=30, choices=ExitType.choices, blank=True, default="")
    resignation_date = models.DateField(null=True, blank=True)
    last_working_day = models.DateField(null=True, blank=True)
    exit_reason = models.TextField(blank=True, default="")
    clearance_status = models.CharField(max_length=20, choices=ClearanceStatus.choices, blank=True, default="")
    exit_remarks = models.TextField(blank=True, default="")
    exited_at = models.DateTimeField(null=True, blank=True)
    base_salary_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("65000.00"))
    bank_account_masked = models.CharField(max_length=40, blank=True, default="")
    assigned_classes_json = models.JSONField(default=list, blank=True)
    custom_fields_json = models.JSONField(default=dict, blank=True)

    objects = ActiveTenantManager()
    all_objects = TenantManager()

    class Meta:
        db_table = "hr_staff_profile"
        ordering = ["employee_code"]
        constraints = [
            models.UniqueConstraint(fields=["school", "employee_code"], name="uq_staff_school_empcode")
        ]

    def __str__(self):
        return f"{self.full_name} [{self.employee_code}]"


class StaffAcademicAssignment(TenantScopedModel):
    """Links a StaffProfile to a GradeClass, Section, and Subject for an AcademicSession."""

    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="academic_assignments")
    academic_session = models.ForeignKey(
        "academics.AcademicSession", on_delete=models.SET_NULL, null=True, blank=True
    )
    grade_class = models.ForeignKey("academics.GradeClass", on_delete=models.CASCADE)
    section = models.ForeignKey("academics.Section", on_delete=models.SET_NULL, null=True, blank=True)
    subject = models.ForeignKey("academics.Subject", on_delete=models.CASCADE)
    weekly_periods = models.PositiveSmallIntegerField(default=6)
    is_class_mentor = models.BooleanField(default=False)

    class Meta:
        db_table = "hr_staff_academic_assignment"


class StaffDossierFieldConfig(TenantScopedModel):
    """Per-school customizable staff dossier field definitions (backs /teachers field configurator)."""

    field_key = models.CharField(max_length=60)
    label = models.CharField(max_length=120)
    category = models.CharField(max_length=30, default="personal")  # personal | academic | payroll
    field_type = models.CharField(max_length=20, default="text")
    is_visible = models.BooleanField(default=True)
    is_custom = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_staff_dossier_field_config"
        constraints = [
            models.UniqueConstraint(fields=["school", "field_key"], name="uq_staff_dossier_school_key")
        ]


class StaffLifecycleEvent(TenantScopedModel):
    """Append-only longitudinal HR history log for onboarding, promotions, transfers, remarks, documents, and exits."""

    class EventType(models.TextChoices):
        JOINED = "JOINED", "Joined"
        PROMOTION = "PROMOTION", "Promotion"
        TRANSFER = "TRANSFER", "Transfer"
        REMARK = "REMARK", "Remark"
        EXIT_RECORDED = "EXIT_RECORDED", "Exit Recorded"
        DOCUMENT_UPLOADED = "DOCUMENT_UPLOADED", "Document Uploaded"

    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="lifecycle_events")
    event_type = models.CharField(max_length=30, choices=EventType.choices, db_index=True)
    title = models.CharField(max_length=180, blank=True, default="")
    remarks = models.TextField(blank=True, default="")
    effective_date = models.DateField(null=True, blank=True)
    metadata_json = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "hr_staff_lifecycle_event"
        ordering = ["-created_at"]


class PayrollRun(TenantScopedModel):
    """
    Monthly payroll ledger run scoped to a school and branch.
    Tracks draft -> finalized lifecycle only; never initiates bank or money transfers.
    """

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        FINALIZED = "FINALIZED", "Finalized"

    period_year = models.PositiveSmallIntegerField(db_index=True)
    period_month = models.PositiveSmallIntegerField(db_index=True)
    period_label = models.CharField(max_length=40)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    notes = models.TextField(blank=True, default="")
    total_staff_count = models.PositiveIntegerField(default=0)
    total_gross_inr = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_deductions_inr = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_net_pay_inr = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    finalized_at = models.DateTimeField(null=True, blank=True)
    finalized_by_id = models.UUIDField(null=True, blank=True)
    finalized_by_name = models.CharField(max_length=150, blank=True, default="")

    class Meta:
        db_table = "hr_payroll_run"
        ordering = ["-period_year", "-period_month", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "period_year", "period_month"],
                condition=models.Q(branch__isnull=False),
                name="uq_payroll_run_school_branch_period",
            ),
            models.UniqueConstraint(
                fields=["school", "period_year", "period_month"],
                condition=models.Q(branch__isnull=True),
                name="uq_payroll_run_school_null_branch_period",
            ),
        ]

    def __str__(self):
        return f"Payroll {self.period_label} [{self.status}]"


class Payslip(TenantScopedModel):
    """
    Individual staff payslip within a PayrollRun.
    Captures employee snapshot and ledger totals; becomes immutable once finalized.
    """

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        FINALIZED = "FINALIZED", "Finalized"

    payroll_run = models.ForeignKey(PayrollRun, on_delete=models.CASCADE, related_name="payslips")
    staff = models.ForeignKey(StaffProfile, on_delete=models.PROTECT, related_name="payslips")
    payslip_number = models.CharField(max_length=64, db_index=True)
    employee_code = models.CharField(max_length=40)
    staff_name = models.CharField(max_length=150)
    designation_title = models.CharField(max_length=120, blank=True, default="")
    department_name = models.CharField(max_length=120, blank=True, default="")
    bank_account_masked = models.CharField(max_length=40, blank=True, default="")
    base_salary_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_earnings_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_deductions_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    net_pay_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    remarks = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    finalized_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "hr_payslip"
        ordering = ["employee_code", "staff_name"]
        constraints = [
            models.UniqueConstraint(fields=["payroll_run", "staff"], name="uq_payslip_run_staff"),
            models.UniqueConstraint(fields=["school", "payslip_number"], name="uq_payslip_school_number"),
        ]

    def __str__(self):
        return f"{self.payslip_number} ({self.staff_name})"


class PayslipLineItem(TenantScopedModel):
    """
    Manual earning or deduction line item attached to a draft Payslip.
    """

    class ItemType(models.TextChoices):
        EARNING = "EARNING", "Earning"
        DEDUCTION = "DEDUCTION", "Deduction"

    payslip = models.ForeignKey(Payslip, on_delete=models.CASCADE, related_name="line_items")
    item_type = models.CharField(max_length=20, choices=ItemType.choices, db_index=True)
    label = models.CharField(max_length=120)
    amount_inr = models.DecimalField(max_digits=12, decimal_places=2)
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "hr_payslip_line_item"
        ordering = ["item_type", "created_at"]

    def __str__(self):
        return f"{self.item_type}: {self.label} ({self.amount_inr})"
