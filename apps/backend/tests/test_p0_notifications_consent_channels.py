"""
P0 Closure Tests for Workstream D (Notifications, Consent, Guardian Alerts,
Circular Task Scoping, Channel Readiness, Provider Sandbox Gating, and Read Persistence).

All data is 100% synthetic. Zero real SMS, Email, Push, or WhatsApp messages are ever sent.
"""

import json
from datetime import time
from unittest.mock import patch

import pytest
from django.core import mail
from django.test import override_settings

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from integrations.email.services import send_transactional_email
from integrations.sms.services import send_dlt_sms
from integrations.whatsapp.services import send_whatsapp_template
from modules.communication.models import CircularBroadcast
from modules.communication.tasks import dispatch_circular_notifications_task
from modules.students.models import Guardian, Student, StudentGuardianLink
from platform_services.audit.models import AuditEvent
from platform_services.notifications.models import (
    InAppNotification,
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)
from platform_services.notifications.services import (
    dispatch_student_alert_to_guardians,
    resolve_student_guardian_recipients,
)

pytestmark = pytest.mark.django_db


def _tenant_headers(school, branch=None):
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    return headers


@pytest.fixture
def notif_p0_fixture(saas_ecosystem):
    tenant = saas_ecosystem["tenant"]
    school_a = saas_ecosystem["school_a"]
    branch_a1 = saas_ecosystem["branch_a1"]
    school_b = saas_ecosystem["school_b"]
    branch_b1 = saas_ecosystem["branch_b1"]

    branch_a2 = Branch.objects.create(
        school=school_a,
        code="CMP-P0-02",
        name="West Campus P0",
        city="New Delhi",
        is_primary=False,
    )

    parent_1 = User.objects.create_user(
        email="p0.parent1@example.test",
        phone="+919900001001",
        password="SyntheticPass!123",
        full_name="P0 Parent One",
        is_verified=True,
    )
    parent_2 = User.objects.create_user(
        email="p0.parent2@example.test",
        phone="+919900001002",
        password="SyntheticPass!123",
        full_name="P0 Parent Two",
        is_verified=True,
    )
    parent_a2 = User.objects.create_user(
        email="p0.parent.west@example.test",
        phone="+919900001003",
        password="SyntheticPass!123",
        full_name="P0 West Parent",
        is_verified=True,
    )
    parent_b = User.objects.create_user(
        email="p0.parent.b@example.test",
        phone="+919900002001",
        password="SyntheticPass!123",
        full_name="P0 School B Parent",
        is_verified=True,
    )
    comm_teacher = User.objects.create_user(
        email="p0.comm.teacher@example.test",
        phone="+919900001009",
        password="SyntheticPass!123",
        full_name="P0 Comm Teacher",
        is_verified=True,
    )

    Membership.objects.create(
        user=parent_1,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=parent_2,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=parent_a2,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a2,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=parent_b,
        tenant=school_b.tenant,
        school=school_b,
        default_branch=branch_b1,
        user_type=UserType.PARENT,
    )
    m_comm_teacher = Membership.objects.create(
        user=comm_teacher,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )
    StaffResponsibilityAssignment.objects.create(
        school=school_a,
        branch=branch_a1,
        membership=m_comm_teacher,
        work_division=WorkDivision.COMMUNICATION,
        actions=["view", "create", "edit"],
        branch_ids=[str(branch_a1.id)],
    )

    student_a1 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="ADM-P0-001",
        full_name="P0 Student A1",
        class_section_label="7-A",
        primary_guardian_name="P0 Parent One",
        guardian_phone="+919900001001",
    )
    student_a2 = Student.objects.create(
        school=school_a,
        branch=branch_a2,
        admission_number="ADM-P0-002",
        full_name="P0 Student A2",
        class_section_label="8-B",
        primary_guardian_name="P0 West Parent",
        guardian_phone="+919900001003",
    )

    g1 = Guardian.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent_1,
        full_name=parent_1.full_name,
        phone=parent_1.phone,
        email=parent_1.email,
    )
    g2 = Guardian.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent_2,
        full_name=parent_2.full_name,
        phone=parent_2.phone,
        email=parent_2.email,
    )
    g_west = Guardian.objects.create(
        school=school_a,
        branch=branch_a2,
        user=parent_a2,
        full_name=parent_a2.full_name,
        phone=parent_a2.phone,
        email=parent_a2.email,
    )

    StudentGuardianLink.objects.create(
        school=school_a,
        branch=branch_a1,
        student=student_a1,
        guardian=g1,
        relationship="mother",
        is_primary_contact=True,
    )
    StudentGuardianLink.objects.create(
        school=school_a,
        branch=branch_a1,
        student=student_a1,
        guardian=g2,
        relationship="father",
        is_primary_contact=False,
    )
    StudentGuardianLink.objects.create(
        school=school_a,
        branch=branch_a2,
        student=student_a2,
        guardian=g_west,
        relationship="father",
        is_primary_contact=True,
    )

    return {
        **saas_ecosystem,
        "branch_a2": branch_a2,
        "parent_1": parent_1,
        "parent_2": parent_2,
        "parent_a2": parent_a2,
        "parent_b": parent_b,
        "comm_teacher": comm_teacher,
        "student_a1": student_a1,
        "student_a2": student_a2,
    }


def test_push_consent_default_off_opt_in_and_simulated_dispatch(api_client, notif_p0_fixture):
    school_a = notif_p0_fixture["school_a"]
    branch_a1 = notif_p0_fixture["branch_a1"]
    headers = _tenant_headers(school_a, branch_a1)
    parent_1 = notif_p0_fixture["parent_1"]
    admin_a = notif_p0_fixture["school_admin_a"]

    # Default policy has push_enabled=False
    api_client.force_authenticate(user=parent_1)
    consent_res = api_client.get("/api/v1/notifications/consent/", **headers)
    assert consent_res.status_code == 200
    assert consent_res.data["data"]["push_enabled"] is False

    # Push delivery blocked before opt-in
    api_client.force_authenticate(user=admin_a)
    blocked = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent_1.id),
            "channel": "push",
            "category": "attendance_alert",
            "subject": "Morning Attendance",
            "message_body": "Synthetic push attendance alert.",
        },
        format="json",
        **headers,
    )
    assert blocked.status_code == 201
    assert blocked.data["data"]["status"] == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT
    assert blocked.data["data"]["attempt_count"] == 0

    # Parent explicitly opts into Push
    api_client.force_authenticate(user=parent_1)
    opt_in = api_client.patch(
        "/api/v1/notifications/consent/",
        {"push_enabled": True},
        format="json",
        **headers,
    )
    assert opt_in.status_code == 200
    assert opt_in.data["data"]["push_enabled"] is True
    assert AuditEvent.objects.filter(
        school_id=school_a.id,
        actor_user_id=parent_1.id,
        action="NOTIFICATION_CONSENT_UPDATED",
    ).exists()

    # Push delivery succeeds in local simulation
    api_client.force_authenticate(user=admin_a)
    sent = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent_1.id),
            "channel": "push",
            "category": "attendance_alert",
            "subject": "Morning Attendance",
            "message_body": "Synthetic push attendance alert.",
        },
        format="json",
        **headers,
    )
    assert sent.status_code == 201
    assert sent.data["data"]["status"] == NotificationDeliveryAttempt.Status.DELIVERED
    assert sent.data["data"]["is_simulated"] is True
    assert sent.data["data"]["simulated_provider_ref"].startswith("SIM-PUSH-")

    # Filter ledger by channel=push
    filtered = api_client.get("/api/v1/notifications/deliveries/?channel=push", **headers)
    assert filtered.status_code == 200
    assert len(filtered.data["results"]) == 2
    assert all(r["channel"] == "push" for r in filtered.data["results"])


def test_guardian_link_resolution_and_consent_quiet_hours_for_student_alerts(notif_p0_fixture):
    school_a = notif_p0_fixture["school_a"]
    branch_a1 = notif_p0_fixture["branch_a1"]
    branch_a2 = notif_p0_fixture["branch_a2"]
    school_b = notif_p0_fixture["school_b"]
    parent_1 = notif_p0_fixture["parent_1"]
    parent_2 = notif_p0_fixture["parent_2"]
    student_a1 = notif_p0_fixture["student_a1"]
    student_a2 = notif_p0_fixture["student_a2"]

    # Branch-scoped guardian resolution
    resolved_a1 = resolve_student_guardian_recipients(school_a, branch_a1, student_a1.id)
    assert [u.id for u in resolved_a1] == [parent_1.id, parent_2.id]
    # Cross-branch & cross-school students return empty
    assert resolve_student_guardian_recipients(school_a, branch_a1, student_a2.id) == []
    assert resolve_student_guardian_recipients(school_b, None, student_a1.id) == []
    assert resolve_student_guardian_recipients(school_a, branch_a2, student_a2.id) == [
        notif_p0_fixture["parent_a2"]
    ]

    # Parent 1 opts into SMS; Parent 2 keeps SMS off (or is in quiet hours)
    NotificationConsentPreference.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent_1,
        sms_enabled=True,
        reminders_enabled=True,
        quiet_hours_start="22:00",
        quiet_hours_end="06:00",
    )
    NotificationConsentPreference.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent_2,
        sms_enabled=False,
        reminders_enabled=True,
    )

    # At 10:00 AM: Parent 1 gets DELIVERED, Parent 2 gets BLOCKED_NO_CONSENT
    day_attempts = dispatch_student_alert_to_guardians(
        school=school_a,
        branch=branch_a1,
        student_id=student_a1.id,
        channel=NotificationDeliveryAttempt.Channel.SMS,
        category=NotificationDeliveryAttempt.Category.FEE_REMINDER,
        subject="Fee Due",
        message_body="Synthetic guardian alert.",
        now_time=time(10, 0),
    )
    by_user = {a.recipient_user_id: a for a in day_attempts}
    assert by_user[parent_1.id].status == NotificationDeliveryAttempt.Status.DELIVERED
    assert by_user[parent_2.id].status == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT

    # At 23:00 PM (quiet hours): Parent 1 is also blocked
    night_attempts = dispatch_student_alert_to_guardians(
        school=school_a,
        branch=branch_a1,
        student_id=student_a1.id,
        channel=NotificationDeliveryAttempt.Channel.SMS,
        category=NotificationDeliveryAttempt.Category.FEE_REMINDER,
        subject="Night Alert",
        message_body="Should be blocked by quiet hours.",
        now_time=time(23, 0),
    )
    night_by_user = {a.recipient_user_id: a for a in night_attempts}
    assert night_by_user[parent_1.id].status == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT
    assert "quiet hours" in night_by_user[parent_1.id].last_error.lower()


def test_circular_dispatch_task_respects_branch_scope_and_consent(notif_p0_fixture):
    school_a = notif_p0_fixture["school_a"]
    branch_a1 = notif_p0_fixture["branch_a1"]
    parent_1 = notif_p0_fixture["parent_1"]
    parent_2 = notif_p0_fixture["parent_2"]
    parent_a2 = notif_p0_fixture["parent_a2"]

    # Parent 2 explicitly opts OUT of In-App and Email in branch_a1
    NotificationConsentPreference.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent_2,
        in_app_enabled=False,
        email_enabled=False,
        reminders_enabled=True,
    )

    circ = CircularBroadcast.objects.create(
        school=school_a,
        branch=branch_a1,
        circular_number="CIR-P0-01",
        title="Branch A1 Exam Notice",
        audience="Parents",
        channel="App · Email",
        message_body="Branch A1 exams start Monday.",
        status="Published",
    )

    mail.outbox.clear()
    res = dispatch_circular_notifications_task.delay(str(circ.id)).get()
    assert res["success"] is True

    # Parent 2 (opted out) and Parent A2 (different branch) MUST NOT receive InAppNotification or Email
    assert not InAppNotification.objects.filter(
        school=school_a, recipient_user_id=parent_2.id, title__icontains="CIR-P0-01"
    ).exists()
    assert not InAppNotification.objects.filter(
        school=school_a, recipient_user_id=parent_a2.id, title__icontains="CIR-P0-01"
    ).exists()
    assert InAppNotification.objects.filter(
        school=school_a, recipient_user_id=parent_1.id, title__icontains="CIR-P0-01"
    ).exists()

    sent_emails = {addr for msg in mail.outbox for addr in msg.to}
    assert parent_1.email in sent_emails
    assert parent_2.email not in sent_emails
    assert parent_a2.email not in sent_emails

    # Blocked attempts recorded cleanly for Parent 2
    assert NotificationDeliveryAttempt.objects.filter(
        school=school_a,
        branch=branch_a1,
        recipient_user=parent_2,
        channel=NotificationDeliveryAttempt.Channel.IN_APP,
        status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
    ).exists()
    assert NotificationDeliveryAttempt.objects.filter(
        school=school_a,
        branch=branch_a1,
        recipient_user=parent_2,
        channel=NotificationDeliveryAttempt.Channel.EMAIL,
        status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
    ).exists()


@patch("integrations.whatsapp.services.requests.post")
@patch("requests.post")
def test_provider_credential_and_sandbox_gating_no_accidental_live_calls(
    mock_sms_post, mock_wa_post, monkeypatch
):
    # Even if env secrets are populated, TESTING=True / DEBUG=True must block live HTTP calls!
    monkeypatch.setenv("MSG91_AUTH_KEY", "synthetic-msg91-key")
    monkeypatch.setenv("TRAI_DLT_PE_ID", "110199990000")
    monkeypatch.setenv("WHATSAPP_CLOUD_TOKEN", "synthetic-wa-token")
    monkeypatch.setenv("WHATSAPP_PHONE_NUMBER_ID", "10000000001")

    sms_guarded = send_dlt_sms(
        phone_e164="+919900001001",
        dlt_template_id="12070001",
        variables={"otp": "123456"},
    )
    assert sms_guarded["mode"] == "sandbox"
    assert sms_guarded["provider_configured"] is True
    assert "SMS_LIVE_TRANSPORT_ENABLED" in sms_guarded["environment_blocker"]
    mock_sms_post.assert_not_called()

    wa_guarded = send_whatsapp_template(
        phone_e164="+919900001001",
        template_name="fee_reminder",
        body_params=["Aarav", "INR 1000"],
    )
    assert wa_guarded["mode"] == "sandbox"
    assert wa_guarded["provider_configured"] is True
    mock_wa_post.assert_not_called()

    # In non-testing & non-debug without credentials -> honest mode="unconfigured"
    monkeypatch.delenv("MSG91_AUTH_KEY", raising=False)
    monkeypatch.delenv("TRAI_DLT_PE_ID", raising=False)
    monkeypatch.delenv("WHATSAPP_CLOUD_TOKEN", raising=False)
    monkeypatch.delenv("WHATSAPP_PHONE_NUMBER_ID", raising=False)
    with override_settings(TESTING=False, DEBUG=False):
        sms_unconf = send_dlt_sms(
            phone_e164="+919900001001",
            dlt_template_id="12070001",
            variables={"otp": "123456"},
        )
        assert sms_unconf["mode"] == "unconfigured"
        assert sms_unconf["provider_configured"] is False
        assert "MSG91_AUTH_KEY" in sms_unconf["environment_blocker"]

        wa_unconf = send_whatsapp_template(
            phone_e164="+919900001001",
            template_name="fee_reminder",
            body_params=["Aarav"],
        )
        assert wa_unconf["mode"] == "unconfigured"
        assert wa_unconf["provider_configured"] is False
        assert "WHATSAPP" in wa_unconf["environment_blocker"]

        # Unconfigured SMTP backend without EMAIL_HOST
        with override_settings(
            EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend",
            EMAIL_HOST="",
        ):
            email_unconf = send_transactional_email(
                to_emails=["parent@example.test"],
                subject="Test",
                text_body="Hello",
            )
            assert email_unconf["success"] is False
            assert email_unconf["mode"] == "unconfigured"
            assert email_unconf["configured"] is False
            assert "EMAIL_HOST" in email_unconf["environment_blocker"]


def test_channel_status_endpoint_rbac_and_non_secret_output(api_client, notif_p0_fixture, monkeypatch):
    school_a = notif_p0_fixture["school_a"]
    branch_a1 = notif_p0_fixture["branch_a1"]
    headers = _tenant_headers(school_a, branch_a1)

    secret_token = "SUPER-SECRET-TOKEN-DO-NOT-LEAK"
    monkeypatch.setenv("MSG91_AUTH_KEY", secret_token)
    monkeypatch.setenv("WHATSAPP_ACCESS_TOKEN", secret_token)
    monkeypatch.setenv("WHATSAPP_TEST_RECIPIENT_E164", "+919999988888")

    # Parent and unscoped teacher are denied 403
    for denied in (notif_p0_fixture["parent_1"], notif_p0_fixture["staff_a"]):
        api_client.force_authenticate(user=denied)
        assert api_client.get("/api/v1/notifications/channel-status/", **headers).status_code == 403

    # School Admin and COMMUNICATION-scoped Teacher are allowed 200
    for allowed in (notif_p0_fixture["school_admin_a"], notif_p0_fixture["comm_teacher"]):
        api_client.force_authenticate(user=allowed)
        res = api_client.get("/api/v1/notifications/channel-status/", **headers)
        assert res.status_code == 200
        channels = res.data["channels"]
        assert set(channels.keys()) == {"in_app", "email", "sms", "push", "whatsapp"}
        assert channels["in_app"]["ready"] is True
        assert channels["push"]["ready"] is False
        assert "environment_blocker" in channels["sms"]
        raw = json.dumps(res.data)
        assert secret_token not in raw
        assert "+919999988888" not in raw


def test_single_notification_read_and_mark_all_read_persistence(api_client, notif_p0_fixture):
    school_a = notif_p0_fixture["school_a"]
    branch_a1 = notif_p0_fixture["branch_a1"]
    school_b = notif_p0_fixture["school_b"]
    parent_1 = notif_p0_fixture["parent_1"]
    parent_2 = notif_p0_fixture["parent_2"]
    parent_b = notif_p0_fixture["parent_b"]
    headers_a = _tenant_headers(school_a, branch_a1)

    n1 = InAppNotification.objects.create(
        school=school_a,
        branch=branch_a1,
        recipient_user_id=parent_1.id,
        title="Fee Notice 1",
        description="First notice",
    )
    n2 = InAppNotification.objects.create(
        school=school_a,
        branch=branch_a1,
        recipient_user_id=parent_1.id,
        title="Fee Notice 2",
        description="Second notice",
    )
    n_other = InAppNotification.objects.create(
        school=school_a,
        branch=branch_a1,
        recipient_user_id=parent_2.id,
        title="Parent 2 Private Notice",
    )
    n_school_b = InAppNotification.objects.create(
        school=school_b,
        recipient_user_id=parent_b.id,
        title="School B Notice",
    )

    api_client.force_authenticate(user=parent_1)

    # Cannot mark another user's or another school's notification read
    assert api_client.post(f"/api/v1/notifications/{n_other.id}/read/", {}, **headers_a).status_code == 404
    assert api_client.post(f"/api/v1/notifications/{n_school_b.id}/read/", {}, **headers_a).status_code == 404

    # Single-item read persists
    read_one = api_client.post(f"/api/v1/notifications/{n1.id}/read/", {}, **headers_a)
    assert read_one.status_code == 200
    assert read_one.data["data"]["is_read"] is True
    n1.refresh_from_db()
    assert n1.is_read is True and n1.read_at is not None

    list_res = api_client.get("/api/v1/notifications/", **headers_a)
    assert list_res.status_code == 200
    assert list_res.data["unread_count"] == 1

    # Mark all read persists for remaining unread notification
    mark_all = api_client.post("/api/v1/notifications/mark-all-read/", {}, **headers_a)
    assert mark_all.status_code == 200
    assert mark_all.data["marked_count"] == 1
    n2.refresh_from_db()
    assert n2.is_read is True
    assert api_client.get("/api/v1/notifications/", **headers_a).data["unread_count"] == 0
