from datetime import timedelta

import pytest
from django.utils import timezone

from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from modules.examinations.models import ExaminationCycle
from modules.students.models import Student


URL = "/api/v1/examinations/seating/"


@pytest.mark.django_db
def test_seating_lifecycle_collisions_and_scopes(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school, branch = fixture["school_a"], fixture["branch_a1"]
    other_branch = Branch.objects.create(school=school, code="TEST-02", name="Other branch")
    student = Student.objects.create(
        school=school, branch=branch, full_name="Seating pupil", admission_number="SEATING-01",
    )
    inaccessible_student = Student.objects.create(
        school=school, branch=other_branch, full_name="Other branch pupil", admission_number="SEATING-02",
    )
    today = timezone.localdate()
    cycle = ExaminationCycle.objects.create(
        school=school, branch=branch, code="SEATING", name="Seating cycle",
        start_date=today, end_date=today + timedelta(days=1),
    )
    scope = {"HTTP_X_SCHOOL_ID": str(school.pk), "HTTP_X_BRANCH_ID": str(branch.pk)}
    payload = {
        "examination": str(cycle.pk), "exam_date": str(today), "sitting": "morning",
        "room": "Hall 1", "capacity": 25, "students": [str(student.pk)],
    }

    api_client.force_authenticate(fixture["school_admin_a"])
    roster = api_client.get(URL + "roster/", {"examination": str(cycle.pk)}, **scope)
    assert [row["id"] for row in roster.json()["results"]] == [str(student.pk)]
    assert api_client.post(
        URL, {**payload, "students": [str(inaccessible_student.pk)]}, format="json", **scope,
    ).status_code == 400
    assert api_client.post(
        URL, {**payload, "exam_date": str(today - timedelta(days=1))}, format="json", **scope,
    ).status_code == 400

    saved = api_client.post(URL, payload, format="json", **scope)
    assert saved.status_code == 201, saved.json()
    plan = saved.json()
    detail_url = f"{URL}{plan['id']}/"
    assert plan["assigned_count"] == 1
    assert plan["seats"][0]["number"] == 1
    assert api_client.get(detail_url, **scope).json()["seats"] == plan["seats"]
    assert api_client.get(URL, {"q": "hall 1"}, **scope).json()["count"] == 1
    assert api_client.get(
        detail_url, **{**scope, "HTTP_X_BRANCH_ID": str(other_branch.pk)},
    ).status_code == 404
    assert api_client.post(
        URL, {**payload, "room": "hall 1"}, format="json", **scope,
    ).json()["code"] == "SEATING_ROOM_BOOKED"
    assert api_client.post(
        URL, {**payload, "room": "Hall 2"}, format="json", **scope,
    ).json()["code"] == "STUDENT_ALREADY_SEATED"

    edited = api_client.put(
        detail_url, {**payload, "room": "Hall 2", "updated_at": plan["updated_at"]},
        format="json", **scope,
    )
    assert edited.status_code == 200, edited.json()
    assert edited.json()["room"] == "Hall 2"
    assert api_client.put(
        detail_url, {**payload, "updated_at": plan["updated_at"]}, format="json", **scope,
    ).json()["code"] == "SEATING_PLAN_CHANGED"

    api_client.force_authenticate(fixture["staff_a"])
    assert api_client.get(detail_url, **scope).status_code == 403
    StaffResponsibilityAssignment.objects.create(
        school=school, membership=fixture["m_staff_a"], work_division=WorkDivision.EXAMINATIONS,
        submodule_code="seating", actions=["view"], branch_ids=[str(branch.pk)],
    )
    assert api_client.get(detail_url, **scope).status_code == 200
    assert api_client.post(URL, payload, format="json", **scope).status_code == 403
    assert api_client.get(
        detail_url, **{**scope, "HTTP_X_BRANCH_ID": str(other_branch.pk)},
    ).status_code == 403
    api_client.force_authenticate(fixture["school_admin_b"])
    assert api_client.get(detail_url, **scope).status_code == 403
    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.delete(detail_url, **scope).status_code == 204
    assert api_client.get(detail_url, **scope).status_code == 404

    school.disabled_modules = ["examinations"]
    school.save(update_fields=["disabled_modules"])
    assert api_client.get(URL, **scope).json()["code"] == "MODULE_UNAVAILABLE"
