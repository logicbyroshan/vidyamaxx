import pytest
from django.utils import timezone

from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from modules.students.models import Student


@pytest.mark.django_db
def test_attendance_roster_keeps_student_scope_without_students_entitlement(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school = fixture["school_a"]
    branch = fixture["branch_a1"]
    student = Student.objects.create(
        school=school, branch=branch, admission_number="ROSTER-01",
        full_name="Assigned fixture student", class_section_label="8-A",
    )
    other = Student.objects.create(
        school=school, branch=branch, admission_number="ROSTER-02",
        full_name="Other fixture student", class_section_label="8-A",
    )
    StaffResponsibilityAssignment.objects.create(
        school=school, membership=fixture["m_staff_a"], work_division=WorkDivision.ATTENDANCE,
        actions=["view", "create"], student_ids=[str(student.pk)],
    )
    subscription = fixture["subscription"]
    subscription.plan.features_json = {"modules": ["attendance"]}
    subscription.plan.save(update_fields=["features_json"])
    subscription.license_activated_at = timezone.now()
    subscription.save(update_fields=["license_activated_at"])

    api_client.force_authenticate(fixture["staff_a"])
    response = api_client.get("/api/v1/attendance/roster/", {"date": timezone.localdate().isoformat()})
    assert response.status_code == 200
    assert [(row["admission_number"], row["can_mark"]) for row in response.json()["results"]] == [
        (student.admission_number, True),
    ]
    assert api_client.get(f"/api/v1/attendance/roster/{other.pk}/").status_code == 404
