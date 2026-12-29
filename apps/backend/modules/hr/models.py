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
    bank_name = models.CharField(max_length=120, blank=True, default="")
    bank_ifsc = models.CharField(max_length=20, blank=True, default="")
    shift = models.ForeignKey(
        "hr.ShiftMaster",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_staff",
    )
    salary_type = models.ForeignKey(
        "hr.SalaryTypeMaster",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_staff",
    )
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


# ─── HR Masters, Geofence, Payroll Setup, Attendance & Tracking Parity Models ─


class LeaveTypeMaster(TenantScopedModel):
    """Persisted leave type definitions (CL, SL, EL, LWP, etc.)."""

    code = models.CharField(max_length=30)
    name = models.CharField(max_length=120)
    is_paid = models.BooleanField(default=True)
    annual_quota = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("12.00"))
    carry_forward = models.BooleanField(default=False)
    max_carry_forward_days = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    requires_approval = models.BooleanField(default=True)
    description = models.TextField(blank=True, default="")
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_leave_type_master"
        ordering = ["code", "name"]
        constraints = [
            models.UniqueConstraint(fields=["school", "code"], name="uq_hr_leave_type_school_code")
        ]

    def __str__(self):
        return f"{self.code} - {self.name}"


class ShiftMaster(TenantScopedModel):
    """Persisted employee shift schedules and grace/half-day rules."""

    code = models.CharField(max_length=30)
    name = models.CharField(max_length=120)
    start_time = models.TimeField()
    end_time = models.TimeField()
    grace_minutes = models.PositiveSmallIntegerField(default=15)
    half_day_minutes = models.PositiveSmallIntegerField(default=240)
    weekly_off_days = models.JSONField(default=list, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_shift_master"
        ordering = ["code", "name"]
        constraints = [
            models.UniqueConstraint(fields=["school", "code"], name="uq_hr_shift_school_code")
        ]

    def __str__(self):
        return f"{self.code} - {self.name}"


class SalaryTypeMaster(TenantScopedModel):
    """Persisted salary type definitions (Monthly, Daily, Hourly, Consolidated, etc.)."""

    class Frequency(models.TextChoices):
        MONTHLY = "MONTHLY", "Monthly"
        WEEKLY = "WEEKLY", "Weekly"
        DAILY = "DAILY", "Daily"
        HOURLY = "HOURLY", "Hourly"
        CONSOLIDATED = "CONSOLIDATED", "Consolidated"

    code = models.CharField(max_length=30)
    name = models.CharField(max_length=120)
    frequency = models.CharField(max_length=20, choices=Frequency.choices, default=Frequency.MONTHLY)
    basis = models.CharField(max_length=60, blank=True, default="Calendar Days")
    description = models.TextField(blank=True, default="")
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_salary_type_master"
        ordering = ["code", "name"]
        constraints = [
            models.UniqueConstraint(fields=["school", "code"], name="uq_hr_salary_type_school_code")
        ]

    def __str__(self):
        return f"{self.code} - {self.name}"


class GeofenceSetting(TenantScopedModel):
    """Branch-scoped office geofence settings for attendance and field tracking."""

    office_name = models.CharField(max_length=120, default="Main Campus")
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    radius_meters = models.PositiveIntegerField(default=150)
    enforce_geofence = models.BooleanField(default=False)
    allow_field_tracking = models.BooleanField(default=True)
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_geofence_setting"
        ordering = ["office_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch"],
                condition=models.Q(branch__isnull=False),
                name="uq_hr_geofence_school_branch",
            ),
            models.UniqueConstraint(
                fields=["school"],
                condition=models.Q(branch__isnull=True),
                name="uq_hr_geofence_school_null_branch",
            ),
        ]

    def __str__(self):
        return f"{self.office_name} ({self.radius_meters}m)"


class SalaryHeadMaster(TenantScopedModel):
    """Master earning/deduction heads used in salary structures and payroll consolidation."""

    class HeadType(models.TextChoices):
        EARNING = "EARNING", "Earning"
        DEDUCTION = "DEDUCTION", "Deduction"

    class CalculationType(models.TextChoices):
        FIXED = "FIXED", "Fixed"
        PERCENTAGE = "PERCENTAGE", "Percentage"

    code = models.CharField(max_length=30)
    name = models.CharField(max_length=120)
    head_type = models.CharField(max_length=20, choices=HeadType.choices, default=HeadType.EARNING)
    calculation_type = models.CharField(
        max_length=20, choices=CalculationType.choices, default=CalculationType.FIXED
    )
    formula_base = models.CharField(max_length=80, blank=True, default="BASIC")
    default_value = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    taxable = models.BooleanField(default=True)
    is_statutory = models.BooleanField(default=False)
    sort_order = models.PositiveSmallIntegerField(default=10)
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_salary_head_master"
        ordering = ["head_type", "sort_order", "code"]
        constraints = [
            models.UniqueConstraint(fields=["school", "code"], name="uq_hr_salary_head_school_code")
        ]

    def __str__(self):
        return f"{self.code} - {self.name} ({self.head_type})"


class SalaryStructureMaster(TenantScopedModel):
    """Reusable salary structure template linking a salary type to head lines."""

    code = models.CharField(max_length=30)
    name = models.CharField(max_length=120)
    salary_type = models.ForeignKey(
        SalaryTypeMaster,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="salary_structures",
    )
    description = models.TextField(blank=True, default="")
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_salary_structure_master"
        ordering = ["code", "name"]
        constraints = [
            models.UniqueConstraint(fields=["school", "code"], name="uq_hr_salary_structure_school_code")
        ]

    def __str__(self):
        return f"{self.code} - {self.name}"


class SalaryStructureLine(TenantScopedModel):
    """Individual earning/deduction component line within a SalaryStructureMaster."""

    structure = models.ForeignKey(SalaryStructureMaster, on_delete=models.CASCADE, related_name="lines")
    salary_head = models.ForeignKey(SalaryHeadMaster, on_delete=models.PROTECT, related_name="structure_lines")
    calculation_type = models.CharField(
        max_length=20,
        choices=SalaryHeadMaster.CalculationType.choices,
        default=SalaryHeadMaster.CalculationType.FIXED,
    )
    default_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    percent = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    sort_order = models.PositiveSmallIntegerField(default=10)

    class Meta:
        db_table = "hr_salary_structure_line"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(fields=["structure", "salary_head"], name="uq_hr_structure_head")
        ]


class StatutoryPfEsicSetting(TenantScopedModel):
    """School-scoped PF and ESIC statutory contribution rules."""

    effective_from = models.DateField(default=timezone.localdate)
    pf_enabled = models.BooleanField(default=True)
    pf_employee_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("12.00"))
    pf_employer_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("12.00"))
    pf_wage_ceiling = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("15000.00"))
    esic_enabled = models.BooleanField(default=False)
    esic_employee_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.75"))
    esic_employer_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("3.25"))
    esic_wage_ceiling = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("21000.00"))
    notes = models.TextField(blank=True, default="")
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_statutory_pf_esic_setting"
        ordering = ["-effective_from", "-created_at"]


class IncomeTaxSlab(TenantScopedModel):
    """School-scoped income tax slab configuration by financial year and regime."""

    class Regime(models.TextChoices):
        NEW = "NEW", "New Regime"
        OLD = "OLD", "Old Regime"

    financial_year = models.CharField(max_length=20, default="2026-27")
    regime = models.CharField(max_length=10, choices=Regime.choices, default=Regime.NEW)
    effective_from = models.DateField(default=timezone.localdate)
    min_income = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    max_income = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    rate_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    cess_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("4.00"))
    standard_deduction = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("75000.00"))
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_income_tax_slab"
        ordering = ["financial_year", "regime", "min_income"]


class ProfessionalTaxSlab(TenantScopedModel):
    """School-scoped professional tax slab configuration by monthly gross salary."""

    state_name = models.CharField(max_length=80, default="Default")
    effective_from = models.DateField(default=timezone.localdate)
    min_monthly_gross = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    max_monthly_gross = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_professional_tax_slab"
        ordering = ["state_name", "min_monthly_gross"]


class EmployeeLoanAdvance(TenantScopedModel):
    """Employee loan or salary advance ledger with principal, tenure, installment, and balance."""

    class LoanType(models.TextChoices):
        LOAN = "LOAN", "Loan"
        ADVANCE = "ADVANCE", "Salary Advance"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        PAUSED = "PAUSED", "Paused"
        CLOSED = "CLOSED", "Closed"

    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="loans")
    loan_type = models.CharField(max_length=15, choices=LoanType.choices, default=LoanType.ADVANCE)
    reference_code = models.CharField(max_length=40, blank=True, default="")
    principal_amount = models.DecimalField(max_digits=12, decimal_places=2)
    tenure_months = models.PositiveSmallIntegerField(default=1)
    monthly_installment = models.DecimalField(max_digits=12, decimal_places=2)
    recovered_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    balance_amount = models.DecimalField(max_digits=12, decimal_places=2)
    disbursed_date = models.DateField(default=timezone.localdate)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "hr_employee_loan_advance"
        ordering = ["-disbursed_date", "-created_at"]


class MonthlyAmountSetting(TenantScopedModel):
    """Per-employee monthly earning/deduction override for a given year and month."""

    staff = models.ForeignKey(
        StaffProfile, on_delete=models.CASCADE, related_name="monthly_amount_overrides"
    )
    salary_head = models.ForeignKey(
        SalaryHeadMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="monthly_overrides"
    )
    period_year = models.PositiveSmallIntegerField(db_index=True)
    period_month = models.PositiveSmallIntegerField(db_index=True)
    item_type = models.CharField(max_length=20, choices=PayslipLineItem.ItemType.choices)
    label = models.CharField(max_length=120)
    amount_inr = models.DecimalField(max_digits=12, decimal_places=2)
    notes = models.CharField(max_length=255, blank=True, default="")
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "hr_monthly_amount_setting"
        ordering = ["-period_year", "-period_month", "staff__employee_code", "label"]


class LeaveAllotment(TenantScopedModel):
    """Annual leave quota allocation per staff member, leave type, and academic session."""

    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="leave_allotments")
    leave_type = models.ForeignKey(LeaveTypeMaster, on_delete=models.PROTECT, related_name="allotments")
    session_label = models.CharField(max_length=40, default="2026-2027")
    allocated_days = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    carried_forward_days = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    used_days = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "hr_leave_allotment"
        ordering = ["-session_label", "staff__employee_code", "leave_type__code"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "staff", "leave_type", "session_label"],
                name="uq_hr_leave_allotment_staff_type_session",
            )
        ]

    @property
    def remaining_days(self) -> Decimal:
        return (self.allocated_days + self.carried_forward_days - self.used_days).quantize(Decimal("0.01"))


class ShiftAllotment(TenantScopedModel):
    """Effective-dated shift assignment for a staff member."""

    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="shift_allotments")
    shift = models.ForeignKey(ShiftMaster, on_delete=models.PROTECT, related_name="allotments")
    effective_from = models.DateField(default=timezone.localdate)
    effective_to = models.DateField(null=True, blank=True)
    active = models.BooleanField(default=True)
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "hr_shift_allotment"
        ordering = ["-effective_from", "staff__employee_code"]


class StaffPunchLog(TenantScopedModel):
    """Employee punch-in/out log with optional synthetic GPS coordinates, geofence check, and field notes."""

    class PunchType(models.TextChoices):
        IN = "IN", "Punch In"
        OUT = "OUT", "Punch Out"

    class Source(models.TextChoices):
        BIOMETRIC = "BIOMETRIC", "Biometric"
        WEB = "WEB", "Web"
        MOBILE = "MOBILE", "Mobile"
        FIELD = "FIELD", "Field Visit"
        MANUAL = "MANUAL", "Manual"

    class GeofenceStatus(models.TextChoices):
        INSIDE = "INSIDE", "Inside Geofence"
        OUTSIDE = "OUTSIDE", "Outside Geofence"
        NOT_ENFORCED = "NOT_ENFORCED", "Not Enforced"
        FIELD = "FIELD", "Field Tracking"
        UNVERIFIED = "UNVERIFIED", "No Coordinates"

    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="punch_logs")
    attendance_date = models.DateField(default=timezone.localdate, db_index=True)
    punch_type = models.CharField(max_length=10, choices=PunchType.choices, default=PunchType.IN)
    punched_at = models.DateTimeField(default=timezone.now)
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.WEB)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    distance_meters = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    geofence_status = models.CharField(
        max_length=20, choices=GeofenceStatus.choices, default=GeofenceStatus.UNVERIFIED
    )
    field_visit_notes = models.TextField(blank=True, default="")
    is_verified = models.BooleanField(default=False)
    verified_by_id = models.UUIDField(null=True, blank=True)
    verified_by_name = models.CharField(max_length=150, blank=True, default="")
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "hr_staff_punch_log"
        ordering = ["-punched_at", "-created_at"]


class StaffAttendanceRegister(TenantScopedModel):
    """Daily staff attendance register row supporting verification and monthly reporting."""

    class Status(models.TextChoices):
        PRESENT = "PRESENT", "Present"
        ABSENT = "ABSENT", "Absent"
        LATE = "LATE", "Late"
        HALF_DAY = "HALF_DAY", "Half Day"
        LEAVE = "LEAVE", "Leave"
        WEEKLY_OFF = "WEEKLY_OFF", "Weekly Off"

    staff = models.ForeignKey(
        StaffProfile, on_delete=models.CASCADE, related_name="attendance_register_entries"
    )
    attendance_date = models.DateField(default=timezone.localdate, db_index=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PRESENT, db_index=True)
    shift = models.ForeignKey(ShiftMaster, on_delete=models.SET_NULL, null=True, blank=True)
    check_in_time = models.CharField(max_length=25, blank=True, default="")
    check_out_time = models.CharField(max_length=25, blank=True, default="")
    source = models.CharField(max_length=20, default="MANUAL")
    is_verified = models.BooleanField(default=False)
    verified_by_id = models.UUIDField(null=True, blank=True)
    verified_by_name = models.CharField(max_length=150, blank=True, default="")
    verified_at = models.DateTimeField(null=True, blank=True)
    remarks = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "hr_staff_attendance_register"
        ordering = ["-attendance_date", "staff__employee_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "staff", "attendance_date"],
                name="uq_hr_staff_att_reg_school_staff_date",
            )
        ]
