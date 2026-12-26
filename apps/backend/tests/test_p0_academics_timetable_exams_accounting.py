"""
Workstream E Verification Suite:
- Academics GradeClass / Section / ClassSubjectMapping / AcademicMilestone branch-scoped CRUD & delete
- Timetable STUDENT/PARENT isolation without class_section & replace_existing with branch=None entries
- OnlineExams PLATFORM_ADMIN/PLATFORM_EXECUTIVE roles & branch=None visibility
- SecurityPolicy role_matrix persistence via PUT/PATCH/GET /api/v1/permissions/policies/
- Analytics report row_count for examinations/fees/faculty & class-scoped SCHOOL_EXECUTIVE CSV exports
- Accounting _next_entry_number School select_for_update lock & first-of-year JE-YYYY-0001 safety
"""

from datetime import date
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.db import transaction
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import School
from core.permissions.models import SecurityPolicy
from core.permissions.services import set_delegated_class_scope
from core.users.models import Membership, UserType
from modules.academics.models import (
    AcademicMilestone,
    ClassSubjectMapping,
    GradeClass,
    Section,
)
from modules.accounting.models import ChartOfAccount, JournalEntry
from modules.accounting.services import _next_entry_number
from modules.attendance.models import StudentAttendanceRecord
from modules.examinations.models import ExaminationCycle, OnlineExam, StudentExamMark
from modules.finance.models import StudentFeeInvoice
from modules.hr.models import StaffProfile
from modules.students.models import Guardian, Student, StudentGuardianLink
from modules.timetable.models import TimetableEntry


def _headers(school, branch=None):
    hdrs = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        hdrs["HTTP_X_BRANCH_ID"] = str(branch.id)
    return hdrs


# ── 1. Academics Branch CRUD + Delete ────────────────────────────────────────


@pytest.mark.django_db
def test_academics_crud_delete_and_branch_isolation(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch1 = env["branch_a1"]
    branch2 = Branch.objects.create(
        school=school, code="CMP-02", name="North Campus", city="Delhi", is_primary=False
    )

    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    h1 = _headers(school, branch1)
    h2 = _headers(school, branch2)

    # Create GradeClass in branch1
    cls_res = client.post(
        "/api/v1/academics/classes/",
        {
            "code": "CLS-10",
            "name": "Class 10",
            "numeric_grade": 10,
            "stage": "Secondary Wing",
            "class_mentor_name": "Dr. Sharma",
            "room_number": "Room 201",
            "section_names": ["A"],
        },
        format="json",
        **h1,
    )
    assert cls_res.status_code == 201
    cls_id = cls_res.data["grade_class"]["id"]

    # Branch1 can GET & PATCH GradeClass; Branch2 cannot (404)
    assert client.get(f"/api/v1/academics/classes/{cls_id}/", **h1).status_code == 200
    assert client.get(f"/api/v1/academics/classes/{cls_id}/", **h2).status_code == 404
    patch_cls = client.patch(
        f"/api/v1/academics/classes/{cls_id}/",
        {"room_number": "Room 205"},
        format="json",
        **h1,
    )
    assert patch_cls.status_code == 200
    assert patch_cls.data["grade_class"]["room_number"] == "Room 205"
    assert (
        client.patch(
            f"/api/v1/academics/classes/{cls_id}/",
            {"room_number": "Hacked"},
            format="json",
            **h2,
        ).status_code
        == 404
    )

    # School-wide branch=None GradeClass is visible across branches
    global_cls = GradeClass.objects.create(
        school=school, branch=None, code="CLS-GLOBAL", name="Class 12", numeric_grade=12
    )
    list_b2 = client.get("/api/v1/academics/classes/", **h2)
    assert list_b2.status_code == 200
    assert [c["id"] for c in list_b2.data["results"]] == [str(global_cls.id)]

    # Section CRUD + duplicate 409 + branch isolation
    sec_res = client.post(
        "/api/v1/academics/sections/",
        {
            "grade_class": cls_id,
            "name": "B",
            "code": "10-B",
            "capacity": 45,
            "room_number": "Room 202",
        },
        format="json",
        **h1,
    )
    assert sec_res.status_code == 201
    sec_id = sec_res.data["section"]["id"]
    assert (
        client.post(
            "/api/v1/academics/sections/",
            {"grade_class": cls_id, "name": "B", "code": "10-B-DUP"},
            format="json",
            **h1,
        ).status_code
        in (400, 409)
    )
    assert client.get(f"/api/v1/academics/sections/{sec_id}/", **h1).status_code == 200
    assert client.get(f"/api/v1/academics/sections/{sec_id}/", **h2).status_code == 404
    assert (
        client.patch(
            f"/api/v1/academics/sections/{sec_id}/",
            {"capacity": 50},
            format="json",
            **h1,
        ).data["section"]["capacity"]
        == 50
    )

    # ClassSubjectMapping upsert + delete + branch isolation
    sub_res = client.post(
        "/api/v1/academics/class-subjects/",
        {
            "grade_class_id": cls_id,
            "subject_code": "MTH-10",
            "subject_name": "Mathematics",
            "weekly_periods": 6,
        },
        format="json",
        **h1,
    )
    assert sub_res.status_code == 200
    mapping_id = sub_res.data["mapping"]["id"]
    assert client.delete(f"/api/v1/academics/class-subjects/{mapping_id}/", **h2).status_code == 404
    assert client.delete(f"/api/v1/academics/class-subjects/{mapping_id}/", **h1).status_code == 200
    assert not ClassSubjectMapping.objects.filter(id=mapping_id).exists()

    # AcademicMilestone CRUD + delete + branch isolation
    ms_res = client.post(
        "/api/v1/academics/milestones/",
        {
            "class_code": "CLS-10",
            "title": "Term 1 Exam",
            "term": "Term 1",
            "start_date": "2026-09-01",
            "end_date": "2026-09-15",
            "target_syllabus_coverage": 50,
            "assessment_type": "Mid-Term Exam",
            "status": "Upcoming",
        },
        format="json",
        **h1,
    )
    assert ms_res.status_code == 201
    ms_id = ms_res.data["milestone"]["id"]
    assert client.get(f"/api/v1/academics/milestones/{ms_id}/", **h2).status_code == 404
    patch_ms = client.patch(
        f"/api/v1/academics/milestones/{ms_id}/",
        {"target_syllabus_coverage": 65, "status": "In Progress"},
        format="json",
        **h1,
    )
    assert patch_ms.status_code == 200
    assert patch_ms.data["milestone"]["target_syllabus_coverage"] == 65
    assert client.delete(f"/api/v1/academics/milestones/{ms_id}/", **h1).status_code == 200
    assert not AcademicMilestone.objects.filter(id=ms_id).exists()

    # Delete section & GradeClass
    assert client.delete(f"/api/v1/academics/sections/{sec_id}/", **h1).status_code == 200
    assert not Section.objects.filter(id=sec_id).exists()
    assert client.delete(f"/api/v1/academics/classes/{cls_id}/", **h2).status_code == 404
    assert client.delete(f"/api/v1/academics/classes/{cls_id}/", **h1).status_code == 200
    assert not GradeClass.objects.filter(id=cls_id).exists()


# ── 2. Timetable Student/Parent Isolation + branch=None Replacement ──────────


@pytest.mark.django_db
def test_timetable_student_parent_isolation_and_global_branch_replacement(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch = env["branch_a1"]
    tenant = env["tenant"]
    headers = _headers(school, branch)

    student_user = User.objects.create_user(
        email="tt.student@example.invalid", full_name="TT Student", is_verified=True
    )
    Membership.objects.create(
        user=student_user, tenant=tenant, school=school, default_branch=branch, user_type=UserType.STUDENT
    )
    stu_10a = Student.objects.create(
        school=school,
        branch=branch,
        user=student_user,
        admission_number="TT-10A",
        full_name="TT Student",
        class_section_label="10-A",
    )

    parent_user = User.objects.create_user(
        email="tt.parent@example.invalid", full_name="TT Parent", is_verified=True
    )
    Membership.objects.create(
        user=parent_user, tenant=tenant, school=school, default_branch=branch, user_type=UserType.PARENT
    )
    guardian = Guardian.objects.create(
        school=school, branch=branch, user=parent_user, full_name="TT Parent", phone="9000000001"
    )
    StudentGuardianLink.objects.create(school=school, branch=branch, student=stu_10a, guardian=guardian)

    TimetableEntry.objects.create(
        school=school,
        branch=branch,
        class_section_label="10-A",
        day_of_week="Monday",
        period_number=1,
        subject_name="Mathematics",
        teacher_name="Anita Verma",
        room_label="Room 101",
    )
    TimetableEntry.objects.create(
        school=school,
        branch=branch,
        class_section_label="9-B",
        day_of_week="Monday",
        period_number=1,
        subject_name="History",
        teacher_name="Ravi Kumar",
        room_label="Room 102",
    )

    client = APIClient()
    # Student without class_section sees ONLY 10-A
    client.force_authenticate(user=student_user)
    s_all = client.get("/api/v1/timetable/entries/", **headers)
    assert s_all.status_code == 200
    assert [r["class_section_label"] for r in s_all.data["results"]] == ["10-A"]
    # Student requesting another class gets empty
    s_other = client.get("/api/v1/timetable/entries/?class_section=9-B", **headers)
    assert s_other.status_code == 200
    assert s_other.data["results"] == []

    # Parent without class_section sees ONLY linked child's 10-A
    client.force_authenticate(user=parent_user)
    p_all = client.get("/api/v1/timetable/entries/", **headers)
    assert p_all.status_code == 200
    assert [r["class_section_label"] for r in p_all.data["results"]] == ["10-A"]
    p_other = client.get("/api/v1/timetable/entries/?class_section=9-B", **headers)
    assert p_other.status_code == 200
    assert p_other.data["results"] == []

    # Auto-scheduler replace_existing=True cleanly replaces school-wide branch=None entries
    StaffProfile.objects.create(school=school, branch=branch, full_name="Anita Verma", employee_code="T-VERMA")
    TimetableEntry.objects.create(
        school=school,
        branch=None,
        class_section_label="8-C",
        day_of_week="Monday",
        period_number=1,
        subject_name="Old Legacy",
        teacher_name="Anita Verma",
        room_label="Room 301",
    )
    client.force_authenticate(user=env["school_admin_a"])
    gen_req = {
        "class_section_label": "8-C",
        "days": ["Monday"],
        "replace_existing": True,
        "lessons": [
            {"subject_name": "Science", "teacher_name": "Anita Verma", "room_label": "Room 301", "count": 1}
        ],
    }
    preview = client.post("/api/v1/timetable/generate/", gen_req, format="json", **headers)
    assert preview.status_code == 200
    gen_req["expected"] = preview.data["results"]
    applied = client.post("/api/v1/timetable/generate/", gen_req, format="json", **headers)
    assert applied.status_code == 200
    assert applied.data["applied"] is True
    entries_8c = TimetableEntry.objects.filter(school=school, class_section_label="8-C")
    assert entries_8c.count() == 1
    assert entries_8c.first().subject_name == "Science"


# ── 3. OnlineExams Platform Roles + branch=None Visibility ─────────────────


@pytest.mark.django_db
def test_online_exams_platform_roles_and_global_branch_visibility(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch = env["branch_a1"]
    headers = _headers(school, branch)

    # Create a school-wide (branch=None) exam directly
    global_exam = OnlineExam.objects.create(
        school=school,
        branch=None,
        title="School-Wide Olympiad",
        class_section="10-A",
        duration_minutes=15,
        questions=[{"prompt": "2+2?", "choices": ["3", "4"], "correct": 1}],
        status="draft",
    )

    client = APIClient()
    # PLATFORM_EXECUTIVE can list & see branch=None exam, create, and publish
    client.force_authenticate(user=env["super_exec"])
    list_exec = client.get("/api/v1/examinations/online/", **headers)
    assert list_exec.status_code == 200
    assert any(str(row["id"]) == str(global_exam.id) for row in list_exec.data["results"])

    pub_res = client.post(f"/api/v1/examinations/online/{global_exam.id}/publish/", {}, format="json", **headers)
    assert pub_res.status_code == 200

    # PLATFORM_ADMIN can create & release exams
    client.force_authenticate(user=env["super_admin"])
    created = client.post(
        "/api/v1/examinations/online/",
        {
            "title": "Platform Admin Quiz",
            "class_section": "10-A",
            "duration_minutes": 10,
            "questions": [{"prompt": "Capital of India?", "choices": ["Mumbai", "New Delhi"], "correct": 1}],
        },
        format="json",
        **headers,
    )
    assert created.status_code == 201
    created_id = created.data["id"]
    assert client.post(f"/api/v1/examinations/online/{created_id}/publish/", {}, format="json", **headers).status_code == 200
    assert client.post(f"/api/v1/examinations/online/{created_id}/release/", {}, format="json", **headers).status_code == 200


# ── 4. SecurityPolicy Role Matrix Persistence ────────────────────────────────


@pytest.mark.django_db
def test_security_policy_role_matrix_persistence(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch = env["branch_a1"]
    headers = _headers(school, branch)

    client = APIClient()
    # School Admin cannot mutate SecurityPolicy (403)
    client.force_authenticate(user=env["school_admin_a"])
    assert client.get("/api/v1/permissions/policies/", **headers).status_code == 403

    # Platform Admin persists role_matrix via PUT
    client.force_authenticate(user=env["super_admin"])
    matrix_payload = [
        {"key": "students", "schoolAdmin": True, "schoolExecutive": True, "teacher": True, "student": False, "parent": False},
        {"key": "finance", "schoolAdmin": True, "schoolExecutive": False, "teacher": False, "student": True, "parent": True},
    ]
    put_res = client.put(
        "/api/v1/permissions/policies/",
        {
            "two_factor_enforced": True,
            "session_timeout_minutes": 45,
            "ip_whitelist_cidrs": ["103.21.244.0/24"],
            "role_matrix": matrix_payload,
        },
        format="json",
        **headers,
    )
    assert put_res.status_code == 200
    assert put_res.data["policy"]["session_timeout_minutes"] == 45
    assert put_res.data["policy"]["ip_whitelist_cidrs"] == ["103.21.244.0/24"]
    assert put_res.data["policy"]["role_matrix"] == matrix_payload

    # PATCH parameter update preserves role_matrix; GET returns persisted state cleanly
    patch_res = client.patch(
        "/api/v1/permissions/policies/",
        {"session_timeout_minutes": 60},
        format="json",
        **headers,
    )
    assert patch_res.status_code == 200
    get_res = client.get("/api/v1/permissions/policies/", **headers)
    assert get_res.status_code == 200
    assert get_res.data["policy"]["session_timeout_minutes"] == 60
    assert get_res.data["policy"]["ip_whitelist_cidrs"] == ["103.21.244.0/24"]
    assert get_res.data["policy"]["role_matrix"] == matrix_payload
    assert SecurityPolicy.objects.filter(school=school).exists()


# ── 5. Analytics row_count & Executive Class-Scoped Export ───────────────────


@pytest.mark.django_db
def test_analytics_row_count_and_executive_class_scoped_export(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch = env["branch_a1"]
    tenant = env["tenant"]
    headers = _headers(school, branch)

    gc_10 = GradeClass.objects.create(school=school, branch=branch, code="CLS-10", name="Class 10", numeric_grade=10)
    sec_10a = Section.objects.create(school=school, branch=branch, grade_class=gc_10, name="A", code="10-A")
    gc_9 = GradeClass.objects.create(school=school, branch=branch, code="CLS-9", name="Class 9", numeric_grade=9)
    sec_9a = Section.objects.create(school=school, branch=branch, grade_class=gc_9, name="A", code="9-A")

    stu_10 = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="EXP-10-01",
        full_name="Ten Student",
        current_grade_class=gc_10,
        current_section=sec_10a,
        class_section_label="10-A",
    )
    stu_9 = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="EXP-9-01",
        full_name="Nine Student",
        current_grade_class=gc_9,
        current_section=sec_9a,
        class_section_label="9-A",
    )
    StudentFeeInvoice.objects.create(
        school=school, branch=branch, invoice_number="INV-10", student=stu_10,
        admission_number="EXP-10-01", student_name="Ten Student", class_section_label="10-A",
    )
    StudentFeeInvoice.objects.create(
        school=school, branch=branch, invoice_number="INV-9", student=stu_9,
        admission_number="EXP-9-01", student_name="Nine Student", class_section_label="9-A",
    )
    StudentAttendanceRecord.objects.create(
        school=school, branch=branch, student=stu_10, admission_number="EXP-10-01",
        student_name="Ten Student", class_section_label="10-A", attendance_date=date(2026, 9, 1),
    )
    StudentAttendanceRecord.objects.create(
        school=school, branch=branch, student=stu_9, admission_number="EXP-9-01",
        student_name="Nine Student", class_section_label="9-A", attendance_date=date(2026, 9, 1),
    )
    exam_cycle = ExaminationCycle.objects.create(
        school=school, branch=branch, code="EX-2026", name="Term 1",
        start_date=date(2026, 9, 1), end_date=date(2026, 9, 10),
    )
    StudentExamMark.objects.create(
        school=school, branch=branch, examination=exam_cycle, student=stu_10,
        admission_number="EXP-10-01", student_name="Ten Student", class_section_label="10-A",
        subject_code="MTH", subject_name="Math", total_marks=Decimal("90.00"), max_total_marks=Decimal("100.00"),
    )
    StudentExamMark.objects.create(
        school=school, branch=branch, examination=exam_cycle, student=stu_9,
        admission_number="EXP-9-01", student_name="Nine Student", class_section_label="9-A",
        subject_code="MTH", subject_name="Math", total_marks=Decimal("80.00"), max_total_marks=Decimal("100.00"),
    )
    StaffProfile.objects.create(school=school, branch=branch, full_name="Faculty Member", employee_code="FAC-1")

    admin_client = APIClient()
    admin_client.force_authenticate(user=env["school_admin_a"])

    # Verify POST /analytics/reports/ computes real row_count for examinations, fees, faculty
    for idx, (domain, expected_count) in enumerate([("examinations", 2), ("fees", 2), ("faculty", 1)], start=1):
        rep = admin_client.post(
            "/api/v1/analytics/reports/",
            {
                "report_code": f"REP-AUTO-{idx}",
                "domain": domain,
                "title": f"Auto {domain}",
                "export_format": "csv",
            },
            format="json",
            **headers,
        )
        assert rep.status_code == 201
        assert rep.data["data"]["row_count"] == expected_count

    # Create restricted SCHOOL_EXECUTIVE scoped ONLY to Class 10
    exec_user = User.objects.create_user(
        email="scoped.exec@example.invalid", full_name="Scoped Exec", is_verified=True
    )
    m_exec = Membership.objects.create(
        user=exec_user, tenant=tenant, school=school, default_branch=branch, user_type=UserType.SCHOOL_EXECUTIVE
    )
    set_delegated_class_scope(
        school=school,
        actor_membership=env["m_admin_a"],
        target_membership=m_exec,
        all_classes=False,
        grade_class_ids=[str(gc_10.id)],
        section_ids=[],
    )

    exec_client = APIClient()
    exec_client.force_authenticate(user=exec_user)
    for domain in ("students", "fees", "attendance", "examinations"):
        exp = exec_client.get(f"/api/v1/analytics/reports/export/?domain={domain}", **headers)
        assert exp.status_code == 200
        body = exp.content.decode("utf-8")
        assert "EXP-10-01" in body
        assert "EXP-9-01" not in body

    # School Admin export still sees both
    admin_exp = admin_client.get("/api/v1/analytics/reports/export/?domain=fees", **headers)
    assert admin_exp.status_code == 200
    admin_body = admin_exp.content.decode("utf-8")
    assert "EXP-10-01" in admin_body and "EXP-9-01" in admin_body


# ── 6. Accounting Concurrent JE-YYYY-0001 Lock Safety ────────────────────────


@pytest.mark.django_db
def test_accounting_next_entry_number_locks_school_row(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch = env["branch_a1"]

    cash = ChartOfAccount.objects.create(
        school=school, branch=branch, account_code="1001", account_name="Cash",
        account_type=ChartOfAccount.AccountType.ASSET,
    )
    income = ChartOfAccount.objects.create(
        school=school, branch=branch, account_code="4001", account_name="Income",
        account_type=ChartOfAccount.AccountType.INCOME,
    )

    # Verify School.objects.select_for_update().get(id=school.id) is invoked before JournalEntry query
    original_select_for_update = School.objects.select_for_update
    lock_calls = []

    def tracked_select_for_update(*args, **kwargs):
        lock_calls.append((args, kwargs))
        return original_select_for_update(*args, **kwargs)

    with patch.object(School.objects, "select_for_update", side_effect=tracked_select_for_update):
        with transaction.atomic():
            first_num = _next_entry_number(school, date(2027, 1, 1))
            assert first_num == "JE-2027-0001"
            assert len(lock_calls) == 1

    # Posting via API increments sequentially from JE-2027-0001 -> JE-2027-0002
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    headers = _headers(school, branch)

    for expected_num in ("JE-2027-0001", "JE-2027-0002"):
        res = client.post(
            "/api/v1/accounting/entries/",
            {
                "entry_date": "2027-01-01",
                "description": f"First of year {expected_num}",
                "lines": [
                    {"account_id": str(cash.id), "debit_inr": "100.00", "credit_inr": "0.00"},
                    {"account_id": str(income.id), "debit_inr": "0.00", "credit_inr": "100.00"},
                ],
            },
            format="json",
            **headers,
        )
        assert res.status_code == 201
        assert res.data["entry_number"] == expected_num

    assert JournalEntry.objects.filter(school=school, entry_number__startswith="JE-2027-").count() == 2
