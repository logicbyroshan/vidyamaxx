from datetime import date

import pytest

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from modules.academics.models import AcademicSession
from modules.attendance.models import LeaveApplication
from modules.events.models import SchoolCalendarEvent
from modules.examinations.models import ExaminationCycle
from modules.students.models import Guardian, Student, StudentGuardianLink
from modules.welfare.models import StaffLeave
from platform_services.audit.models import AuditEvent

YEAR_URL = "/api/v1/operations/calendar/year/"
EVENTS_URL = "/api/v1/operations/calendar/events/"


def _make_member(school, branch, email, full_name, user_type):
    user = User.objects.create_user(
        email=email,
        password="TestOnlyPassword!123",
        full_name=full_name,
        is_verified=True,
    )
    membership = Membership.objects.create(
        user=user,
        tenant=school.tenant,
        school=school,
        default_branch=branch,
        user_type=user_type,
        is_active=True,
    )
    return user, membership


@pytest.mark.django_db
def test_yearly_calendar_crud_leaves_privacy_and_isolation(api_client, saas_ecosystem):
    fx = saas_ecosystem
    school_a = fx["school_a"]
    branch_a1 = fx["branch_a1"]
    branch_a2 = Branch.objects.create(school=school_a, code="CAL-B2", name="Branch 2")

    teacher_1 = fx["staff_a"]
    m_teacher_1 = fx["m_staff_a"]
    teacher_2, m_teacher_2 = _make_member(school_a, branch_a1, "cal.t2@example.test", "Teacher Two", UserType.TEACHER)

    stu_1_user, _ = _make_member(school_a, branch_a1, "cal.s1@example.test", "Student One", UserType.STUDENT)
    stu_2_user, _ = _make_member(school_a, branch_a1, "cal.s2@example.test", "Student Two", UserType.STUDENT)
    parent_1_user, _ = _make_member(school_a, branch_a1, "cal.p1@example.test", "Parent One", UserType.PARENT)

    stu_1 = Student.objects.create(
        school=school_a, branch=branch_a1, user=stu_1_user, admission_number="CAL-01", full_name="Student One",
    )
    Student.objects.create(
        school=school_a, branch=branch_a1, user=stu_2_user, admission_number="CAL-02", full_name="Student Two",
    )
    guardian = Guardian.objects.create(school=school_a, branch=branch_a1, user=parent_1_user, full_name="Parent One")
    StudentGuardianLink.objects.create(school=school_a, branch=branch_a1, student=stu_1, guardian=guardian)

    headers_a1 = {"HTTP_X_SCHOOL_ID": str(school_a.id), "HTTP_X_BRANCH_ID": str(branch_a1.id)}
    headers_a2 = {"HTTP_X_SCHOOL_ID": str(school_a.id), "HTTP_X_BRANCH_ID": str(branch_a2.id)}
    headers_b = {"HTTP_X_SCHOOL_ID": str(fx["school_b"].id)}

    # Admin creates a 3-day holiday + an academic event; invalid range rejected
    api_client.force_authenticate(fx["school_admin_a"])
    bad = api_client.post(
        EVENTS_URL,
        {"title": "Bad", "category": "Holiday", "start_date": "2026-08-15", "end_date": "2026-08-14"},
        format="json",
        **headers_a1,
    )
    assert bad.status_code == 400

    hol = api_client.post(
        EVENTS_URL,
        {
            "title": "Diwali Break",
            "category": "Holiday",
            "start_date": "2026-10-20",
            "end_date": "2026-10-22",
            "venue": "Campus Closed",
            "audience": "All Classes",
            "description": "Festival holidays",
        },
        format="json",
        **headers_a1,
    )
    assert hol.status_code == 201
    hol_id = hol.data["data"]["id"]
    assert hol.data["data"]["is_holiday"] is True

    # Seed published + draft exam cycles, approved + pending staff leaves, student leaves, and branch B2 event
    ExaminationCycle.objects.create(
        school=school_a, branch=branch_a1, code="CAL-EX-PUB", name="Annual Finals",
        start_date=date(2026, 3, 10), end_date=date(2026, 3, 20), is_published=True, status="Published",
    )
    ExaminationCycle.objects.create(
        school=school_a, branch=branch_a1, code="CAL-EX-SCH", name="Draft Unit Test",
        start_date=date(2026, 7, 5), end_date=date(2026, 7, 7), is_published=False, status="Scheduled",
    )
    StaffLeave.objects.create(
        school=school_a, branch=branch_a1, employee=m_teacher_1,
        start=date(2026, 4, 2), end=date(2026, 4, 3), reason="Personal", status=StaffLeave.Status.APPROVED,
    )
    StaffLeave.objects.create(
        school=school_a, branch=branch_a1, employee=m_teacher_2,
        start=date(2026, 4, 10), end=date(2026, 4, 11), reason="Medical", status=StaffLeave.Status.PENDING,
    )
    LeaveApplication.objects.create(
        school=school_a, branch=branch_a1, applicant_type="STUDENT", applicant_code="CAL-01",
        applicant_name="Student One", from_date=date(2026, 5, 4), to_date=date(2026, 5, 5),
        days_count=2, reason="Family trip", status="Approved",
    )
    LeaveApplication.objects.create(
        school=school_a, branch=branch_a1, applicant_type="STUDENT", applicant_code="CAL-02",
        applicant_name="Student Two", from_date=date(2026, 5, 12), to_date=date(2026, 5, 12),
        days_count=1, reason="Private", status="Approved",
    )
    SchoolCalendarEvent.objects.create(
        school=school_a, branch=branch_a2, title="Branch 2 Event",
        category="Cultural", start_date=date(2026, 11, 1), end_date=date(2026, 11, 1),
    )

    # Admin on Branch A1 sees Diwali Break (3 holiday days), both exam cycles, and ONLY approved leaves (2)
    res_admin = api_client.get(f"{YEAR_URL}?year=2026", **headers_a1)
    assert res_admin.status_code == 200
    assert res_admin.data["can_manage"] is True
    assert res_admin.data["summary"]["holiday_days"] == 3
    assert res_admin.data["summary"]["total_events"] == 1
    assert res_admin.data["summary"]["approved_leaves"] == 3  # 1 approved staff + 2 approved student
    assert res_admin.data["summary"]["exam_windows"] == 2
    assert [e["title"] for e in res_admin.data["events"]] == ["Diwali Break"]

    # Branch A2 does not see Branch A1 event
    res_a2 = api_client.get(f"{YEAR_URL}?year=2026", **headers_a2)
    assert [e["title"] for e in res_a2.data["events"]] == ["Branch 2 Event"]

    # Teacher 1 sees ONLY their own StaffLeave, not Teacher 2 or Student leaves
    api_client.force_authenticate(teacher_1)
    res_t1 = api_client.get(f"{YEAR_URL}?year=2026", **headers_a1)
    assert res_t1.status_code == 200
    assert res_t1.data["can_manage"] is False
    assert len(res_t1.data["leaves"]) == 1
    assert res_t1.data["leaves"][0]["person_name"] == teacher_1.full_name

    # Unscoped teacher cannot create/delete calendar events
    assert api_client.post(
        EVENTS_URL,
        {"title": "Blocked", "category": "Academic", "start_date": "2026-06-01", "end_date": "2026-06-01"},
        format="json",
        **headers_a1,
    ).status_code == 403

    # Student 1 sees ONLY published exam cycle and ONLY Student One's leave
    api_client.force_authenticate(stu_1_user)
    res_s1 = api_client.get(f"{YEAR_URL}?year=2026", **headers_a1)
    assert res_s1.status_code == 200
    assert [c["code"] for c in res_s1.data["exam_cycles"]] == ["CAL-EX-PUB"]
    assert [l["person_name"] for l in res_s1.data["leaves"]] == ["Student One"]

    # Parent 1 sees ONLY linked child Student One's leave, never Student Two or staff leaves
    api_client.force_authenticate(parent_1_user)
    res_p1 = api_client.get(f"{YEAR_URL}?year=2026", **headers_a1)
    assert res_p1.status_code == 200
    assert [l["person_name"] for l in res_p1.data["leaves"]] == ["Student One"]
    assert api_client.delete(f"{EVENTS_URL}{hol_id}/", **headers_a1).status_code == 403

    # Cross-school user denied
    api_client.force_authenticate(fx["school_admin_b"])
    assert api_client.get(f"{YEAR_URL}?year=2026", **headers_a1).status_code == 403
    assert api_client.get(f"{YEAR_URL}?year=2026", **headers_b).data["events"] == []

    # Delegated staff can update and delete event
    StaffResponsibilityAssignment.objects.create(
        school=school_a, branch=branch_a1, membership=m_teacher_1,
        work_division=WorkDivision.EVENTS_CALENDAR,
        actions=["view", "create", "edit", "delete"],
    )
    api_client.force_authenticate(teacher_1)
    assert api_client.patch(f"{EVENTS_URL}{hol_id}/", {"title": "Diwali Vacation"}, format="json", **headers_a1).status_code == 200
    assert api_client.delete(f"{EVENTS_URL}{hol_id}/", **headers_a1).status_code == 204
    assert not SchoolCalendarEvent.objects.filter(pk=hol_id).exists()
    assert AuditEvent.objects.filter(school_id=school_a.id, action="CALENDAR_EVENT_CREATED").exists()
    assert AuditEvent.objects.filter(school_id=school_a.id, action="CALENDAR_EVENT_DELETED").exists()

    # School-level disabled module denies calendar endpoint
    school_a.disabled_modules = ["calendar"]
    school_a.save(update_fields=["disabled_modules"])
    api_client.force_authenticate(fx["school_admin_a"])
    denied = api_client.get(f"{YEAR_URL}?year=2026", **headers_a1)
    assert denied.status_code == 403
    assert denied.json()["code"] == "MODULE_UNAVAILABLE"


@pytest.mark.django_db
def test_yearly_calendar_defaults_to_current_academic_session_for_all_roles(api_client, saas_ecosystem):
    fx = saas_ecosystem
    school = fx["school_a"]
    branch = fx["branch_a1"]
    headers = {"HTTP_X_SCHOOL_ID": str(school.id), "HTTP_X_BRANCH_ID": str(branch.id)}

    AcademicSession.objects.create(
        school=school,
        branch=branch,
        code="2026-2027",
        name="Academic Session 2026-2027",
        start_date=date(2026, 4, 1),
        end_date=date(2027, 3, 31),
        is_current=True,
    )
    stu_user, _ = _make_member(school, branch, "cal.sess.s@example.test", "Session Student", UserType.STUDENT)
    parent_user, _ = _make_member(school, branch, "cal.sess.p@example.test", "Session Parent", UserType.PARENT)
    student = Student.objects.create(
        school=school, branch=branch, user=stu_user, admission_number="CAL-SESS-01", full_name="Session Student",
    )
    guardian = Guardian.objects.create(school=school, branch=branch, user=parent_user, full_name="Session Parent")
    StudentGuardianLink.objects.create(school=school, branch=branch, student=student, guardian=guardian)

    # Event inside current session (Jan 2027) and one outside (Feb 2026)
    SchoolCalendarEvent.objects.create(
        school=school, branch=branch, title="Republic Day", category="Holiday",
        start_date=date(2027, 1, 26), end_date=date(2027, 1, 26), is_holiday=True,
    )
    SchoolCalendarEvent.objects.create(
        school=school, branch=branch, title="Board Practical Exam", category="Exam",
        start_date=date(2027, 2, 10), end_date=date(2027, 2, 12), is_holiday=False,
    )
    SchoolCalendarEvent.objects.create(
        school=school, branch=branch, title="Old Session Event", category="Cultural",
        start_date=date(2026, 2, 15), end_date=date(2026, 2, 15), is_holiday=False,
    )

    for actor, expected_manage in [
        (fx["school_admin_a"], True),
        (fx["staff_a"], False),
        (stu_user, False),
        (parent_user, False),
    ]:
        api_client.force_authenticate(actor)
        res = api_client.get(YEAR_URL, **headers)
        assert res.status_code == 200
        assert res.data["session"] == {
            "code": "2026-2027",
            "name": "Academic Session 2026-2027",
            "start_date": "2026-04-01",
            "end_date": "2027-03-31",
        }
        assert res.data["can_manage"] is expected_manage
        assert [ev["title"] for ev in res.data["events"]] == ["Republic Day", "Board Practical Exam"]
