"""
VidyaFloww Atomic Fee Collection, Immutable Receipt Reversal,
Configurable Fee Invoice Generation & Idempotent Late Fine Services
"""

import calendar
from datetime import date, timedelta
from decimal import Decimal
import re
import uuid

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import status

from common.exceptions import ConflictError, VidyaFlowError
from modules.academics.models import AcademicSession, GradeClass
from modules.students.models import Student
from platform_services.audit.services import record_audit_event
from .models import (
    FeeReceipt,
    FeeStructure,
    FeeTransaction,
    ScholarshipGrant,
    StudentFeeInvoice,
)


def _sync_student_fee_summary(student: Student | None) -> None:
    if not student:
        return
    unpaid_qs = StudentFeeInvoice.objects.filter(
        school_id=student.school_id,
        student_id=student.id,
        due_amount_inr__gt=Decimal("0.00"),
    )
    total_due = unpaid_qs.aggregate(total=Sum("due_amount_inr"))["total"] or Decimal("0.00")
    has_overdue = unpaid_qs.filter(status=StudentFeeInvoice.Status.OVERDUE).exists()
    student.fee_dues_inr = total_due
    if total_due <= Decimal("0.00"):
        student.fee_status = "Paid"
    elif has_overdue:
        student.fee_status = "Overdue"
    else:
        student.fee_status = "Pending"
    student.save(update_fields=["fee_dues_inr", "fee_status", "updated_at"])


def _recalculate_invoice_status(invoice: StudentFeeInvoice, *, preserve_overdue: bool = False) -> None:
    total_payable = (invoice.net_assessed_fee_inr or Decimal("0.00")) + (
        invoice.late_fine_inr or Decimal("0.00")
    )
    invoice.due_amount_inr = max(
        Decimal("0.00"), total_payable - (invoice.paid_amount_inr or Decimal("0.00"))
    )
    today = timezone.localdate()
    if invoice.due_amount_inr <= Decimal("0.00"):
        invoice.status = StudentFeeInvoice.Status.CLEARED
    elif (
        (invoice.due_date is not None and today > invoice.due_date)
        or (invoice.late_fine_inr and invoice.late_fine_inr > Decimal("0.00"))
        or (preserve_overdue and invoice.status == StudentFeeInvoice.Status.OVERDUE)
    ):
        invoice.status = StudentFeeInvoice.Status.OVERDUE
    else:
        invoice.status = StudentFeeInvoice.Status.PENDING

    invoice.save(
        update_fields=[
            "paid_amount_inr",
            "due_amount_inr",
            "late_fine_inr",
            "late_fine_assessed_at",
            "status",
            "updated_at",
        ]
    )

    if invoice.student_id:
        _sync_student_fee_summary(invoice.student)


@transaction.atomic
def collect_fee_payment(
    *,
    invoice: StudentFeeInvoice,
    actor_membership,
    amount_inr: Decimal,
    receipt_number: str,
    payment_mode: str = "UPI / QR Code",
    period_label: str = "Installment Payment",
    idempotency_key: str | None = None,
) -> tuple[FeeReceipt, bool]:
    """
    Atomically issues a FeeReceipt + FeeTransaction(CREDIT_COLLECTION) and updates the invoice balance.
    If `idempotency_key` has already been processed for this school, returns `(existing_receipt, False)`
    without double-crediting the invoice.
    """
    if idempotency_key:
        existing_receipt = FeeReceipt.objects.filter(
            school=invoice.school, idempotency_key=idempotency_key
        ).first()
        if existing_receipt:
            if existing_receipt.invoice_id != invoice.pk or existing_receipt.amount_inr != amount_inr:
                raise VidyaFlowError(
                    message="This payment identifier is already assigned to a different payment.",
                    code="PAYMENT_IDENTIFIER_CONFLICT",
                    status_code=status.HTTP_409_CONFLICT,
                )
            return existing_receipt, False

    # Lock invoice row to guard against concurrent double-collection races
    invoice = StudentFeeInvoice.objects.select_for_update(of=("self",)).select_related("school", "branch", "student").get(pk=invoice.pk)

    if idempotency_key:
        existing_receipt = FeeReceipt.objects.filter(
            school=invoice.school, idempotency_key=idempotency_key
        ).first()
        if existing_receipt:
            if existing_receipt.invoice_id != invoice.pk or existing_receipt.amount_inr != amount_inr:
                raise VidyaFlowError(
                    message="This payment identifier is already assigned to a different payment.",
                    code="PAYMENT_IDENTIFIER_CONFLICT",
                    status_code=status.HTTP_409_CONFLICT,
                )
            return existing_receipt, False

    if amount_inr <= Decimal("0.00"):
        raise VidyaFlowError(
            message="Payment amount must be greater than zero.",
            code="INVALID_PAYMENT_AMOUNT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if amount_inr > invoice.due_amount_inr:
        raise VidyaFlowError(
            message=f"Payment amount ({amount_inr}) exceeds current invoice due balance ({invoice.due_amount_inr}).",
            code="OVERPAYMENT_NOT_ALLOWED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    actor_id = actor_membership.user_id if actor_membership else None
    actor_name = actor_membership.user.full_name if actor_membership else "Payment Gateway"

    receipt = FeeReceipt.objects.create(
        school=invoice.school,
        branch=invoice.branch,
        created_by_id=actor_id,
        receipt_number=receipt_number,
        invoice=invoice,
        admission_number=invoice.admission_number,
        student_name=invoice.student_name,
        amount_inr=amount_inr,
        payment_mode=payment_mode,
        period_label=period_label,
        cashier_name=actor_name,
        status=FeeReceipt.Status.ISSUED,
        idempotency_key=idempotency_key,
    )

    FeeTransaction.objects.create(
        school=invoice.school,
        branch=invoice.branch,
        created_by_id=actor_id,
        invoice=invoice,
        receipt=receipt,
        transaction_type=FeeTransaction.TransactionType.CREDIT_COLLECTION,
        amount_inr=amount_inr,
        narration=f"Fee collection via {payment_mode} ({receipt.receipt_number})",
    )

    invoice.paid_amount_inr += amount_inr
    _recalculate_invoice_status(invoice, preserve_overdue=True)

    record_audit_event(
        school_id=invoice.school_id,
        tenant_id=invoice.school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_membership.user_type if actor_membership else "WEBHOOK",
        category="Finance",
        action="FEE_PAYMENT_COLLECTED",
        target_type="FeeReceipt",
        target_id=str(receipt.id),
        metadata={
            "receipt_number": receipt.receipt_number,
            "admission_number": invoice.admission_number,
            "amount_inr": str(amount_inr),
        },
    )
    return receipt, True


@transaction.atomic
def reverse_fee_receipt(
    *,
    receipt: FeeReceipt,
    actor_membership,
    reason: str,
) -> FeeReceipt:
    """
    Enforces Master Prompt Part 10.6:
    Paid receipts are never deleted; reversals create a compensating debit transaction,
    mark the receipt REVERSED, and restore the student invoice due balance.
    """
    if receipt.status == FeeReceipt.Status.REVERSED:
        raise ConflictError(
            message=f"Receipt '{receipt.receipt_number}' has already been reversed.",
            code="RECEIPT_ALREADY_REVERSED",
        )

    if not reason.strip():
        raise VidyaFlowError(
            message="A reversal reason is required for financial audit compliance.",
            code="REVERSAL_REASON_REQUIRED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    receipt.status = FeeReceipt.Status.REVERSED
    receipt.reversal_reason = reason.strip()
    receipt.reversed_by_id = actor_membership.user_id
    receipt.reversed_at = timezone.now()
    receipt.updated_by_id = actor_membership.user_id
    receipt.save(
        update_fields=["status", "reversal_reason", "reversed_by_id", "reversed_at", "updated_by_id", "updated_at"]
    )

    invoice = receipt.invoice
    FeeTransaction.objects.create(
        school=receipt.school,
        branch=receipt.branch,
        created_by_id=actor_membership.user_id,
        invoice=invoice,
        receipt=receipt,
        transaction_type=FeeTransaction.TransactionType.DEBIT_REVERSAL,
        amount_inr=-receipt.amount_inr,
        narration=f"Reversal of {receipt.receipt_number}: {reason.strip()}",
    )

    invoice.paid_amount_inr = max(Decimal("0.00"), invoice.paid_amount_inr - receipt.amount_inr)
    _recalculate_invoice_status(invoice, preserve_overdue=False)

    record_audit_event(
        school_id=receipt.school_id,
        tenant_id=receipt.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="FEE_RECEIPT_REVERSED",
        target_type="FeeReceipt",
        target_id=str(receipt.id),
        status="Warning",
        metadata={
            "receipt_number": receipt.receipt_number,
            "reversed_amount_inr": str(receipt.amount_inr),
            "reason": reason.strip(),
        },
    )
    return receipt


def compute_due_date_for_structure(
    structure: FeeStructure,
    *,
    explicit_due_date: date | None = None,
    reference_date: date | None = None,
) -> date:
    if explicit_due_date is not None:
        return explicit_due_date
    ref = reference_date or timezone.localdate()
    last_day = calendar.monthrange(ref.year, ref.month)[1]
    day = min(max(1, int(structure.due_day_of_month or 10)), last_day)
    return date(ref.year, ref.month, day)


@transaction.atomic
def generate_invoices_for_structure(
    *,
    structure: FeeStructure,
    actor_membership,
    period_label: str,
    due_date: date | None = None,
    academic_session: AcademicSession | None = None,
    branch=None,
    allowed_student_ids: set | None = None,
) -> dict:
    """
    Bulk-generates StudentFeeInvoice rows for eligible active students in the
    structure's grade_class (or grade_class_label) and active branch/session.
    Applies active ScholarshipGrant waivers and skips duplicates for `(school, student, period_label)`.
    """
    if not structure.is_active:
        raise ConflictError(
            message="Archived fee structures cannot generate new invoices.",
            code="ARCHIVED_FEE_STRUCTURE",
        )

    clean_period = (period_label or "").strip()
    if not clean_period:
        raise VidyaFlowError(
            message="period_label is required for invoice generation.",
            code="PERIOD_LABEL_REQUIRED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    school = structure.school
    target_branch = branch or structure.branch
    target_branch_id = target_branch.id if target_branch else None
    resolved_session = (
        academic_session
        or structure.academic_session
        or AcademicSession.objects.for_school(school.id).filter(is_current=True).first()
    )
    resolved_due_date = compute_due_date_for_structure(structure, explicit_due_date=due_date)

    students_qs = (
        Student.objects.for_school(school.id)
        .for_branch(target_branch_id)
        .filter(status=Student.Status.ACTIVE)
    )
    if allowed_student_ids is not None:
        students_qs = students_qs.filter(id__in=allowed_student_ids)

    if structure.grade_class_id:
        students_qs = students_qs.filter(current_grade_class_id=structure.grade_class_id)
    else:
        matched_gc = GradeClass.objects.for_school(school.id).filter(
            name__iexact=structure.grade_class_label
        ).first()
        if matched_gc:
            students_qs = students_qs.filter(
                Q(current_grade_class_id=matched_gc.id)
                | Q(
                    current_grade_class__isnull=True,
                    class_section_label__iexact=structure.grade_class_label,
                )
                | Q(
                    current_grade_class__isnull=True,
                    class_section_label__istartswith=f"{structure.grade_class_label}-",
                )
            )
        else:
            students_qs = students_qs.filter(
                Q(class_section_label__iexact=structure.grade_class_label)
                | Q(class_section_label__istartswith=f"{structure.grade_class_label}-")
            )

    eligible_students = list(students_qs.order_by("admission_number"))
    existing_student_ids = set(
        StudentFeeInvoice.objects.filter(
            school=school,
            period_label=clean_period,
            student_id__in=[s.id for s in eligible_students],
        ).values_list("student_id", flat=True)
    )

    divisors = {
        FeeStructure.BillingFrequency.MONTHLY: Decimal("12"),
        FeeStructure.BillingFrequency.QUARTERLY: Decimal("4"),
        FeeStructure.BillingFrequency.TERM: Decimal("2"),
        FeeStructure.BillingFrequency.ANNUAL: Decimal("1"),
    }
    divisor = divisors.get(structure.billing_frequency, Decimal("1"))
    period_gross = structure.compute_period_gross()

    adm_numbers = [s.admission_number for s in eligible_students]
    active_grants = list(
        ScholarshipGrant.objects.filter(
            school=school,
            status=ScholarshipGrant.Status.ACTIVE,
        ).filter(Q(student_id__in=[s.id for s in eligible_students]) | Q(admission_number__in=adm_numbers))
    )

    period_slug = re.sub(r"[^A-Z0-9]+", "-", clean_period.upper()).strip("-")[:16] or "BILL"
    code_prefix = re.sub(r"[^A-Z0-9]+", "", (structure.structure_code or "FEE").upper())[:8] or "FEE"
    today = timezone.localdate()
    plan_label = structure.get_billing_frequency_display()

    created_invoices: list[StudentFeeInvoice] = []
    skipped_count = 0

    for stu in eligible_students:
        if stu.id in existing_student_ids:
            skipped_count += 1
            continue

        total_relief = Decimal("0.00")
        for grant in active_grants:
            matches = grant.student_id == stu.id or (
                grant.student_id is None and grant.admission_number == stu.admission_number
            )
            if not matches:
                continue
            if grant.waiver_amount_inr and grant.waiver_amount_inr > Decimal("0.00"):
                total_relief += (grant.waiver_amount_inr / divisor).quantize(Decimal("0.01"))
            elif grant.waiver_pct > 0:
                total_relief += (period_gross * Decimal(grant.waiver_pct) / Decimal("100")).quantize(
                    Decimal("0.01")
                )

        relief = min(period_gross, total_relief).quantize(Decimal("0.01"))
        net_assessed = max(Decimal("0.00"), period_gross - relief).quantize(Decimal("0.01"))
        inv_status = (
            StudentFeeInvoice.Status.CLEARED
            if net_assessed <= Decimal("0.00")
            else (
                StudentFeeInvoice.Status.OVERDUE
                if resolved_due_date < today
                else StudentFeeInvoice.Status.PENDING
            )
        )

        adm_slug = re.sub(r"[^A-Z0-9]+", "", stu.admission_number.upper())[-10:] or "STU"
        base_inv_no = f"INV-{code_prefix}-{period_slug}-{adm_slug}"[:44]
        inv_no = base_inv_no
        if StudentFeeInvoice.objects.filter(school=school, invoice_number=inv_no).exists():
            inv_no = f"{base_inv_no[:39]}-{uuid.uuid4().hex[:4].upper()}"

        invoice = StudentFeeInvoice.objects.create(
            school=school,
            branch=stu.branch or target_branch,
            created_by_id=actor_membership.user_id,
            invoice_number=inv_no,
            student=stu,
            fee_structure=structure,
            academic_session=resolved_session,
            admission_number=stu.admission_number,
            student_name=stu.full_name,
            class_section_label=stu.class_section_label or structure.grade_class_label,
            payment_plan=plan_label,
            period_label=clean_period,
            due_date=resolved_due_date,
            gross_fee_inr=period_gross,
            scholarship_relief_inr=relief,
            net_assessed_fee_inr=net_assessed,
            late_fine_inr=Decimal("0.00"),
            paid_amount_inr=Decimal("0.00"),
            due_amount_inr=net_assessed,
            status=inv_status,
        )
        _sync_student_fee_summary(stu)
        created_invoices.append(invoice)

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="FEE_INVOICES_GENERATED",
        target_type="FeeStructure",
        target_id=str(structure.id),
        metadata={
            "period_label": clean_period,
            "due_date": resolved_due_date.isoformat(),
            "created_count": len(created_invoices),
            "skipped_count": skipped_count,
        },
    )

    return {
        "created_invoices": created_invoices,
        "created_count": len(created_invoices),
        "skipped_count": skipped_count,
        "period_label": clean_period,
        "due_date": resolved_due_date.isoformat(),
    }


@transaction.atomic
def assess_late_fine(
    *,
    invoice: StudentFeeInvoice,
    actor_membership,
    amount_inr: Decimal | None = None,
    idempotency_key: str | None = None,
    force_overdue: bool = False,
    as_of_date: date | None = None,
    narration: str = "",
) -> tuple[FeeTransaction, bool]:
    """
    Conservative, opt-in, idempotent late fine assessment.
    - Never erases existing payments or receipts.
    - Rejects cleared invoices and invoices within due date / grace period (unless force_overdue=True).
    - Respects FeeStructure late fine policy and cap.
    - Appends an immutable FeeTransaction(DEBIT_LATE_FINE, receipt=None) and logs an AuditEvent.
    """
    assessment_date = as_of_date or timezone.localdate()

    if idempotency_key is not None:
        clean_key = idempotency_key.strip()
        if not clean_key:
            raise VidyaFlowError(
                message="idempotency_key cannot be blank.",
                code="INVALID_IDEMPOTENCY_KEY",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
    else:
        clean_key = f"late-fine:{invoice.id}:{assessment_date.isoformat()}"

    existing_tx = FeeTransaction.objects.filter(
        school=invoice.school, idempotency_key=clean_key
    ).first()
    if existing_tx:
        if (
            existing_tx.invoice_id != invoice.id
            or existing_tx.transaction_type != FeeTransaction.TransactionType.DEBIT_LATE_FINE
        ):
            raise ConflictError(
                message="Idempotency key is already bound to a different financial transaction.",
                code="IDEMPOTENCY_KEY_CONFLICT",
            )
        return existing_tx, False

    if (
        invoice.status == StudentFeeInvoice.Status.CLEARED
        or invoice.due_amount_inr <= Decimal("0.00")
    ):
        raise VidyaFlowError(
            message="Cannot assess a late fine on an already cleared invoice.",
            code="INVOICE_ALREADY_CLEARED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    structure = invoice.fee_structure
    grace_days = int(structure.late_fine_grace_days) if structure else 0

    if not force_overdue:
        if invoice.due_date is None:
            raise VidyaFlowError(
                message="Invoice has no due date; automatic late fine assessment requires a due date or force_overdue=True.",
                code="DUE_DATE_REQUIRED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        grace_cutoff = invoice.due_date + timedelta(days=grace_days)
        if assessment_date <= grace_cutoff:
            raise VidyaFlowError(
                message=f"Invoice is within the {grace_days}-day grace period until {grace_cutoff.isoformat()}.",
                code="WITHIN_GRACE_PERIOD",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if amount_inr is None and (not structure or not structure.late_fine_enabled):
            raise VidyaFlowError(
                message="Opt-in late fine policy is not enabled on this invoice's fee structure.",
                code="LATE_FINE_POLICY_DISABLED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    if amount_inr is not None:
        fine_amount = Decimal(str(amount_inr)).quantize(Decimal("0.01"))
        if fine_amount <= Decimal("0.00"):
            raise VidyaFlowError(
                message="Late fine amount must be greater than zero.",
                code="INVALID_LATE_FINE_AMOUNT",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
    else:
        if not structure or not structure.late_fine_enabled:
            raise VidyaFlowError(
                message="No active late fine policy or explicit fine amount was provided.",
                code="NO_LATE_FINE_POLICY",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if (structure.late_fine_amount_inr or Decimal("0.00")) <= Decimal("0.00"):
            raise VidyaFlowError(
                message="Configured late fine policy amount must be greater than zero.",
                code="INVALID_LATE_FINE_POLICY",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if structure.late_fine_type == FeeStructure.LateFineType.DAILY:
            if invoice.due_date is None:
                raise VidyaFlowError(
                    message="Due date is required to compute a daily late fine.",
                    code="DUE_DATE_REQUIRED",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            days_overdue = max(1, (assessment_date - (invoice.due_date + timedelta(days=grace_days))).days)
            fine_amount = (structure.late_fine_amount_inr * Decimal(days_overdue)).quantize(
                Decimal("0.01")
            )
        else:
            fine_amount = structure.late_fine_amount_inr.quantize(Decimal("0.01"))

        if structure.late_fine_cap_inr and structure.late_fine_cap_inr > Decimal("0.00"):
            remaining_cap = max(
                Decimal("0.00"),
                structure.late_fine_cap_inr - (invoice.late_fine_inr or Decimal("0.00")),
            )
            fine_amount = min(fine_amount, remaining_cap).quantize(Decimal("0.01"))
            if fine_amount <= Decimal("0.00"):
                raise VidyaFlowError(
                    message="Late fine cap has already been reached for this invoice.",
                    code="LATE_FINE_CAP_REACHED",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

    if structure and structure.late_fine_cap_inr and structure.late_fine_cap_inr > Decimal("0.00"):
        projected_fine = (invoice.late_fine_inr or Decimal("0.00")) + fine_amount
        if projected_fine > structure.late_fine_cap_inr:
            raise VidyaFlowError(
                message=f"Total late fine (₹{projected_fine}) exceeds policy cap (₹{structure.late_fine_cap_inr}).",
                code="LATE_FINE_EXCEEDS_CAP",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    actor_id = actor_membership.user_id if actor_membership else None
    actor_name = actor_membership.user.full_name if actor_membership else "Finance Desk"
    actor_role = actor_membership.user_type if actor_membership else "SYSTEM"

    tx = FeeTransaction.objects.create(
        school=invoice.school,
        branch=invoice.branch,
        created_by_id=actor_id,
        invoice=invoice,
        receipt=None,
        transaction_type=FeeTransaction.TransactionType.DEBIT_LATE_FINE,
        amount_inr=fine_amount,
        narration=narration.strip() or f"Late fine assessed for {invoice.invoice_number}",
        idempotency_key=clean_key,
    )

    invoice.late_fine_inr = (invoice.late_fine_inr or Decimal("0.00")) + fine_amount
    invoice.late_fine_assessed_at = timezone.now()
    invoice.status = StudentFeeInvoice.Status.OVERDUE
    _recalculate_invoice_status(invoice, preserve_overdue=True)

    record_audit_event(
        school_id=invoice.school_id,
        tenant_id=invoice.school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_role,
        category="Finance",
        action="LATE_FINE_ASSESSED",
        target_type="StudentFeeInvoice",
        target_id=str(invoice.id),
        status="Warning",
        metadata={
            "invoice_number": invoice.invoice_number,
            "admission_number": invoice.admission_number,
            "fine_amount_inr": str(fine_amount),
            "total_late_fine_inr": str(invoice.late_fine_inr),
            "idempotency_key": clean_key,
            "force_overdue": force_overdue,
        },
    )
    return tx, True
