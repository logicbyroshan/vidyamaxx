"""
End-to-End Class-Scope & Teacher Module Delegation Tests:
- SCHOOL_EXECUTIVE defaults to ALL students in the school.
- TEACHER defaults to NO students in the school.
- SCHOOL_ADMIN can restrict SCHOOL_EXECUTIVE to specific classes/sections (enforced on list & detail).
- Restricted SCHOOL_EXECUTIVE CANNOT assign classes/sections they cannot see (403 CLASS_SCOPE_ESCALATION).
- Restricted SCHOOL_EXECUTIVE CANNOT grant all_classes=True (403).
- SCHOOL_EXECUTIVE CANNOT delegate to another SCHOOL_EXECUTIVE or SCHOOL_ADMIN (403).
- SCHOOL_EXECUTIVE and SCHOOL_ADMIN can assign permitted classes and add/remove Teacher modules.
- GET /api/v1/auth/me/ exposes teacher_modules & class_scope accurately.
"""

import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.users.models import Membership, UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.students.models import Student


def _headers(school, branch):
    return {
        "HTTP_X_SCHOOL_ID": str(school.id),
        "HTTP_X_BRANCH_ID": str(branch.id),
    }


@pytest.fixture
def delegation_env(saas_ecosystem):
    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    tenant = saas_ecosystem["tenant"]

    exec_user = User.objects.create(
        email="exec.del@example.invalid",
        full_name="Executive Delegate",
        is_verified=True,
    )
    m_exec = Membership.objects.create(
        user=exec_user,
        tenant=tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )

    session = AcademicSession.objects.create(
        school=school,
        branch=branch,
        name="2026-27",
        code="2026-27",
        start_date="2026-04-01",
        end_date="2027-03-31",
        is_current=True,
    )
    gc_10 = GradeClass.objects.create(school=school, branch=branch, code="CLS-10", name="Class 10", numeric_grade=10)
    sec_10a = Section.objects.create(school=school, branch=branch, grade_class=gc_10, name="A", code="10-A")
    gc_9 = GradeClass.objects.create(school=school, branch=branch, code="CLS-9", name="Class 9", numeric_grade=9)
    sec_9a = Section.objects.create(school=school, branch=branch, grade_class=gc_9, name="A", code="9-A")

    stu_10 = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="DEL-10-01",
        full_name="Student Ten",
        current_academic_session=session,
        current_grade_class=gc_10,
        current_section=sec_10a,
        class_section_label="10-A",
    )
    stu_9 = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="DEL-9-01",
        full_name="Student Nine",
        current_academic_session=session,
        current_grade_class=gc_9,
        current_section=sec_9a,
        class_section_label="9-A",
    )

    return {
        "school": school,
        "branch": branch,
        "admin": saas_ecosystem["school_admin_a"],
        "exec_user": exec_user,
        "m_exec": m_exec,
        "teacher": saas_ecosystem["staff_a"],
        "m_teacher": saas_ecosystem["m_staff_a"],
        "gc_10": gc_10,
        "sec_10a": sec_10a,
        "gc_9": gc_9,
        "sec_9a": sec_9a,
        "stu_10": stu_10,
        "stu_9": stu_9,
    }


@pytest.mark.django_db
def test_student_defaults_and_anti_escalation_delegation(delegation_env):
    e = delegation_env
    h = _headers(e["school"], e["branch"])

    c_admin = APIClient()
    c_admin.force_authenticate(user=e["admin"])
    c_exec = APIClient()
    c_exec.force_authenticate(user=e["exec_user"])
    c_teacher = APIClient()
    c_teacher.force_authenticate(user=e["teacher"])

    # 1. Defaults: Executive sees ALL students; Teacher sees NO students
    exec_default = c_exec.get("/api/v1/students/", **h)
    assert exec_default.status_code == 200
    assert {r["admission_number"] for r in exec_default.data["results"]} == {"DEL-10-01", "DEL-9-01"}

    teacher_default = c_teacher.get("/api/v1/students/", **h)
    assert teacher_default.status_code == 200
    assert teacher_default.data["results"] == []

    # 2. School Admin restricts Executive to Class 10 only
    restrict_exec = c_admin.put(
        f"/api/v1/permissions/delegation/{e['m_exec'].id}/",
        {"all_classes": False, "grade_class_ids": [str(e["gc_10"].id)], "section_ids": []},
        format="json",
        **h,
    )
    assert restrict_exec.status_code == 200

    exec_restricted = c_exec.get("/api/v1/students/", **h)
    assert [r["admission_number"] for r in exec_restricted.data["results"]] == ["DEL-10-01"]
    # Detail endpoint enforces restriction (404 on Class 9 student)
    assert c_exec.get(f"/api/v1/students/{e['stu_9'].id}/", **h).status_code == 404

    # 3. Delegation targets list for restricted Executive shows ONLY Class 10 and ONLY Teachers
    targets_res = c_exec.get("/api/v1/permissions/delegation/targets/", **h)
    assert targets_res.status_code == 200
    assert targets_res.data["actor_restricted"] is True
    assert {c["id"] for c in targets_res.data["assignable_classes"]} == {str(e["gc_10"].id)}
    assert all(t["user_type"] == UserType.TEACHER for t in targets_res.data["targets"])

    # 4. Restricted Executive CANNOT assign Class 9 (403)
    bad_class = c_exec.put(
        f"/api/v1/permissions/delegation/{e['m_teacher'].id}/",
        {"all_classes": False, "grade_class_ids": [str(e["gc_9"].id)], "section_ids": []},
        format="json",
        **h,
    )
    assert bad_class.status_code == 403

    # 5. Restricted Executive CANNOT grant all_classes=True (403)
    bad_all = c_exec.put(
        f"/api/v1/permissions/delegation/{e['m_teacher'].id}/",
        {"all_classes": True},
        format="json",
        **h,
    )
    assert bad_all.status_code == 403

    # 6. Executive CANNOT modify another Executive (self) (403)
    bad_target = c_exec.put(
        f"/api/v1/permissions/delegation/{e['m_exec'].id}/",
        {"all_classes": True},
        format="json",
        **h,
    )
    assert bad_target.status_code == 403

    # 7. Restricted Executive assigns Class 10 + custom modules to Teacher
    ok_assign = c_exec.put(
        f"/api/v1/permissions/delegation/{e['m_teacher'].id}/",
        {
            "all_classes": False,
            "grade_class_ids": [str(e["gc_10"].id)],
            "section_ids": [],
            "teacher_modules": ["students", "homework", "timetable"],
        },
        format="json",
        **h,
    )
    assert ok_assign.status_code == 200

    # Teacher now sees ONLY Class 10 students
    teacher_scoped = c_teacher.get("/api/v1/students/", **h)
    assert [r["admission_number"] for r in teacher_scoped.data["results"]] == ["DEL-10-01"]

    # /auth/me/ reflects teacher_modules & class_scope accurately
    me_res = c_teacher.get("/api/v1/auth/me/", **h)
    assert me_res.status_code == 200
    assert me_res.data["teacher_modules"] == ["homework", "students", "timetable"]
    assert me_res.data["class_scope"]["grade_class_ids"] == [str(e["gc_10"].id)]

    # 8. School Admin resets Executive back to default ALL STUDENTS
    reset_exec = c_admin.put(
        f"/api/v1/permissions/delegation/{e['m_exec'].id}/",
        {"all_classes": True},
        format="json",
        **h,
    )
    assert reset_exec.status_code == 200
    exec_all_again = c_exec.get("/api/v1/students/", **h)
    assert {r["admission_number"] for r in exec_all_again.data["results"]} == {"DEL-10-01", "DEL-9-01"}


@pytest.mark.django_db
def test_operational_task_grants_are_narrow_branch_scoped_and_revocable(delegation_env, saas_ecosystem):
    env = delegation_env
    school, branch = env["school"], env["branch"]
    headers = _headers(school, branch)
    teacher = APIClient()
    teacher.force_authenticate(env["teacher"])
    executive = APIClient()
    executive.force_authenticate(env["exec_user"])
    own_url = "/api/v1/permissions/delegation/tasks/"
    grant_url = f"{own_url}{env['m_teacher'].id}/"
    lookup = "/api/v1/finance/students/lookup/"
    assert teacher.get(lookup, {"search": "DEL-10-01"}, **headers).status_code == 403
    assert teacher.put(grant_url, {"tasks": {}}, format="json", **headers).status_code == 403

    grant = {"tasks": {"fees.collection": ["view", "create"]}}
    assert executive.put(grant_url, grant, format="json", **headers).status_code == 200
    assert teacher.get(own_url, **headers).json()["tasks"] == grant["tasks"]
    result = teacher.get(lookup, {"search": "DEL-10-01"}, **headers)
    assert result.status_code == 200
    assert [entry["id"] for entry in result.json()["results"]] == [str(env["stu_10"].id)]
    assert teacher.get("/api/v1/finance/ledger/", **headers).status_code == 403
    assert teacher.post("/api/v1/finance/invoices/", {}, format="json", **headers).status_code == 403
    from decimal import Decimal
    from modules.finance.models import StudentFeeInvoice

    invoice = StudentFeeInvoice.objects.create(
        school=school, branch=branch, student=env["stu_10"], invoice_number="TASK-INVOICE-1",
        admission_number=env["stu_10"].admission_number, student_name=env["stu_10"].full_name,
        gross_fee_inr=Decimal("100.00"), net_assessed_fee_inr=Decimal("100.00"),
        due_amount_inr=Decimal("100.00"),
    )
    collected = teacher.post(
        "/api/v1/finance/collect/",
        {"invoice_id": str(invoice.id), "receipt_number": "TASK-RECEIPT-1",
         "amount_inr": "25.00", "payment_mode": "Cash"},
        format="json", **headers,
    )
    assert collected.status_code == 201
    assert collected.json()["data"]["invoice"]["due_amount_inr"] == "75.00"
    receipt_id = collected.json()["data"]["receipt"]["id"]
    assert teacher.get(f"/api/v1/finance/receipts/{receipt_id}/", **headers).status_code == 200
    from core.campuses.models import Branch

    other_branch = Branch.objects.create(school=school, code="TASK-NOT-GRANTED", name="Other Branch")
    assert teacher.get(lookup, **_headers(school, other_branch)).status_code == 403

    denied = executive.put(
        grant_url, {"tasks": {"fees.history": ["view", "create"]}}, format="json", **headers
    )
    assert denied.status_code == 400
    assert executive.put(grant_url, {"tasks": {}}, format="json", **headers).status_code == 200
    assert teacher.get(own_url, **headers).json()["tasks"] == {}
    assert teacher.get(lookup, **headers).status_code == 403
    assert teacher.get(f"/api/v1/finance/receipts/{receipt_id}/", **headers).status_code == 403
    principal = User.objects.create(email="principal.tasks@example.invalid", full_name="Principal Tasks")
    Membership.objects.create(
        user=principal, tenant=school.tenant, school=school, default_branch=branch,
        user_type=UserType.PRINCIPAL,
    )
    manager = APIClient()
    manager.force_authenticate(principal)
    assert manager.put(
        grant_url, {"tasks": {"fees.history": ["view"]}}, format="json", **headers
    ).status_code == 200
    assert teacher.get("/api/v1/finance/ledger/", **headers).status_code == 200
    assert teacher.get(lookup, **headers).status_code == 403
