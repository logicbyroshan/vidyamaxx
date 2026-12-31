"""
Business Services for HR Masters, Bulk Updates, Geofence, Statutory Taxes,
Loans/Advances, Punch Logs, Staff Attendance Register, and Parity Reports.
"""

import calendar
import csv
from decimal import Decimal, ROUND_HALF_UP
import io
import math

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status

from common.exceptions import VidyaFlowError
from core.campuses.models import Branch
from platform_services.audit.services import record_audit_event

from .models import (
    EmployeeLoanAdvance,
    GeofenceSetting,
    IncomeTaxSlab,
    PayrollRun,
    Payslip,
    PayslipLineItem,
    ProfessionalTaxSlab,
    SalaryTypeMaster,
    ShiftMaster,
    StaffAttendanceRegister,
    StaffProfile,
    StaffPunchLog,
    StatutoryPfEsicSetting,
)

ZERO = Decimal("0.00")
TWO_PLACES = Decimal("0.01")


def _q2(val) -> Decimal:
    return Decimal(str(val or 0)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def sanitize_csv_cell(value) -> str:
    text = "" if value is None else str(value)
    if text and text.lstrip().startswith(("=", "+", "-", "@", "\t", "\r")):
        return f"'{text}"
    return text


def build_csv_response(filename: str, headers: list[str], rows: list[list]) -> HttpResponse:
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow([sanitize_csv_cell(h) for h in headers])
    for row in rows:
        writer.writerow([sanitize_csv_cell(cell) for cell in row])
    response = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


def haversine_distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> Decimal:
    earth_radius_m = 6_371_000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return Decimal(str(earth_radius_m * c)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def evaluate_geofence_for_punch(
    *,
    school,
    branch,
    source: str,
    latitude,
    longitude,
) -> tuple[Decimal | None, str]:
    setting = (
        GeofenceSetting.objects.for_school(school.id)
        .filter(branch=branch, active=True)
        .first()
    )
    if setting is None and branch is not None:
        setting = (
            GeofenceSetting.objects.for_school(school.id)
            .filter(branch__isnull=True, active=True)
            .first()
        )

    if source == StaffPunchLog.Source.FIELD:
        if setting and latitude is not None and longitude is not None:
            dist = haversine_distance_meters(
                float(setting.latitude), float(setting.longitude), float(latitude), float(longitude)
            )
            return dist, StaffPunchLog.GeofenceStatus.FIELD
        return None, StaffPunchLog.GeofenceStatus.FIELD

    if latitude is None or longitude is None:
        return None, StaffPunchLog.GeofenceStatus.UNVERIFIED

    if setting is None:
        return None, StaffPunchLog.GeofenceStatus.NOT_ENFORCED

    dist = haversine_distance_meters(
        float(setting.latitude), float(setting.longitude), float(latitude), float(longitude)
    )
    if not setting.enforce_geofence:
        return dist, StaffPunchLog.GeofenceStatus.NOT_ENFORCED
    if dist <= Decimal(setting.radius_meters):
        return dist, StaffPunchLog.GeofenceStatus.INSIDE
    return dist, StaffPunchLog.GeofenceStatus.OUTSIDE


@transaction.atomic
def process_staff_bulk_updates(*, school, branch, actor_membership, mode: str, updates: list[dict]) -> dict:
    """Preview or atomically apply bulk updates to StaffProfile records with row-level validation."""
    preview_rows = []
    valid_payloads = []

    for idx, row in enumerate(updates):
        staff_id = row["staff_id"]
        errors: dict[str, str] = {}
        changes: dict[str, dict] = {}

        staff = StaffProfile.objects.for_school(school.id).filter(id=staff_id).select_related("branch", "shift", "salary_type").first()
        if not staff:
            preview_rows.append(
                {
                    "row_index": idx,
                    "staff_id": str(staff_id),
                    "employee_code": "",
                    "staff_name": "",
                    "valid": False,
                    "errors": {"staff_id": "Staff member not found in this school."},
                    "changes": {},
                }
            )
            continue

        new_fields = {}

        if "department_name" in row:
            dept = (row["department_name"] or "").strip()
            if not dept:
                errors["department_name"] = "Department cannot be blank."
            elif dept != staff.department_name:
                changes["department_name"] = {"from": staff.department_name, "to": dept}
                new_fields["department_name"] = dept

        if "designation_title" in row:
            desig = (row["designation_title"] or "").strip()
            if not desig:
                errors["designation_title"] = "Designation cannot be blank."
            elif desig != staff.designation_title:
                changes["designation_title"] = {"from": staff.designation_title, "to": desig}
                new_fields["designation_title"] = desig

        if "employment_status" in row:
            emp_status = row["employment_status"]
            if emp_status != staff.employment_status:
                changes["employment_status"] = {"from": staff.employment_status, "to": emp_status}
                new_fields["employment_status"] = emp_status

        if "shift_id" in row:
            shift_id = row["shift_id"]
            if shift_id is None:
                if staff.shift_id is not None:
                    changes["shift"] = {"from": staff.shift.name if staff.shift else "", "to": ""}
                    new_fields["shift"] = None
            else:
                shift = ShiftMaster.objects.for_school(school.id).filter(id=shift_id).first()
                if not shift:
                    errors["shift_id"] = "Shift not found in this school."
                elif shift.id != staff.shift_id:
                    changes["shift"] = {"from": staff.shift.name if staff.shift else "", "to": shift.name}
                    new_fields["shift"] = shift

        if "salary_type_id" in row:
            st_id = row["salary_type_id"]
            if st_id is None:
                if staff.salary_type_id is not None:
                    changes["salary_type"] = {"from": staff.salary_type.name if staff.salary_type else "", "to": ""}
                    new_fields["salary_type"] = None
            else:
                st = SalaryTypeMaster.objects.for_school(school.id).filter(id=st_id).first()
                if not st:
                    errors["salary_type_id"] = "Salary type not found in this school."
                elif st.id != staff.salary_type_id:
                    changes["salary_type"] = {"from": staff.salary_type.name if staff.salary_type else "", "to": st.name}
                    new_fields["salary_type"] = st

        if "branch_id" in row:
            target_branch_id = row["branch_id"]
            if target_branch_id is None:
                if staff.branch_id is not None:
                    changes["branch"] = {"from": staff.branch.name if staff.branch else "", "to": "HQ"}
                    new_fields["branch"] = None
            else:
                target_branch = Branch.objects.filter(school=school, id=target_branch_id).first()
                if not target_branch:
                    errors["branch_id"] = "Branch not found in this school."
                elif target_branch.id != staff.branch_id:
                    changes["branch"] = {"from": staff.branch.name if staff.branch else "", "to": target_branch.name}
                    new_fields["branch"] = target_branch

        is_valid = len(errors) == 0
        preview_rows.append(
            {
                "row_index": idx,
                "staff_id": str(staff.id),
                "employee_code": staff.employee_code,
                "staff_name": staff.full_name,
                "valid": is_valid,
                "errors": errors,
                "changes": changes,
            }
        )
        if is_valid and new_fields:
            valid_payloads.append((staff, new_fields))

    invalid_count = sum(1 for r in preview_rows if not r["valid"])
    applied_count = 0

    if mode == "apply":
        if invalid_count > 0:
            raise VidyaFlowError(
                message=f"Bulk update rejected: {invalid_count} row(s) failed validation.",
                code="BULK_UPDATE_VALIDATION_FAILED",
                status_code=status.HTTP_400_BAD_REQUEST,
                errors={"rows": [r for r in preview_rows if not r["valid"]]},
            )
        for staff, new_fields in valid_payloads:
            for field_name, val in new_fields.items():
                setattr(staff, field_name, val)
            staff.updated_by_id = actor_membership.user_id
            staff.save(update_fields=[*new_fields.keys(), "updated_by_id", "updated_at"])
            applied_count += 1

        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=actor_membership.user_id,
            actor_name=actor_membership.user.full_name,
            actor_role_label=actor_membership.user_type,
            category="Settings",
            action="STAFF_BULK_UPDATED",
            target_type="StaffProfile",
            target_id=str(school.id),
            metadata={"updated_count": applied_count, "total_rows": len(updates)},
        )

    return {
        "mode": mode,
        "total_rows": len(updates),
        "valid_count": len(updates) - invalid_count,
        "invalid_count": invalid_count,
        "applied_count": applied_count,
        "rows": preview_rows,
    }


def calculate_statutory_preview(
    *,
    school,
    monthly_basic: Decimal,
    monthly_gross: Decimal,
    financial_year: str = "2026-27",
    regime: str = IncomeTaxSlab.Regime.NEW,
    state_name: str = "",
) -> dict:
    """Compute statutory PF, ESIC, Professional Tax, and monthly Income Tax (TDS) from persisted school rules."""
    basic = _q2(monthly_basic)
    gross = _q2(monthly_gross)

    pf_setting = (
        StatutoryPfEsicSetting.objects.for_school(school.id)
        .filter(active=True)
        .order_by("-effective_from", "-created_at")
        .first()
    )

    pf_employee = ZERO
    pf_employer = ZERO
    esic_employee = ZERO
    esic_employer = ZERO

    if pf_setting:
        if pf_setting.pf_enabled:
            pf_base = min(basic, pf_setting.pf_wage_ceiling) if pf_setting.pf_wage_ceiling > ZERO else basic
            pf_employee = _q2(pf_base * pf_setting.pf_employee_rate / Decimal("100"))
            pf_employer = _q2(pf_base * pf_setting.pf_employer_rate / Decimal("100"))
        if pf_setting.esic_enabled and (pf_setting.esic_wage_ceiling <= ZERO or gross <= pf_setting.esic_wage_ceiling):
            esic_employee = _q2(gross * pf_setting.esic_employee_rate / Decimal("100"))
            esic_employer = _q2(gross * pf_setting.esic_employer_rate / Decimal("100"))

    # Professional Tax (monthly slab lookup)
    pt_qs = ProfessionalTaxSlab.objects.for_school(school.id).filter(active=True)
    if state_name:
        pt_qs = pt_qs.filter(state_name__iexact=state_name)
    pt_amount = ZERO
    matched_pt_state = ""
    for slab in pt_qs.order_by("min_monthly_gross"):
        in_lower = gross >= slab.min_monthly_gross
        in_upper = slab.max_monthly_gross is None or gross <= slab.max_monthly_gross
        if in_lower and in_upper:
            pt_amount = _q2(slab.tax_amount)
            matched_pt_state = slab.state_name
            break

    # Income Tax (annualized slab calculation)
    it_slabs = list(
        IncomeTaxSlab.objects.for_school(school.id)
        .filter(active=True, financial_year=financial_year, regime=regime)
        .order_by("min_income")
    )
    annual_gross = _q2(gross * Decimal("12"))
    std_deduction = _q2(it_slabs[0].standard_deduction) if it_slabs else ZERO
    cess_percent = _q2(it_slabs[0].cess_percent) if it_slabs else Decimal("4.00")
    taxable_income = max(ZERO, _q2(annual_gross - std_deduction))
    base_annual_tax = ZERO

    for slab in it_slabs:
        if taxable_income <= slab.min_income:
            continue
        upper = slab.max_income if slab.max_income is not None else taxable_income
        slab_income = min(taxable_income, upper) - slab.min_income
        if slab_income > ZERO:
            base_annual_tax += slab_income * slab.rate_percent / Decimal("100")

    base_annual_tax = _q2(base_annual_tax)
    cess_amount = _q2(base_annual_tax * cess_percent / Decimal("100"))
    annual_tax_total = _q2(base_annual_tax + cess_amount)
    monthly_tds = _q2(annual_tax_total / Decimal("12"))

    total_employee_statutory = _q2(pf_employee + esic_employee + pt_amount + monthly_tds)

    return {
        "monthly_basic": str(basic),
        "monthly_gross": str(gross),
        "annual_gross": str(annual_gross),
        "standard_deduction": str(std_deduction),
        "taxable_annual_income": str(taxable_income),
        "pf_employee": str(pf_employee),
        "pf_employer": str(pf_employer),
        "esic_employee": str(esic_employee),
        "esic_employer": str(esic_employer),
        "professional_tax": str(pt_amount),
        "professional_tax_state": matched_pt_state,
        "annual_income_tax_base": str(base_annual_tax),
        "cess_amount": str(cess_amount),
        "annual_income_tax_total": str(annual_tax_total),
        "monthly_tds": str(monthly_tds),
        "total_employee_statutory_deduction": str(total_employee_statutory),
        "estimated_net_pay": str(_q2(max(ZERO, gross - total_employee_statutory))),
    }


@transaction.atomic
def record_loan_repayment(*, loan: EmployeeLoanAdvance, amount: Decimal, actor_membership, notes: str = "") -> EmployeeLoanAdvance:
    loan = EmployeeLoanAdvance.objects.select_for_update().get(pk=loan.pk)
    if loan.status == EmployeeLoanAdvance.Status.CLOSED or loan.balance_amount <= ZERO:
        raise VidyaFlowError(
            message="This loan/advance is already fully closed.",
            code="LOAN_ALREADY_CLOSED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    amt = _q2(amount)
    if amt > loan.balance_amount:
        raise VidyaFlowError(
            message="Repayment amount cannot exceed the remaining balance.",
            code="REPAYMENT_EXCEEDS_BALANCE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    loan.recovered_amount = _q2(loan.recovered_amount + amt)
    loan.balance_amount = _q2(loan.principal_amount - loan.recovered_amount)
    if loan.balance_amount <= ZERO:
        loan.balance_amount = ZERO
        loan.status = EmployeeLoanAdvance.Status.CLOSED
    if notes:
        loan.notes = f"{loan.notes}\nRepayment {amt}: {notes}".strip()
    loan.updated_by_id = actor_membership.user_id
    loan.save(update_fields=["recovered_amount", "balance_amount", "status", "notes", "updated_by_id", "updated_at"])
    return loan


def _mask_bank_account(value: str) -> str:
    raw = (value or "").strip()
    if not raw:
        return "XXXX-0000"
    if raw.upper().startswith("X"):
        return raw
    return f"XXXX-{raw[-4:]}"


def build_bank_payout_report(*, school, branch, run_id=None, period_year=None, period_month=None) -> dict:
    runs_qs = PayrollRun.objects.for_school(school.id)
    if branch is not None:
        runs_qs = runs_qs.filter(branch=branch)
    else:
        runs_qs = runs_qs.filter(branch__isnull=True)

    if run_id:
        runs_qs = runs_qs.filter(id=run_id)
    if period_year:
        try:
            runs_qs = runs_qs.filter(period_year=int(period_year))
        except (TypeError, ValueError) as exc:
            raise VidyaFlowError(message="Invalid year.", code="INVALID_PERIOD", status_code=status.HTTP_400_BAD_REQUEST) from exc
    if period_month:
        try:
            month_int = int(period_month)
            if not (1 <= month_int <= 12):
                raise ValueError
            runs_qs = runs_qs.filter(period_month=month_int)
        except (TypeError, ValueError) as exc:
            raise VidyaFlowError(message="Invalid month.", code="INVALID_PERIOD", status_code=status.HTTP_400_BAD_REQUEST) from exc

    run_ids = list(runs_qs.values_list("id", flat=True))
    slips = list(
        Payslip.objects.for_school(school.id)
        .filter(payroll_run_id__in=run_ids)
        .select_related("payroll_run", "staff")
        .order_by("employee_code", "staff_name")
    )

    rows = []
    total_net = ZERO
    for slip in slips:
        custom = slip.staff.custom_fields_json or {}
        bank_name = slip.staff.bank_name or custom.get("bank_name") or "Synthetic Bank"
        bank_ifsc = slip.staff.bank_ifsc or custom.get("bank_ifsc") or "SYNT0000101"
        masked_acct = _mask_bank_account(slip.bank_account_masked or slip.staff.bank_account_masked)
        net_val = _q2(slip.net_pay_inr)
        total_net += net_val
        rows.append(
            {
                "payslip_id": str(slip.id),
                "payslip_number": slip.payslip_number,
                "period_label": slip.payroll_run.period_label,
                "employee_code": slip.employee_code,
                "staff_name": slip.staff_name,
                "department_name": slip.department_name,
                "bank_name": bank_name,
                "bank_ifsc": bank_ifsc,
                "bank_account_masked": masked_acct,
                "net_pay_inr": str(net_val),
                "status": slip.status,
            }
        )

    return {
        "count": len(rows),
        "total_net_pay_inr": str(_q2(total_net)),
        "note": "Synthetic/masked bank ledger report only. No live bank payout initiated.",
        "rows": rows,
    }


def build_salary_consolidation_report(*, school, branch, period_year=None, period_month=None) -> dict:
    runs_qs = PayrollRun.objects.for_school(school.id)
    if branch is not None:
        runs_qs = runs_qs.filter(branch=branch)
    else:
        runs_qs = runs_qs.filter(branch__isnull=True)

    if period_year:
        try:
            runs_qs = runs_qs.filter(period_year=int(period_year))
        except (TypeError, ValueError) as exc:
            raise VidyaFlowError(message="Invalid year.", code="INVALID_PERIOD", status_code=status.HTTP_400_BAD_REQUEST) from exc
    if period_month:
        try:
            month_int = int(period_month)
            if not (1 <= month_int <= 12):
                raise ValueError
            runs_qs = runs_qs.filter(period_month=month_int)
        except (TypeError, ValueError) as exc:
            raise VidyaFlowError(message="Invalid month.", code="INVALID_PERIOD", status_code=status.HTTP_400_BAD_REQUEST) from exc

    run_ids = list(runs_qs.values_list("id", flat=True))
    slips_qs = Payslip.objects.for_school(school.id).filter(payroll_run_id__in=run_ids)

    totals = slips_qs.aggregate(
        staff_count=Count("id"),
        base_total=Sum("base_salary_inr"),
        gross_total=Sum("total_earnings_inr"),
        deductions_total=Sum("total_deductions_inr"),
        net_total=Sum("net_pay_inr"),
    )

    by_department = []
    dept_rows = (
        slips_qs.values("department_name")
        .annotate(
            staff_count=Count("id"),
            base_salary_inr=Sum("base_salary_inr"),
            total_earnings_inr=Sum("total_earnings_inr"),
            total_deductions_inr=Sum("total_deductions_inr"),
            net_pay_inr=Sum("net_pay_inr"),
        )
        .order_by("department_name")
    )
    for row in dept_rows:
        by_department.append(
            {
                "department_name": row["department_name"] or "Unassigned",
                "staff_count": row["staff_count"],
                "base_salary_inr": str(_q2(row["base_salary_inr"])),
                "total_earnings_inr": str(_q2(row["total_earnings_inr"])),
                "total_deductions_inr": str(_q2(row["total_deductions_inr"])),
                "net_pay_inr": str(_q2(row["net_pay_inr"])),
            }
        )

    head_totals = [
        {
            "item_type": "EARNING",
            "label": "Base Salary",
            "amount_inr": str(_q2(totals["base_total"])),
            "count": totals["staff_count"] or 0,
        }
    ]
    line_agg = (
        PayslipLineItem.objects.for_school(school.id)
        .filter(payslip__payroll_run_id__in=run_ids)
        .values("item_type", "label")
        .annotate(amount_inr=Sum("amount_inr"), count=Count("id"))
        .order_by("item_type", "label")
    )
    for item in line_agg:
        head_totals.append(
            {
                "item_type": item["item_type"],
                "label": item["label"],
                "amount_inr": str(_q2(item["amount_inr"])),
                "count": item["count"],
            }
        )

    return {
        "summary": {
            "run_count": len(run_ids),
            "staff_count": totals["staff_count"] or 0,
            "total_base_inr": str(_q2(totals["base_total"])),
            "total_gross_inr": str(_q2(totals["gross_total"])),
            "total_deductions_inr": str(_q2(totals["deductions_total"])),
            "total_net_pay_inr": str(_q2(totals["net_total"])),
        },
        "by_department": by_department,
        "by_head": head_totals,
    }


def build_staff_attendance_report(*, school, branch, period_year: int, period_month: int, department: str = "") -> dict:
    days_in_month = calendar.monthrange(period_year, period_month)[1]
    staff_qs = StaffProfile.objects.for_school(school.id)
    if branch is not None:
        staff_qs = staff_qs.filter(branch=branch)
    if department:
        staff_qs = staff_qs.filter(department_name__iexact=department)
    staff_list = list(staff_qs.order_by("employee_code", "full_name"))

    entries_qs = StaffAttendanceRegister.objects.for_school(school.id).filter(
        attendance_date__year=period_year,
        attendance_date__month=period_month,
        staff_id__in=[s.id for s in staff_list],
    )
    entries_by_staff: dict = {}
    for entry in entries_qs:
        entries_by_staff.setdefault(entry.staff_id, []).append(entry)

    rows = []
    totals = {
        "present": 0,
        "absent": 0,
        "late": 0,
        "half_day": 0,
        "leave": 0,
        "weekly_off": 0,
        "verified": 0,
    }
    for s in staff_list:
        s_entries = entries_by_staff.get(s.id, [])
        counts = {
            "present": 0,
            "absent": 0,
            "late": 0,
            "half_day": 0,
            "leave": 0,
            "weekly_off": 0,
            "verified": 0,
        }
        for e in s_entries:
            key = e.status.lower()
            if key in counts:
                counts[key] += 1
            if e.is_verified:
                counts["verified"] += 1
        for k in totals:
            totals[k] += counts[k]
        marked_days = len(s_entries)
        effective_present = Decimal(counts["present"] + counts["late"]) + (Decimal(counts["half_day"]) * Decimal("0.5"))
        pct = _q2((effective_present / Decimal(marked_days)) * Decimal("100")) if marked_days > 0 else ZERO
        rows.append(
            {
                "staff_id": str(s.id),
                "employee_code": s.employee_code,
                "staff_name": s.full_name,
                "department_name": s.department_name,
                "designation_title": s.designation_title,
                "marked_days": marked_days,
                "present_days": counts["present"],
                "absent_days": counts["absent"],
                "late_days": counts["late"],
                "half_days": counts["half_day"],
                "leave_days": counts["leave"],
                "weekly_off_days": counts["weekly_off"],
                "verified_days": counts["verified"],
                "attendance_pct": str(pct),
            }
        )

    return {
        "period_year": period_year,
        "period_month": period_month,
        "period_label": f"{calendar.month_name[period_month]} {period_year}",
        "days_in_month": days_in_month,
        "summary": {
            "staff_count": len(rows),
            **totals,
        },
        "rows": rows,
    }
