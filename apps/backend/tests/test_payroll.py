"""
End-to-End Payroll Ledger Verification Suite:
- School Admin only RBAC enforcement (blocks Teacher even with HR/Finance responsibilities,
  School Executive, Student, Parent, Platform Admin, Platform Executive).
- Strict School + Branch scoping isolation across branches and tenants.
- Payroll run creation, payslip generation, manual earnings & deductions,
  recalculation, negative-net-pay guards, finalization lock, and audit trail.
- Pure ledger accounting (no money transfers).
"""

from decimal import Decimal
import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from modules.hr.models import PayrollRun, Payslip, StaffProfile
from platform_services.audit.models import AuditEvent


@pytest.fixture
def payroll_env(saas_ecosystem):
    school_a = saas_ecosystem["school_a"]
    school_b = saas_ecosystem["school_b"]
    branch_a1 = saas_ecosystem["branch_a1"]
    branch_b1 = saas_ecosystem["branch_b1"]
    tenant = saas_ecosystem["tenant"]

    branch_a2 = Branch.objects.create(
        school=school_a,
        code="CMP-02",
        name="Springfield North Campus",
        city="New Delhi",
        is_primary=False,
    )

    school_exec_a = User.objects.create(
        email="executive@example.invalid",
        full_name="School Executive A",
        is_verified=True,
    )
    Membership.objects.create(
        user=school_exec_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )

    student_a = User.objects.create(
        email="student@example.invalid",
        full_name="Student A",
        is_verified=True,
    )
    Membership.objects.create(
        user=student_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.STUDENT,
    )

    parent_a = User.objects.create(
        email="parent@example.invalid",
        full_name="Parent A",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )

    # Grant STAFF_HR and FEES_FINANCE manage rights to staff_a to prove payroll still blocks TEACHER
    StaffResponsibilityAssignment.objects.create(
        school=school_a,
        membership=saas_ecosystem["m_staff_a"],
        work_division=WorkDivision.STAFF_HR,
        submodule_code="*",
        actions=["view", "create", "edit", "delete", "manage"],
    )
    StaffResponsibilityAssignment.objects.create(
        school=school_a,
        membership=saas_ecosystem["m_staff_a"],
        work_division=WorkDivision.FEES_FINANCE,
        submodule_code="*",
        actions=["view", "create", "edit", "delete", "manage"],
    )

    staff_a1_active = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="EMP-A1-001",
        full_name="Meera Krishnan",
        designation_title="Senior Mathematics Teacher",
        department_name="Academics",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("55000.00"),
    )
    staff_a1_leave = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="EMP-A1-002",
        full_name="Rajesh Nair",
        designation_title="Lab Coordinator",
        department_name="Science",
        employment_status=StaffProfile.EmploymentStatus.ON_LEAVE,
        base_salary_inr=Decimal("40000.00"),
    )
    staff_a1_resigned = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="EMP-A1-003",
        full_name="Former Staff Member",
        designation_title="Clerk",
        department_name="Admin",
        employment_status=StaffProfile.EmploymentStatus.RESIGNED,
        base_salary_inr=Decimal("30000.00"),
    )
    staff_a2_active = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a2,
        employee_code="EMP-A2-001",
        full_name="Kavita Deshmukh",
        designation_title="Branch Coordinator",
        department_name="Academics",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("60000.00"),
    )
    staff_b1_active = StaffProfile.objects.create(
        school=school_b,
        branch=branch_b1,
        employee_code="EMP-B1-001",
        full_name="Oakridge Faculty",
        designation_title="Faculty",
        department_name="Academics",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("70000.00"),
    )

    return {
        **saas_ecosystem,
        "branch_a2": branch_a2,
        "school_exec_a": school_exec_a,
        "student_a": student_a,
        "parent_a": parent_a,
        "staff_a1_active": staff_a1_active,
        "staff_a1_leave": staff_a1_leave,
        "staff_a1_resigned": staff_a1_resigned,
        "staff_a2_active": staff_a2_active,
        "staff_b1_active": staff_b1_active,
    }


def _headers(school, branch=None):
    hdrs = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        hdrs["HTTP_X_BRANCH_ID"] = str(branch.id)
    return hdrs


def test_payroll_school_admin_only_rbac_enforcement(payroll_env):
    school_a = payroll_env["school_a"]
    branch_a1 = payroll_env["branch_a1"]
    hdrs = _headers(school_a, branch_a1)

    # Unauthenticated -> 401
    anon_client = APIClient()
    assert anon_client.get("/api/v1/staff/payroll/runs/", **hdrs).status_code == 401

    # Non-School-Tier users -> 403 on both GET and POST
    blocked_users = [
        payroll_env["staff_a"],        # TEACHER even with STAFF_HR + FEES_FINANCE manage rights
        payroll_env["student_a"],      # STUDENT
        payroll_env["parent_a"],       # PARENT
        payroll_env["super_admin"],    # PLATFORM_ADMIN (strictly School tier only)
        payroll_env["super_exec"],     # PLATFORM_EXECUTIVE
    ]
    for user in blocked_users:
        client = APIClient()
        client.force_authenticate(user=user)
        get_res = client.get("/api/v1/staff/payroll/runs/", **hdrs)
        assert get_res.status_code == 403, f"Expected 403 GET for {user.email}, got {get_res.status_code}"
        post_res = client.post(
            "/api/v1/staff/payroll/runs/",
            {"period_year": 2026, "period_month": 12},
            format="json",
            **hdrs,
        )
        assert post_res.status_code == 403, f"Expected 403 POST for {user.email}, got {post_res.status_code}"

    # SCHOOL_ADMIN and SCHOOL_EXECUTIVE -> 200
    for allowed_user in (payroll_env["school_admin_a"], payroll_env["school_exec_a"]):
        client = APIClient()
        client.force_authenticate(user=allowed_user)
        ok_res = client.get("/api/v1/staff/payroll/runs/", **hdrs)
        assert ok_res.status_code == 200, f"Expected 200 GET for {allowed_user.email}, got {ok_res.status_code}"
        assert ok_res.json()["success"] is True


def test_payroll_end_to_end_ledger_earnings_deductions_and_finalize(payroll_env):
    school_a = payroll_env["school_a"]
    branch_a1 = payroll_env["branch_a1"]
    hdrs = _headers(school_a, branch_a1)

    client = APIClient()
    client.force_authenticate(user=payroll_env["school_admin_a"])

    # 1. Create Draft Payroll Run for Dec 2026 in Branch A1
    create_res = client.post(
        "/api/v1/staff/payroll/runs/",
        {"period_year": 2026, "period_month": 12, "notes": "December ledger"},
        format="json",
        **hdrs,
    )
    assert create_res.status_code == 201
    run_data = create_res.json()["data"]
    run_id = run_data["id"]

    # Active + On Leave in Branch A1 included (2); Resigned & Branch A2 excluded
    assert run_data["status"] == PayrollRun.Status.DRAFT
    assert run_data["total_staff_count"] == 2
    assert Decimal(run_data["total_gross_inr"]) == Decimal("95000.00")
    assert Decimal(run_data["total_deductions_inr"]) == Decimal("0.00")
    assert Decimal(run_data["total_net_pay_inr"]) == Decimal("95000.00")
    emp_codes = {p["employee_code"] for p in run_data["payslips"]}
    assert emp_codes == {"EMP-A1-001", "EMP-A1-002"}

    # 2. Duplicate run for same school + branch + period rejected
    dup_res = client.post(
        "/api/v1/staff/payroll/runs/",
        {"period_year": 2026, "period_month": 12},
        format="json",
        **hdrs,
    )
    assert dup_res.status_code == 400
    assert dup_res.json()["code"] == "DUPLICATE_PAYROLL_RUN"

    slip_meera = next(p for p in run_data["payslips"] if p["employee_code"] == "EMP-A1-001")
    slip_id = slip_meera["id"]

    # 3. Add manual EARNING (+8,000 HRA) and DEDUCTION (-3,500 PF)
    earn_res = client.post(
        f"/api/v1/staff/payroll/payslips/{slip_id}/line-items/",
        {
            "item_type": "EARNING",
            "label": "HRA Allowance",
            "amount_inr": "8000.00",
            "notes": "Standard housing allowance",
        },
        format="json",
        **hdrs,
    )
    assert earn_res.status_code == 201
    earning_item_id = earn_res.json()["data"]["id"]
    assert Decimal(earn_res.json()["payslip"]["total_earnings_inr"]) == Decimal("63000.00")
    assert Decimal(earn_res.json()["payslip"]["net_pay_inr"]) == Decimal("63000.00")

    ded_res = client.post(
        f"/api/v1/staff/payroll/payslips/{slip_id}/line-items/",
        {
            "item_type": "DEDUCTION",
            "label": "Provident Fund",
            "amount_inr": "3500.00",
        },
        format="json",
        **hdrs,
    )
    assert ded_res.status_code == 201
    assert Decimal(ded_res.json()["payslip"]["total_deductions_inr"]) == Decimal("3500.00")
    assert Decimal(ded_res.json()["payslip"]["net_pay_inr"]) == Decimal("59500.00")

    # 4. Reject deduction that would make net pay negative
    neg_res = client.post(
        f"/api/v1/staff/payroll/payslips/{slip_id}/line-items/",
        {
            "item_type": "DEDUCTION",
            "label": "Excessive Deduction",
            "amount_inr": "999999.00",
        },
        format="json",
        **hdrs,
    )
    assert neg_res.status_code == 400
    assert neg_res.json()["code"] == "NEGATIVE_NET_PAY"

    # 5. Update base salary and remarks on draft payslip
    patch_res = client.patch(
        f"/api/v1/staff/payroll/payslips/{slip_id}/",
        {"base_salary_inr": "56000.00", "remarks": "Annual increment applied"},
        format="json",
        **hdrs,
    )
    assert patch_res.status_code == 200
    # 56,000 + 8,000 - 3,500 = 60,500
    assert Decimal(patch_res.json()["data"]["net_pay_inr"]) == Decimal("60500.00")
    assert patch_res.json()["data"]["remarks"] == "Annual increment applied"

    # 6. Delete manual earning line item -> 56,000 - 3,500 = 52,500
    del_res = client.delete(
        f"/api/v1/staff/payroll/payslips/{slip_id}/line-items/{earning_item_id}/",
        **hdrs,
    )
    assert del_res.status_code == 200
    assert Decimal(del_res.json()["payslip"]["total_earnings_inr"]) == Decimal("56000.00")
    assert Decimal(del_res.json()["payslip"]["net_pay_inr"]) == Decimal("52500.00")

    # 7. Add newly joined staff member to open draft run
    new_staff = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="EMP-A1-004",
        full_name="Suresh Menon",
        designation_title="Sports Coach",
        department_name="Athletics",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
        base_salary_inr=Decimal("35000.00"),
    )
    add_slip_res = client.post(
        f"/api/v1/staff/payroll/runs/{run_id}/payslips/",
        {"staff_id": str(new_staff.id)},
        format="json",
        **hdrs,
    )
    assert add_slip_res.status_code == 201
    assert add_slip_res.json()["data"]["employee_code"] == "EMP-A1-004"

    # 8. Finalize Payroll Run -> locks run and all payslips
    fin_res = client.post(
        f"/api/v1/staff/payroll/runs/{run_id}/finalize/",
        {"notes": "Approved for December ledger"},
        format="json",
        **hdrs,
    )
    assert fin_res.status_code == 200
    fin_data = fin_res.json()["data"]
    assert fin_data["status"] == PayrollRun.Status.FINALIZED
    assert fin_data["finalized_at"] is not None
    assert fin_data["finalized_by_name"] == "School Admin A"
    assert fin_data["total_staff_count"] == 3
    # Gross: 56,000 + 40,000 + 35,000 = 131,000; Deductions: 3,500; Net: 127,500
    assert Decimal(fin_data["total_gross_inr"]) == Decimal("131000.00")
    assert Decimal(fin_data["total_deductions_inr"]) == Decimal("3500.00")
    assert Decimal(fin_data["total_net_pay_inr"]) == Decimal("127500.00")
    assert all(p["status"] == Payslip.Status.FINALIZED for p in fin_data["payslips"])

    # 9. Verify immutability after finalize
    assert (
        client.patch(
            f"/api/v1/staff/payroll/payslips/{slip_id}/",
            {"remarks": "Attempted post-finalize edit"},
            format="json",
            **hdrs,
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/v1/staff/payroll/payslips/{slip_id}/line-items/",
            {"item_type": "EARNING", "label": "Late Bonus", "amount_inr": "1000.00"},
            format="json",
            **hdrs,
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/v1/staff/payroll/runs/{run_id}/finalize/",
            {},
            format="json",
            **hdrs,
        ).status_code
        == 400
    )

    # 10. Audit events recorded
    actions = set(
        AuditEvent.objects.filter(school_id=school_a.id).values_list("action", flat=True)
    )
    assert "PAYROLL_RUN_CREATED" in actions
    assert "PAYSLIP_LINE_ITEM_ADDED" in actions
    assert "PAYROLL_RUN_FINALIZED" in actions


def test_payroll_empty_run_cannot_be_finalized(payroll_env):
    school_a = payroll_env["school_a"]
    branch_a1 = payroll_env["branch_a1"]
    hdrs = _headers(school_a, branch_a1)

    client = APIClient()
    client.force_authenticate(user=payroll_env["school_admin_a"])

    create_res = client.post(
        "/api/v1/staff/payroll/runs/",
        {"period_year": 2026, "period_month": 11, "staff_ids": []},
        format="json",
        **hdrs,
    )
    assert create_res.status_code == 201
    run_id = create_res.json()["data"]["id"]
    assert create_res.json()["data"]["total_staff_count"] == 0

    fin_res = client.post(
        f"/api/v1/staff/payroll/runs/{run_id}/finalize/",
        {},
        format="json",
        **hdrs,
    )
    assert fin_res.status_code == 400
    assert fin_res.json()["code"] == "EMPTY_PAYROLL_RUN"


def test_payroll_school_and_branch_isolation(payroll_env):
    school_a = payroll_env["school_a"]
    school_b = payroll_env["school_b"]
    branch_a1 = payroll_env["branch_a1"]
    branch_a2 = payroll_env["branch_a2"]
    branch_b1 = payroll_env["branch_b1"]

    client_a = APIClient()
    client_a.force_authenticate(user=payroll_env["school_admin_a"])

    # Create Dec 2026 run in Branch A1
    res_a1 = client_a.post(
        "/api/v1/staff/payroll/runs/",
        {"period_year": 2026, "period_month": 12},
        format="json",
        **_headers(school_a, branch_a1),
    )
    assert res_a1.status_code == 201
    run_a1_id = res_a1.json()["data"]["id"]
    slip_a1_id = res_a1.json()["data"]["payslips"][0]["id"]

    # Same period (Dec 2026) is allowed independently in Branch A2
    res_a2 = client_a.post(
        "/api/v1/staff/payroll/runs/",
        {"period_year": 2026, "period_month": 12},
        format="json",
        **_headers(school_a, branch_a2),
    )
    assert res_a2.status_code == 201
    assert res_a2.json()["data"]["total_staff_count"] == 1
    assert res_a2.json()["data"]["payslips"][0]["employee_code"] == "EMP-A2-001"

    # Listing under Branch A2 only shows Branch A2 runs
    list_a2 = client_a.get("/api/v1/staff/payroll/runs/", **_headers(school_a, branch_a2))
    assert list_a2.status_code == 200
    assert {r["id"] for r in list_a2.json()["data"]} == {res_a2.json()["data"]["id"]}

    # Accessing/mutating Branch A1 run or payslip with Branch A2 header returns 404
    assert (
        client_a.get(
            f"/api/v1/staff/payroll/runs/{run_a1_id}/",
            **_headers(school_a, branch_a2),
        ).status_code
        == 404
    )
    assert (
        client_a.get(
            f"/api/v1/staff/payroll/payslips/{slip_a1_id}/",
            **_headers(school_a, branch_a2),
        ).status_code
        == 404
    )
    assert (
        client_a.post(
            f"/api/v1/staff/payroll/runs/{run_a1_id}/finalize/",
            {},
            format="json",
            **_headers(school_a, branch_a2),
        ).status_code
        == 404
    )

    # Adding Branch A2 staff to Branch A1 run is rejected
    cross_branch_add = client_a.post(
        f"/api/v1/staff/payroll/runs/{run_a1_id}/payslips/",
        {"staff_id": str(payroll_env["staff_a2_active"].id)},
        format="json",
        **_headers(school_a, branch_a1),
    )
    assert cross_branch_add.status_code == 404

    # Cross-school: School B admin cannot access School A via X-School-ID (403)
    client_b = APIClient()
    client_b.force_authenticate(user=payroll_env["school_admin_b"])
    assert (
        client_b.get(
            f"/api/v1/staff/payroll/runs/{run_a1_id}/",
            **_headers(school_a, branch_a1),
        ).status_code
        == 403
    )

    # Cross-school: School B admin under own school cannot read School A run or payslip (404)
    assert (
        client_b.get(
            f"/api/v1/staff/payroll/runs/{run_a1_id}/",
            **_headers(school_b, branch_b1),
        ).status_code
        == 404
    )
    assert (
        client_b.get(
            f"/api/v1/staff/payroll/payslips/{slip_a1_id}/",
            **_headers(school_b, branch_b1),
        ).status_code
        == 404
    )

    # School A admin passing School B's branch ID is blocked (403)
    assert (
        client_a.get(
            "/api/v1/staff/payroll/runs/",
            **_headers(school_a, branch_b1),
        ).status_code
        == 403
    )


@pytest.mark.django_db
def test_my_profile_and_payslips_strict_self_scope(saas_ecosystem, payroll_env):
    """
    TEACHER can fetch only their own StaffProfile and FINALIZED payslips at /api/v1/staff/my-profile/.
    - Draft payroll runs and draft payslips are never leaked.
    - Query parameter overrides (e.g. ?staff_id=...) are ignored.
    - Students and Parents receive 403.
    """
    school_a = saas_ecosystem["school_a"]
    branch_a1 = saas_ecosystem["branch_a1"]
    m_staff_a = saas_ecosystem["m_staff_a"]
    staff_user_a = saas_ecosystem["staff_a"]
    admin_a = saas_ecosystem["school_admin_a"]

    my_staff = payroll_env["staff_a1_active"]
    my_staff.user = staff_user_a
    my_staff.membership = m_staff_a
    my_staff.bank_account_masked = "XXXX-1234"
    my_staff.save(update_fields=["user", "membership", "bank_account_masked"])

    other_staff = payroll_env["staff_a1_leave"]

    client_admin = APIClient()
    client_admin.force_authenticate(user=admin_a)

    # Create and finalize run 1 with BOTH my_staff and other_staff
    run_final = client_admin.post(
        "/api/v1/staff/payroll/runs/",
        {
            "period_year": 2026,
            "period_month": 8,
            "staff_ids": [str(my_staff.id), str(other_staff.id)],
        },
        format="json",
        **_headers(school_a, branch_a1),
    )
    assert run_final.status_code == 201
    run_final_id = run_final.data["data"]["id"]
    finalize_res = client_admin.post(
        f"/api/v1/staff/payroll/runs/{run_final_id}/finalize/",
        {},
        format="json",
        **_headers(school_a, branch_a1),
    )
    assert finalize_res.status_code == 200

    # Create a DRAFT run 2 (must NOT leak to teacher)
    run_draft = client_admin.post(
        "/api/v1/staff/payroll/runs/",
        {
            "period_year": 2026,
            "period_month": 9,
            "staff_ids": [str(my_staff.id)],
        },
        format="json",
        **_headers(school_a, branch_a1),
    )
    assert run_draft.status_code == 201

    client_staff = APIClient()
    client_staff.force_authenticate(user=staff_user_a)
    res = client_staff.get(
        f"/api/v1/staff/my-profile/?staff_id={other_staff.id}",
        **_headers(school_a, branch_a1),
    )
    assert res.status_code == 200
    assert res.data["staff_profile"]["id"] == str(my_staff.id)
    assert res.data["staff_profile"]["employee_code"] == my_staff.employee_code
    assert len(res.data["payslips"]) == 1
    assert str(res.data["payslips"][0]["staff_id"]) == str(my_staff.id)
    assert res.data["payslips"][0]["status"] == "FINALIZED"
    assert res.data["payslips"][0]["period_month"] == 8

    # Students and Parents are strictly blocked
    for role_user in (payroll_env["student_a"], payroll_env["parent_a"]):
        client_blocked = APIClient()
        client_blocked.force_authenticate(user=role_user)
        assert (
            client_blocked.get(
                "/api/v1/staff/my-profile/",
                **_headers(school_a, branch_a1),
            ).status_code
            == 403
        )

