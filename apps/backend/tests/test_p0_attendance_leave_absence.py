"""
P0 Closure Tests:
- Automatic Leave -> Attendance Linkage, Roster `on_leave`, Locked-Date Skip & `attendance_pct` Sync
- Correction Log Creation, Roster Metadata & `GET /api/v1/attendance/corrections/` RBAC Scope
- `SCHOOL_EXECUTIVE` Register, Leave Apply/Decide & Staff Absence Report Access
- `TEACHER` Scope Isolation & Denial on Others' Absences
- `STUDENT`/`PARENT` Self-Only `/attendance/records/` vs 403 on `/roster/`, `/corrections/`, `/staff-absences/`
- Cross-Branch / Cross-School Isolation & Live CSV Export
"""

from datetime import date, timedelta
from decimal import Decimal
import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.attendance.models import (
    AttendanceCorrectionLog,
    LeaveApplication,
    StudentAttendanceRecord,
)
from modules.hr.models import StaffProfile
from modules.students.models import Guardian, Student, StudentGuardianLink


@pytest.fixture
def p0_attendance_env(db, saas_ecosystem):
    eco = saas_ecosystem
    school_a = eco["school_a"]
    school_b = eco["school_b"]
    branch_a1 = eco["branch_a1"]
    branch_a2 = Branch.objects.create(
        school=school_a,
        code="CMP-02",
        name="Springfield North Campus",
        city="New Delhi",
        is_primary=False,
    )
    branch_b1 = eco["branch_b1"]
    tenant = eco["tenant"]

    # Activate all modules on subscription
    sub = eco["subscription"]
    sub.plan.features_json = {"modules": ["attendance", "leave", "students", "teachers", "reports", "operations"]}
    sub.plan.save(update_fields=["features_json"])
    sub.license_activated_at = timezone.now()
    sub.save(update_fields=["license_activated_at"])

    # Users: School Executive (non-teacher), Teacher 1 (10-A), Teacher 2 (10-B), Student 1, Parent 1
    exec_user = User.objects.create_user(
        email="exec.a@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Meera Nair",
        is_verified=True,
    )
    m_exec_a = Membership.objects.create(
        user=exec_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )

    teacher_b_user = User.objects.create_user(
        email="teacher.10b@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Rohan Kapoor",
        is_verified=True,
    )
    m_teacher_b = Membership.objects.create(
        user=teacher_b_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )

    branch2_teacher = User.objects.create_user(
        email="teacher.br2@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Kavita Joshi",
        is_verified=True,
    )
    m_teacher_br2 = Membership.objects.create(
        user=branch2_teacher,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a2,
        user_type=UserType.TEACHER,
    )

    student_user = User.objects.create_user(
        email="aarav.stu@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Aarav Sharma",
        is_verified=True,
    )
    Membership.objects.create(
        user=student_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.STUDENT,
    )

    parent_user = User.objects.create_user(
        email="parent.aarav@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Suresh Sharma",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )

    # Students in Branch A1 (10-A and 10-B) and Branch A2
    s_10a = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        user=student_user,
        admission_number="ADM-P0-101",
        full_name="Aarav Sharma",
        current_roll_number="101",
        class_section_label="10-A",
        attendance_pct=Decimal("100.00"),
    )
    s_10a_peer = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="ADM-P0-102",
        full_name="Diya Patel",
        current_roll_number="102",
        class_section_label="10-A",
        attendance_pct=Decimal("100.00"),
    )
    s_10b = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="ADM-P0-201",
        full_name="Kabir Singh",
        current_roll_number="201",
        class_section_label="10-B",
        attendance_pct=Decimal("100.00"),
    )
    s_br2 = Student.objects.create(
        school=school_a,
        branch=branch_a2,
        admission_number="ADM-P0-301",
        full_name="Neha Gupta",
        current_roll_number="301",
        class_section_label="10-A",
        attendance_pct=Decimal("100.00"),
    )

    guardian = Guardian.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent_user,
        full_name="Suresh Sharma",
        phone="9988776655",
    )
    StudentGuardianLink.objects.create(
        school=school_a,
        branch=branch_a1,
        student=s_10a,
        guardian=guardian,
    )

    # Grant Teacher A (eco["m_staff_a"]) attendance responsibility ONLY for 10-A students
    assign_staff_responsibility(
        school=school_a,
        actor_membership=eco["m_admin_a"],
        target_membership=eco["m_staff_a"],
        work_division=WorkDivision.ATTENDANCE,
        actions=["view", "create", "edit", "approve"],
        student_ids=[str(s_10a.id), str(s_10a_peer.id)],
    )
    # Grant Teacher B attendance responsibility ONLY for 10-B student
    assign_staff_responsibility(
        school=school_a,
        actor_membership=eco["m_admin_a"],
        target_membership=m_teacher_b,
        work_division=WorkDivision.ATTENDANCE,
        actions=["view", "create"],
        student_ids=[str(s_10b.id)],
    )

    def _client(user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    return {
        **eco,
        "branch_a2": branch_a2,
        "exec_user": exec_user,
        "m_exec_a": m_exec_a,
        "teacher_b_user": teacher_b_user,
        "m_teacher_b": m_teacher_b,
        "branch2_teacher": branch2_teacher,
        "m_teacher_br2": m_teacher_br2,
        "student_user": student_user,
        "parent_user": parent_user,
        "s_10a": s_10a,
        "s_10a_peer": s_10a_peer,
        "s_10b": s_10b,
        "s_br2": s_br2,
        "c_admin_a": _client(eco["school_admin_a"]),
        "c_admin_b": _client(eco["school_admin_b"]),
        "c_exec_a": _client(exec_user),
        "c_teacher_a": _client(eco["staff_a"]),
        "c_teacher_b": _client(teacher_b_user),
        "c_teacher_br2": _client(branch2_teacher),
        "c_student": _client(student_user),
        "c_parent": _client(parent_user),
        "hdr_a1": {
            "HTTP_X_SCHOOL_ID": str(school_a.id),
            "HTTP_X_BRANCH_ID": str(branch_a1.id),
        },
        "hdr_a2": {
            "HTTP_X_SCHOOL_ID": str(school_a.id),
            "HTTP_X_BRANCH_ID": str(branch_a2.id),
        },
        "hdr_b1": {
            "HTTP_X_SCHOOL_ID": str(school_b.id),
            "HTTP_X_BRANCH_ID": str(branch_b1.id),
        },
    }


@pytest.mark.django_db
def test_student_leave_approval_links_attendance_roster_and_pct(p0_attendance_env):
    env = p0_attendance_env
    hdr = env["hdr_a1"]
    s_10a = env["s_10a"]

    # Day 1 present, Day 2 absent, Day 3 locked present
    StudentAttendanceRecord.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        student=s_10a,
        admission_number=s_10a.admission_number,
        student_name=s_10a.full_name,
        roll_number=s_10a.current_roll_number,
        class_section_label="10-A",
        attendance_date=date(2026, 9, 9),
        status=StudentAttendanceRecord.Status.PRESENT,
    )
    StudentAttendanceRecord.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        student=s_10a,
        admission_number=s_10a.admission_number,
        student_name=s_10a.full_name,
        roll_number=s_10a.current_roll_number,
        class_section_label="10-A",
        attendance_date=date(2026, 9, 10),
        status=StudentAttendanceRecord.Status.ABSENT,
    )
    StudentAttendanceRecord.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        student=s_10a,
        admission_number=s_10a.admission_number,
        student_name=s_10a.full_name,
        roll_number=s_10a.current_roll_number,
        class_section_label="10-A",
        attendance_date=date(2026, 9, 11),
        status=StudentAttendanceRecord.Status.PRESENT,
        is_locked=True,
    )

    # Submit student leave for 2026-09-10 .. 2026-09-12
    leave_res = env["c_admin_a"].post(
        "/api/v1/attendance/leaves/",
        {
            "applicant_type": "STUDENT",
            "applicant_code": s_10a.admission_number,
            "applicant_name": s_10a.full_name,
            "class_or_dept": "10-A",
            "leave_type": "Medical Leave",
            "from_date": "2026-09-10",
            "to_date": "2026-09-12",
            "reason": "Viral fever",
        },
        format="json",
        **hdr,
    )
    assert leave_res.status_code == 201
    leave_id = leave_res.json()["data"]["id"]
    assert leave_res.json()["data"]["days_count"] == 3

    # Approve via School Executive
    decide_res = env["c_exec_a"].post(
        f"/api/v1/attendance/leaves/{leave_id}/decide/",
        {"status": "Approved", "remarks": "Doctor note checked"},
        format="json",
        **hdr,
    )
    assert decide_res.status_code == 200
    assert decide_res.json()["data"]["status"] == "Approved"

    # Day 2 (absent) -> medical_leave + correction log; Day 3 (locked) untouched; Day 4 created as medical_leave
    d10 = StudentAttendanceRecord.objects.get(
        school=env["school_a"], admission_number=s_10a.admission_number, attendance_date=date(2026, 9, 10)
    )
    d11 = StudentAttendanceRecord.objects.get(
        school=env["school_a"], admission_number=s_10a.admission_number, attendance_date=date(2026, 9, 11)
    )
    d12 = StudentAttendanceRecord.objects.get(
        school=env["school_a"], admission_number=s_10a.admission_number, attendance_date=date(2026, 9, 12)
    )
    assert d10.status == StudentAttendanceRecord.Status.MEDICAL_LEAVE
    assert leave_id in d10.remarks
    assert d11.status == StudentAttendanceRecord.Status.PRESENT  # locked skipped!
    assert d12.status == StudentAttendanceRecord.Status.MEDICAL_LEAVE
    assert leave_id in d12.remarks
    assert AttendanceCorrectionLog.objects.filter(
        record=d10, previous_status="absent", new_status="medical_leave"
    ).exists()

    # Student.attendance_pct recalculated: 2 present out of 4 total = 50.00%
    s_10a.refresh_from_db()
    assert s_10a.attendance_pct == Decimal("50.00")

    # Roster on 2026-09-12 flags s_10a on_leave=True and returns active_leaves
    roster_res = env["c_teacher_a"].get(
        "/api/v1/attendance/roster/",
        {"date": "2026-09-12", "class_section": "10-A"},
        **hdr,
    )
    assert roster_res.status_code == 200
    body = roster_res.json()
    assert len(body["active_leaves"]) == 1
    row_101 = next(r for r in body["results"] if r["admission_number"] == s_10a.admission_number)
    assert row_101["on_leave"] is True
    assert row_101["leave_status"] == "Approved"
    assert row_101["status"] == "medical_leave"


@pytest.mark.django_db
def test_correction_logs_endpoint_scope_and_half_day_pct(p0_attendance_env):
    env = p0_attendance_env
    hdr = env["hdr_a1"]
    s_peer = env["s_10a_peer"]
    s_10b = env["s_10b"]

    # Teacher A marks 10-A peer present on 2026-09-14
    res1 = env["c_teacher_a"].post(
        "/api/v1/attendance/mark-bulk/",
        {
            "attendance_date": "2026-09-14",
            "class_section_label": "10-A",
            "entries": [{"admission_number": s_peer.admission_number, "status": "present"}],
        },
        format="json",
        **hdr,
    )
    assert res1.status_code == 200

    # School Executive updates 10-A peer from present -> half_day with correction_reason
    res2 = env["c_exec_a"].post(
        "/api/v1/attendance/mark-bulk/",
        {
            "attendance_date": "2026-09-14",
            "class_section_label": "10-A",
            "correction_reason": "Left early after midday medical check",
            "entries": [{"admission_number": s_peer.admission_number, "status": "half_day"}],
        },
        format="json",
        **hdr,
    )
    assert res2.status_code == 200
    s_peer.refresh_from_db()
    assert s_peer.attendance_pct == Decimal("50.00")

    # Teacher B marks 10-B student absent then late (creates 10-B correction log)
    assert env["c_teacher_b"].post(
        "/api/v1/attendance/mark-bulk/",
        {
            "attendance_date": "2026-09-14",
            "class_section_label": "10-B",
            "entries": [{"admission_number": s_10b.admission_number, "status": "absent"}],
        },
        format="json",
        **hdr,
    ).status_code == 200
    assert env["c_teacher_b"].post(
        "/api/v1/attendance/mark-bulk/",
        {
            "attendance_date": "2026-09-14",
            "class_section_label": "10-B",
            "correction_reason": "Arrived late",
            "entries": [{"admission_number": s_10b.admission_number, "status": "late"}],
        },
        format="json",
        **hdr,
    ).status_code == 200

    # Roster shows correction_count & latest_correction_reason
    roster_res = env["c_exec_a"].get(
        "/api/v1/attendance/roster/", {"date": "2026-09-14", "class_section": "10-A"}, **hdr
    )
    assert roster_res.status_code == 200
    peer_row = next(r for r in roster_res.json()["results"] if r["admission_number"] == s_peer.admission_number)
    assert peer_row["correction_count"] == 1
    assert peer_row["latest_correction_reason"] == "Left early after midday medical check"

    # Dossier includes corrections
    dossier_res = env["c_teacher_a"].get(f"/api/v1/attendance/roster/{s_peer.id}/", **hdr)
    assert dossier_res.status_code == 200
    assert len(dossier_res.json()["corrections"]) == 1

    # GET /api/v1/attendance/corrections/ RBAC scope:
    # Teacher A sees ONLY 10-A correction, NEVER 10-B!
    t_corr = env["c_teacher_a"].get("/api/v1/attendance/corrections/", {"date": "2026-09-14"}, **hdr)
    assert t_corr.status_code == 200
    assert {row["admission_number"] for row in t_corr.json()["results"]} == {s_peer.admission_number}

    # School Admin & School Executive see BOTH 10-A and 10-B corrections
    admin_corr = env["c_admin_a"].get("/api/v1/attendance/corrections/", {"date": "2026-09-14"}, **hdr)
    assert admin_corr.status_code == 200
    assert {row["admission_number"] for row in admin_corr.json()["results"]} == {
        s_peer.admission_number,
        s_10b.admission_number,
    }
    exec_corr = env["c_exec_a"].get(
        "/api/v1/attendance/corrections/", {"student": str(s_peer.id)}, **hdr
    )
    assert exec_corr.status_code == 200
    assert len(exec_corr.json()["results"]) == 1


@pytest.mark.django_db
def test_student_parent_self_scoped_records_and_endpoint_blocks(p0_attendance_env):
    env = p0_attendance_env
    hdr = env["hdr_a1"]
    s_10a = env["s_10a"]
    s_peer = env["s_10a_peer"]

    # Create records & leaves for both s_10a and classmate s_peer
    StudentAttendanceRecord.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        student=s_10a,
        admission_number=s_10a.admission_number,
        student_name=s_10a.full_name,
        class_section_label="10-A",
        attendance_date=date(2026, 9, 15),
        status=StudentAttendanceRecord.Status.PRESENT,
    )
    StudentAttendanceRecord.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        student=s_peer,
        admission_number=s_peer.admission_number,
        student_name=s_peer.full_name,
        class_section_label="10-A",
        attendance_date=date(2026, 9, 15),
        status=StudentAttendanceRecord.Status.ABSENT,
    )
    LeaveApplication.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        applicant_type=LeaveApplication.ApplicantType.STUDENT,
        applicant_code=s_10a.admission_number,
        applicant_name=s_10a.full_name,
        class_or_dept="10-A",
        from_date=date(2026, 9, 18),
        to_date=date(2026, 9, 18),
        reason="Family function",
    )
    LeaveApplication.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        applicant_type=LeaveApplication.ApplicantType.STUDENT,
        applicant_code=s_peer.admission_number,
        applicant_name=s_peer.full_name,
        class_or_dept="10-A",
        from_date=date(2026, 9, 18),
        to_date=date(2026, 9, 18),
        reason="Other student leave",
    )

    for client in (env["c_student"], env["c_parent"]):
        rec_res = client.get("/api/v1/attendance/records/", **hdr)
        assert rec_res.status_code == 200
        body = rec_res.json()
        assert {r["admission_number"] for r in body["results"]} == {s_10a.admission_number}
        assert {lv["applicant_code"] for lv in body["leaves"]} == {s_10a.admission_number}
        assert [s["admission_number"] for s in body["students"]] == [s_10a.admission_number]

        # Institutional endpoints MUST return 403
        assert client.get("/api/v1/attendance/roster/", **hdr).status_code == 403
        assert client.get("/api/v1/attendance/corrections/", **hdr).status_code == 403
        assert client.get("/api/v1/attendance/staff-absences/", **hdr).status_code == 403


@pytest.mark.django_db
def test_staff_leave_executive_apply_report_isolation_and_csv(p0_attendance_env):
    env = p0_attendance_env
    hdr_a1 = env["hdr_a1"]
    hdr_a2 = env["hdr_a2"]
    hdr_b1 = env["hdr_b1"]
    today = timezone.localdate()

    # Create StaffProfile records so HR employment_status sync & department aggregation are verified
    exec_profile = StaffProfile.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        user=env["exec_user"],
        membership=env["m_exec_a"],
        employee_code="EXEC-001",
        full_name="Meera Nair",
        department_name="Administration",
        designation_title="School Executive",
    )
    teacher_a_profile = StaffProfile.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        user=env["staff_a"],
        membership=env["m_staff_a"],
        employee_code="TCH-001",
        full_name="Anita Verma",
        department_name="Science",
        designation_title="Senior Teacher",
    )

    # Non-teacher SCHOOL_EXECUTIVE can apply for leave via /api/v1/operations/leave/
    exec_leave = env["c_exec_a"].post(
        "/api/v1/operations/leave/",
        {"start": str(today), "end": str(today + timedelta(days=1)), "reason": "Medical checkup"},
        format="json",
        **hdr_a1,
    )
    assert exec_leave.status_code == 201
    exec_leave_id = exec_leave.json()["id"]

    # Self-approval and Teacher approval are blocked
    assert (
        env["c_exec_a"].post(
            f"/api/v1/operations/leave/{exec_leave_id}/decision/",
            {"status": "approved"},
            format="json",
            **hdr_a1,
        ).status_code
        == 400
    )
    assert (
        env["c_teacher_a"].post(
            f"/api/v1/operations/leave/{exec_leave_id}/decision/",
            {"status": "approved"},
            format="json",
            **hdr_a1,
        ).status_code
        == 403
    )

    # School Admin approves School Executive leave (2 days spanning today -> StaffProfile becomes On Leave)
    assert (
        env["c_admin_a"].post(
            f"/api/v1/operations/leave/{exec_leave_id}/decision/",
            {"status": "approved", "remarks": "Approved by Principal"},
            format="json",
            **hdr_a1,
        ).status_code
        == 200
    )
    exec_profile.refresh_from_db()
    assert exec_profile.employment_status == StaffProfile.EmploymentStatus.ON_LEAVE
    teacher_a_profile.refresh_from_db()
    assert teacher_a_profile.employment_status == StaffProfile.EmploymentStatus.ACTIVE

    # Teacher A applies for a 3-day leave, Teacher B applies for a 1-day pending leave
    t_a_leave = env["c_teacher_a"].post(
        "/api/v1/operations/leave/",
        {
            "start": str(today + timedelta(days=5)),
            "end": str(today + timedelta(days=7)),
            "reason": "Workshop",
        },
        format="json",
        **hdr_a1,
    )
    assert t_a_leave.status_code == 201
    t_a_leave_id = t_a_leave.json()["id"]
    assert (
        env["c_exec_a"].post(
            f"/api/v1/operations/leave/{t_a_leave_id}/decision/",
            {"status": "approved"},
            format="json",
            **hdr_a1,
        ).status_code
        == 200
    )

    t_b_leave = env["c_teacher_b"].post(
        "/api/v1/operations/leave/",
        {
            "start": str(today + timedelta(days=10)),
            "end": str(today + timedelta(days=10)),
            "reason": "Personal",
        },
        format="json",
        **hdr_a1,
    )
    assert t_b_leave.status_code == 201

    # Branch 2 teacher applies on Branch A2 — must NOT leak into Branch A1 report
    br2_leave = env["c_teacher_br2"].post(
        "/api/v1/operations/leave/",
        {
            "start": str(today + timedelta(days=2)),
            "end": str(today + timedelta(days=3)),
            "reason": "Branch 2 leave",
        },
        format="json",
        **hdr_a2,
    )
    assert br2_leave.status_code == 201
    # Cross-branch approval from Branch A1 header must fail (404)
    assert (
        env["c_exec_a"].post(
            f"/api/v1/operations/leave/{br2_leave.json()['id']}/decision/",
            {"status": "approved"},
            format="json",
            **hdr_a1,
        ).status_code
        == 404
    )

    # Also add an attendance.LeaveApplication(applicant_type=STAFF) for combined aggregation
    LeaveApplication.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        applicant_type=LeaveApplication.ApplicantType.STAFF,
        applicant_code="EMP-STAFF-99",
        applicant_name="Suresh Librarian",
        class_or_dept="Library",
        leave_type="Casual Leave",
        from_date=today + timedelta(days=1),
        to_date=today + timedelta(days=2),
        days_count=2,
        reason="Family visit",
        status=LeaveApplication.Status.APPROVED,
    )

    # SCHOOL_ADMIN & SCHOOL_EXECUTIVE see Branch A1 staff absence report (not Branch A2)
    for client in (env["c_admin_a"], env["c_exec_a"]):
        rep = client.get("/api/v1/attendance/staff-absences/", **hdr_a1)
        assert rep.status_code == 200
        payload = rep.json()["data"]
        assert payload["summary"]["approved_count"] == 3  # exec (2d) + teacher_a (3d) + staff app (2d)
        assert payload["summary"]["pending_count"] == 1   # teacher_b (1d)
        assert payload["summary"]["total_leave_days"] == 7
        names = {row["staff_name"] for row in payload["staff_summary"]}
        assert "Kavita Joshi" not in names  # Branch A2 isolated!
        assert {"Meera Nair", "Anita Verma", "Rohan Kapoor", "Suresh Librarian"} <= names

        # Department filter works
        lib_rep = client.get(
            "/api/v1/attendance/staff-absences/", {"department": "Library"}, **hdr_a1
        )
        assert lib_rep.status_code == 200
        assert len(lib_rep.json()["data"]["staff_summary"]) == 1
        assert lib_rep.json()["data"]["staff_summary"][0]["employee_code"] == "EMP-STAFF-99"

        # CSV export works
        csv_res = client.get(
            "/api/v1/attendance/staff-absences/", {"format": "csv"}, **hdr_a1
        )
        assert csv_res.status_code == 200
        assert "text/csv" in csv_res["Content-Type"]
        csv_text = csv_res.content.decode("utf-8")
        assert "Employee Code,Staff Name,Department" in csv_text
        assert "Anita Verma" in csv_text
        assert "Kavita Joshi" not in csv_text

    # TEACHER sees ONLY their own absence summary and is denied others' employee_code
    t_rep = env["c_teacher_a"].get("/api/v1/attendance/staff-absences/", **hdr_a1)
    assert t_rep.status_code == 200
    t_payload = t_rep.json()["data"]
    assert [row["staff_name"] for row in t_payload["staff_summary"]] == ["Anita Verma"]
    assert t_payload["summary"]["total_leave_days"] == 3
    assert (
        env["c_teacher_a"].get(
            "/api/v1/attendance/staff-absences/", {"employee_code": "EMP-STAFF-99"}, **hdr_a1
        ).status_code
        == 403
    )

    # Cross-school isolation: School B admin sees 0 records from School A
    b_rep = env["c_admin_b"].get("/api/v1/attendance/staff-absences/", **hdr_b1)
    assert b_rep.status_code == 200
    assert b_rep.json()["data"]["staff_summary"] == []
    assert b_rep.json()["data"]["summary"]["total_leave_days"] == 0
