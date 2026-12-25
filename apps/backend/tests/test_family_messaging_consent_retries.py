"""
Synthetic acceptance tests for:
1. Private Family-School Messaging (RBAC, validation, privacy, multi-school & multi-branch isolation)
2. Per-User Notification Consent Preferences (self-service, quiet hours validation, audit events, directory scoping)
3. Local Simulated Notification Deliveries & Retries (consent gating, mid-retry consent revocation,
   backoff recovery, max-retries exhaustion, idempotency replay, RBAC, and tenant isolation)

All data in this module is 100% synthetic placeholder data. No external providers are ever invoked.
"""

import pytest

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from platform_services.audit.models import AuditEvent
from platform_services.notifications.models import (
    InAppNotification,
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)

pytestmark = pytest.mark.django_db


def _tenant_headers(school, branch=None):
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    return headers


@pytest.fixture
def comm_fixture(saas_ecosystem):
    """Extends saas_ecosystem with a second branch, parents, student, executive, and communication staff."""
    tenant = saas_ecosystem["tenant"]
    school_a = saas_ecosystem["school_a"]
    branch_a1 = saas_ecosystem["branch_a1"]
    school_b = saas_ecosystem["school_b"]
    branch_b1 = saas_ecosystem["branch_b1"]

    branch_a2 = Branch.objects.create(
        school=school_a,
        code="CMP-02",
        name="Springfield West Campus",
        city="New Delhi",
        is_primary=False,
    )

    parent_a1 = User.objects.create_user(
        email="parent.one@example.test",
        phone="9100000101",
        password="SyntheticPass!123",
        full_name="Synthetic Parent One",
        is_verified=True,
    )
    parent_a2_same_branch = User.objects.create_user(
        email="parent.two@example.test",
        phone="9100000102",
        password="SyntheticPass!123",
        full_name="Synthetic Parent Two",
        is_verified=True,
    )
    parent_branch_a2 = User.objects.create_user(
        email="parent.west@example.test",
        phone="9100000103",
        password="SyntheticPass!123",
        full_name="Synthetic West Parent",
        is_verified=True,
    )
    student_a1 = User.objects.create_user(
        email="student.one@example.test",
        phone="9100000104",
        password="SyntheticPass!123",
        full_name="Synthetic Student One",
        is_verified=True,
    )
    exec_a = User.objects.create_user(
        email="school.exec@example.test",
        phone="9100000105",
        password="SyntheticPass!123",
        full_name="Synthetic School Executive",
        is_verified=True,
    )
    comm_staff_view_create = User.objects.create_user(
        email="comm.creator@example.test",
        phone="9100000106",
        password="SyntheticPass!123",
        full_name="Synthetic Comm Creator",
        is_verified=True,
    )
    comm_staff_editor = User.objects.create_user(
        email="comm.editor@example.test",
        phone="9100000107",
        password="SyntheticPass!123",
        full_name="Synthetic Comm Editor",
        is_verified=True,
    )
    parent_school_b = User.objects.create_user(
        email="parent.b@example.test",
        phone="9100000201",
        password="SyntheticPass!123",
        full_name="Synthetic School B Parent",
        is_verified=True,
    )

    m_parent_a1 = Membership.objects.create(
        user=parent_a1,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    m_parent_a2_same_branch = Membership.objects.create(
        user=parent_a2_same_branch,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    m_parent_branch_a2 = Membership.objects.create(
        user=parent_branch_a2,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a2,
        user_type=UserType.PARENT,
    )
    m_student_a1 = Membership.objects.create(
        user=student_a1,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.STUDENT,
    )
    m_exec_a = Membership.objects.create(
        user=exec_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )
    m_comm_creator = Membership.objects.create(
        user=comm_staff_view_create,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )
    m_comm_editor = Membership.objects.create(
        user=comm_staff_editor,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )
    Membership.objects.create(
        user=parent_school_b,
        tenant=school_b.tenant,
        school=school_b,
        default_branch=branch_b1,
        user_type=UserType.PARENT,
    )

    StaffResponsibilityAssignment.objects.create(
        school=school_a,
        branch=branch_a1,
        membership=m_comm_creator,
        work_division=WorkDivision.COMMUNICATION,
        actions=["view", "create"],
        branch_ids=[str(branch_a1.id)],
    )
    StaffResponsibilityAssignment.objects.create(
        school=school_a,
        branch=branch_a1,
        membership=m_comm_editor,
        work_division=WorkDivision.COMMUNICATION,
        actions=["view", "create", "edit"],
        branch_ids=[str(branch_a1.id)],
    )

    return {
        **saas_ecosystem,
        "branch_a2": branch_a2,
        "parent_a1": parent_a1,
        "parent_a2_same_branch": parent_a2_same_branch,
        "parent_branch_a2": parent_branch_a2,
        "student_a1": student_a1,
        "exec_a": exec_a,
        "comm_staff_view_create": comm_staff_view_create,
        "comm_staff_editor": comm_staff_editor,
        "parent_school_b": parent_school_b,
        "m_parent_a1": m_parent_a1,
        "m_parent_a2_same_branch": m_parent_a2_same_branch,
        "m_parent_branch_a2": m_parent_branch_a2,
        "m_student_a1": m_student_a1,
        "m_exec_a": m_exec_a,
    }


# ─── 1. Family Messaging Tests ───────────────────────────────────────────────


def test_family_messaging_lifecycle_validation_and_privacy_isolation(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    branch_a2 = comm_fixture["branch_a2"]
    school_b = comm_fixture["school_b"]
    branch_b1 = comm_fixture["branch_b1"]

    parent1 = comm_fixture["parent_a1"]
    parent2 = comm_fixture["parent_a2_same_branch"]
    admin_a = comm_fixture["school_admin_a"]
    admin_b = comm_fixture["school_admin_b"]
    headers_a1 = _tenant_headers(school_a, branch_a1)

    # Whitespace-only subject / body rejected cleanly with 400
    api_client.force_authenticate(user=parent1)
    bad_subject = api_client.post(
        "/api/v1/messages/",
        {"subject": "   \t  ", "body": "Valid body"},
        format="json",
        **headers_a1,
    )
    assert bad_subject.status_code == 400

    bad_body = api_client.post(
        "/api/v1/messages/",
        {"subject": "Bus route question", "body": "   \n  "},
        format="json",
        **headers_a1,
    )
    assert bad_body.status_code == 400

    # Parent 1 creates thread
    created = api_client.post(
        "/api/v1/messages/",
        {"subject": "  Bus pickup timing  ", "body": "  Could you confirm stop 4 timing?  "},
        format="json",
        **headers_a1,
    )
    assert created.status_code == 201
    thread_id = created.data["id"]

    # Parent 2 in same school & branch CANNOT see or reply to Parent 1's thread
    api_client.force_authenticate(user=parent2)
    p2_inbox = api_client.get("/api/v1/messages/", **headers_a1)
    assert p2_inbox.status_code == 200
    assert p2_inbox.data["results"] == []

    assert api_client.get(f"/api/v1/messages/{thread_id}/", **headers_a1).status_code == 404
    assert (
        api_client.post(
            f"/api/v1/messages/{thread_id}/",
            {"body": "Unauthorized reply attempt"},
            format="json",
            **headers_a1,
        ).status_code
        == 404
    )

    # School Admin A can read and reply in Branch A1
    api_client.force_authenticate(user=admin_a)
    admin_inbox = api_client.get("/api/v1/messages/", **headers_a1)
    assert admin_inbox.status_code == 200
    assert [row["id"] for row in admin_inbox.data["results"]] == [thread_id]
    assert admin_inbox.data["results"][0]["subject"] == "Bus pickup timing"

    # Whitespace-only reply rejected 400
    bad_reply = api_client.post(
        f"/api/v1/messages/{thread_id}/",
        {"body": "   "},
        format="json",
        **headers_a1,
    )
    assert bad_reply.status_code == 400

    # Valid reply from School Admin A
    reply = api_client.post(
        f"/api/v1/messages/{thread_id}/",
        {"body": "Stop 4 pickup is at 07:35 AM."},
        format="json",
        **headers_a1,
    )
    assert reply.status_code == 201

    # Verify thread messages flags
    convo = api_client.get(f"/api/v1/messages/{thread_id}/", **headers_a1)
    assert convo.status_code == 200
    msgs = convo.data["results"]
    assert len(msgs) == 2
    assert msgs[0]["from_family"] is True
    assert msgs[0]["body"] == "Could you confirm stop 4 timing?"
    assert msgs[1]["from_family"] is False
    assert msgs[1]["body"] == "Stop 4 pickup is at 07:35 AM."

    # Two-branch isolation: switching to Branch A2 hides Branch A1 thread
    headers_a2 = _tenant_headers(school_a, branch_a2)
    assert api_client.get("/api/v1/messages/", **headers_a2).data["results"] == []
    assert api_client.get(f"/api/v1/messages/{thread_id}/", **headers_a2).status_code == 404
    assert (
        api_client.post(
            f"/api/v1/messages/{thread_id}/",
            {"body": "Cross-branch reply"},
            format="json",
            **headers_a2,
        ).status_code
        == 404
    )

    # Two-school isolation: School B admin cannot read or spoof School A
    api_client.force_authenticate(user=admin_b)
    headers_b1 = _tenant_headers(school_b, branch_b1)
    assert api_client.get(f"/api/v1/messages/{thread_id}/", **headers_b1).status_code == 404
    assert api_client.get(f"/api/v1/messages/{thread_id}/", **headers_a1).status_code == 403


def test_family_messaging_role_permissions(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)

    # SCHOOL_ADMIN cannot start unsolicited family thread
    api_client.force_authenticate(user=comm_fixture["school_admin_a"])
    res_admin_start = api_client.post(
        "/api/v1/messages/",
        {"subject": "Unsolicited", "body": "Should be denied"},
        format="json",
        **headers_a1,
    )
    assert res_admin_start.status_code == 403

    # STUDENT can start a family thread
    api_client.force_authenticate(user=comm_fixture["student_a1"])
    res_student = api_client.post(
        "/api/v1/messages/",
        {"subject": "Library book renewal", "body": "Please extend due date."},
        format="json",
        **headers_a1,
    )
    assert res_student.status_code == 201

    # TEACHER, SCHOOL_EXECUTIVE, PLATFORM_ADMIN are denied 403 on family inbox
    for denied_user in (
        comm_fixture["staff_a"],
        comm_fixture["comm_staff_editor"],
        comm_fixture["exec_a"],
        comm_fixture["super_admin"],
    ):
        api_client.force_authenticate(user=denied_user)
        resp = api_client.get("/api/v1/messages/", **headers_a1)
        assert resp.status_code == 403


# ─── 2. Notification Consent Tests ───────────────────────────────────────────


def test_notification_consent_self_service_validation_audit_and_branch_scope(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    branch_a2 = comm_fixture["branch_a2"]
    parent1 = comm_fixture["parent_a1"]

    headers_a1 = _tenant_headers(school_a, branch_a1)
    headers_a2 = _tenant_headers(school_a, branch_a2)

    api_client.force_authenticate(user=parent1)

    # Default policy has SMS & WhatsApp disabled (explicit opt-in required)
    initial = api_client.get("/api/v1/notifications/consent/", **headers_a1)
    assert initial.status_code == 200
    data = initial.data["data"]
    assert data["has_saved_preference"] is False
    assert data["in_app_enabled"] is True
    assert data["email_enabled"] is True
    assert data["sms_enabled"] is False
    assert data["whatsapp_enabled"] is False
    assert data["reminders_enabled"] is True

    # Invalid quiet hours rejected 400
    bad_hours = api_client.put(
        "/api/v1/notifications/consent/",
        {"quiet_hours_start": "25:00", "quiet_hours_end": "07:00"},
        format="json",
        **headers_a1,
    )
    assert bad_hours.status_code == 400

    unpaired_hours = api_client.patch(
        "/api/v1/notifications/consent/",
        {"quiet_hours_start": "21:00"},
        format="json",
        **headers_a1,
    )
    assert unpaired_hours.status_code == 400

    # Valid explicit SMS opt-in + quiet hours
    updated = api_client.put(
        "/api/v1/notifications/consent/",
        {
            "in_app_enabled": True,
            "email_enabled": True,
            "sms_enabled": True,
            "whatsapp_enabled": False,
            "reminders_enabled": True,
            "quiet_hours_start": "21:30",
            "quiet_hours_end": "06:30",
        },
        format="json",
        **headers_a1,
    )
    assert updated.status_code == 200
    assert updated.data["data"]["sms_enabled"] is True
    assert updated.data["data"]["quiet_hours_start"] == "21:30"
    assert updated.data["data"]["has_saved_preference"] is True

    # Audit trail recorded
    assert AuditEvent.objects.filter(
        school_id=school_a.id,
        actor_user_id=parent1.id,
        action="NOTIFICATION_CONSENT_UPDATED",
        status=AuditEvent.Status.SUCCESS,
    ).exists()

    # Branch isolation: Branch A2 still has default policy (sms_enabled=False)
    other_branch = api_client.get("/api/v1/notifications/consent/", **headers_a2)
    assert other_branch.status_code == 200
    assert other_branch.data["data"]["sms_enabled"] is False
    assert other_branch.data["data"]["has_saved_preference"] is False


def test_consent_directory_rbac_and_branch_isolation(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)

    # Denied for PARENT, STUDENT, and unscoped TEACHER
    for denied in (comm_fixture["parent_a1"], comm_fixture["student_a1"], comm_fixture["staff_a"]):
        api_client.force_authenticate(user=denied)
        res = api_client.get("/api/v1/notifications/consent/?scope=directory", **headers_a1)
        assert res.status_code == 403

    # Allowed for SCHOOL_ADMIN, SCHOOL_EXECUTIVE, and COMMUNICATION-scoped TEACHER
    for allowed in (
        comm_fixture["school_admin_a"],
        comm_fixture["exec_a"],
        comm_fixture["comm_staff_view_create"],
    ):
        api_client.force_authenticate(user=allowed)
        res = api_client.get("/api/v1/notifications/consent/?scope=directory", **headers_a1)
        assert res.status_code == 200
        ids = {row["user_id"] for row in res.data["results"]}
        assert str(comm_fixture["parent_a1"].id) in ids
        # Strictly excludes Branch A2 member and School B member
        assert str(comm_fixture["parent_branch_a2"].id) not in ids
        assert str(comm_fixture["parent_school_b"].id) not in ids


# ─── 3. Simulated Delivery, Consent Gating & Retry Tests ─────────────────────


def test_default_sms_whatsapp_opt_out_blocks_delivery_and_rejects_retry(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    admin_a = comm_fixture["school_admin_a"]
    parent1 = comm_fixture["parent_a1"]

    api_client.force_authenticate(user=admin_a)

    for channel in ("sms", "whatsapp"):
        res = api_client.post(
            "/api/v1/notifications/deliveries/",
            {
                "recipient_user_id": str(parent1.id),
                "channel": channel,
                "category": "fee_reminder",
                "subject": "Quarterly fee reminder",
                "message_body": "Synthetic reminder body.",
            },
            format="json",
            **headers_a1,
        )
        assert res.status_code == 201
        attempt = res.data["data"]
        assert attempt["status"] == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT
        assert attempt["attempt_count"] == 0
        assert attempt["is_simulated"] is True
        assert attempt["can_retry"] is False

        # Retrying blocked_no_consent is rejected with 409
        retry_res = api_client.post(
            f"/api/v1/notifications/deliveries/{attempt['id']}/retry/",
            {},
            format="json",
            **headers_a1,
        )
        assert retry_res.status_code == 409

    assert (
        AuditEvent.objects.filter(
            school_id=school_a.id,
            action="NOTIFICATION_DELIVERY_BLOCKED_NO_CONSENT",
            status=AuditEvent.Status.BLOCKED,
        ).count()
        == 2
    )


def test_opted_in_delivery_succeeds_and_in_app_creates_notification(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    admin_a = comm_fixture["school_admin_a"]
    parent1 = comm_fixture["parent_a1"]

    # Parent opts into SMS
    api_client.force_authenticate(user=parent1)
    assert (
        api_client.patch(
            "/api/v1/notifications/consent/",
            {"sms_enabled": True},
            format="json",
            **headers_a1,
        ).status_code
        == 200
    )

    # Admin dispatches SMS (now opted-in) and In-App
    api_client.force_authenticate(user=admin_a)
    sms_res = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "sms",
            "category": "reminder",
            "subject": "PTM Reminder",
            "message_body": "Synthetic PTM reminder for Saturday.",
            "idempotency_key": "SIM-PTM-001",
        },
        format="json",
        **headers_a1,
    )
    assert sms_res.status_code == 201
    sms_attempt = sms_res.data["data"]
    assert sms_attempt["status"] == NotificationDeliveryAttempt.Status.DELIVERED
    assert sms_attempt["attempt_count"] == 1
    assert sms_attempt["simulated_provider_ref"].startswith("SIM-SMS-")
    assert sms_attempt["delivered_at"] is not None

    # Idempotency replay returns 200 and same attempt without creating duplicate
    replay = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "sms",
            "category": "reminder",
            "subject": "PTM Reminder",
            "message_body": "Synthetic PTM reminder for Saturday.",
            "idempotency_key": "SIM-PTM-001",
        },
        format="json",
        **headers_a1,
    )
    assert replay.status_code == 200
    assert replay.data["idempotent_replay"] is True
    assert replay.data["data"]["id"] == sms_attempt["id"]
    assert NotificationDeliveryAttempt.objects.filter(idempotency_key="SIM-PTM-001").count() == 1

    # Retrying an already delivered attempt returns 409
    retry_delivered = api_client.post(
        f"/api/v1/notifications/deliveries/{sms_attempt['id']}/retry/",
        {},
        format="json",
        **headers_a1,
    )
    assert retry_delivered.status_code == 409

    # In-App delivery also creates InAppNotification and preserves existing endpoints
    in_app_res = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "in_app",
            "category": "circular",
            "subject": "Annual Sports Day",
            "message_body": "Synthetic schedule published.",
        },
        format="json",
        **headers_a1,
    )
    assert in_app_res.status_code == 201
    assert InAppNotification.objects.filter(
        school=school_a, recipient_user_id=parent1.id, title="Annual Sports Day"
    ).exists()

    api_client.force_authenticate(user=parent1)
    notif_list = api_client.get("/api/v1/notifications/", **headers_a1)
    assert notif_list.status_code == 200
    assert any(n["title"] == "Annual Sports Day" for n in notif_list.data["results"])

    mark_read = api_client.post("/api/v1/notifications/mark-all-read/", {}, format="json", **headers_a1)
    assert mark_read.status_code == 200
    assert mark_read.data["marked_count"] >= 1


def test_simulated_failure_retry_recovery_and_exhaustion(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    admin_a = comm_fixture["school_admin_a"]
    parent1 = comm_fixture["parent_a1"]

    api_client.force_authenticate(user=admin_a)

    # 1) Failure -> Retry recovery -> Delivered
    fail_res = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "email",
            "category": "attendance_alert",
            "subject": "Attendance Alert",
            "message_body": "Synthetic attendance notice.",
            "max_retries": 3,
            "simulate_failure": True,
        },
        format="json",
        **headers_a1,
    )
    assert fail_res.status_code == 201
    attempt = fail_res.data["data"]
    assert attempt["status"] == NotificationDeliveryAttempt.Status.FAILED
    assert attempt["attempt_count"] == 1
    assert attempt["next_retry_at"] is not None

    recover_res = api_client.post(
        f"/api/v1/notifications/deliveries/{attempt['id']}/retry/",
        {"simulate_failure": False},
        format="json",
        **headers_a1,
    )
    assert recover_res.status_code == 200
    recovered = recover_res.data["data"]
    assert recovered["status"] == NotificationDeliveryAttempt.Status.DELIVERED
    assert recovered["attempt_count"] == 2
    assert recovered["simulated_provider_ref"].startswith("SIM-EMAIL-")
    assert recovered["delivered_at"] is not None

    # 2) Max-retries exhaustion (max_retries=2)
    fail_two = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "email",
            "category": "reminder",
            "subject": "Exhaustion test",
            "message_body": "Synthetic exhaustion body.",
            "max_retries": 2,
            "simulate_failure": True,
        },
        format="json",
        **headers_a1,
    )
    assert fail_two.status_code == 201
    exhaust_id = fail_two.data["data"]["id"]

    final_fail = api_client.post(
        f"/api/v1/notifications/deliveries/{exhaust_id}/retry/",
        {"simulate_failure": True},
        format="json",
        **headers_a1,
    )
    assert final_fail.status_code == 200
    assert final_fail.data["data"]["status"] == NotificationDeliveryAttempt.Status.EXHAUSTED
    assert final_fail.data["data"]["attempt_count"] == 2
    assert final_fail.data["data"]["next_retry_at"] is None

    # Further retry on exhausted row rejected 409
    after_exhaust = api_client.post(
        f"/api/v1/notifications/deliveries/{exhaust_id}/retry/",
        {"simulate_failure": False},
        format="json",
        **headers_a1,
    )
    assert after_exhaust.status_code == 409


def test_consent_revocation_mid_retry_blocks_delivery(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    admin_a = comm_fixture["school_admin_a"]
    parent1 = comm_fixture["parent_a1"]

    # Parent opts into WhatsApp first
    api_client.force_authenticate(user=parent1)
    assert (
        api_client.patch(
            "/api/v1/notifications/consent/",
            {"whatsapp_enabled": True},
            format="json",
            **headers_a1,
        ).status_code
        == 200
    )

    # Admin dispatches WhatsApp with simulated transient failure
    api_client.force_authenticate(user=admin_a)
    first = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "whatsapp",
            "category": "reminder",
            "subject": "Transport update",
            "message_body": "Synthetic transport alert.",
            "simulate_failure": True,
        },
        format="json",
        **headers_a1,
    )
    assert first.status_code == 201
    delivery_id = first.data["data"]["id"]
    assert first.data["data"]["status"] == NotificationDeliveryAttempt.Status.FAILED

    # Parent revokes WhatsApp consent BEFORE retry runs!
    api_client.force_authenticate(user=parent1)
    assert (
        api_client.patch(
            "/api/v1/notifications/consent/",
            {"whatsapp_enabled": False},
            format="json",
            **headers_a1,
        ).status_code
        == 200
    )

    # Admin attempts retry -> must transition to blocked_no_consent without delivering!
    api_client.force_authenticate(user=admin_a)
    retry = api_client.post(
        f"/api/v1/notifications/deliveries/{delivery_id}/retry/",
        {"simulate_failure": False},
        format="json",
        **headers_a1,
    )
    assert retry.status_code == 200
    assert retry.data["data"]["status"] == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT
    assert retry.data["data"]["delivered_at"] is None
    assert retry.data["data"]["attempt_count"] == 1
    assert AuditEvent.objects.filter(
        school_id=school_a.id,
        action="NOTIFICATION_DELIVERY_BLOCKED_NO_CONSENT",
        target_id=delivery_id,
    ).exists()


def test_delivery_rbac_and_two_school_two_branch_isolation(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    branch_a2 = comm_fixture["branch_a2"]
    school_b = comm_fixture["school_b"]
    branch_b1 = comm_fixture["branch_b1"]

    headers_a1 = _tenant_headers(school_a, branch_a1)
    headers_a2 = _tenant_headers(school_a, branch_a2)
    headers_b1 = _tenant_headers(school_b, branch_b1)

    parent_a1 = comm_fixture["parent_a1"]

    # Unauthorized roles denied 403 on GET & POST deliveries
    for denied in (comm_fixture["parent_a1"], comm_fixture["student_a1"], comm_fixture["staff_a"]):
        api_client.force_authenticate(user=denied)
        assert api_client.get("/api/v1/notifications/deliveries/", **headers_a1).status_code == 403
        assert (
            api_client.post(
                "/api/v1/notifications/deliveries/",
                {
                    "recipient_user_id": str(parent_a1.id),
                    "channel": "email",
                    "category": "reminder",
                    "subject": "Denied",
                    "message_body": "Should fail 403",
                },
                format="json",
                **headers_a1,
            ).status_code
            == 403
        )

    # COMMUNICATION TEACHER with view+create can dispatch, but CANNOT retry (needs edit)
    api_client.force_authenticate(user=comm_fixture["comm_staff_view_create"])
    assert api_client.get("/api/v1/notifications/deliveries/", **headers_a1).status_code == 200
    created_fail = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent_a1.id),
            "channel": "email",
            "category": "reminder",
            "subject": "Creator dispatch",
            "message_body": "Synthetic body.",
            "simulate_failure": True,
        },
        format="json",
        **headers_a1,
    )
    assert created_fail.status_code == 201
    delivery_id = created_fail.data["data"]["id"]

    # Retry denied for view+create-only staff (403)
    assert (
        api_client.post(
            f"/api/v1/notifications/deliveries/{delivery_id}/retry/",
            {},
            format="json",
            **headers_a1,
        ).status_code
        == 403
    )

    # Scoped COMMUNICATION TEACHER (branch_a1 only) denied in branch_a2
    assert api_client.get("/api/v1/notifications/deliveries/", **headers_a2).status_code == 403

    # Cannot dispatch to School B or Branch A2 recipients from Branch A1
    api_client.force_authenticate(user=comm_fixture["school_admin_a"])
    for cross_recipient in (comm_fixture["parent_branch_a2"], comm_fixture["parent_school_b"]):
        bad_rec = api_client.post(
            "/api/v1/notifications/deliveries/",
            {
                "recipient_user_id": str(cross_recipient.id),
                "channel": "email",
                "category": "reminder",
                "subject": "Cross-tenant block",
                "message_body": "Should be rejected.",
            },
            format="json",
            **headers_a1,
        )
        assert bad_rec.status_code == 400

    # Branch A2 admin cannot see or retry Branch A1 delivery
    branch_a2_list = api_client.get("/api/v1/notifications/deliveries/", **headers_a2)
    assert branch_a2_list.status_code == 200
    assert branch_a2_list.data["results"] == []
    assert (
        api_client.post(
            f"/api/v1/notifications/deliveries/{delivery_id}/retry/",
            {},
            format="json",
            **headers_a2,
        ).status_code
        == 404
    )

    # School B admin cannot see or retry School A delivery
    api_client.force_authenticate(user=comm_fixture["school_admin_b"])
    assert (
        api_client.post(
            f"/api/v1/notifications/deliveries/{delivery_id}/retry/",
            {},
            format="json",
            **headers_b1,
        ).status_code
        == 404
    )

    # COMMUNICATION TEACHER with edit permission succeeds on retry in Branch A1
    api_client.force_authenticate(user=comm_fixture["comm_staff_editor"])
    ok_retry = api_client.post(
        f"/api/v1/notifications/deliveries/{delivery_id}/retry/",
        {"simulate_failure": False},
        format="json",
        **headers_a1,
    )
    assert ok_retry.status_code == 200
    assert ok_retry.data["data"]["status"] == NotificationDeliveryAttempt.Status.DELIVERED
    assert NotificationConsentPreference.objects.filter(school=school_a).count() >= 0


def test_reminders_opt_out_blocks_reminder_categories_but_allows_circular(api_client, comm_fixture):
    school_a = comm_fixture["school_a"]
    branch_a1 = comm_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    parent1 = comm_fixture["parent_a1"]
    admin_a = comm_fixture["school_admin_a"]

    # Parent keeps email enabled, but disables reminders
    api_client.force_authenticate(user=parent1)
    res = api_client.patch(
        "/api/v1/notifications/consent/",
        {"email_enabled": True, "reminders_enabled": False},
        format="json",
        **headers_a1,
    )
    assert res.status_code == 200

    api_client.force_authenticate(user=admin_a)
    blocked = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "email",
            "category": "fee_reminder",
            "subject": "Fee due reminder",
            "message_body": "Synthetic reminder.",
        },
        format="json",
        **headers_a1,
    )
    assert blocked.status_code == 201
    assert blocked.data["data"]["status"] == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT

    allowed = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent1.id),
            "channel": "email",
            "category": "circular",
            "subject": "Holiday circular",
            "message_body": "Synthetic circular notice.",
        },
        format="json",
        **headers_a1,
    )
    assert allowed.status_code == 201
    assert allowed.data["data"]["status"] == NotificationDeliveryAttempt.Status.DELIVERED
