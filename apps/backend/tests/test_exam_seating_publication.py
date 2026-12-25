from datetime import timedelta

import pytest
from django.utils import timezone

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from modules.examinations.models import ExamSeatingPlan, ExaminationCycle
from modules.students.models import Guardian, Student, StudentGuardianLink
from platform_services.audit.models import AuditEvent

SEATING_URL = "/api/v1/examinations/seating/"
PLANS_URL = "/api/v1/examinations/seating-plans/"
MY_SEATS_URL = PLANS_URL + "my-seats/"


def _make_family_member(school, branch, email, full_name, user_type):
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
def test_exam_seating_publication_isolation_and_audit(api_client, saas_ecosystem):
    fx = saas_ecosystem
    school = fx["school_a"]
    branch = fx["branch_a1"]
    other_branch = Branch.objects.create(school=school, code="TEST-B2", name="Second Campus")
    today = timezone.localdate()

    student_a_user, _ = _make_family_member(
        school, branch, "student.a@example.test", "Student A", UserType.STUDENT
    )
    student_b_user, _ = _make_family_member(
        school, branch, "student.b@example.test", "Student B", UserType.STUDENT
    )
    parent_user, _ = _make_family_member(
        school, branch, "parent.a@example.test", "Parent A", UserType.PARENT
    )

    student_a = Student.objects.create(
        school=school,
        branch=branch,
        user=student_a_user,
        full_name="Student A",
        admission_number="PUB-001",
        class_section_label="10-A",
    )
    student_b = Student.objects.create(
        school=school,
        branch=branch,
        user=student_b_user,
        full_name="Student B",
        admission_number="PUB-002",
        class_section_label="10-A",
    )
    other_branch_student = Student.objects.create(
        school=school,
        branch=other_branch,
        user=student_a_user,
        full_name="Student A Other Branch",
        admission_number="PUB-003",
        class_section_label="10-B",
    )
    guardian = Guardian.objects.create(
        school=school,
        branch=branch,
        user=parent_user,
        full_name="Parent A",
        phone="9990001111",
    )
    StudentGuardianLink.objects.create(
        school=school,
        branch=branch,
        student=student_a,
        guardian=guardian,
    )

    cycle = ExaminationCycle.objects.create(
        school=school,
        branch=branch,
        code="PUB-MID",
        name="Mid-Term Exam",
        start_date=today,
        end_date=today + timedelta(days=2),
    )
    other_cycle = ExaminationCycle.objects.create(
        school=school,
        branch=other_branch,
        code="PUB-OTH",
        name="Other Branch Exam",
        start_date=today,
        end_date=today + timedelta(days=2),
    )
    scope = {"HTTP_X_SCHOOL_ID": str(school.pk), "HTTP_X_BRANCH_ID": str(branch.pk)}
    other_branch_scope = {
        "HTTP_X_SCHOOL_ID": str(school.pk),
        "HTTP_X_BRANCH_ID": str(other_branch.pk),
    }

    # Create a seating plan containing both Student A and Student B
    api_client.force_authenticate(fx["school_admin_a"])
    created = api_client.post(
        SEATING_URL,
        {
            "examination": str(cycle.pk),
            "exam_date": str(today),
            "sitting": "morning",
            "room": "Room 101",
            "capacity": 30,
            "students": [str(student_a.pk), str(student_b.pk)],
        },
        format="json",
        **scope,
    )
    assert created.status_code == 201, created.json()
    plan_data = created.json()
    assert plan_data["is_published"] is False
    assert plan_data["published_at"] is None
    plan_id = plan_data["id"]

    publish_url = f"{PLANS_URL}{plan_id}/publish/"
    unpublish_url = f"{PLANS_URL}{plan_id}/unpublish/"

    # Draft plan must be hidden from both Student A and Parent A
    api_client.force_authenticate(student_a_user)
    assert api_client.get(MY_SEATS_URL, **scope).json()["results"] == []
    assert api_client.post(publish_url, **scope).status_code == 403
    assert api_client.post(unpublish_url, **scope).status_code == 403

    api_client.force_authenticate(parent_user)
    assert api_client.get(MY_SEATS_URL, **scope).json()["results"] == []
    assert api_client.post(publish_url, **scope).status_code == 403

    # Staff without edit permission denied; staff with view-only denied
    api_client.force_authenticate(fx["staff_a"])
    assert api_client.post(publish_url, **scope).status_code == 403
    assert api_client.get(MY_SEATS_URL, **scope).status_code == 403
    assignment = StaffResponsibilityAssignment.objects.create(
        school=school,
        membership=fx["m_staff_a"],
        work_division=WorkDivision.EXAMINATIONS,
        submodule_code="seating",
        actions=["view"],
        branch_ids=[str(branch.pk)],
    )
    assert api_client.post(publish_url, **scope).status_code == 403

    # Cross-tenant admin denied
    api_client.force_authenticate(fx["school_admin_b"])
    assert api_client.post(publish_url, **scope).status_code == 403
    assert api_client.post(unpublish_url, **scope).status_code == 403

    # Cross-branch denied (404)
    api_client.force_authenticate(fx["school_admin_a"])
    assert api_client.post(publish_url, **other_branch_scope).status_code == 404
    assert api_client.post(unpublish_url, **other_branch_scope).status_code == 404
    # Admin cannot call family my-seats endpoint
    assert api_client.get(MY_SEATS_URL, **scope).status_code == 403

    # Publish empty plan rejected with 400
    empty_plan = ExamSeatingPlan.objects.create(
        school=school,
        branch=branch,
        examination=cycle,
        exam_date=today + timedelta(days=1),
        sitting="afternoon",
        room="Empty Hall",
        capacity=20,
    )
    empty_publish = api_client.post(f"{PLANS_URL}{empty_plan.pk}/publish/", **scope)
    assert empty_publish.status_code == 400
    empty_plan.refresh_from_db()
    assert empty_plan.is_published is False

    # Staff with edit permission can publish
    assignment.actions = ["view", "edit"]
    assignment.save(update_fields=["actions"])
    api_client.force_authenticate(fx["staff_a"])
    pub_resp = api_client.post(publish_url, **scope)
    assert pub_resp.status_code == 200, pub_resp.json()
    assert pub_resp.json()["is_published"] is True
    assert pub_resp.json()["published_at"] is not None

    # DB persistence + audit event
    plan = ExamSeatingPlan.objects.get(pk=plan_id)
    assert plan.is_published is True
    assert plan.published_at is not None
    assert plan.published_by_id == fx["staff_a"].pk
    assert AuditEvent.objects.filter(
        school_id=school.pk,
        action="SEATING_PLAN_PUBLISHED",
        target_id=str(plan_id),
    ).exists()

    # Also create & publish an other-branch plan for other_branch_student
    api_client.force_authenticate(fx["school_admin_a"])
    ob_created = api_client.post(
        SEATING_URL,
        {
            "examination": str(other_cycle.pk),
            "exam_date": str(today),
            "sitting": "afternoon",
            "room": "Campus 2 Hall",
            "capacity": 20,
            "students": [str(other_branch_student.pk)],
        },
        format="json",
        **other_branch_scope,
    )
    assert ob_created.status_code == 201
    assert api_client.post(
        f"{PLANS_URL}{ob_created.json()['id']}/publish/", **other_branch_scope
    ).status_code == 200

    # Student A sees ONLY Student A's seat in branch A1 (never Student B, never other branch)
    api_client.force_authenticate(student_a_user)
    a_seats = api_client.get(MY_SEATS_URL, **scope)
    assert a_seats.status_code == 200
    a_rows = a_seats.json()["results"]
    assert len(a_rows) == 1
    assert a_rows[0]["student_id"] == str(student_a.pk)
    assert a_rows[0]["seat_number"] == 1
    assert a_rows[0]["room"] == "Room 101"
    assert a_rows[0]["exam_name"] == "Mid-Term Exam"
    assert "seats" not in a_rows[0]

    # Parent sees ONLY linked child (Student A), never unlinked Student B
    api_client.force_authenticate(parent_user)
    p_seats = api_client.get(MY_SEATS_URL, **scope)
    assert p_seats.status_code == 200
    p_rows = p_seats.json()["results"]
    assert [row["student_id"] for row in p_rows] == [str(student_a.pk)]

    # Student B sees ONLY Student B's seat (seat #2)
    api_client.force_authenticate(student_b_user)
    b_rows = api_client.get(MY_SEATS_URL, **scope).json()["results"]
    assert len(b_rows) == 1
    assert b_rows[0]["student_id"] == str(student_b.pk)
    assert b_rows[0]["seat_number"] == 2

    # Unpublish immediately hides plan from Student A and Parent A
    api_client.force_authenticate(fx["school_admin_a"])
    unpub_resp = api_client.post(unpublish_url, **scope)
    assert unpub_resp.status_code == 200
    assert unpub_resp.json()["is_published"] is False
    assert unpub_resp.json()["published_at"] is None
    plan.refresh_from_db()
    assert plan.is_published is False
    assert plan.published_by_id is None
    assert AuditEvent.objects.filter(
        school_id=school.pk,
        action="SEATING_PLAN_UNPUBLISHED",
        target_id=str(plan_id),
    ).exists()

    api_client.force_authenticate(student_a_user)
    assert api_client.get(MY_SEATS_URL, **scope).json()["results"] == []
    api_client.force_authenticate(parent_user)
    assert api_client.get(MY_SEATS_URL, **scope).json()["results"] == []

    # License entitlement check: disabled examinations module blocks publish, unpublish, my-seats
    school.disabled_modules = ["examinations"]
    school.save(update_fields=["disabled_modules"])
    api_client.force_authenticate(fx["school_admin_a"])
    assert api_client.post(publish_url, **scope).json()["code"] == "MODULE_UNAVAILABLE"
    assert api_client.post(unpublish_url, **scope).json()["code"] == "MODULE_UNAVAILABLE"
    api_client.force_authenticate(student_a_user)
    assert api_client.get(MY_SEATS_URL, **scope).json()["code"] == "MODULE_UNAVAILABLE"
