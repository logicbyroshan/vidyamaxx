"""Regression tests for transport live tracking, source provenance, and deduped pickup alerts."""

from unittest.mock import patch

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from modules.students.models import Guardian, Student, StudentGuardianLink
from modules.transport.models import (
    TransportPass,
    TransportPickupEvent,
    TransportRouteRecord,
    TransportTrip,
    TransportTripLocation,
)
from platform_services.notifications.models import (
    InAppNotification,
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)

TRIPS_URL = "/api/v1/operations/transport/trips/"
FAMILY_LIVE_URL = "/api/v1/operations/transport/family/live-tracking/"


@pytest.fixture
def transport_live_env(saas_ecosystem):
    fixture = saas_ecosystem
    school = fixture["school_a"]
    branch = fixture["branch_a1"]
    other_branch = Branch.objects.create(school=school, code="BR-ALT", name="Alternate Branch")

    route = TransportRouteRecord.objects.create(
        school=school,
        branch=branch,
        route_code="RT-LIVE",
        route_name="Morning Express",
        vehicle_number="DL-01-TR-1001",
        driver_name="Test Driver",
        capacity=30,
    )

    student_a_user = User.objects.create(
        full_name="Student A", email="student.a.transport@example.invalid"
    )
    student_b_user = User.objects.create(
        full_name="Student B", email="student.b.transport@example.invalid"
    )
    parent_a_user = User.objects.create(
        full_name="Parent A", email="parent.a.transport@example.invalid"
    )
    parent_b_user = User.objects.create(
        full_name="Parent B", email="parent.b.transport@example.invalid"
    )

    Membership.objects.create(
        user=student_a_user,
        tenant=school.tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.STUDENT,
    )
    Membership.objects.create(
        user=student_b_user,
        tenant=school.tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.STUDENT,
    )
    Membership.objects.create(
        user=parent_a_user,
        tenant=school.tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=parent_b_user,
        tenant=school.tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.PARENT,
    )

    student_a = Student.objects.create(
        school=school,
        branch=branch,
        user=student_a_user,
        admission_number="TR-ADM-A",
        full_name="Student Alpha",
    )
    student_b = Student.objects.create(
        school=school,
        branch=branch,
        user=student_b_user,
        admission_number="TR-ADM-B",
        full_name="Student Beta",
    )
    student_no_pass = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="TR-ADM-C",
        full_name="Student Gamma",
    )

    guardian_a = Guardian.objects.create(
        school=school,
        branch=branch,
        user=parent_a_user,
        full_name="Parent Alpha",
        phone="+910000000001",
    )
    guardian_b = Guardian.objects.create(
        school=school,
        branch=branch,
        user=parent_b_user,
        full_name="Parent Beta",
        phone="+910000000002",
    )
    StudentGuardianLink.objects.create(
        school=school, branch=branch, student=student_a, guardian=guardian_a
    )
    StudentGuardianLink.objects.create(
        school=school, branch=branch, student=student_b, guardian=guardian_b
    )

    TransportPass.objects.create(
        school=school, branch=branch, route=route, student=student_a, stop="Gate North"
    )
    TransportPass.objects.create(
        school=school, branch=branch, route=route, student=student_b, stop="Park Avenue"
    )

    headers = {
        "HTTP_X_SCHOOL_ID": str(school.pk),
        "HTTP_X_BRANCH_ID": str(branch.pk),
    }
    return {
        **fixture,
        "school": school,
        "branch": branch,
        "other_branch": other_branch,
        "route": route,
        "headers": headers,
        "student_a": student_a,
        "student_b": student_b,
        "student_no_pass": student_no_pass,
        "student_a_user": student_a_user,
        "student_b_user": student_b_user,
        "parent_a_user": parent_a_user,
        "parent_b_user": parent_b_user,
    }


@pytest.mark.django_db
def test_live_tracking_enable_revoke_and_source_provenance(api_client, transport_live_env):
    env = transport_live_env
    headers = env["headers"]

    api_client.force_authenticate(env["school_admin_a"])
    trip_res = api_client.post(
        TRIPS_URL,
        {"route": str(env["route"].pk), "direction": "PICKUP"},
        **headers,
    )
    assert trip_res.status_code == 201
    trip_id = trip_res.data["id"]
    assert trip_res.data["live_tracking_enabled"] is False
    assert trip_res.data["tracking_revoked_at"] is None

    locations_url = f"{TRIPS_URL}{trip_id}/locations/"
    tracking_url = f"{TRIPS_URL}{trip_id}/tracking/"

    # Record manual location (default source) and explicit BROWSER_GPS location
    manual_res = api_client.post(
        locations_url, {"latitude": "28.610000", "longitude": "77.200000"}, **headers
    )
    assert manual_res.status_code == 201
    assert manual_res.data["source"] == TransportTripLocation.Source.MANUAL

    gps_res = api_client.post(
        locations_url,
        {"latitude": "28.613939", "longitude": "77.209021", "source": "BROWSER_GPS"},
        **headers,
    )
    assert gps_res.status_code == 201
    assert gps_res.data["source"] == TransportTripLocation.Source.BROWSER_GPS

    # Before enabling live tracking, family sees empty list
    api_client.force_authenticate(env["parent_a_user"])
    assert api_client.get(FAMILY_LIVE_URL, **headers).data["results"] == []

    # Enable live tracking as admin
    api_client.force_authenticate(env["school_admin_a"])
    enable_res = api_client.patch(tracking_url, {"live_tracking_enabled": True}, **headers)
    assert enable_res.status_code == 200
    assert enable_res.data["live_tracking_enabled"] is True
    assert enable_res.data["tracking_revoked_at"] is None

    # Parent A sees ONLY Student A with latest BROWSER_GPS location
    api_client.force_authenticate(env["parent_a_user"])
    live_res = api_client.get(FAMILY_LIVE_URL, **headers)
    assert live_res.status_code == 200
    assert live_res.data["is_simulated_alerts"] is True
    assert len(live_res.data["results"]) == 1
    entry = live_res.data["results"][0]
    assert entry["student_id"] == env["student_a"].pk
    assert entry["latest_location"]["source"] == "BROWSER_GPS"
    assert entry["latest_location"]["latitude"] == "28.613939"

    # Revoke live tracking immediately hides trip from family view
    api_client.force_authenticate(env["school_admin_a"])
    revoke_res = api_client.post(tracking_url, {"live_tracking_enabled": False}, **headers)
    assert revoke_res.status_code == 200
    assert revoke_res.data["live_tracking_enabled"] is False
    assert revoke_res.data["tracking_revoked_at"] is not None

    api_client.force_authenticate(env["parent_a_user"])
    assert api_client.get(FAMILY_LIVE_URL, **headers).data["results"] == []

    # Ending the trip blocks re-enabling live tracking
    api_client.force_authenticate(env["school_admin_a"])
    assert api_client.patch(f"{TRIPS_URL}{trip_id}/", {}, **headers).status_code == 200
    assert api_client.patch(tracking_url, {"live_tracking_enabled": True}, **headers).status_code == 400


@pytest.mark.django_db
def test_pickup_events_dedupe_isolation_and_consent_aware_alerts(api_client, transport_live_env):
    env = transport_live_env
    headers = env["headers"]

    # Opt Parent A out of in-app notifications; Student A stays opted in by default
    NotificationConsentPreference.objects.create(
        school=env["school"],
        branch=env["branch"],
        user=env["parent_a_user"],
        in_app_enabled=False,
    )

    api_client.force_authenticate(env["school_admin_a"])
    trip_id = api_client.post(
        TRIPS_URL, {"route": str(env["route"].pk), "direction": "PICKUP"}, **headers
    ).data["id"]
    api_client.patch(f"{TRIPS_URL}{trip_id}/tracking/", {"live_tracking_enabled": True}, **headers)

    pickup_url = f"{TRIPS_URL}{trip_id}/pickup-events/"

    # Student without active pass on route is rejected
    bad_student = api_client.post(
        pickup_url,
        {"student": str(env["student_no_pass"].pk), "event_type": "PICKED_UP"},
        **headers,
    )
    assert bad_student.status_code == 400

    # Ensure no external WhatsApp/provider dispatch is ever called
    with patch("integrations.whatsapp.services.dispatch_whatsapp_test_message") as mock_wa:
        created = api_client.post(
            pickup_url,
            {"student": str(env["student_a"].pk), "event_type": "PICKED_UP"},
            **headers,
        )
        assert created.status_code == 201
        assert created.data["stop"] == "Gate North"
        assert created.data["delivery"]["is_simulated"] is True
        assert created.data["delivery"]["notified_count"] == 1  # Student A only
        assert created.data["delivery"]["blocked_no_consent_count"] == 1  # Parent A opted out
        mock_wa.assert_not_called()

    # Verify NotificationDeliveryAttempt ledger respects consent
    attempts_a_student = NotificationDeliveryAttempt.objects.filter(
        school=env["school"], recipient_user=env["student_a_user"]
    )
    attempts_a_parent = NotificationDeliveryAttempt.objects.filter(
        school=env["school"], recipient_user=env["parent_a_user"]
    )
    assert attempts_a_student.filter(
        status=NotificationDeliveryAttempt.Status.DELIVERED, is_simulated=True
    ).count() == 1
    assert attempts_a_parent.filter(
        status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT, is_simulated=True
    ).count() == 1
    assert InAppNotification.objects.filter(recipient_user_id=env["student_a_user"].pk).count() == 1
    assert InAppNotification.objects.filter(recipient_user_id=env["parent_a_user"].pk).count() == 0
    assert InAppNotification.objects.filter(recipient_user_id=env["student_b_user"].pk).count() == 0
    assert InAppNotification.objects.filter(recipient_user_id=env["parent_b_user"].pk).count() == 0

    # Duplicate pickup event returns 409 Conflict
    duplicate = api_client.post(
        pickup_url,
        {"student": str(env["student_a"].pk), "event_type": "PICKED_UP"},
        **headers,
    )
    assert duplicate.status_code == 409

    # DB-level unique constraint enforces deduplication
    trip = TransportTrip.objects.get(pk=trip_id)
    with pytest.raises(IntegrityError), transaction.atomic():
        TransportPickupEvent.objects.create(
            school=env["school"],
            branch=env["branch"],
            trip=trip,
            student=env["student_a"],
            event_type="PICKED_UP",
        )

    # Family isolation: Student B / Parent B cannot see Student A's pickup events
    api_client.force_authenticate(env["student_b_user"])
    b_live = api_client.get(FAMILY_LIVE_URL, **headers)
    assert b_live.status_code == 200
    assert len(b_live.data["results"]) == 1
    assert b_live.data["results"][0]["student_id"] == env["student_b"].pk
    assert b_live.data["results"][0]["pickup_events"] == []

    # Student A sees their own event
    api_client.force_authenticate(env["student_a_user"])
    a_live = api_client.get(FAMILY_LIVE_URL, **headers)
    assert a_live.status_code == 200
    assert len(a_live.data["results"][0]["pickup_events"]) == 1
    assert a_live.data["results"][0]["pickup_events"][0]["event_type"] == "PICKED_UP"


@pytest.mark.django_db
def test_access_denials_tenant_branch_role_and_license(api_client, transport_live_env):
    env = transport_live_env
    headers = env["headers"]
    wrong_branch_headers = {
        **headers,
        "HTTP_X_BRANCH_ID": str(env["other_branch"].pk),
    }

    api_client.force_authenticate(env["school_admin_a"])
    trip_id = api_client.post(
        TRIPS_URL, {"route": str(env["route"].pk), "direction": "PICKUP"}, **headers
    ).data["id"]
    tracking_url = f"{TRIPS_URL}{trip_id}/tracking/"
    pickup_url = f"{TRIPS_URL}{trip_id}/pickup-events/"
    riders_url = f"{TRIPS_URL}{trip_id}/riders/"

    # View-only staff cannot toggle tracking or create pickup events
    StaffResponsibilityAssignment.objects.create(
        school=env["school"],
        membership=env["m_staff_a"],
        work_division=WorkDivision.TRANSPORT,
        branch_ids=[str(env["branch"].pk)],
        actions=["view"],
    )
    api_client.force_authenticate(env["staff_a"])
    assert api_client.get(riders_url, **headers).status_code == 200
    assert api_client.patch(tracking_url, {"live_tracking_enabled": True}, **headers).status_code == 403
    assert api_client.post(
        pickup_url, {"student": str(env["student_a"].pk), "event_type": "BOARDED"}, **headers
    ).status_code == 403
    # Staff cannot use family live-tracking endpoint
    assert api_client.get(FAMILY_LIVE_URL, **headers).status_code == 403

    # Wrong branch denied
    api_client.force_authenticate(env["school_admin_a"])
    assert api_client.patch(tracking_url, {"live_tracking_enabled": True}, **wrong_branch_headers).status_code == 404
    assert api_client.post(
        pickup_url, {"student": str(env["student_a"].pk), "event_type": "BOARDED"}, **wrong_branch_headers
    ).status_code == 404

    # Cross-tenant admin denied
    api_client.force_authenticate(env["school_admin_b"])
    assert api_client.patch(tracking_url, {"live_tracking_enabled": True}).status_code == 404
    assert api_client.post(
        pickup_url, {"student": str(env["student_a"].pk), "event_type": "BOARDED"}
    ).status_code == 404

    # Parent cannot call staff transport endpoints
    api_client.force_authenticate(env["parent_a_user"])
    assert api_client.get(TRIPS_URL, **headers).status_code == 403
    assert api_client.patch(tracking_url, {"live_tracking_enabled": True}, **headers).status_code == 403
    assert api_client.post(
        pickup_url, {"student": str(env["student_a"].pk), "event_type": "BOARDED"}, **headers
    ).status_code == 403

    # License entitlement check blocks family live tracking when transport module is disabled
    plan = env["subscription"].plan
    plan.features_json = {"modules": ["students"]}
    plan.save(update_fields=["features_json"])
    subscription = env["subscription"]
    subscription.license_activated_at = timezone.now()
    subscription.save(update_fields=["license_activated_at"])
    assert api_client.get(FAMILY_LIVE_URL, **headers).status_code == 403
