"""
Defensive pytest suite for module workspace entitlements, prefix isolation,
family self-service data isolation, and scoped School Executive / Teacher RBAC.
"""

from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from core.accounts.models import User
from core.organizations.entitlements import MODULE_APIS, SERVER_CONTROLLED_MODULES
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.attendance.models import StudentAttendanceRecord
from modules.students.models import Guardian, Student, StudentGuardianLink
from modules.timetable.models import TimetableEntry
from modules.welfare.models import StaffLeave


def _school_headers(school, branch=None):
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    return headers


def _activate_plan_modules(subscription, modules):
    subscription.plan.features_json = {"modules": list(modules)}
    subscription.plan.save(update_fields=["features_json"])
    if subscription.license_activated_at is None:
        subscription.license_activated_at = timezone.now()
        subscription.save(update_fields=["license_activated_at"])


def _assert_module_unavailable(response):
    assert response.status_code == 403
    assert response.json()["code"] == "MODULE_UNAVAILABLE"


@pytest.mark.django_db
def test_report_cards_is_server_controlled_and_toggleable(api_client, saas_ecosystem):
    fx = saas_ecosystem
    school_a = fx["school_a"]
    headers = _school_headers(school_a, fx["branch_a1"])

    assert "report-cards" in SERVER_CONTROLLED_MODULES
    assert MODULE_APIS["examinations/report-cards/"] == "report-cards"
    assert MODULE_APIS["examinations/report-card-template/"] == "report-cards"

    api_client.force_authenticate(fx["school_admin_a"])
    school_settings = api_client.get("/api/v1/schools/module-settings/", **headers)
    assert school_settings.status_code == 200
    assert "report-cards" in school_settings.json()["controlled"]

    api_client.force_authenticate(fx["super_admin"])
    platform_url = f"/api/v1/platform/module-schools/{school_a.id}/"
    patched = api_client.patch(
        platform_url,
        {"disabled": ["report-cards", "enquiries", "leave", "scheduler", "calendar", "academics"]},
        format="json",
    )
    assert patched.status_code == 200
    body = patched.json()
    assert "report-cards" in body["controlled"]
    assert set(body["configured_disabled"]) == {
        "academics",
        "calendar",
        "enquiries",
        "leave",
        "report-cards",
        "scheduler",
    }
    assert "report-cards" in body["disabled"]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("enabled_modules", "disabled_modules", "allowed_paths", "denied_paths"),
    [
        # admissions vs enquiries
        (
            ["enquiries"],
            ["admissions"],
            ["/api/v1/admissions/enquiries/"],
            ["/api/v1/admissions/applications/", "/api/v1/admissions/form-config/"],
        ),
        (
            ["admissions"],
            ["enquiries"],
            ["/api/v1/admissions/applications/", "/api/v1/admissions/form-config/"],
            ["/api/v1/admissions/enquiries/"],
        ),
        # examinations vs report-cards
        (
            ["examinations"],
            ["report-cards"],
            ["/api/v1/examinations/cycles/", "/api/v1/examinations/marks/", "/api/v1/examinations/grading-scale/", "/api/v1/examinations/seating/"],
            ["/api/v1/examinations/report-cards/", "/api/v1/examinations/report-card-template/"],
        ),
        (
            ["report-cards"],
            ["examinations", "students"],
            ["/api/v1/examinations/report-cards/", "/api/v1/examinations/report-card-template/"],
            [
                "/api/v1/students/",
                "/api/v1/examinations/cycles/",
                "/api/v1/examinations/marks/",
                "/api/v1/examinations/grading-scale/",
                "/api/v1/examinations/seating/",
            ],
        ),
        # attendance vs leave
        (
            ["attendance"],
            ["leave"],
            ["/api/v1/attendance/records/", "/api/v1/attendance/roster/", "/api/v1/attendance/staff-absences/"],
            ["/api/v1/operations/leave/"],
        ),
        (
            ["leave"],
            ["attendance"],
            ["/api/v1/operations/leave/"],
            ["/api/v1/attendance/records/", "/api/v1/attendance/roster/", "/api/v1/attendance/staff-absences/"],
        ),
        # timetable vs scheduler vs calendar vs academics
        (
            ["timetable"],
            ["scheduler", "calendar", "academics"],
            ["/api/v1/timetable/entries/", "/api/v1/timetable/periods/", "/api/v1/timetable/substitutions/"],
            ["/api/v1/timetable/generate/", "/api/v1/operations/calendar/year/", "/api/v1/academics/sessions/"],
        ),
        (
            ["scheduler"],
            ["timetable", "calendar", "academics"],
            ["/api/v1/timetable/generate/"],
            ["/api/v1/timetable/entries/", "/api/v1/operations/calendar/year/", "/api/v1/academics/sessions/"],
        ),
        (
            ["calendar"],
            ["timetable", "scheduler", "academics"],
            ["/api/v1/operations/calendar/year/"],
            ["/api/v1/timetable/entries/", "/api/v1/timetable/generate/", "/api/v1/academics/sessions/"],
        ),
        (
            ["academics"],
            ["timetable", "scheduler", "calendar"],
            ["/api/v1/academics/sessions/", "/api/v1/academics/classes/"],
            ["/api/v1/timetable/entries/", "/api/v1/timetable/generate/", "/api/v1/operations/calendar/year/"],
        ),
    ],
)
def test_opposite_module_pair_entitlements_restricted_plan_and_disabled(
    api_client,
    saas_ecosystem,
    enabled_modules,
    disabled_modules,
    allowed_paths,
    denied_paths,
):
    fx = saas_ecosystem
    school = fx["school_a"]
    sub = fx["subscription"]
    headers = _school_headers(school, fx["branch_a1"])
    api_client.force_authenticate(fx["school_admin_a"])

    # Mode 1: Restricted plan includes only `enabled_modules`
    school.disabled_modules = []
    school.save(update_fields=["disabled_modules"])
    _activate_plan_modules(sub, enabled_modules)

    for path in allowed_paths:
        assert api_client.get(path, **headers).status_code == 200, f"Expected 200 on {path} for plan={enabled_modules}"
    for path in denied_paths:
        _assert_module_unavailable(api_client.get(path, **headers))

    # Mode 2: Full plan with `disabled_modules` toggled on the school
    _activate_plan_modules(sub, sorted(SERVER_CONTROLLED_MODULES))
    school.disabled_modules = disabled_modules
    school.save(update_fields=["disabled_modules"])

    for path in allowed_paths:
        assert api_client.get(path, **headers).status_code == 200, f"Expected 200 on {path} with disabled={disabled_modules}"
    for path in denied_paths:
        _assert_module_unavailable(api_client.get(path, **headers))


@pytest.mark.django_db
def test_narrower_and_domain_prefixes_not_shadowed(api_client, saas_ecosystem):
    fx = saas_ecosystem
    school = fx["school_a"]
    sub = fx["subscription"]
    headers = _school_headers(school, fx["branch_a1"])
    api_client.force_authenticate(fx["school_admin_a"])

    ops_endpoints = [
        "/api/v1/operations/documents/",
        "/api/v1/operations/events/",
        "/api/v1/operations/activities/",
        "/api/v1/operations/front-office/visitors/",
        "/api/v1/operations/inventory/items/",
        "/api/v1/operations/assets/",
    ]

    # Enable only `operations` + `reports`: narrower sub-apps under `operations/` stay blocked,
    # while domain `operations` endpoints and `analytics/reports/statutory/` work.
    _activate_plan_modules(sub, ["operations", "reports"])
    for path in ops_endpoints:
        assert api_client.get(path, **headers).status_code == 200
    assert api_client.get("/api/v1/analytics/reports/statutory/", **headers).status_code == 200
    for narrow in (
        "/api/v1/operations/library/books/",
        "/api/v1/operations/certificates/templates/",
        "/api/v1/operations/leave/",
        "/api/v1/operations/calendar/year/",
    ):
        _assert_module_unavailable(api_client.get(narrow, **headers))

    # Disabling `operations` & `reports` blocks all of them cleanly
    school.disabled_modules = ["operations", "reports"]
    school.save(update_fields=["disabled_modules"])
    for path in [*ops_endpoints, "/api/v1/analytics/reports/statutory/"]:
        _assert_module_unavailable(api_client.get(path, **headers))


@pytest.mark.django_db
def test_family_self_scoped_attendance_timetable_and_staff_denials(saas_ecosystem):
    fx = saas_ecosystem
    school = fx["school_a"]
    branch = fx["branch_a1"]
    tenant = fx["tenant"]
    sub = fx["subscription"]
    headers = _school_headers(school, branch)

    _activate_plan_modules(sub, sorted(SERVER_CONTROLLED_MODULES))

    student_user = User.objects.create_user(
        email="family.stu@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Aanya Verma",
        is_verified=True,
    )
    Membership.objects.create(
        user=student_user, tenant=tenant, school=school, default_branch=branch, user_type=UserType.STUDENT
    )
    parent_user = User.objects.create_user(
        email="family.parent@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Rajesh Verma",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent_user, tenant=tenant, school=school, default_branch=branch, user_type=UserType.PARENT
    )

    stu_own = Student.objects.create(
        school=school,
        branch=branch,
        user=student_user,
        admission_number="FAM-10A-01",
        full_name="Aanya Verma",
        class_section_label="10-A",
        attendance_pct=Decimal("96.00"),
    )
    guardian = Guardian.objects.create(
        school=school, branch=branch, user=parent_user, full_name="Rajesh Verma", phone="9123456780"
    )
    StudentGuardianLink.objects.create(school=school, branch=branch, student=stu_own, guardian=guardian)

    stu_peer = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="FAM-9B-01",
        full_name="Kabir Rao",
        class_section_label="9-B",
        attendance_pct=Decimal("88.00"),
    )

    today = timezone.localdate()
    StudentAttendanceRecord.objects.create(
        school=school,
        branch=branch,
        student=stu_own,
        admission_number=stu_own.admission_number,
        student_name=stu_own.full_name,
        class_section_label="10-A",
        attendance_date=today,
        status=StudentAttendanceRecord.Status.PRESENT,
    )
    StudentAttendanceRecord.objects.create(
        school=school,
        branch=branch,
        student=stu_peer,
        admission_number=stu_peer.admission_number,
        student_name=stu_peer.full_name,
        class_section_label="9-B",
        attendance_date=today,
        status=StudentAttendanceRecord.Status.ABSENT,
    )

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
        teacher_name="Rohan Kapoor",
        room_label="Room 202",
    )

    for family_user in (student_user, parent_user):
        client = APIClient()
        client.force_authenticate(user=family_user)

        att_res = client.get("/api/v1/attendance/records/", **headers)
        assert att_res.status_code == 200
        att_rows = att_res.json()["results"]
        assert [r["admission_number"] for r in att_rows] == ["FAM-10A-01"]

        tt_res = client.get("/api/v1/timetable/entries/", **headers)
        assert tt_res.status_code == 200
        assert [r["class_section_label"] for r in tt_res.json()["results"]] == ["10-A"]
        assert client.get("/api/v1/timetable/entries/?class_section=9-B", **headers).json()["results"] == []

        for staff_only in (
            "/api/v1/attendance/roster/",
            "/api/v1/attendance/staff-absences/",
            "/api/v1/operations/leave/",
            "/api/v1/timetable/generate/",
            "/api/v1/admissions/enquiries/",
            "/api/v1/examinations/report-cards/",
        ):
            assert client.get(staff_only, **headers).status_code == 403, f"Expected 403 for family on {staff_only}"

    # Module-level lock: disabling `attendance` blocks `/attendance/records/` even for family;
    # disabling `timetable` blocks `/timetable/entries/` even when `calendar` & `academics` stay enabled.
    school.disabled_modules = ["attendance", "timetable"]
    school.save(update_fields=["disabled_modules"])
    for family_user in (student_user, parent_user):
        client = APIClient()
        client.force_authenticate(user=family_user)
        _assert_module_unavailable(client.get("/api/v1/attendance/records/", **headers))
        _assert_module_unavailable(client.get("/api/v1/timetable/entries/", **headers))
        assert client.get("/api/v1/operations/calendar/year/", **headers).status_code == 200


@pytest.mark.django_db
def test_school_executive_and_teacher_scoped_access_on_merged_views(saas_ecosystem):
    fx = saas_ecosystem
    school = fx["school_a"]
    branch = fx["branch_a1"]
    tenant = fx["tenant"]
    sub = fx["subscription"]
    headers = _school_headers(school, branch)

    _activate_plan_modules(sub, sorted(SERVER_CONTROLLED_MODULES))

    exec_user = User.objects.create_user(
        email="merged.exec@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Meera Exec",
        is_verified=True,
    )
    m_exec = Membership.objects.create(
        user=exec_user, tenant=tenant, school=school, default_branch=branch, user_type=UserType.SCHOOL_EXECUTIVE
    )

    teacher_user = fx["staff_a"]
    m_teacher = fx["m_staff_a"]
    assign_staff_responsibility(
        school=school,
        actor_membership=fx["m_admin_a"],
        target_membership=m_teacher,
        work_division=WorkDivision.ATTENDANCE,
        actions=["view", "create"],
    )

    own_leave = StaffLeave.objects.create(
        school=school,
        branch=branch,
        employee=m_teacher,
        start=date(2026, 8, 10),
        end=date(2026, 8, 11),
        reason="Family function",
        status=StaffLeave.Status.APPROVED,
    )
    other_leave = StaffLeave.objects.create(
        school=school,
        branch=branch,
        employee=m_exec,
        start=date(2026, 8, 12),
        end=date(2026, 8, 13),
        reason="Conference",
        status=StaffLeave.Status.APPROVED,
    )

    TimetableEntry.objects.create(
        school=school,
        branch=branch,
        class_section_label="10-A",
        day_of_week="Tuesday",
        period_number=1,
        subject_name="Science",
        teacher_name="Anita Verma",
        room_label="Room 103",
    )
    TimetableEntry.objects.create(
        school=school,
        branch=branch,
        class_section_label="10-B",
        day_of_week="Tuesday",
        period_number=1,
        subject_name="English",
        teacher_name="Other Faculty",
        room_label="Room 104",
    )

    # School Executive: allowed on calendar, timetable read, enquiries, report-cards, leave;
    # denied on Principal-only scheduler/timetable mutations.
    exec_client = APIClient()
    exec_client.force_authenticate(user=exec_user)
    cal_exec = exec_client.get("/api/v1/operations/calendar/year/?year=2026", **headers)
    assert cal_exec.status_code == 200
    assert cal_exec.json()["can_manage"] is True
    assert len(cal_exec.json()["leaves"]) == 2
    assert exec_client.get("/api/v1/timetable/entries/", **headers).status_code == 200
    assert exec_client.get("/api/v1/admissions/enquiries/", **headers).status_code == 200
    assert exec_client.get("/api/v1/examinations/report-cards/", **headers).status_code == 200
    assert exec_client.get("/api/v1/operations/leave/", **headers).status_code == 200
    assert exec_client.get("/api/v1/timetable/generate/", **headers).status_code == 403
    assert exec_client.post("/api/v1/timetable/entries/", {}, format="json", **headers).status_code == 403

    # Scoped Teacher (only ATTENDANCE granted): allowed on calendar (own leave only),
    # own timetable entries, and staff leave view; denied on scheduler, enquiries, report-cards, leave decision.
    teacher_client = APIClient()
    teacher_client.force_authenticate(user=teacher_user)
    cal_teacher = teacher_client.get("/api/v1/operations/calendar/year/?year=2026", **headers)
    assert cal_teacher.status_code == 200
    assert cal_teacher.json()["can_manage"] is False
    assert [lv["id"] for lv in cal_teacher.json()["leaves"]] == [f"staff-{own_leave.id}"]

    tt_teacher = teacher_client.get("/api/v1/timetable/entries/", **headers)
    assert tt_teacher.status_code == 200
    assert [row["teacher_name"] for row in tt_teacher.json()["results"]] == ["Anita Verma"]

    leave_list = teacher_client.get("/api/v1/operations/leave/", **headers)
    assert leave_list.status_code == 200
    assert [row["id"] for row in leave_list.json()["results"]] == [str(own_leave.id)]

    assert teacher_client.get("/api/v1/timetable/generate/", **headers).status_code == 403
    assert teacher_client.get("/api/v1/admissions/enquiries/", **headers).status_code == 403
    assert teacher_client.get("/api/v1/examinations/report-cards/", **headers).status_code == 403
    assert (
        teacher_client.post(
            f"/api/v1/operations/leave/{other_leave.id}/decision/",
            {"status": "approved"},
            format="json",
            **headers,
        ).status_code
        == 403
    )

    # Disabling `calendar` blocks `/operations/calendar/year/` for both Executive and Teacher
    # while `/timetable/entries/` remains accessible.
    school.disabled_modules = ["calendar"]
    school.save(update_fields=["disabled_modules"])
    _assert_module_unavailable(exec_client.get("/api/v1/operations/calendar/year/?year=2026", **headers))
    _assert_module_unavailable(teacher_client.get("/api/v1/operations/calendar/year/?year=2026", **headers))
    assert exec_client.get("/api/v1/timetable/entries/", **headers).status_code == 200
    assert teacher_client.get("/api/v1/timetable/entries/", **headers).status_code == 200
