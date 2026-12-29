"""
Parity Verification Suite for Employees & Payroll:
1. Masters & Employees: Leave Type, Shift, Salary Type, Staff Bulk Updates (preview/apply), Geofence Settings.
2. Payroll Setup: Salary Heads, Salary Structures, PF/ESIC, Income Tax Slabs, Professional Tax Slabs,
   Statutory Preview, Loans/Advances + Repayment, Monthly Amount Overrides (School Admin only RBAC).
3. Attendance & Leave: Leave Allotment, Shift Allotment, Field Tracking & Punch Logs,
   Staff Attendance Register & Verification.
4. Reports & CSV Exports: Bank Payout Report, Salary Consolidation Report, Staff Attendance Report.
"""

from datetime import date
from decimal import Decimal
import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from modules.hr.models import PayrollRun, Payslip, StaffProfile


@pytest.fixture
def hr_parity_env(saas_ecosystem):
    school_a = saas_ecosystem["school_a"]
    school_b = saas_ecosystem["school_b"]
    branch_a1 = saas_ecosystem["branch_a1"]
    branch_b1 = saas_ecosystem["branch_b1"]
    tenant = saas_ecosystem["tenant"]

    # Give staff_a STAFF_HR rights for HR master/attendance tests, while payroll remains School Admin only
    StaffResponsibilityAssignment.objects.create(
        school=school_a,
        membership=saas_ecosystem["m_staff_a"],
        work_division=WorkDivision.STAFF_HR,
        submodule_code="*",
        actions=["view", "create", "edit", "delete", "approve", "manage"],
    )

    staff_a1 = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        user=saas_ecosystem["staff_a"],
        membership=saas_ecosystem["m_staff_a"],
        employee_code="EMP-PAR-001",
        full_name="Ananya Sharma",
        designation_title="Senior Teacher",
        department_name="Academics",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("45000.00"),
        bank_name="State Bank of India",
        bank_ifsc="SBIN0001234",
        bank_account_masked="XXXXXX4321",
    )
    staff_a2 = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="EMP-PAR-002",
        full_name="Vikram Verma",
        designation_title="Lab Assistant",
        department_name="Science",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("28000.00"),
        bank_name="HDFC Bank",
        bank_ifsc="HDFC0000123",
        bank_account_masked="XXXXXX8765",
    )
    staff_b1 = StaffProfile.objects.create(
        school=school_b,
        branch=branch_b1,
        employee_code="EMP-B-001",
        full_name="Other School Staff",
        designation_title="Teacher",
        department_name="Academics",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("35000.00"),
    )

    plain_teacher_user = User.objects.create(
        email="plain.teacher@example.invalid",
        full_name="Plain Teacher",
        is_verified=True,
    )
    plain_teacher_membership = Membership.objects.create(
        user=plain_teacher_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )
    plain_staff = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        user=plain_teacher_user,
        membership=plain_teacher_membership,
        employee_code="EMP-PAR-003",
        full_name="Plain Teacher",
        designation_title="Teacher",
        department_name="Arts",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("30000.00"),
    )

    client_admin = APIClient()
    client_admin.force_authenticate(user=saas_ecosystem["school_admin_a"])
    headers_a = {"HTTP_X_SCHOOL_ID": str(school_a.id), "HTTP_X_BRANCH_ID": str(branch_a1.id)}

    client_hr_staff = APIClient()
    client_hr_staff.force_authenticate(user=saas_ecosystem["staff_a"])

    client_plain_teacher = APIClient()
    client_plain_teacher.force_authenticate(user=plain_teacher_user)

    client_admin_b = APIClient()
    client_admin_b.force_authenticate(user=saas_ecosystem["school_admin_b"])
    headers_b = {"HTTP_X_SCHOOL_ID": str(school_b.id), "HTTP_X_BRANCH_ID": str(branch_b1.id)}

    return {
        "school_a": school_a,
        "school_b": school_b,
        "branch_a1": branch_a1,
        "branch_b1": branch_b1,
        "staff_a1": staff_a1,
        "staff_a2": staff_a2,
        "staff_b1": staff_b1,
        "plain_staff": plain_staff,
        "client_admin": client_admin,
        "client_hr_staff": client_hr_staff,
        "client_plain_teacher": client_plain_teacher,
        "client_admin_b": client_admin_b,
        "headers_a": headers_a,
        "headers_b": headers_b,
    }


@pytest.mark.django_db
def test_hr_masters_bulk_updates_and_geofence(hr_parity_env):
    env = hr_parity_env
    c = env["client_admin"]
    h = env["headers_a"]

    # 1. Leave Type Master CRUD
    lt = c.post(
        "/api/v1/staff/masters/leave-types/",
        {"code": "CL", "name": "Casual Leave", "is_paid": True, "annual_quota": "12.00"},
        format="json",
        **h,
    )
    assert lt.status_code == 201
    lt_id = lt.data["data"]["id"]

    # Duplicate code rejected
    dup_lt = c.post(
        "/api/v1/staff/masters/leave-types/",
        {"code": "cl", "name": "Duplicate Casual", "annual_quota": "5.00"},
        format="json",
        **h,
    )
    assert dup_lt.status_code == 400

    # 2. Shift Master CRUD
    sh = c.post(
        "/api/v1/staff/masters/shifts/",
        {
            "code": "MORN",
            "name": "Morning Shift",
            "start_time": "08:00:00",
            "end_time": "14:30:00",
            "grace_minutes": 15,
            "half_day_minutes": 240,
            "weekly_off_days": ["Sunday"],
        },
        format="json",
        **h,
    )
    assert sh.status_code == 201
    shift_id = sh.data["data"]["id"]

    # 3. Salary Type Master CRUD
    st = c.post(
        "/api/v1/staff/masters/salary-types/",
        {"code": "REG_MON", "name": "Regular Monthly", "frequency": "MONTHLY", "basis": "FIXED"},
        format="json",
        **h,
    )
    assert st.status_code == 201
    salary_type_id = st.data["data"]["id"]

    # 4. Staff Bulk Updates: preview then apply
    preview_res = c.post(
        "/api/v1/staff/bulk-updates/",
        {
            "mode": "preview",
            "updates": [
                {
                    "staff_id": str(env["staff_a2"].id),
                    "department_name": "Physics",
                    "shift_id": shift_id,
                    "salary_type_id": salary_type_id,
                }
            ],
        },
        format="json",
        **h,
    )
    assert preview_res.status_code == 200
    assert preview_res.data["data"]["valid_count"] == 1
    assert preview_res.data["data"]["mode"] == "preview"
    assert preview_res.data["data"]["applied_count"] == 0
    env["staff_a2"].refresh_from_db()
    assert env["staff_a2"].department_name == "Science"

    apply_res = c.post(
        "/api/v1/staff/bulk-updates/",
        {
            "mode": "apply",
            "updates": [
                {
                    "staff_id": str(env["staff_a2"].id),
                    "department_name": "Physics",
                    "shift_id": shift_id,
                    "salary_type_id": salary_type_id,
                }
            ],
        },
        format="json",
        **h,
    )
    assert apply_res.status_code == 200
    assert apply_res.data["data"]["mode"] == "apply"
    assert apply_res.data["data"]["applied_count"] == 1
    env["staff_a2"].refresh_from_db()
    assert env["staff_a2"].department_name == "Physics"
    assert str(env["staff_a2"].shift_id) == shift_id

    # 5. Geofence Attendance Settings (branch-scoped)
    geo_put = c.put(
        "/api/v1/staff/geofence/",
        {
            "office_name": "Main Campus Gate",
            "latitude": "28.613900",
            "longitude": "77.209000",
            "radius_meters": 250,
            "enforce_geofence": True,
            "allow_field_tracking": True,
            "active": True,
        },
        format="json",
        **h,
    )
    assert geo_put.status_code in (200, 201)
    assert geo_put.data["data"]["radius_meters"] == 250

    geo_get = c.get("/api/v1/staff/geofence/", **h)
    assert geo_get.status_code == 200
    assert geo_get.data["data"]["office_name"] == "Main Campus Gate"

    # Tenant isolation: School B cannot see School A's leave type
    b_list = env["client_admin_b"].get("/api/v1/staff/masters/leave-types/", **env["headers_b"])
    assert b_list.status_code == 200
    assert all(row["id"] != lt_id for row in b_list.data["data"])


@pytest.mark.django_db
def test_payroll_setup_statutory_loans_and_rbac(hr_parity_env):
    env = hr_parity_env
    c = env["client_admin"]
    h = env["headers_a"]

    # Teacher with STAFF_HR responsibility is blocked from Payroll Setup (School Admin only)
    blocked = env["client_hr_staff"].get("/api/v1/staff/payroll/heads/", **h)
    assert blocked.status_code == 403

    # 1. Salary Head Master & Structure Master
    head_basic = c.post(
        "/api/v1/staff/payroll/heads/",
        {
            "code": "BASIC",
            "name": "Basic Pay",
            "head_type": "EARNING",
            "calculation_type": "FIXED",
            "default_value": "25000.00",
            "sort_order": 1,
        },
        format="json",
        **h,
    )
    assert head_basic.status_code == 201
    head_id = head_basic.data["data"]["id"]

    struct = c.post(
        "/api/v1/staff/payroll/structures/",
        {
            "code": "STD_TEACH",
            "name": "Standard Teaching Structure",
            "line_inputs": [
                {
                    "salary_head_id": head_id,
                    "calculation_type": "FIXED",
                    "default_amount": "25000.00",
                    "percent": "0.00",
                    "sort_order": 1,
                }
            ],
        },
        format="json",
        **h,
    )
    assert struct.status_code == 201
    assert len(struct.data["data"]["lines"]) == 1

    # 2. PF/ESIC Settings, Income Tax Slabs, Professional Tax Slabs & Statutory Preview
    pf_res = c.post(
        "/api/v1/staff/payroll/statutory/pf-esic/",
        {
            "effective_from": "2026-04-01",
            "pf_enabled": True,
            "pf_employee_rate": "12.00",
            "pf_employer_rate": "12.00",
            "pf_wage_ceiling": "15000.00",
            "esic_enabled": True,
            "esic_employee_rate": "0.75",
            "esic_employer_rate": "3.25",
            "esic_wage_ceiling": "21000.00",
            "active": True,
        },
        format="json",
        **h,
    )
    assert pf_res.status_code == 201

    it_res = c.post(
        "/api/v1/staff/payroll/statutory/income-tax/",
        {
            "financial_year": "2026-27",
            "regime": "NEW",
            "effective_from": "2026-04-01",
            "min_income": "400000.00",
            "max_income": "800000.00",
            "rate_percent": "5.00",
            "cess_percent": "4.00",
            "standard_deduction": "75000.00",
            "active": True,
        },
        format="json",
        **h,
    )
    assert it_res.status_code == 201

    pt_res = c.post(
        "/api/v1/staff/payroll/statutory/professional-tax/",
        {
            "state_name": "Maharashtra",
            "effective_from": "2026-04-01",
            "min_monthly_gross": "15000.00",
            "max_monthly_gross": None,
            "tax_amount": "200.00",
            "active": True,
        },
        format="json",
        **h,
    )
    assert pt_res.status_code == 201

    preview = c.post(
        "/api/v1/staff/payroll/statutory/preview/",
        {
            "monthly_basic": "15000.00",
            "monthly_gross": "50000.00",
            "financial_year": "2026-27",
            "regime": "NEW",
            "state_name": "Maharashtra",
        },
        format="json",
        **h,
    )
    assert preview.status_code == 200
    assert Decimal(preview.data["data"]["pf_employee"]) == Decimal("1800.00")
    assert Decimal(preview.data["data"]["professional_tax"]) == Decimal("200.00")

    # 3. Loan/Advance Setup & Repayment
    loan = c.post(
        "/api/v1/staff/payroll/loans/",
        {
            "staff_id": str(env["staff_a1"].id),
            "loan_type": "ADVANCE",
            "reference_code": "ADV-2026-01",
            "principal_amount": "10000.00",
            "tenure_months": 5,
            "disbursed_date": "2026-04-01",
        },
        format="json",
        **h,
    )
    assert loan.status_code == 201
    loan_id = loan.data["data"]["id"]
    assert Decimal(loan.data["data"]["monthly_installment"]) == Decimal("2000.00")

    repay = c.post(
        f"/api/v1/staff/payroll/loans/{loan_id}/repay/",
        {"amount": "2000.00", "notes": "April EMI"},
        format="json",
        **h,
    )
    assert repay.status_code == 200
    assert Decimal(repay.data["data"]["balance_amount"]) == Decimal("8000.00")

    # 4. Monthly Amount Settings
    monthly = c.post(
        "/api/v1/staff/payroll/monthly-amounts/",
        {
            "staff_id": str(env["staff_a1"].id),
            "salary_head_id": head_id,
            "period_year": 2026,
            "period_month": 4,
            "item_type": "EARNING",
            "label": "Exam Duty Allowance",
            "amount_inr": "1500.00",
        },
        format="json",
        **h,
    )
    assert monthly.status_code == 201


@pytest.mark.django_db
def test_leave_shift_allotments_punch_logs_and_register(hr_parity_env):
    env = hr_parity_env
    c_hr = env["client_hr_staff"]
    c_plain = env["client_plain_teacher"]
    h = env["headers_a"]

    lt = env["client_admin"].post(
        "/api/v1/staff/masters/leave-types/",
        {"code": "EL", "name": "Earned Leave", "annual_quota": "15.00"},
        format="json",
        **h,
    )
    lt_id = lt.data["data"]["id"]

    sh = env["client_admin"].post(
        "/api/v1/staff/masters/shifts/",
        {"code": "GEN", "name": "General Shift", "start_time": "09:00:00", "end_time": "17:00:00"},
        format="json",
        **h,
    )
    sh_id = sh.data["data"]["id"]

    # Geofence setup for branch
    env["client_admin"].put(
        "/api/v1/staff/geofence/",
        {
            "office_name": "Campus",
            "latitude": "28.613900",
            "longitude": "77.209000",
            "radius_meters": 200,
            "enforce_geofence": True,
            "allow_field_tracking": True,
            "active": True,
        },
        format="json",
        **h,
    )

    # 1. Leave Allotment
    la = c_hr.post(
        "/api/v1/staff/leave-allotments/",
        {
            "staff_id": str(env["plain_staff"].id),
            "leave_type_id": lt_id,
            "session_label": "2026-27",
            "allocated_days": "15.00",
            "carried_forward_days": "2.00",
            "used_days": "3.00",
        },
        format="json",
        **h,
    )
    assert la.status_code == 201
    assert Decimal(la.data["data"]["remaining_days"]) == Decimal("14.00")

    # 2. Shift Allotment
    sa = c_hr.post(
        "/api/v1/staff/shift-allotments/",
        {
            "staff_id": str(env["plain_staff"].id),
            "shift_id": sh_id,
            "effective_from": "2026-04-01",
            "active": True,
        },
        format="json",
        **h,
    )
    assert sa.status_code == 201
    env["plain_staff"].refresh_from_db()
    assert str(env["plain_staff"].shift_id) == sh_id

    # 3. Punch Log (plain teacher records own punch inside geofence, HR verifies)
    punch = c_plain.post(
        "/api/v1/staff/punch-logs/",
        {
            "attendance_date": "2026-04-10",
            "punch_type": "IN",
            "source": "MOBILE",
            "latitude": "28.613900",
            "longitude": "77.209000",
        },
        format="json",
        **h,
    )
    assert punch.status_code == 201
    assert punch.data["data"]["geofence_status"] == "INSIDE"
    punch_id = punch.data["data"]["id"]

    # Plain teacher cannot verify punch log
    assert c_plain.post(f"/api/v1/staff/punch-logs/{punch_id}/verify/", **h).status_code == 403
    verify_punch = c_hr.post(f"/api/v1/staff/punch-logs/{punch_id}/verify/", **h)
    assert verify_punch.status_code == 200
    assert verify_punch.data["data"]["is_verified"] is True

    # 4. Staff Attendance Register & Verification
    reg = c_hr.post(
        "/api/v1/staff/attendance-register/",
        {
            "staff_id": str(env["plain_staff"].id),
            "attendance_date": "2026-04-10",
            "status": "PRESENT",
            "shift_id": sh_id,
            "check_in_time": "09:05:00",
            "source": "MANUAL",
        },
        format="json",
        **h,
    )
    assert reg.status_code == 201
    reg_id = reg.data["data"]["id"]

    verify_reg = c_hr.post(f"/api/v1/staff/attendance-register/{reg_id}/verify/", **h)
    assert verify_reg.status_code == 200
    assert verify_reg.data["data"]["is_verified"] is True


@pytest.mark.django_db
def test_payroll_and_attendance_reports_with_csv(hr_parity_env):
    env = hr_parity_env
    c_admin = env["client_admin"]
    c_hr = env["client_hr_staff"]
    h = env["headers_a"]

    # Create a payroll run & payslip for report testing
    run = PayrollRun.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        period_year=2026,
        period_month=4,
        status=PayrollRun.Status.FINALIZED,
    )
    Payslip.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        payroll_run=run,
        staff=env["staff_a1"],
        payslip_number="PS-2026-04-001",
        employee_code=env["staff_a1"].employee_code,
        staff_name=env["staff_a1"].full_name,
        designation_title=env["staff_a1"].designation_title,
        department_name=env["staff_a1"].department_name,
        bank_account_masked=env["staff_a1"].bank_account_masked,
        base_salary_inr=Decimal("45000.00"),
        total_earnings_inr=Decimal("45000.00"),
        total_deductions_inr=Decimal("2000.00"),
        net_pay_inr=Decimal("43000.00"),
        status=Payslip.Status.FINALIZED,
    )

    # 1. Bank Payout Report + CSV
    bp_json = c_admin.get("/api/v1/staff/payroll/reports/bank-payout/?year=2026&month=4", **h)
    assert bp_json.status_code == 200
    assert len(bp_json.data["data"]["rows"]) == 1
    assert bp_json.data["data"]["rows"][0]["bank_ifsc"] == "SBIN0001234"

    bp_csv = c_admin.get("/api/v1/staff/payroll/reports/bank-payout/?year=2026&month=4&export=csv", **h)
    assert bp_csv.status_code == 200
    assert "text/csv" in bp_csv["Content-Type"]
    assert "PS-2026-04-001" in bp_csv.content.decode("utf-8")

    # 2. Salary Consolidation Report + CSV
    sc_json = c_admin.get("/api/v1/staff/payroll/reports/consolidation/?year=2026&month=4", **h)
    assert sc_json.status_code == 200
    assert len(sc_json.data["data"]["by_department"]) >= 1

    sc_csv = c_admin.get("/api/v1/staff/payroll/reports/consolidation/?year=2026&month=4&export=csv", **h)
    assert sc_csv.status_code == 200
    assert "text/csv" in sc_csv["Content-Type"]

    # 3. Dedicated Staff Attendance Report + CSV
    c_hr.post(
        "/api/v1/staff/attendance-register/",
        {
            "staff_id": str(env["staff_a1"].id),
            "attendance_date": date(2026, 4, 10).isoformat(),
            "status": "PRESENT",
        },
        format="json",
        **h,
    )
    att_json = c_hr.get("/api/v1/staff/reports/attendance/?year=2026&month=4", **h)
    assert att_json.status_code == 200
    assert any(r["employee_code"] == "EMP-PAR-001" and r["present_days"] == 1 for r in att_json.data["data"]["rows"])

    att_csv = c_hr.get("/api/v1/staff/reports/attendance/?year=2026&month=4&export=csv", **h)
    assert att_csv.status_code == 200
    assert "text/csv" in att_csv["Content-Type"]
    assert "EMP-PAR-001" in att_csv.content.decode("utf-8")
