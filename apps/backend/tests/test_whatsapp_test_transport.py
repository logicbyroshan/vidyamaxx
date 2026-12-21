"""
Synthetic acceptance tests for WhatsApp Test Transport & Meta Webhook:
- Default-disabled local simulation (zero network calls)
- Strict single E.164 allowlist validation (rejects comma-separated, wildcards, empty)
- Non-allowlisted phone blocked without network call + audit event
- Matching allowlisted E.164 dispatch returning `wamid` (with mocked `requests.post`)
- Non-secret `whatsapp_test_transport` status summary in deliveries endpoint
- Meta Webhook GET challenge verification (valid + invalid token)
- Meta Webhook POST `X-Hub-Signature-256` HMAC verification & status updates (`delivered`, `failed`)
- Quiet-hours enforcement in `evaluate_recipient_consent` & delivery dispatch
- RBAC & two-school / two-branch isolation

All data is 100% synthetic. Zero real outbound messages or network calls occur.
"""

import hashlib
import hmac
import json
from datetime import time
from unittest.mock import MagicMock, patch

import pytest
from django.test import override_settings
from rest_framework.exceptions import ValidationError as DRFValidationError

from core.accounts.models import User
from core.campuses.models import Branch
from core.users.models import Membership, UserType
from integrations.whatsapp.services import (
    dispatch_whatsapp_test_message,
    get_verified_test_recipient_e164,
    normalize_e164,
    whatsapp_test_transport_enabled,
)
from platform_services.audit.models import AuditEvent
from platform_services.notifications.models import (
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)
from platform_services.notifications.services import evaluate_recipient_consent

pytestmark = pytest.mark.django_db

SYNTHETIC_ALLOWLIST_E164 = "+919999900001"
SYNTHETIC_OTHER_E164 = "+919999900002"
SYNTHETIC_TOKEN = "synthetic-wa-token-placeholder"
SYNTHETIC_PHONE_ID = "100000000000001"
SYNTHETIC_VERIFY_TOKEN = "synthetic-verify-token-123"
SYNTHETIC_APP_SECRET = "synthetic-app-secret-456"


def _tenant_headers(school, branch=None):
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    return headers


def _sign_meta_payload(raw_bytes: bytes, secret: str) -> str:
    digest = hmac.new(secret.encode("utf-8"), raw_bytes, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


@pytest.fixture
def wa_fixture(saas_ecosystem):
    tenant = saas_ecosystem["tenant"]
    school_a = saas_ecosystem["school_a"]
    branch_a1 = saas_ecosystem["branch_a1"]
    school_b = saas_ecosystem["school_b"]
    branch_b1 = saas_ecosystem["branch_b1"]

    branch_a2 = Branch.objects.create(
        school=school_a,
        code="CMP-WA-02",
        name="Springfield West Campus",
        city="New Delhi",
        is_primary=False,
    )

    allowlisted_parent = User.objects.create_user(
        email="wa.allowlisted@example.test",
        phone=SYNTHETIC_ALLOWLIST_E164,
        password="SyntheticPass!123",
        full_name="Synthetic Allowlisted Parent",
        is_verified=True,
    )
    other_parent = User.objects.create_user(
        email="wa.other@example.test",
        phone=SYNTHETIC_OTHER_E164,
        password="SyntheticPass!123",
        full_name="Synthetic Other Parent",
        is_verified=True,
    )
    branch_a2_parent = User.objects.create_user(
        email="wa.west@example.test",
        phone="+919999900003",
        password="SyntheticPass!123",
        full_name="Synthetic West Parent",
        is_verified=True,
    )
    school_b_parent = User.objects.create_user(
        email="wa.schoolb@example.test",
        phone="+919999900004",
        password="SyntheticPass!123",
        full_name="Synthetic School B Parent",
        is_verified=True,
    )

    Membership.objects.create(
        user=allowlisted_parent,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=other_parent,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=branch_a2_parent,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a2,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=school_b_parent,
        tenant=school_b.tenant,
        school=school_b,
        default_branch=branch_b1,
        user_type=UserType.PARENT,
    )

    for user in (allowlisted_parent, other_parent):
        NotificationConsentPreference.objects.create(
            school=school_a,
            branch=branch_a1,
            user=user,
            whatsapp_enabled=True,
            reminders_enabled=True,
            created_by_id=user.id,
            updated_by_id=user.id,
        )

    return {
        **saas_ecosystem,
        "branch_a2": branch_a2,
        "allowlisted_parent": allowlisted_parent,
        "other_parent": other_parent,
        "branch_a2_parent": branch_a2_parent,
        "school_b_parent": school_b_parent,
    }


# ─── 1. Unit Tests: E.164 & Allowlist Controls ────────────────────────────────


def test_normalize_e164_valid_and_invalid():
    assert normalize_e164(" +91 99999-00001 ") == "+919999900001"
    assert normalize_e164("+14155550100") == "+14155550100"

    for bad in ("", "919999900001", "+0123456789", "+123", "not-a-phone", "+91*"):
        with pytest.raises(DRFValidationError):
            normalize_e164(bad)


def test_allowlist_rejects_empty_comma_separated_and_wildcards():
    with override_settings(WHATSAPP_TEST_RECIPIENT_E164=""):
        assert get_verified_test_recipient_e164() is None

    with override_settings(
        WHATSAPP_TEST_RECIPIENT_E164=f"{SYNTHETIC_ALLOWLIST_E164},{SYNTHETIC_OTHER_E164}"
    ):
        assert get_verified_test_recipient_e164() is None

    with override_settings(WHATSAPP_TEST_RECIPIENT_E164="+9199999*"):
        assert get_verified_test_recipient_e164() is None

    with override_settings(WHATSAPP_TEST_RECIPIENT_E164=SYNTHETIC_ALLOWLIST_E164):
        assert get_verified_test_recipient_e164() == SYNTHETIC_ALLOWLIST_E164


@patch("integrations.whatsapp.services.requests.post")
def test_default_disabled_local_simulation_makes_no_network_calls(mock_post, api_client, wa_fixture):
    assert whatsapp_test_transport_enabled() is False

    res = dispatch_whatsapp_test_message(
        phone_e164=SYNTHETIC_ALLOWLIST_E164,
        template_name="vidyafloww_test_notification",
        body_params=["Hello", "World"],
    )
    assert res["mode"] == "sandbox"
    assert res["status"] == "sandbox_logged"
    mock_post.assert_not_called()

    school_a = wa_fixture["school_a"]
    branch_a1 = wa_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    api_client.force_authenticate(user=wa_fixture["school_admin_a"])

    resp = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(wa_fixture["allowlisted_parent"].id),
            "channel": "whatsapp",
            "category": "reminder",
            "subject": "Local Sim Test",
            "message_body": "Should stay local simulated.",
        },
        format="json",
        **headers_a1,
    )
    assert resp.status_code == 201
    assert resp.data["data"]["status"] == NotificationDeliveryAttempt.Status.DELIVERED
    assert resp.data["data"]["is_simulated"] is True
    assert resp.data["data"]["simulated_provider_ref"].startswith("SIM-WHATSAPP-")
    mock_post.assert_not_called()


# ─── 2. Test Transport Allowlist Enforcement & Mocked Dispatch ────────────────


@patch("integrations.whatsapp.services.requests.post")
@override_settings(
    WHATSAPP_TEST_TRANSPORT_ENABLED=True,
    WHATSAPP_TEST_RECIPIENT_E164=SYNTHETIC_ALLOWLIST_E164,
    WHATSAPP_ACCESS_TOKEN=SYNTHETIC_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID=SYNTHETIC_PHONE_ID,
    TESTING=False,
)
def test_non_allowlisted_phone_blocked_without_network_call(mock_post, api_client, wa_fixture):
    direct = dispatch_whatsapp_test_message(
        phone_e164=SYNTHETIC_OTHER_E164,
        template_name="vidyafloww_test_notification",
    )
    assert direct["mode"] == "blocked_allowlist"
    assert direct["status"] == "blocked"
    assert direct["reason"] == "Recipient is not the configured verified test recipient."
    mock_post.assert_not_called()

    school_a = wa_fixture["school_a"]
    branch_a1 = wa_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    api_client.force_authenticate(user=wa_fixture["school_admin_a"])

    resp = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(wa_fixture["other_parent"].id),
            "channel": "whatsapp",
            "category": "reminder",
            "subject": "Blocked Non-Allowlisted",
            "message_body": "Must not send.",
        },
        format="json",
        **headers_a1,
    )
    assert resp.status_code == 201
    data = resp.data["data"]
    assert data["status"] == NotificationDeliveryAttempt.Status.FAILED
    assert data["is_simulated"] is False
    assert data["last_error"] == "Blocked: recipient is not the configured verified test recipient."
    mock_post.assert_not_called()

    assert AuditEvent.objects.filter(
        school_id=school_a.id,
        action="WHATSAPP_TEST_ALLOWLIST_BLOCKED",
        status=AuditEvent.Status.BLOCKED,
        target_id=data["id"],
    ).exists()


@patch("integrations.whatsapp.services.requests.post")
@override_settings(
    WHATSAPP_TEST_TRANSPORT_ENABLED=True,
    WHATSAPP_TEST_RECIPIENT_E164=SYNTHETIC_ALLOWLIST_E164,
    WHATSAPP_ACCESS_TOKEN=SYNTHETIC_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID=SYNTHETIC_PHONE_ID,
    TESTING=False,
)
def test_matching_allowlisted_dispatch_returns_wamid_and_masks_summary(mock_post, api_client, wa_fixture):
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.content = b'{"messages":[{"id":"wamid.SYNTHETIC123"}]}'
    mock_resp.json.return_value = {"messages": [{"id": "wamid.SYNTHETIC123"}]}
    mock_post.return_value = mock_resp

    school_a = wa_fixture["school_a"]
    branch_a1 = wa_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)
    api_client.force_authenticate(user=wa_fixture["school_admin_a"])

    resp = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(wa_fixture["allowlisted_parent"].id),
            "channel": "whatsapp",
            "category": "reminder",
            "subject": "Fee Notice",
            "message_body": "Synthetic allowlisted test.",
        },
        format="json",
        **headers_a1,
    )
    assert resp.status_code == 201
    data = resp.data["data"]
    assert data["status"] == NotificationDeliveryAttempt.Status.DELIVERED
    assert data["is_simulated"] is False
    assert data["simulated_provider_ref"] == "wamid.SYNTHETIC123"
    mock_post.assert_called_once()
    called_url = mock_post.call_args[0][0]
    assert f"/v21.0/{SYNTHETIC_PHONE_ID}/messages" in called_url

    # Verify GET deliveries exposes non-secret summary only
    list_resp = api_client.get("/api/v1/notifications/deliveries/", **headers_a1)
    assert list_resp.status_code == 200
    wa_summary = list_resp.data["whatsapp_test_transport"]
    assert wa_summary == {
        "enabled": True,
        "allowlist_configured": True,
        "allowlist_suffix": "0001",
    }
    raw_json = json.dumps(wa_summary)
    assert SYNTHETIC_ALLOWLIST_E164 not in raw_json
    assert SYNTHETIC_TOKEN not in raw_json


# ─── 3. Meta Webhook GET Challenge & POST Signature Status Callbacks ──────────


@override_settings(
    ROOT_URLCONF="integrations.whatsapp.urls",
    WHATSAPP_VERIFY_TOKEN=SYNTHETIC_VERIFY_TOKEN,
    WHATSAPP_APP_SECRET=SYNTHETIC_APP_SECRET,
)
def test_meta_webhook_challenge_and_signed_status_callbacks(api_client, wa_fixture):
    # GET challenge: valid token
    ok_res = api_client.get(
        "/webhook/",
        {
            "hub.mode": "subscribe",
            "hub.verify_token": SYNTHETIC_VERIFY_TOKEN,
            "hub.challenge": "987654321",
        },
    )
    assert ok_res.status_code == 200
    assert ok_res.content.decode("utf-8") == "987654321"

    # GET challenge: invalid token
    bad_res = api_client.get(
        "/webhook/",
        {
            "hub.mode": "subscribe",
            "hub.verify_token": "wrong-token",
            "hub.challenge": "987654321",
        },
    )
    assert bad_res.status_code == 403

    # Create a queued/failed attempt with wamid
    attempt = NotificationDeliveryAttempt.objects.create(
        school=wa_fixture["school_a"],
        branch=wa_fixture["branch_a1"],
        recipient_user=wa_fixture["allowlisted_parent"],
        channel=NotificationDeliveryAttempt.Channel.WHATSAPP,
        category=NotificationDeliveryAttempt.Category.REMINDER,
        subject="Webhook Test",
        message_body="Synthetic body",
        status=NotificationDeliveryAttempt.Status.QUEUED,
        attempt_count=1,
        is_simulated=False,
        simulated_provider_ref="wamid.WEBHOOK001",
    )

    delivered_payload = {
        "entry": [
            {
                "changes": [
                    {
                        "value": {
                            "statuses": [
                                {"id": "wamid.WEBHOOK001", "status": "delivered"}
                            ]
                        }
                    }
                ]
            }
        ]
    }
    raw_delivered = json.dumps(delivered_payload).encode("utf-8")

    # POST without signature -> 403
    no_sig = api_client.post(
        "/webhook/",
        data=raw_delivered,
        content_type="application/json",
    )
    assert no_sig.status_code == 403

    # POST with valid signature -> delivered
    sig_ok = _sign_meta_payload(raw_delivered, SYNTHETIC_APP_SECRET)
    res_delivered = api_client.post(
        "/webhook/",
        data=raw_delivered,
        content_type="application/json",
        HTTP_X_HUB_SIGNATURE_256=sig_ok,
    )
    assert res_delivered.status_code == 200
    assert res_delivered.data["updated"] == 1
    attempt.refresh_from_db()
    assert attempt.status == NotificationDeliveryAttempt.Status.DELIVERED
    assert attempt.delivered_at is not None

    # POST with valid signature -> failed
    failed_payload = {
        "entry": [
            {
                "changes": [
                    {
                        "value": {
                            "statuses": [
                                {
                                    "id": "wamid.WEBHOOK001",
                                    "status": "failed",
                                    "errors": [
                                        {
                                            "code": 131026,
                                            "title": "Message undeliverable",
                                        }
                                    ],
                                }
                            ]
                        }
                    }
                ]
            }
        ]
    }
    raw_failed = json.dumps(failed_payload).encode("utf-8")
    sig_fail = _sign_meta_payload(raw_failed, SYNTHETIC_APP_SECRET)
    res_failed = api_client.post(
        "/webhook/",
        data=raw_failed,
        content_type="application/json",
        HTTP_X_HUB_SIGNATURE_256=sig_fail,
    )
    assert res_failed.status_code == 200
    attempt.refresh_from_db()
    assert attempt.status == NotificationDeliveryAttempt.Status.FAILED
    assert "131026" in attempt.last_error


# ─── 4. Quiet Hours & RBAC / Branch Isolation ────────────────────────────────


def test_quiet_hours_blocks_delivery_in_window(wa_fixture):
    school_a = wa_fixture["school_a"]
    branch_a1 = wa_fixture["branch_a1"]
    parent = wa_fixture["allowlisted_parent"]

    pref = NotificationConsentPreference.objects.get(
        school=school_a, branch=branch_a1, user=parent
    )
    pref.quiet_hours_start = "22:00"
    pref.quiet_hours_end = "07:00"
    pref.save()

    # Overnight quiet hours: 23:30 and 06:15 are blocked; 10:00 is allowed
    ok_night, msg_night = evaluate_recipient_consent(
        school_a,
        branch_a1,
        parent,
        channel="whatsapp",
        category="reminder",
        now_time=time(23, 30),
    )
    assert ok_night is False
    assert "quiet hours" in msg_night.lower()

    ok_early, _ = evaluate_recipient_consent(
        school_a,
        branch_a1,
        parent,
        channel="whatsapp",
        category="reminder",
        now_time=time(6, 15),
    )
    assert ok_early is False

    ok_day, _ = evaluate_recipient_consent(
        school_a,
        branch_a1,
        parent,
        channel="whatsapp",
        category="reminder",
        now_time=time(10, 0),
    )
    assert ok_day is True


def test_whatsapp_delivery_rbac_and_branch_isolation(api_client, wa_fixture):
    school_a = wa_fixture["school_a"]
    branch_a1 = wa_fixture["branch_a1"]
    headers_a1 = _tenant_headers(school_a, branch_a1)

    # Parent denied 403
    api_client.force_authenticate(user=wa_fixture["allowlisted_parent"])
    assert api_client.get("/api/v1/notifications/deliveries/", **headers_a1).status_code == 403

    # Admin A in Branch A1 cannot dispatch to Branch A2 or School B parent
    api_client.force_authenticate(user=wa_fixture["school_admin_a"])
    for cross_user in (wa_fixture["branch_a2_parent"], wa_fixture["school_b_parent"]):
        res = api_client.post(
            "/api/v1/notifications/deliveries/",
            {
                "recipient_user_id": str(cross_user.id),
                "channel": "whatsapp",
                "category": "reminder",
                "subject": "Cross-tenant test",
                "message_body": "Must be rejected.",
            },
            format="json",
            **headers_a1,
        )
        assert res.status_code == 400
