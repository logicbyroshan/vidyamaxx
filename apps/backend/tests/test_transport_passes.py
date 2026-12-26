import pytest
from django.utils import timezone
from rest_framework.test import APIClient
from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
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
    route_details = {
        "morningDeparture": "07:30", "afternoonDeparture": "",
        "status": "Active", "notes": "", "stops": [
            {"id": "park", "name": "Park", "morningTime": "07:35",
             "afternoonTime": "", "lat": 23.22, "lng": 77.44},
        ],
    }
    assert client.patch(detail, {"route_details": route_details}, format="json").status_code == 200
    route.refresh_from_db()
    assert route.route_details == route_details
    incident = {**route_details, "status": "Delayed", "delayReason": "Traffic", "delayEtaMinutes": 12}
    assert client.patch(detail, {"route_details": incident}, format="json").status_code == 200
    legacy_edit = {**route_details, "status": "Delayed", "notes": "Updated by a legacy client"}
    assert client.patch(detail, {"route_details": legacy_edit}, format="json").status_code == 200
    route.refresh_from_db()
    assert route.route_details == {**incident, **legacy_edit}
    cleared = {**legacy_edit, "status": "Active", "delayReason": "", "delayEtaMinutes": None}
    assert client.patch(detail, {"route_details": cleared}, format="json").status_code == 200
    route.refresh_from_db()
    assert route.route_details == cleared
    route_details["stops"][0]["lat"] = "nan"
    assert client.patch(detail, {"route_details": route_details}, format="json").status_code == 400
    assert client.patch(detail, {"capacity": 1}).status_code == 400
    assert client.delete(detail).status_code in (400, 409)
    assert client.delete(f"{url}{result.data['data']['id']}/").status_code == 204
    assert client.get(url).data["routes"][0]["free"] == 1
    member.user_type = UserType.PARENT
    member.save()
    assert client.get(url).status_code == 403


@pytest.mark.django_db
def test_transport_trip_history_scopes_and_lifecycle(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school = fixture["school_a"]
    branch = fixture["branch_a1"]
    other_branch = Branch.objects.create(school=school, code="OTHER", name="Other branch")
    route = TransportRouteRecord.objects.create(
        school=school, branch=branch, route_code="QA", route_name="Test route",
        vehicle_number="TEST VEHICLE", driver_name="Test driver",
    )
    trips_url = "/api/v1/operations/transport/trips/"
    fixture_headers = {"HTTP_X_SCHOOL_ID": str(school.pk), "HTTP_X_BRANCH_ID": str(branch.pk)}
    api_client.force_authenticate(fixture["school_admin_a"])
    start = api_client.post(trips_url, {"route": str(route.pk), "direction": "PICKUP"}, **fixture_headers)
    assert start.status_code == 201
    assert start.data["driver_name"] == "Test driver"
    detail = f"{trips_url}{start.data['id']}/"
    locations = f"{detail}locations/"
    assert api_client.post(trips_url, {"route": str(route.pk), "direction": "DROPOFF"}, **fixture_headers).status_code == 400
    assert api_client.post(locations, {"latitude": "90.1", "longitude": "0"}, **fixture_headers).status_code == 400
    assert api_client.post(locations, {"latitude": "24.5", "longitude": "76.5"}, **fixture_headers).status_code == 201

    wrong_branch = {**fixture_headers, "HTTP_X_BRANCH_ID": str(other_branch.pk)}
    assert api_client.get(trips_url, **wrong_branch).data["count"] == 0
    assert api_client.get(locations, **wrong_branch).status_code == 404
    assert api_client.patch(detail, {}, **wrong_branch).status_code == 404

    api_client.force_authenticate(fixture["staff_a"])
    assert api_client.get(trips_url, **fixture_headers).status_code == 403
    StaffResponsibilityAssignment.objects.create(
        school=school, membership=fixture["m_staff_a"], work_division=WorkDivision.TRANSPORT,
        branch_ids=[str(branch.pk)], actions=["view"],
    )
    assert api_client.get(locations, **fixture_headers).status_code == 200
    assert api_client.get(locations, **wrong_branch).status_code == 403
    assert api_client.patch(detail, {}, **fixture_headers).status_code == 403
    assert api_client.post(locations, {"latitude": "24.5", "longitude": "76.5"}, **fixture_headers).status_code == 403
    api_client.force_authenticate(fixture["school_admin_b"])
    assert api_client.get(locations).status_code == 404
    assert api_client.patch(detail, {}).status_code == 404

    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.get(locations, **fixture_headers).data["results"][0]["latitude"] == "24.500000"
    ended = api_client.patch(detail, {}, **fixture_headers)
    assert ended.status_code == 200
    assert ended.data["ended_at"]
    assert api_client.patch(detail, {}, **fixture_headers).data["ended_at"] == ended.data["ended_at"]
    assert api_client.post(locations, {"latitude": "24.5", "longitude": "76.5"}, **fixture_headers).status_code == 400
    assert api_client.post(trips_url, {"route": str(route.pk), "direction": "DROPOFF"}, **fixture_headers).status_code == 201

    plan = fixture["subscription"].plan
    plan.features_json = {"modules": ["students"]}
    plan.save(update_fields=["features_json"])
    subscription = fixture["subscription"]
    subscription.license_activated_at = timezone.now()
    subscription.save(update_fields=["license_activated_at"])
    assert api_client.get(trips_url, **fixture_headers).status_code == 403
