"""
VidyaFloww Staff Master Creation & Payroll Ledger Services
"""

import calendar
from decimal import Decimal
import re

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import status

from common.exceptions import VidyaFlowError
from core.accounts.models import User
from core.permissions.models import ResponsibilityAssignmentHistory, StaffResponsibilityAssignment
from core.permissions.services import _snapshot
from core.users.models import Membership, UserType
from platform_services.audit.services import record_audit_event
from .models import PayrollRun, Payslip, PayslipLineItem, StaffLifecycleEvent, StaffProfile

ZERO = Decimal("0.00")
TWO_PLACES = Decimal("0.01")


def _quantize(amount: Decimal) -> Decimal:
    return Decimal(amount).quantize(TWO_PLACES)


def _branch_filter(queryset, branch):
    if branch is not None:
        return queryset.filter(branch=branch)
    return queryset.filter(branch__isnull=True)


def _build_payslip_number(*, school, branch, period_year: int, period_month: int, employee_code: str) -> str:
    branch_token = re.sub(r"[^A-Za-z0-9]", "", (branch.code if branch else "HQ").upper())[:8] or "HQ"
    emp_token = re.sub(r"[^A-Za-z0-9]", "", (employee_code or "STAFF").upper())[:16] or "STAFF"
    base_number = f"PAY-{period_year}{period_month:02d}-{branch_token}-{emp_token}"
    candidate = base_number[:64]
    suffix = 2
    while Payslip.objects.filter(school=school, payslip_number=candidate).exists():
        tail = f"-{suffix}"
        candidate = f"{base_number[:64 - len(tail)]}{tail}"
        suffix += 1
    return candidate


def _assert_draft_run(payroll_run: PayrollRun):
    if payroll_run.status != PayrollRun.Status.DRAFT:
        raise VidyaFlowError(
            message="This payroll run is finalized and locked against further edits.",
            code="PAYROLL_RUN_FINALIZED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


def _assert_draft_payslip(payslip: Payslip):
    if payslip.status != Payslip.Status.DRAFT or payslip.payroll_run.status != PayrollRun.Status.DRAFT:
        raise VidyaFlowError(
            message="Finalized payslips cannot be modified.",
            code="PAYROLL_RUN_FINALIZED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


def recalculate_payroll_run(payroll_run: PayrollRun) -> PayrollRun:
    aggregates = payroll_run.payslips.aggregate(
        gross=Sum("total_earnings_inr"),
        deductions=Sum("total_deductions_inr"),
        net=Sum("net_pay_inr"),
    )
    payroll_run.total_staff_count = payroll_run.payslips.count()
    payroll_run.total_gross_inr = _quantize(aggregates["gross"] or ZERO)
    payroll_run.total_deductions_inr = _quantize(aggregates["deductions"] or ZERO)
    payroll_run.total_net_pay_inr = _quantize(aggregates["net"] or ZERO)
    payroll_run.save(
        update_fields=[
            "total_staff_count",
            "total_gross_inr",
            "total_deductions_inr",
            "total_net_pay_inr",
            "updated_at",
        ]
    )
    return payroll_run


def recalculate_payslip(payslip: Payslip, *, update_run: bool = True) -> Payslip:
    earnings_extra = (
        payslip.line_items.filter(item_type=PayslipLineItem.ItemType.EARNING).aggregate(
            total=Sum("amount_inr")
        )["total"]
        or ZERO
    )
    deductions_total = (
        payslip.line_items.filter(item_type=PayslipLineItem.ItemType.DEDUCTION).aggregate(
            total=Sum("amount_inr")
        )["total"]
        or ZERO
    )

    total_earnings = _quantize(payslip.base_salary_inr + earnings_extra)
    total_deductions = _quantize(deductions_total)
    net_pay = _quantize(total_earnings - total_deductions)
    if net_pay < ZERO:
        raise VidyaFlowError(
            message="Total deductions cannot exceed total earnings for a payslip.",
            code="NEGATIVE_NET_PAY",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    payslip.total_earnings_inr = total_earnings
    payslip.total_deductions_inr = total_deductions
    payslip.net_pay_inr = net_pay
    payslip.save(
        update_fields=[
            "total_earnings_inr",
            "total_deductions_inr",
            "net_pay_inr",
            "updated_at",
        ]
    )
    if update_run:
        recalculate_payroll_run(payslip.payroll_run)
    return payslip


@transaction.atomic
def create_payroll_run(
    *,
    school,
    branch,
    actor_membership,
    period_year: int,
    period_month: int,
    notes: str = "",
    staff_ids=None,
) -> PayrollRun:
    if not (2000 <= period_year <= 2100):
        raise VidyaFlowError(
            message="Payroll period year must be between 2000 and 2100.",
            code="INVALID_PAYROLL_PERIOD",
            status_code=status.HTTP_400_BAD_REQUEST,
            errors={"period_year": ["Enter a valid year between 2000 and 2100."]},
        )
    if not (1 <= period_month <= 12):
        raise VidyaFlowError(
            message="Payroll period month must be between 1 and 12.",
            code="INVALID_PAYROLL_PERIOD",
            status_code=status.HTTP_400_BAD_REQUEST,
            errors={"period_month": ["Enter a valid month between 1 and 12."]},
        )

    existing = _branch_filter(
        PayrollRun.objects.for_school(school.id).filter(
            period_year=period_year,
            period_month=period_month,
        ),
        branch,
    )
    if existing.exists():
        raise VidyaFlowError(
            message="A payroll run already exists for this period in the active branch.",
            code="DUPLICATE_PAYROLL_RUN",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    staff_qs = _branch_filter(StaffProfile.objects.for_school(school.id), branch)
    if staff_ids is not None:
        requested_ids = list(dict.fromkeys(staff_ids))
        matched_staff = list(staff_qs.filter(id__in=requested_ids).order_by("employee_code", "full_name"))
        if len(matched_staff) != len(requested_ids):
            raise VidyaFlowError(
                message="One or more selected staff members do not belong to this school and branch.",
                code="INVALID_STAFF_SCOPE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        eligible_staff = matched_staff
    else:
        eligible_staff = list(
            staff_qs.exclude(
                employment_status__in=[
                    StaffProfile.EmploymentStatus.RESIGNED,
                    StaffProfile.EmploymentStatus.EXITED,
                ]
            ).order_by("employee_code", "full_name")
        )

    period_label = f"{calendar.month_name[period_month]} {period_year}"
    payroll_run = PayrollRun.objects.create(
        school=school,
        branch=branch,
        created_by_id=actor_membership.user_id,
        updated_by_id=actor_membership.user_id,
        period_year=period_year,
        period_month=period_month,
        period_label=period_label,
        status=PayrollRun.Status.DRAFT,
        notes=(notes or "").strip(),
    )

    for staff in eligible_staff:
        base_salary = _quantize(staff.base_salary_inr or ZERO)
        if base_salary < ZERO:
            base_salary = ZERO
        Payslip.objects.create(
            school=school,
            branch=branch,
            created_by_id=actor_membership.user_id,
            updated_by_id=actor_membership.user_id,
            payroll_run=payroll_run,
            staff=staff,
            payslip_number=_build_payslip_number(
                school=school,
                branch=branch,
                period_year=period_year,
                period_month=period_month,
                employee_code=staff.employee_code,
            ),
            employee_code=staff.employee_code,
            staff_name=staff.full_name,
            designation_title=staff.designation_title,
            department_name=staff.department_name,
            bank_account_masked=staff.bank_account_masked,
            base_salary_inr=base_salary,
            total_earnings_inr=base_salary,
            total_deductions_inr=ZERO,
            net_pay_inr=base_salary,
            status=Payslip.Status.DRAFT,
        )

    recalculate_payroll_run(payroll_run)

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="PAYROLL_RUN_CREATED",
        target_type="PayrollRun",
        target_id=str(payroll_run.id),
        metadata={
            "period_label": payroll_run.period_label,
            "branch_id": str(branch.id) if branch else None,
            "staff_count": payroll_run.total_staff_count,
            "total_net_pay_inr": str(payroll_run.total_net_pay_inr),
        },
    )
    return payroll_run


@transaction.atomic
def add_payslip_to_run(
    *,
    payroll_run: PayrollRun,
    staff: StaffProfile,
    actor_membership,
    base_salary_inr: Decimal | None = None,
    remarks: str = "",
) -> Payslip:
    payroll_run = PayrollRun.objects.select_for_update().get(pk=payroll_run.pk)
    _assert_draft_run(payroll_run)

    if staff.school_id != payroll_run.school_id or staff.branch_id != payroll_run.branch_id:
        raise VidyaFlowError(
            message="Staff member must belong to the same school and branch as the payroll run.",
            code="INVALID_STAFF_SCOPE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if Payslip.objects.filter(payroll_run=payroll_run, staff=staff).exists():
        raise VidyaFlowError(
            message="A payslip for this staff member already exists in this payroll run.",
            code="DUPLICATE_PAYSLIP",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    base_amount = _quantize(staff.base_salary_inr if base_salary_inr is None else base_salary_inr)
    if base_amount < ZERO:
        raise VidyaFlowError(
            message="Base salary cannot be negative.",
            code="INVALID_AMOUNT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    payslip = Payslip.objects.create(
        school=payroll_run.school,
        branch=payroll_run.branch,
        created_by_id=actor_membership.user_id,
        updated_by_id=actor_membership.user_id,
        payroll_run=payroll_run,
        staff=staff,
        payslip_number=_build_payslip_number(
            school=payroll_run.school,
            branch=payroll_run.branch,
            period_year=payroll_run.period_year,
            period_month=payroll_run.period_month,
            employee_code=staff.employee_code,
        ),
        employee_code=staff.employee_code,
        staff_name=staff.full_name,
        designation_title=staff.designation_title,
        department_name=staff.department_name,
        bank_account_masked=staff.bank_account_masked,
        base_salary_inr=base_amount,
        total_earnings_inr=base_amount,
        total_deductions_inr=ZERO,
        net_pay_inr=base_amount,
        remarks=(remarks or "").strip(),
        status=Payslip.Status.DRAFT,
    )
    recalculate_payroll_run(payroll_run)

    record_audit_event(
        school_id=payroll_run.school_id,
        tenant_id=payroll_run.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="PAYSLIP_ADDED",
        target_type="Payslip",
        target_id=str(payslip.id),
        metadata={"payroll_run_id": str(payroll_run.id), "employee_code": payslip.employee_code},
    )
    return payslip


def _lock_payslip(payslip):
    # Finalization takes locks in this same order. Serialize totals across sibling slips.
    run = PayrollRun.objects.select_for_update().get(pk=payslip.payroll_run_id)
    locked = Payslip.objects.select_for_update().get(pk=payslip.pk, payroll_run=run)
    locked.payroll_run = run
    return locked


@transaction.atomic
def update_payslip(
    *,
    payslip: Payslip,
    actor_membership,
    base_salary_inr: Decimal | None = None,
    remarks: str | None = None,
) -> Payslip:
    payslip = _lock_payslip(payslip)
    _assert_draft_payslip(payslip)

    update_fields = ["updated_by_id", "updated_at"]
    payslip.updated_by_id = actor_membership.user_id

    if base_salary_inr is not None:
        base_amount = _quantize(base_salary_inr)
        if base_amount < ZERO:
            raise VidyaFlowError(
                message="Base salary cannot be negative.",
                code="INVALID_AMOUNT",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        payslip.base_salary_inr = base_amount
        update_fields.append("base_salary_inr")

    if remarks is not None:
        payslip.remarks = remarks.strip()
        update_fields.append("remarks")

    payslip.save(update_fields=update_fields)
    recalculate_payslip(payslip)

    record_audit_event(
        school_id=payslip.school_id,
        tenant_id=payslip.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="PAYSLIP_UPDATED",
        target_type="Payslip",
        target_id=str(payslip.id),
        metadata={
            "base_salary_inr": str(payslip.base_salary_inr),
            "net_pay_inr": str(payslip.net_pay_inr),
        },
    )
    return payslip


@transaction.atomic
def add_payslip_line_item(
    *,
    payslip: Payslip,
    actor_membership,
    item_type: str,
    label: str,
    amount_inr: Decimal,
    notes: str = "",
) -> PayslipLineItem:
    payslip = _lock_payslip(payslip)
    _assert_draft_payslip(payslip)

    if item_type not in (PayslipLineItem.ItemType.EARNING, PayslipLineItem.ItemType.DEDUCTION):
        raise VidyaFlowError(
            message="Line item type must be EARNING or DEDUCTION.",
            code="INVALID_LINE_ITEM_TYPE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    clean_label = (label or "").strip()
    if not clean_label:
        raise VidyaFlowError(
            message="Line item label is required.",
            code="INVALID_LINE_ITEM_LABEL",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    amount = _quantize(amount_inr)
    if amount <= ZERO:
        raise VidyaFlowError(
            message="Line item amount must be greater than zero.",
            code="INVALID_AMOUNT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if item_type == PayslipLineItem.ItemType.DEDUCTION and (payslip.net_pay_inr - amount) < ZERO:
        raise VidyaFlowError(
            message="Deduction amount cannot exceed the remaining net pay.",
            code="NEGATIVE_NET_PAY",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    line_item = PayslipLineItem.objects.create(
        school=payslip.school,
        branch=payslip.branch,
        created_by_id=actor_membership.user_id,
        updated_by_id=actor_membership.user_id,
        payslip=payslip,
        item_type=item_type,
        label=clean_label,
        amount_inr=amount,
        notes=(notes or "").strip(),
    )
    recalculate_payslip(payslip)

    record_audit_event(
        school_id=payslip.school_id,
        tenant_id=payslip.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="PAYSLIP_LINE_ITEM_ADDED",
        target_type="PayslipLineItem",
        target_id=str(line_item.id),
        metadata={
            "payslip_id": str(payslip.id),
            "item_type": item_type,
            "label": clean_label,
            "amount_inr": str(amount),
        },
    )
    return line_item


@transaction.atomic
def delete_payslip_line_item(*, line_item: PayslipLineItem, actor_membership) -> Payslip:
    payslip = _lock_payslip(line_item.payslip)
    if not payslip.line_items.filter(pk=line_item.pk).exists():
        raise VidyaFlowError(message="Item already removed.", code="ITEM_REMOVED", status_code=404)
    _assert_draft_payslip(payslip)

    item_id = str(line_item.id)
    item_type = line_item.item_type
    item_label = line_item.label
    item_amount = line_item.amount_inr

    if item_type == PayslipLineItem.ItemType.EARNING and (payslip.net_pay_inr - item_amount) < ZERO:
        raise VidyaFlowError(
            message="Removing this earning would make net pay negative. Remove deductions first.",
            code="NEGATIVE_NET_PAY",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    line_item.delete()
    recalculate_payslip(payslip)

    record_audit_event(
        school_id=payslip.school_id,
        tenant_id=payslip.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="PAYSLIP_LINE_ITEM_REMOVED",
        target_type="PayslipLineItem",
        target_id=item_id,
        metadata={
            "payslip_id": str(payslip.id),
            "item_type": item_type,
            "label": item_label,
            "amount_inr": str(item_amount),
        },
    )
    return payslip


@transaction.atomic
def delete_draft_payroll_run(*, payroll_run: PayrollRun, actor_membership) -> dict:
    payroll_run = PayrollRun.objects.select_for_update().select_related("school").get(pk=payroll_run.pk)
    _assert_draft_run(payroll_run)
    run_id = str(payroll_run.id)
    period_label = payroll_run.period_label
    staff_count = payroll_run.total_staff_count
    payroll_run.delete()
    record_audit_event(
        school_id=payroll_run.school_id,
        tenant_id=payroll_run.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="PAYROLL_RUN_DELETED",
        target_type="PayrollRun",
        target_id=run_id,
        metadata={"period_label": period_label, "staff_count": staff_count},
    )
    return {"id": run_id, "deleted": True, "period_label": period_label}


@transaction.atomic
def finalize_payroll_run(
    *,
    payroll_run: PayrollRun,
    actor_membership,
    notes: str | None = None,
) -> PayrollRun:
    payroll_run = PayrollRun.objects.select_for_update().select_related("school").get(pk=payroll_run.pk)
    if payroll_run.status == PayrollRun.Status.FINALIZED:
        raise VidyaFlowError(
            message="This payroll run has already been finalized.",
            code="PAYROLL_RUN_ALREADY_FINALIZED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    payslips = list(payroll_run.payslips.select_for_update().all())
    if not payslips:
        raise VidyaFlowError(
            message="Cannot finalize an empty payroll run with no payslips.",
            code="EMPTY_PAYROLL_RUN",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    now = timezone.now()
    for slip in payslips:
        recalculate_payslip(slip, update_run=False)
        slip.status = Payslip.Status.FINALIZED
        slip.finalized_at = now
        slip.updated_by_id = actor_membership.user_id
        slip.save(update_fields=["status", "finalized_at", "updated_by_id", "updated_at"])

    payroll_run.status = PayrollRun.Status.FINALIZED
    payroll_run.finalized_at = now
    payroll_run.finalized_by_id = actor_membership.user_id
    payroll_run.finalized_by_name = actor_membership.user.full_name
    payroll_run.updated_by_id = actor_membership.user_id
    if notes is not None:
        payroll_run.notes = notes.strip()
    payroll_run.save(
        update_fields=[
            "status",
            "finalized_at",
            "finalized_by_id",
            "finalized_by_name",
            "updated_by_id",
            "notes",
            "updated_at",
        ]
    )
    recalculate_payroll_run(payroll_run)

    record_audit_event(
        school_id=payroll_run.school_id,
        tenant_id=payroll_run.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="PAYROLL_RUN_FINALIZED",
        target_type="PayrollRun",
        target_id=str(payroll_run.id),
        metadata={
            "period_label": payroll_run.period_label,
            "staff_count": payroll_run.total_staff_count,
            "total_gross_inr": str(payroll_run.total_gross_inr),
            "total_deductions_inr": str(payroll_run.total_deductions_inr),
            "total_net_pay_inr": str(payroll_run.total_net_pay_inr),
        },
    )
    return payroll_run


@transaction.atomic
def create_staff_member(*, school, branch, actor_membership, validated_data: dict) -> StaffProfile:
    emp_code = validated_data["employee_code"].strip()
    if StaffProfile.all_objects.filter(school=school, employee_code__iexact=emp_code).exists():
        raise VidyaFlowError(
            message=f"Staff member with employee code '{emp_code}' already exists in this school.",
            code="DUPLICATE_EMPLOYEE_CODE",
            status_code=status.HTTP_400_BAD_REQUEST,
            errors={"employee_code": ["This employee code already exists."]},
        )

    email = (validated_data.get("email") or "").strip().lower() or None
    phone = (validated_data.get("phone") or "").strip() or None
    full_name = validated_data["full_name"].strip()

    user = None
    membership = None
    if email:
        user = User.objects.filter(email__iexact=email).first()
        if not user:
            user = User.objects.create_user(
                email=email,
                phone=phone if phone and not User.objects.filter(phone=phone).exists() else None,
                full_name=full_name,
                is_verified=True,
            )
        membership, _ = Membership.objects.get_or_create(
            user=user,
            tenant=school.tenant,
            school=school,
            user_type=UserType.TEACHER,
            defaults={"default_branch": branch, "is_active": True},
        )

    try:
        with transaction.atomic():
            staff = StaffProfile.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_membership.user_id,
                user=user,
                membership=membership,
                **validated_data,
            )
    except IntegrityError as exc:
        raise VidyaFlowError(
            message=f"Staff member with employee code '{emp_code}' already exists in this school.",
            code="DUPLICATE_EMPLOYEE_CODE",
            status_code=status.HTTP_400_BAD_REQUEST,
            errors={"employee_code": ["This employee code already exists."]},
        ) from exc

    StaffLifecycleEvent.objects.create(
        school=school,
        branch=branch,
        created_by_id=actor_membership.user_id,
        staff=staff,
        event_type=StaffLifecycleEvent.EventType.JOINED,
        title="Joined Institution",
        effective_date=staff.joining_date,
        remarks=f"Onboarded as {staff.designation_title} ({staff.department_name})",
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action="STAFF_PROFILE_CREATED",
        target_type="StaffProfile",
        target_id=str(staff.id),
        metadata={"employee_code": staff.employee_code, "full_name": staff.full_name},
    )
    return staff


@transaction.atomic
def add_staff_history_event(
    *,
    staff: StaffProfile,
    event_type: str,
    title: str = "",
    remarks: str = "",
    effective_date=None,
    metadata_json: dict | None = None,
    actor_membership=None,
) -> StaffLifecycleEvent:
    event = StaffLifecycleEvent.objects.create(
        school=staff.school,
        branch=staff.branch,
        created_by_id=actor_membership.user_id if actor_membership else None,
        staff=staff,
        event_type=event_type,
        title=(title or event_type.replace("_", " ").title())[:180],
        remarks=remarks,
        effective_date=effective_date or timezone.localdate(),
        metadata_json=metadata_json or {},
    )
    record_audit_event(
        school_id=staff.school_id,
        tenant_id=staff.school.tenant_id,
        actor_user_id=actor_membership.user_id if actor_membership else None,
        actor_name=actor_membership.user.full_name if actor_membership else "System",
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Settings",
        action=f"STAFF_{event_type}",
        target_type="StaffProfile",
        target_id=str(staff.id),
        metadata={"employee_code": staff.employee_code, "event_type": event_type, "title": event.title},
    )
    return event


@transaction.atomic
def record_staff_exit(
    *,
    staff: StaffProfile,
    actor_membership,
    exit_type: str,
    resignation_date=None,
    last_working_day=None,
    exit_reason: str = "",
    clearance_status: str = StaffProfile.ClearanceStatus.PENDING,
    exit_remarks: str = "",
    employment_status: str | None = None,
    deactivate_access: bool = True,
) -> StaffProfile:
    staff = StaffProfile.objects.select_for_update().select_related("school").get(pk=staff.pk)
    if resignation_date and last_working_day and last_working_day < resignation_date:
        raise VidyaFlowError(
            message="Last working day cannot be earlier than resignation date.",
            code="VALIDATION_ERROR",
            errors={"last_working_day": ["Last working day must be on or after resignation date."]},
        )

    target_status = employment_status or (
        StaffProfile.EmploymentStatus.RESIGNED
        if exit_type == StaffProfile.ExitType.RESIGNATION
        else StaffProfile.EmploymentStatus.EXITED
    )
    if target_status not in (StaffProfile.EmploymentStatus.RESIGNED, StaffProfile.EmploymentStatus.EXITED):
        raise VidyaFlowError(
            message="Exit employment status must be Resigned or Exited.",
            code="VALIDATION_ERROR",
        )

    now = timezone.now()
    staff.exit_type = exit_type
    staff.resignation_date = resignation_date
    staff.last_working_day = last_working_day
    staff.exit_reason = (exit_reason or "").strip()
    staff.clearance_status = clearance_status or StaffProfile.ClearanceStatus.PENDING
    staff.exit_remarks = (exit_remarks or "").strip()
    staff.exited_at = now
    staff.employment_status = target_status
    staff.updated_by_id = actor_membership.user_id
    staff.save(
        update_fields=[
            "exit_type",
            "resignation_date",
            "last_working_day",
            "exit_reason",
            "clearance_status",
            "exit_remarks",
            "exited_at",
            "employment_status",
            "updated_by_id",
            "updated_at",
        ]
    )

    deactivated_membership_ids: list[str] = []
    revoked_assignment_count = 0
    if deactivate_access:
        membership_ids = set()
        if staff.membership_id:
            membership_ids.add(staff.membership_id)
        if staff.user_id:
            for mid in Membership.objects.filter(
                user_id=staff.user_id,
                school_id=staff.school_id,
                user_type__in=[UserType.TEACHER, UserType.SCHOOL_EXECUTIVE],
                is_active=True,
            ).values_list("id", flat=True):
                membership_ids.add(mid)

        if membership_ids:
            active_mems = list(
                Membership.objects.filter(id__in=membership_ids, is_active=True)
            )
            for mem in active_mems:
                mem.is_active = False
                mem.deactivated_at = now
                mem.save(update_fields=["is_active", "deactivated_at", "updated_at"])
                deactivated_membership_ids.append(str(mem.id))

            active_assignments = list(
                StaffResponsibilityAssignment.objects.filter(
                    school_id=staff.school_id,
                    membership_id__in=membership_ids,
                    revoked_at__isnull=True,
                )
            )
            for assignment in active_assignments:
                assignment.revoked_at = now
                assignment.revoked_by_id = actor_membership.user_id
                assignment.save(update_fields=["revoked_at", "revoked_by_id", "updated_at"])
                ResponsibilityAssignmentHistory.objects.create(
                    school_id=staff.school_id,
                    assignment_id=assignment.id,
                    membership_id=assignment.membership_id,
                    event_type=ResponsibilityAssignmentHistory.EventType.REVOKED,
                    actor_user_id=actor_membership.user_id,
                    snapshot_json=_snapshot(assignment),
                )
                revoked_assignment_count += 1

    StaffLifecycleEvent.objects.create(
        school=staff.school,
        branch=staff.branch,
        created_by_id=actor_membership.user_id,
        staff=staff,
        event_type=StaffLifecycleEvent.EventType.EXIT_RECORDED,
        title=f"Exit Recorded ({exit_type})",
        effective_date=last_working_day or resignation_date or timezone.localdate(),
        remarks=staff.exit_reason or staff.exit_remarks or f"Clearance: {staff.clearance_status}",
        metadata_json={
            "exit_type": exit_type,
            "employment_status": target_status,
            "clearance_status": staff.clearance_status,
            "deactivate_access": deactivate_access,
            "deactivated_membership_ids": deactivated_membership_ids,
            "revoked_assignment_count": revoked_assignment_count,
        },
    )

    record_audit_event(
        school_id=staff.school_id,
        tenant_id=staff.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action="STAFF_EXIT_RECORDED",
        target_type="StaffProfile",
        target_id=str(staff.id),
        metadata={
            "employee_code": staff.employee_code,
            "exit_type": exit_type,
            "employment_status": target_status,
            "clearance_status": staff.clearance_status,
            "deactivated_memberships": len(deactivated_membership_ids),
            "revoked_assignments": revoked_assignment_count,
        },
    )
    return staff
