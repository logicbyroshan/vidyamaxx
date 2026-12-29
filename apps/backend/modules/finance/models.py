"""
VidyaFloww Fees, Scholarships, Invoices & Immutable Financial Ledger Models
"""

from decimal import Decimal
from django.db import models
from django.utils import timezone
from common.exceptions import ForbiddenActionError
from common.models import TenantScopedModel


class FeeStructure(TenantScopedModel):
    """Per-class fee head schedule for an AcademicSession."""

    class BillingFrequency(models.TextChoices):
        MONTHLY = "monthly", "Monthly"
        QUARTERLY = "quarterly", "Quarterly"
        TERM = "term", "Term"
        ANNUAL = "annual", "Annual"

    class LateFineType(models.TextChoices):
        FLAT = "flat", "Flat"
        DAILY = "daily", "Daily"

    class GstMode(models.TextChoices):
        EXEMPT = "exempt", "GST Exempt"
        EXCLUSIVE = "exclusive", "GST Exclusive"
        INCLUSIVE = "inclusive", "GST Inclusive"

    academic_session = models.ForeignKey(
        "academics.AcademicSession", on_delete=models.SET_NULL, null=True, blank=True
    )
    grade_class = models.ForeignKey(
        "academics.GradeClass",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="fee_structures",
    )
    grade_class_label = models.CharField(max_length=60, default="Class 10")
    name = models.CharField(max_length=120, blank=True, default="")
    structure_code = models.CharField(max_length=50, blank=True, default="", db_index=True)
    billing_frequency = models.CharField(
        max_length=20,
        choices=BillingFrequency.choices,
        default=BillingFrequency.MONTHLY,
    )
    due_day_of_month = models.PositiveSmallIntegerField(default=10)
    base_tuition_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("42000.00"))
    lab_tech_fee_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("5000.00"))
    transport_fee_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("4500.00"))
    library_fee_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("2500.00"))
    fee_heads_json = models.JSONField(default=list, blank=True)
    charge_category = models.CharField(max_length=80, blank=True, default="Tuition & Academic")
    gst_rate_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    gst_mode = models.CharField(
        max_length=15,
        choices=GstMode.choices,
        default=GstMode.EXEMPT,
    )
    annual_total_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("54000.00"))

    # Opt-in late fine policy
    late_fine_enabled = models.BooleanField(default=False)
    late_fine_grace_days = models.PositiveSmallIntegerField(default=5)
    late_fine_type = models.CharField(
        max_length=15,
        choices=LateFineType.choices,
        default=LateFineType.FLAT,
    )
    late_fine_amount_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    late_fine_cap_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))

    is_active = models.BooleanField(default=True, db_index=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_fee_structure"
        ordering = ["grade_class_label"]

    def compute_annual_total(self) -> Decimal:
        standard = (
            (self.base_tuition_inr or Decimal("0.00"))
            + (self.lab_tech_fee_inr or Decimal("0.00"))
            + (self.transport_fee_inr or Decimal("0.00"))
            + (self.library_fee_inr or Decimal("0.00"))
        )
        custom = Decimal("0.00")
        for head in self.fee_heads_json or []:
            if isinstance(head, dict) and head.get("amount_inr") is not None:
                custom += Decimal(str(head["amount_inr"]))
        subtotal = standard + custom
        if self.gst_mode == self.GstMode.EXCLUSIVE and (self.gst_rate_pct or Decimal("0.00")) > Decimal("0.00"):
            gst = (subtotal * Decimal(str(self.gst_rate_pct)) / Decimal("100")).quantize(Decimal("0.01"))
            return (subtotal + gst).quantize(Decimal("0.01"))
        return subtotal.quantize(Decimal("0.01"))

    def compute_period_gross(self) -> Decimal:
        divisors = {
            self.BillingFrequency.MONTHLY: Decimal("12"),
            self.BillingFrequency.QUARTERLY: Decimal("4"),
            self.BillingFrequency.TERM: Decimal("2"),
            self.BillingFrequency.ANNUAL: Decimal("1"),
        }
        divisor = divisors.get(self.billing_frequency, Decimal("1"))
        return (self.compute_annual_total() / divisor).quantize(Decimal("0.01"))


class ScholarshipGrant(TenantScopedModel):
    """Student scholarship / fee concession grant (backs Student 360 Scholarship tab)."""

    class Status(models.TextChoices):
        PENDING = "Pending", "Pending"
        ACTIVE = "Active Disbursed", "Active Disbursed"
        REVOKED = "Revoked", "Revoked"

    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, null=True, blank=True, related_name="scholarships"
    )
    admission_number = models.CharField(max_length=50, db_index=True)
    student_name = models.CharField(max_length=150)
    scheme_name = models.CharField(max_length=180)
    category = models.CharField(max_length=60, default="Academic Merit")
    waiver_pct = models.PositiveSmallIntegerField(default=50)
    waiver_amount_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("21000.00"))
    funding_agency = models.CharField(max_length=180, default="VidyaFloww Foundation Trust")
    sanction_ref = models.CharField(max_length=80, blank=True, default="")
    status = models.CharField(max_length=30, choices=Status.choices, default=Status.ACTIVE)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_scholarship_grant"
        ordering = ["-created_at"]


class StudentFeeInvoice(TenantScopedModel):
    """Student fee ledger assessment (backs Student 360 Fees tab & Payments engine)."""

    class Status(models.TextChoices):
        CLEARED = "Cleared", "Cleared"
        PENDING = "Pending", "Pending"
        OVERDUE = "Overdue", "Overdue"

    invoice_number = models.CharField(max_length=50, db_index=True)
    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, null=True, blank=True, related_name="fee_invoices"
    )
    fee_structure = models.ForeignKey(
        FeeStructure,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="invoices",
    )
    academic_session = models.ForeignKey(
        "academics.AcademicSession",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="fee_invoices",
    )
    admission_number = models.CharField(max_length=50, db_index=True)
    student_name = models.CharField(max_length=150)
    class_section_label = models.CharField(max_length=40, default="10-A")
    payment_plan = models.CharField(max_length=60, default="Monthly Installments")
    period_label = models.CharField(max_length=100, blank=True, default="", db_index=True)
    due_date = models.DateField(null=True, blank=True, db_index=True)
    gross_fee_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("54000.00"))
    scholarship_relief_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    net_assessed_fee_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("54000.00"))
    late_fine_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    late_fine_assessed_at = models.DateTimeField(null=True, blank=True)
    paid_amount_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    due_amount_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("54000.00"))
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)

    class Meta:
        db_table = "finance_student_invoice"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["school", "status", "due_date"], name="idx_fin_inv_school_stat_due"),
            models.Index(fields=["school", "student", "status"], name="idx_fin_inv_school_stu_stat"),
        ]
        constraints = [
            models.UniqueConstraint(fields=["school", "invoice_number"], name="uq_fin_invoice_school_no")
        ]


class FeeReceipt(TenantScopedModel):
    """
    Immutable fee payment receipt.
    Cannot be deleted; corrections require `reverse_fee_receipt` (Master Prompt Part 10.6).
    """

    class Status(models.TextChoices):
        ISSUED = "ISSUED", "Issued"
        REVERSED = "REVERSED", "Reversed"

    receipt_number = models.CharField(max_length=50, db_index=True)
    invoice = models.ForeignKey(StudentFeeInvoice, on_delete=models.PROTECT, related_name="receipts")
    admission_number = models.CharField(max_length=50, db_index=True)
    student_name = models.CharField(max_length=150)
    amount_inr = models.DecimalField(max_digits=12, decimal_places=2)
    payment_mode = models.CharField(max_length=50, default="UPI / QR Code")
    period_label = models.CharField(max_length=100, default="Installment Payment")
    cashier_name = models.CharField(max_length=150, default="Accounts Desk")
    paid_at = models.DateTimeField(default=timezone.now)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ISSUED)
    reversal_reason = models.CharField(max_length=255, blank=True, default="")
    reversed_by_id = models.UUIDField(null=True, blank=True)
    reversed_at = models.DateTimeField(null=True, blank=True)
    idempotency_key = models.CharField(max_length=100, null=True, blank=True, db_index=True)

    class Meta:
        db_table = "finance_fee_receipt"
        ordering = ["-paid_at"]
        constraints = [
            models.UniqueConstraint(fields=["school", "receipt_number"], name="uq_fin_receipt_school_no")
        ]

    def delete(self, *args, **kwargs):
        raise ForbiddenActionError(
            message="Financial receipts are immutable and cannot be deleted. Use the reversal endpoint.",
            code="IMMUTABLE_FINANCIAL_RECORD",
        )


class FeeTransaction(TenantScopedModel):
    """Append-only double-entry financial transaction ledger row."""

    class TransactionType(models.TextChoices):
        CREDIT_COLLECTION = "CREDIT_COLLECTION", "Credit (Fee Collection)"
        DEBIT_REVERSAL = "DEBIT_REVERSAL", "Debit (Receipt Reversal)"
        DEBIT_LATE_FINE = "DEBIT_LATE_FINE", "Debit (Late Fine Assessment)"

    invoice = models.ForeignKey(StudentFeeInvoice, on_delete=models.PROTECT, related_name="transactions")
    receipt = models.ForeignKey(
        FeeReceipt,
        on_delete=models.PROTECT,
        related_name="transactions",
        null=True,
        blank=True,
    )
    transaction_type = models.CharField(max_length=25, choices=TransactionType.choices)
    amount_inr = models.DecimalField(max_digits=12, decimal_places=2)
    narration = models.CharField(max_length=255)
    idempotency_key = models.CharField(max_length=120, null=True, blank=True, db_index=True)

    class Meta:
        db_table = "finance_fee_transaction"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "idempotency_key"],
                condition=models.Q(idempotency_key__isnull=False),
                name="uq_fin_txn_school_idempotency",
            )
        ]

    def delete(self, *args, **kwargs):
        raise ForbiddenActionError(
            message="Financial ledger transactions are append-only and cannot be deleted.",
            code="IMMUTABLE_FINANCIAL_RECORD",
        )


class PaymentModeMaster(TenantScopedModel):
    """Editable school-scoped payment mode master (Cash, UPI, NEFT, Cheque, etc.)."""

    code = models.CharField(max_length=40, db_index=True)
    name = models.CharField(max_length=120)
    requires_reference = models.BooleanField(default=False)
    active = models.BooleanField(default=True, db_index=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "finance_payment_mode_master"
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "code"],
                name="uq_fin_payment_mode_school_code",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


class ConcessionTypeMaster(TenantScopedModel):
    """Editable school-scoped fee concession / scholarship type master."""

    class CalculationType(models.TextChoices):
        FLAT = "flat", "Flat"
        PERCENT = "percent", "Percent"

    code = models.CharField(max_length=40, db_index=True)
    name = models.CharField(max_length=120)
    calculation_type = models.CharField(
        max_length=12,
        choices=CalculationType.choices,
        default=CalculationType.FLAT,
    )
    default_value = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    requires_approval = models.BooleanField(default=False)
    active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "finance_concession_type_master"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "code"],
                name="uq_fin_concession_type_school_code",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


class ReceiptSetup(TenantScopedModel):
    """Per-school / per-branch fee receipt numbering and display configuration."""

    prefix = models.CharField(max_length=30, default="RCP")
    numbering_format = models.CharField(max_length=80, default="{PREFIX}-{YEAR}-{SEQ:05d}")
    starting_number = models.PositiveIntegerField(default=1)
    footer_terms = models.TextField(blank=True, default="Fees once paid are non-refundable unless approved by school management.")
    show_logo = models.BooleanField(default=True)
    show_signature = models.BooleanField(default=True)
    show_branch = models.BooleanField(default=True)

    class Meta:
        db_table = "finance_receipt_setup"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch"],
                condition=models.Q(branch__isnull=False),
                name="uq_fin_receipt_setup_school_branch",
            ),
            models.UniqueConstraint(
                fields=["school"],
                condition=models.Q(branch__isnull=True),
                name="uq_fin_receipt_setup_school_default",
            ),
        ]

    def format_sample_number(self, *, year: int | None = None, seq: int | None = None) -> str:
        eff_year = year or timezone.localdate().year
        eff_seq = seq if seq is not None else max(1, int(self.starting_number or 1))
        fmt = (self.numbering_format or "{PREFIX}-{YEAR}-{SEQ:05d}").strip()
        try:
            return fmt.format(
                PREFIX=(self.prefix or "RCP").strip().upper(),
                YEAR=eff_year,
                SEQ=eff_seq,
            )
        except Exception:
            return f"{(self.prefix or 'RCP').strip().upper()}-{eff_year}-{eff_seq:05d}"

    def __str__(self):
        scope = self.branch.code if self.branch_id else "DEFAULT"
        return f"ReceiptSetup({self.school.short_code}:{scope} -> {self.prefix})"
