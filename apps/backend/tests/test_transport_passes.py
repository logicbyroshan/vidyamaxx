import pytest
from rest_framework.test import APIClient
from core.accounts.models import User
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType
from modules.students.models import Student
from modules.transport.models import TransportRouteRecord


@pytest.mark.django_db
def test_transport_seat_lifecycle():
    admin = User.objects.create(full_name="Test administrator", email="transport@example.invalid")
    tenant = CustomerTenant.objects.create(name="Test", slug="bus-test", owner_user=admin)
    school = School.objects.create(tenant=tenant, name="School", short_code="BUS")
    other = School.objects.create(tenant=tenant, name="Other", short_code="OTHER")
    member = Membership.objects.create(user=admin, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN)
    client = APIClient(HTTP_X_SCHOOL_ID=str(school.pk))
    client.force_authenticate(user=admin)
    for number in ["A", "B"]:
        Student.objects.create(school=school, admission_number=number, full_name="Test student")
    route = TransportRouteRecord.objects.create(
        school=school, route_code="R", route_name="Route", capacity=2, assigned_students_count=1
    )
    foreign = TransportRouteRecord.objects.create(school=other, route_code="S", route_name="Other")
    url = "/api/v1/operations/transport/passes/"
    payload = {"route": str(route.pk), "admission_number": "A", "stop": "Park"}
    assert client.post(url, {**payload, "route": str(foreign.pk)}).status_code == 404
    result = client.post(url, payload)
    assert result.status_code == 201
    assert client.post(url, payload).status_code == 400
    assert client.post(url, {**payload, "admission_number": "B"}).status_code == 400
    assert client.get(url).data["routes"][0]["free"] == 0
    detail = f"/api/v1/operations/transport/routes/{route.pk}/"
    assert client.patch(detail, {"capacity": 1}).status_code == 400
    assert client.delete(detail).status_code in (400, 409)
    assert client.delete(f"{url}{result.data['data']['id']}/").status_code == 204
    assert client.get(url).data["routes"][0]["free"] == 1
    member.user_type = UserType.PARENT
    member.save()
    assert client.get(url).status_code == 403
