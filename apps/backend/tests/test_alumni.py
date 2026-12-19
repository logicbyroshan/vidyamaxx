from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType
from modules.students.models import Student, StudentLifecycleEvent


@pytest.mark.django_db
def test_graduation_placement_and_scopes():
    admin = User.objects.create(full_name="School administrator", email="admin@example.invalid")
    tenant = CustomerTenant.objects.create(name="Example", slug="example", owner_user=admin)
    school = School.objects.create(tenant=tenant, name="School", short_code="ONE")
    other = School.objects.create(tenant=tenant, name="Other", short_code="TWO")
    branch = Branch.objects.create(school=school, code="A", name="Main", city="Test")
    second = Branch.objects.create(school=school, code="B", name="Annex", city="Test")
    member = Membership.objects.create(user=admin, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN)
    student = Student.objects.create(school=school, branch=branch, admission_number="TEST", full_name="Student")
    client = APIClient()
    client.force_authenticate(user=admin)
    url = "/api/v1/students/alumni/"
    headers = {"HTTP_X_SCHOOL_ID": str(school.id), "HTTP_X_BRANCH_ID": str(branch.id)}
    wrong = dict(headers, HTTP_X_BRANCH_ID=str(second.id))
    today = timezone.localdate()
    data = {"admission_number": student.admission_number, "graduated_on": today.isoformat()}
    assert client.post(url, data, **wrong).status_code == 404
    future = dict(data, graduated_on=(today + timedelta(days=1)).isoformat())
    assert client.post(url, future, **headers).status_code == 400
    response = client.post(url, data, **headers)
    assert response.status_code == 201
    student.refresh_from_db()
    assert student.status == Student.Status.GRADUATED
    assert StudentLifecycleEvent.objects.filter(student=student, event_type="GRADUATED").count() == 1
    assert client.post(url, data, **headers).status_code == 400
    detail = url + response.data["id"] + "/"
    assert client.patch(detail, {"outcome": "placed"}, **headers).status_code == 400
    placement = {"outcome": "placed", "organization": "Example", "position": "Intern"}
    assert client.patch(detail, placement, **headers).status_code == 200
    assert client.get(url, **headers).data["results"][0]["position"] == "Intern"
    assert client.get(url, **wrong).data["results"] == []
    assert client.patch(detail, placement, **wrong).status_code == 404
    Membership.objects.create(user=admin, tenant=tenant, school=other, user_type=UserType.SCHOOL_ADMIN)
    assert client.get(url, HTTP_X_SCHOOL_ID=str(other.id)).data["results"] == []
    member.user_type = UserType.SCHOOL_EXECUTIVE
    member.save(update_fields=["user_type"])
    assert client.get(url, **headers).status_code == 403
    assert client.post(url, data, **headers).status_code == 403
    assert client.patch(detail, placement, **headers).status_code == 403
