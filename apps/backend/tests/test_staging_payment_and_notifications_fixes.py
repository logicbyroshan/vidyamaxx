"""
Acceptance & Regression Tests for Staging Verification Fixes:
1. Razorpay verify-checkout <-> payment.captured webhook race & idempotency (full + partial)
2. Razorpay Test Mode Refunds (POST /refunds/ -> process_razorpay_test_refund)
3. Order creation sandbox/test-mode guards & reconciliation/refund status flags
4. Invoice recalculation with late_fine_inr, OVERDUE preservation & student multi-invoice dues
5. Cross-branch idempotency key collision handling (409 ConflictError instead of 500 IntegrityError)
6. Webhook view authentication_classes=[] & throttle_classes=[]
7. SMS staging safeguard (DEBUG=False, TESTING=False, SMS_LIVE_TRANSPORT_ENABLED=0) & MSG91 payload
8. Unified notification dispatch adapter consistency + configurable WHATSAPP_TEST_TEMPLATE_NAME
9. WhatsApp digits-only "to", webhook "failed" clearing delivered_at, and 160-char simulated_provider_ref

All keys, tokens, phones, and signing secrets are 100% synthetic local placeholders.
Zero real outbound HTTP calls occur.
"""

import hashlib
import hmac
import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest
import requests
from django.test import override_settings
from django.utils import timezone

from core.accounts.models import User
from core.campuses.models import Branch
from core.users.models import Membership, UserType
from integrations.payment.models import PaymentGatewayOrder, PaymentRefundRecord
from integrations.payment.views import PaymentGatewayWebhookView
from integrations.sms.services import get_sms_channel_status, send_dlt_sms
from integrations.whatsapp.services import (
    dispatch_whatsapp_test_message,
    get_verified_test_recipient_e164,
    process_whatsapp_webhook_statuses,
)
from modules.finance.models import FeeReceipt, StudentFeeInvoice
from modules.students.models import Guardian, Student, StudentGuardianLink
from platform_services.notifications.models import (
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)
from platform_services.notifications.services import dispatch_student_alert_to_guardians

pytestmark = pytest.mark.django_db

ORDERS_URL = "/api/v1/integrations/payment/orders/"
RECONCILIATION_URL = "/api/v1/integrations/payment/reconciliation/"
REFUNDS_URL = "/api/v1/integrations/payment/refunds/"
WEBHOOK_URL = "/api/v1/integrations/payment/webhook/"

SYNTHETIC_RZP_KEY_ID = "rzp_test_syn_staging_001"
SYNTHETIC_RZP_KEY_SECRET = "syn_rzp_test_secret_001"
SYNTHETIC_RZP_WH_SECRET = "syn_rzp_wh_secret_001"
SYNTHETIC_ALLOWLIST_E164 = "+919999900011"


def _auth_headers(school, branch=None):
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    return headers


def _sign_checkout(order_id: str, payment_id: str, secret: str) -> str:
    payload = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def _sign_webhook(raw_body: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


def _create_invoice(
    *,
    school,
    branch,
    invoice_number: str,
    student=None,
    net_amount: Decimal = Decimal("8000.00"),
    late_fine: Decimal = Decimal("0.00"),
    paid_amount: Decimal = Decimal("0.00"),
    due_date=None,
):
    total = net_amount + late_fine
    due = max(Decimal("0.00"), total - paid_amount)
    inv_status = (
        StudentFeeInvoice.Status.CLEARED
        if due <= Decimal("0.00")
        else (
            StudentFeeInvoice.Status.OVERDUE
            if (due_date and due_date < timezone.localdate()) or late_fine > Decimal("0.00")
            else StudentFeeInvoice.Status.PENDING
        )
    )
    return StudentFeeInvoice.objects.create(
        school=school,
        branch=branch,
        student=student,
        invoice_number=invoice_number,
        admission_number=student.admission_number if student else f"ADM-{invoice_number}",
        student_name=student.full_name if student else "Synthetic Student",
        class_section_label="8-A",
        gross_fee_inr=net_amount,
        scholarship_relief_inr=Decimal("0.00"),
        net_assessed_fee_inr=net_amount,
        late_fine_inr=late_fine,
        paid_amount_inr=paid_amount,
        due_amount_inr=due,
        due_date=due_date,
        status=inv_status,
    )


# ─── 1. Verify-Checkout <-> Webhook Race & Idempotency ────────────────────────


@pytest.mark.parametrize("payment_amount", [Decimal("8000.00"), Decimal("4000.00")])
def test_verify_checkout_then_payment_captured_webhook_is_idempotent(
    api_client, saas_ecosystem, monkeypatch, payment_amount
):
    monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_RZP_KEY_ID)
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_RZP_KEY_SECRET)
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", SYNTHETIC_RZP_WH_SECRET)

    rzp_order_id = f"order_race_vc_first_{int(payment_amount)}"
    rzp_payment_id = f"pay_race_vc_first_{int(payment_amount)}"
    amount_paise = int(payment_amount * 100)

    mock_order_resp = MagicMock()
    mock_order_resp.raise_for_status.return_value = None
    mock_order_resp.json.return_value = {"id": rzp_order_id, "status": "created"}
    monkeypatch.setattr(requests, "post", MagicMock(return_value=mock_order_resp))

    mock_pay_resp = MagicMock()
    mock_pay_resp.raise_for_status.return_value = None
    mock_pay_resp.json.return_value = {
        "id": rzp_payment_id,
        "order_id": rzp_order_id,
        "status": "captured",
        "amount": amount_paise,
        "currency": "INR",
    }
    monkeypatch.setattr(requests, "get", MagicMock(return_value=mock_pay_resp))

    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    admin = saas_ecosystem["school_admin_a"]
    invoice = _create_invoice(
        school=school,
        branch=branch,
        invoice_number=f"SYN-RACE-VC-{int(payment_amount)}",
        net_amount=Decimal("8000.00"),
    )

    api_client.force_authenticate(user=admin)
    headers = _auth_headers(school, branch)

    create_res = api_client.post(
        ORDERS_URL,
        {
            "invoice_id": str(invoice.id),
            "amount_inr": f"{payment_amount:.2f}",
            "provider": "razorpay",
            "sandbox": False,
        },
        format="json",
        **headers,
    )
    assert create_res.status_code == 201
    order_uuid = create_res.data["order_id"]

    # Step 1: verify-checkout settles first
    vc_res = api_client.post(
        f"{ORDERS_URL}{order_uuid}/verify-checkout/",
        {
            "razorpay_order_id": rzp_order_id,
            "razorpay_payment_id": rzp_payment_id,
            "razorpay_signature": _sign_checkout(
                rzp_order_id, rzp_payment_id, SYNTHETIC_RZP_KEY_SECRET
            ),
        },
        format="json",
        **headers,
    )
    assert vc_res.status_code == 200
    assert vc_res.data["idempotent_replay"] is False
    first_receipt_id = vc_res.data["receipt"]["id"]

    # Step 2: payment.captured webhook arrives afterward (must NOT 400 or double-credit!)
    api_client.force_authenticate(user=None)
    wh_payload = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": rzp_payment_id,
                    "order_id": rzp_order_id,
                    "amount": amount_paise,
                    "currency": "INR",
                    "method": "upi",
                }
            }
        },
    }
    raw_wh = json.dumps(wh_payload).encode("utf-8")
    wh_res = api_client.post(
        WEBHOOK_URL,
        data=raw_wh,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(raw_wh, SYNTHETIC_RZP_WH_SECRET),
        HTTP_X_RAZORPAY_EVENT_ID=f"evt_race_{int(payment_amount)}",
    )
    assert wh_res.status_code == 200
    assert wh_res.data["idempotent_replay"] is True
    assert wh_res.data["receipt_id"] == first_receipt_id

    invoice.refresh_from_db()
    assert FeeReceipt.objects.filter(invoice=invoice).count() == 1
    assert invoice.paid_amount_inr == payment_amount
    assert invoice.due_amount_inr == Decimal("8000.00") - payment_amount


def test_payment_captured_webhook_first_then_verify_checkout_is_idempotent(
    api_client, saas_ecosystem, monkeypatch
):
    monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_RZP_KEY_ID)
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_RZP_KEY_SECRET)
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", SYNTHETIC_RZP_WH_SECRET)

    rzp_order_id = "order_race_wh_first"
    rzp_payment_id = "pay_race_wh_first"

    mock_order_resp = MagicMock()
    mock_order_resp.raise_for_status.return_value = None
    mock_order_resp.json.return_value = {"id": rzp_order_id, "status": "created"}
    monkeypatch.setattr(requests, "post", MagicMock(return_value=mock_order_resp))

    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    admin = saas_ecosystem["school_admin_a"]
    invoice = _create_invoice(
        school=school,
        branch=branch,
        invoice_number="SYN-RACE-WH-FIRST",
        net_amount=Decimal("8000.00"),
    )

    api_client.force_authenticate(user=admin)
    headers = _auth_headers(school, branch)
    create_res = api_client.post(
        ORDERS_URL,
        {
            "invoice_id": str(invoice.id),
            "amount_inr": "3000.00",
            "provider": "razorpay",
            "sandbox": False,
        },
        format="json",
        **headers,
    )
    order_uuid = create_res.data["order_id"]

    # Step 1: payment.captured webhook arrives first (partial 3000.00)
    api_client.force_authenticate(user=None)
    wh_payload = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": rzp_payment_id,
                    "order_id": rzp_order_id,
                    "amount": 300000,
                    "currency": "INR",
                    "method": "card",
                }
            }
        },
    }
    raw_wh = json.dumps(wh_payload).encode("utf-8")
    wh_res = api_client.post(
        WEBHOOK_URL,
        data=raw_wh,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(raw_wh, SYNTHETIC_RZP_WH_SECRET),
        HTTP_X_RAZORPAY_EVENT_ID="evt_wh_first_1",
    )
    assert wh_res.status_code == 201
    assert wh_res.data["idempotent_replay"] is False
    receipt_id = wh_res.data["receipt_id"]

    # Step 2: verify-checkout runs after webhook -> idempotent replay
    api_client.force_authenticate(user=admin)
    vc_res = api_client.post(
        f"{ORDERS_URL}{order_uuid}/verify-checkout/",
        {
            "razorpay_order_id": rzp_order_id,
            "razorpay_payment_id": rzp_payment_id,
            "razorpay_signature": _sign_checkout(
                rzp_order_id, rzp_payment_id, SYNTHETIC_RZP_KEY_SECRET
            ),
        },
        format="json",
        **headers,
    )
    assert vc_res.status_code == 200
    assert vc_res.data["idempotent_replay"] is True
    assert vc_res.data["receipt"]["id"] == receipt_id

    # Step 3: Duplicate webhook with a DIFFERENT event_id -> still idempotent replay
    api_client.force_authenticate(user=None)
    wh_dup = api_client.post(
        WEBHOOK_URL,
        data=raw_wh,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(raw_wh, SYNTHETIC_RZP_WH_SECRET),
        HTTP_X_RAZORPAY_EVENT_ID="evt_wh_first_2_dup",
    )
    assert wh_dup.status_code == 200
    assert wh_dup.data["idempotent_replay"] is True
    assert wh_dup.data["receipt_id"] == receipt_id

    invoice.refresh_from_db()
    assert FeeReceipt.objects.filter(invoice=invoice).count() == 1
    assert invoice.paid_amount_inr == Decimal("3000.00")
    assert invoice.due_amount_inr == Decimal("5000.00")


# ─── 2. Razorpay Test Mode Refunds & Guards ──────────────────────────────────


def test_razorpay_test_mode_refund_flow_and_blockers(
    api_client, saas_ecosystem, monkeypatch, settings
):
    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    admin = saas_ecosystem["school_admin_a"]
    invoice = _create_invoice(
        school=school,
        branch=branch,
        invoice_number="SYN-RZP-REF-01",
        net_amount=Decimal("6000.00"),
    )

    monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_RZP_KEY_ID)
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_RZP_KEY_SECRET)
    settings.RAZORPAY_TEST_MODE_ENABLED = True
    settings.PAYMENT_SANDBOX_ENABLED = False

    order_resp = MagicMock()
    order_resp.raise_for_status.return_value = None
    order_resp.json.return_value = {"id": "order_test_ref_01", "status": "created"}

    pay_resp = MagicMock()
    pay_resp.raise_for_status.return_value = None
    pay_resp.json.return_value = {
        "id": "pay_test_ref_01",
        "order_id": "order_test_ref_01",
        "status": "captured",
        "amount": 600000,
        "currency": "INR",
    }

    monkeypatch.setattr(requests, "post", MagicMock(return_value=order_resp))
    monkeypatch.setattr(requests, "get", MagicMock(return_value=pay_resp))

    api_client.force_authenticate(user=admin)
    headers = _auth_headers(school, branch)

    create_res = api_client.post(
        ORDERS_URL,
        {"invoice_id": str(invoice.id), "amount_inr": "6000.00", "provider": "razorpay"},
        format="json",
        **headers,
    )
    assert create_res.status_code == 201
    order_uuid = create_res.data["order_id"]

    api_client.post(
        f"{ORDERS_URL}{order_uuid}/verify-checkout/",
        {
            "razorpay_order_id": "order_test_ref_01",
            "razorpay_payment_id": "pay_test_ref_01",
            "razorpay_signature": _sign_checkout(
                "order_test_ref_01", "pay_test_ref_01", SYNTHETIC_RZP_KEY_SECRET
            ),
        },
        format="json",
        **headers,
    )

    # Disabled test mode rejects sandbox=False refund cleanly (NEVER fakes sandbox refund!)
    settings.RAZORPAY_TEST_MODE_ENABLED = False
    disabled_res = api_client.post(
        REFUNDS_URL,
        {
            "order_id": order_uuid,
            "amount_inr": "2000.00",
            "reason": "Should fail when test mode disabled",
            "sandbox": False,
        },
        format="json",
        **headers,
    )
    assert disabled_res.status_code == 403
    assert disabled_res.data["code"] == "RAZORPAY_TEST_MODE_DISABLED"

    # Sandbox=True rejected when PAYMENT_SANDBOX_ENABLED=False
    sbx_disabled = api_client.post(
        REFUNDS_URL,
        {
            "order_id": order_uuid,
            "amount_inr": "2000.00",
            "reason": "Sandbox disabled",
            "sandbox": True,
        },
        format="json",
        **headers,
    )
    assert sbx_disabled.status_code == 403
    assert sbx_disabled.data["code"] == "SANDBOX_DISABLED"

    # Enabled Razorpay test mode + valid creds -> calls Razorpay /refund API
    settings.RAZORPAY_TEST_MODE_ENABLED = True
    refund_resp = MagicMock()
    refund_resp.raise_for_status.return_value = None
    refund_resp.json.return_value = {"id": "rfnd_test_syn_001", "amount": 200000}
    mock_refund_post = MagicMock(return_value=refund_resp)
    monkeypatch.setattr(requests, "post", mock_refund_post)

    ref_res = api_client.post(
        REFUNDS_URL,
        {
            "order_id": order_uuid,
            "amount_inr": "2000.00",
            "reason": "Fee concession approved",
            "idempotency_key": "rzp-ref-idem-1",
        },
        format="json",
        **headers,
    )
    assert ref_res.status_code == 201
    assert ref_res.data["mode"] == "razorpay_test"
    assert ref_res.data["sandbox_mode"] is False
    assert ref_res.data["razorpay_test_mode"] is True
    assert ref_res.data["refund"]["refund_reference"] == "rfnd_test_syn_001"
    assert ref_res.data["refund"]["is_sandbox"] is False
    assert ref_res.data["order"]["status"] == "partially_refunded"
    mock_refund_post.assert_called_once()
    assert "/v1/payments/pay_test_ref_01/refund" in mock_refund_post.call_args[0][0]
    assert mock_refund_post.call_args[1]["json"]["amount"] == 200000

    # Idempotent replay does NOT call Razorpay API a second time
    replay_res = api_client.post(
        REFUNDS_URL,
        {
            "order_id": order_uuid,
            "amount_inr": "2000.00",
            "reason": "Fee concession approved",
            "idempotency_key": "rzp-ref-idem-1",
        },
        format="json",
        **headers,
    )
    assert replay_res.status_code == 200
    assert replay_res.data["idempotent_replay"] is True
    assert mock_refund_post.call_count == 1

    invoice.refresh_from_db()
    assert invoice.paid_amount_inr == Decimal("4000.00")
    assert invoice.due_amount_inr == Decimal("2000.00")


# ─── 3. Order Creation Guard & Status Flags ──────────────────────────────────


def test_orders_post_requires_sandbox_and_status_endpoints_report_flags(
    api_client, saas_ecosystem, settings
):
    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    admin = saas_ecosystem["school_admin_a"]
    invoice = _create_invoice(
        school=school, branch=branch, invoice_number="SYN-GUARD-01", net_amount=Decimal("2000.00")
    )

    api_client.force_authenticate(user=admin)
    headers = _auth_headers(school, branch)

    settings.PAYMENT_SANDBOX_ENABLED = False
    settings.RAZORPAY_TEST_MODE_ENABLED = False

    denied = api_client.post(
        ORDERS_URL,
        {"invoice_id": str(invoice.id), "amount_inr": "1000.00", "provider": "razorpay"},
        format="json",
        **headers,
    )
    assert denied.status_code == 403
    assert denied.data["code"] == "SANDBOX_DISABLED"

    settings.RAZORPAY_TEST_MODE_ENABLED = True
    explicit_sandbox_denied = api_client.post(
        ORDERS_URL,
        {
            "invoice_id": str(invoice.id),
            "amount_inr": "1000.00",
            "provider": "razorpay",
            "sandbox": True,
        },
        format="json",
        **headers,
    )
    assert explicit_sandbox_denied.status_code == 403
    assert explicit_sandbox_denied.data["code"] == "SANDBOX_DISABLED"

    recon_res = api_client.get(RECONCILIATION_URL, **headers)
    assert recon_res.status_code == 200
    assert recon_res.data["sandbox_mode"] is False
    assert recon_res.data["razorpay_test_mode"] is True

    refunds_res = api_client.get(REFUNDS_URL, **headers)
    assert refunds_res.status_code == 200
    assert refunds_res.data["sandbox_mode"] is False
    assert refunds_res.data["razorpay_test_mode"] is True


# ─── 4. Invoice Late Fine + Student Aggregation & Cross-Branch Idempotency ───


def test_refund_recalculates_late_fine_overdue_and_aggregates_student_dues(
    api_client, saas_ecosystem
):
    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    admin = saas_ecosystem["school_admin_a"]

    student = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="SYN-STU-AGG-01",
        full_name="Synthetic Aggregate Student",
        class_section_label="10-A",
        primary_guardian_name="Guardian",
        guardian_phone="+919900001111",
    )
    yesterday = timezone.localdate() - timedelta(days=1)
    inv1 = _create_invoice(
        school=school,
        branch=branch,
        student=student,
        invoice_number="SYN-AGG-1",
        net_amount=Decimal("5000.00"),
        late_fine=Decimal("500.00"),
        due_date=yesterday,
    )
    inv2 = _create_invoice(
        school=school,
        branch=branch,
        student=student,
        invoice_number="SYN-AGG-2",
        net_amount=Decimal("3000.00"),
    )

    api_client.force_authenticate(user=admin)
    headers = _auth_headers(school, branch)

    order_id = api_client.post(
        ORDERS_URL,
        {"invoice_id": str(inv1.id), "amount_inr": "5500.00", "provider": "razorpay"},
        format="json",
        **headers,
    ).data["order"]["id"]
    api_client.post(
        f"{ORDERS_URL}{order_id}/simulate/", {"outcome": "succeeded"}, format="json", **headers
    )

    # Partial refund of 1000.00 on inv1 (which has 5000 net + 500 late fine)
    ref_res = api_client.post(
        REFUNDS_URL,
        {"order_id": order_id, "amount_inr": "1000.00", "reason": "Partial adjustment"},
        format="json",
        **headers,
    )
    assert ref_res.status_code == 201

    inv1.refresh_from_db()
    student.refresh_from_db()
    assert inv1.paid_amount_inr == Decimal("4500.00")
    assert inv1.due_amount_inr == Decimal("1000.00")
    assert inv1.status == StudentFeeInvoice.Status.OVERDUE
    assert student.fee_dues_inr == Decimal("4000.00")
    assert student.fee_status == "Overdue"


def test_cross_branch_idempotency_collision_returns_409_conflict(api_client, saas_ecosystem):
    school = saas_ecosystem["school_a"]
    branch_a1 = saas_ecosystem["branch_a1"]
    branch_a2 = Branch.objects.create(
        school=school, code="CMP-IDEM-2", name="Branch 2", city="Delhi", is_primary=False
    )
    admin = saas_ecosystem["school_admin_a"]

    inv1 = _create_invoice(
        school=school, branch=branch_a1, invoice_number="SYN-CB-1", net_amount=Decimal("4000.00")
    )
    inv2 = _create_invoice(
        school=school, branch=branch_a2, invoice_number="SYN-CB-2", net_amount=Decimal("4000.00")
    )

    api_client.force_authenticate(user=admin)
    hdr1 = _auth_headers(school, branch_a1)
    hdr2 = _auth_headers(school, branch_a2)

    o1_res = api_client.post(
        ORDERS_URL,
        {
            "invoice_id": str(inv1.id),
            "amount_inr": "2000.00",
            "provider": "razorpay",
            "idempotency_key": "shared-branch-order-key",
        },
        format="json",
        **hdr1,
    )
    assert o1_res.status_code == 201
    o1_id = o1_res.data["order"]["id"]

    # Reusing same idempotency_key in Branch A2 returns 409 Conflict instead of 500 IntegrityError
    o2_res = api_client.post(
        ORDERS_URL,
        {
            "invoice_id": str(inv2.id),
            "amount_inr": "2000.00",
            "provider": "razorpay",
            "idempotency_key": "shared-branch-order-key",
        },
        format="json",
        **hdr2,
    )
    assert o2_res.status_code == 409
    assert o2_res.data["code"] == "IDEMPOTENCY_SCOPE_CONFLICT"

    # Refund idempotency collision across branches also returns 409 Conflict
    api_client.post(f"{ORDERS_URL}{o1_id}/simulate/", {"outcome": "succeeded"}, format="json", **hdr1)
    r1_res = api_client.post(
        REFUNDS_URL,
        {
            "order_id": o1_id,
            "amount_inr": "500.00",
            "reason": "Branch 1 refund",
            "idempotency_key": "shared-branch-refund-key",
        },
        format="json",
        **hdr1,
    )
    assert r1_res.status_code == 201

    o2_ok = api_client.post(
        ORDERS_URL,
        {"invoice_id": str(inv2.id), "amount_inr": "2000.00", "provider": "razorpay"},
        format="json",
        **hdr2,
    ).data["order"]["id"]
    api_client.post(f"{ORDERS_URL}{o2_ok}/simulate/", {"outcome": "succeeded"}, format="json", **hdr2)

    r2_res = api_client.post(
        REFUNDS_URL,
        {
            "order_id": o2_ok,
            "amount_inr": "500.00",
            "reason": "Branch 2 refund",
            "idempotency_key": "shared-branch-refund-key",
        },
        format="json",
        **hdr2,
    )
    assert r2_res.status_code == 409
    assert r2_res.data["code"] == "IDEMPOTENCY_SCOPE_CONFLICT"


# ─── 5. Webhook View Auth & Throttle Exemption ───────────────────────────────


def test_payment_webhook_view_disables_auth_and_throttles(api_client, saas_ecosystem, monkeypatch):
    assert PaymentGatewayWebhookView.authentication_classes == []
    assert PaymentGatewayWebhookView.throttle_classes == []

    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", SYNTHETIC_RZP_WH_SECRET)
    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    invoice = _create_invoice(
        school=school, branch=branch, invoice_number="SYN-WH-AUTH-01", net_amount=Decimal("2500.00")
    )
    payload = json.dumps(
        {
            "invoice_id": str(invoice.id),
            "payment_id": "pay_wh_noauth_01",
            "amount_inr": "2500.00",
            "payment_mode": "Razorpay Online",
            "event_id": "evt_wh_noauth_01",
        }
    ).encode("utf-8")

    res = api_client.post(
        WEBHOOK_URL,
        data=payload,
        content_type="application/json",
        HTTP_AUTHORIZATION="Bearer invalid-stale-jwt-should-be-ignored",
        HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(payload, SYNTHETIC_RZP_WH_SECRET),
    )
    assert res.status_code == 201


# ─── 6. SMS Staging Safeguard & MSG91 Payload ────────────────────────────────


@patch("integrations.sms.services.requests.post")
def test_sms_staging_safeguard_and_msg91_payload(mock_post, monkeypatch):
    monkeypatch.setenv("MSG91_AUTH_KEY", "syn-msg91-key")
    monkeypatch.setenv("TRAI_DLT_PE_ID", "110199990001")
    monkeypatch.setenv("MSG91_SENDER_ID", "VFLOWW")
    monkeypatch.delenv("SMS_LIVE_TRANSPORT_ENABLED", raising=False)

    # Staging (DEBUG=False, TESTING=False) without SMS_LIVE_TRANSPORT_ENABLED=1 MUST NOT send HTTP!
    with override_settings(DEBUG=False, TESTING=False):
        status_info = get_sms_channel_status()
        assert status_info["ready"] is False
        assert status_info["mode"] == "sandbox"
        assert "SMS_LIVE_TRANSPORT_ENABLED" in status_info["environment_blocker"]

        res_blocked = send_dlt_sms(
            phone_e164="+919900001001",
            dlt_template_id="12070001",
            variables={"otp": "123456"},
        )
        assert res_blocked["mode"] == "sandbox"
        assert res_blocked["status"] == "sandbox_blocked"
        mock_post.assert_not_called()

        # When SMS_LIVE_TRANSPORT_ENABLED=1 explicitly enabled, sends MSG91 v5 payload with pe_id & recipients
        monkeypatch.setenv("SMS_LIVE_TRANSPORT_ENABLED", "1")
        mock_resp = MagicMock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = {"type": "success", "message": "req_msg91_001"}
        mock_post.return_value = mock_resp

        res_live = send_dlt_sms(
            phone_e164="+919900001001",
            dlt_template_id="12070001",
            variables={"otp": "123456"},
        )
        assert res_live["mode"] == "live"
        assert res_live["status"] == "queued"
        mock_post.assert_called_once()
        sent_json = mock_post.call_args[1]["json"]
        assert sent_json["pe_id"] == "110199990001"
        assert sent_json["template_id"] == "12070001"
        assert sent_json["recipients"] == [{"mobiles": "919900001001", "otp": "123456"}]


# ─── 7-9. Notification Adapters, WhatsApp Phone/Status & 160-Char Ref ────────


@patch("integrations.whatsapp.services.requests.post")
@override_settings(
    WHATSAPP_TEST_TRANSPORT_ENABLED=True,
    WHATSAPP_TEST_RECIPIENT_E164=SYNTHETIC_ALLOWLIST_E164,
    WHATSAPP_TEST_TEMPLATE_NAME="custom_school_alert_v1",
    WHATSAPP_ACCESS_TOKEN="syn-wa-token",
    WHATSAPP_PHONE_NUMBER_ID="100000000099",
    TESTING=False,
)
def test_unified_notification_adapters_whatsapp_digits_template_and_webhook_clear(
    mock_wa_post, api_client, saas_ecosystem
):
    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    tenant = saas_ecosystem["tenant"]
    admin = saas_ecosystem["school_admin_a"]

    assert get_verified_test_recipient_e164() == SYNTHETIC_ALLOWLIST_E164

    parent = User.objects.create_user(
        email="syn.staging.parent@example.test",
        phone=SYNTHETIC_ALLOWLIST_E164,
        password="SyntheticPassword!123",
        full_name="Synthetic Staging Parent",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent,
        tenant=tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.PARENT,
    )
    NotificationConsentPreference.objects.create(
        school=school,
        branch=branch,
        user=parent,
        email_enabled=True,
        sms_enabled=True,
        whatsapp_enabled=True,
        push_enabled=True,
        reminders_enabled=True,
    )
    student = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="SYN-WA-GUARD-01",
        full_name="Synthetic Student",
        class_section_label="6-A",
        primary_guardian_name=parent.full_name,
        guardian_phone=parent.phone,
    )
    guardian = Guardian.objects.create(
        school=school,
        branch=branch,
        user=parent,
        full_name=parent.full_name,
        phone=parent.phone,
        email=parent.email,
    )
    StudentGuardianLink.objects.create(
        school=school,
        branch=branch,
        student=student,
        guardian=guardian,
        relationship="mother",
        is_primary_contact=True,
    )

    long_wamid = "wamid." + ("A" * 140)
    assert len(long_wamid) == 146

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.content = b"{}"
    mock_resp.json.return_value = {"messages": [{"id": long_wamid}]}
    mock_wa_post.return_value = mock_resp

    # Direct dispatch_whatsapp_test_message strips "+" from "to"
    direct_res = dispatch_whatsapp_test_message(
        phone_e164=SYNTHETIC_ALLOWLIST_E164,
        template_name="custom_school_alert_v1",
        body_params=["Fee", "Due"],
    )
    assert direct_res["status"] == "sent"
    assert mock_wa_post.call_args[1]["json"]["to"] == "919999900011"

    # Guardian alert routes WHATSAPP through gated test transport with configured template
    attempts = dispatch_student_alert_to_guardians(
        school=school,
        branch=branch,
        student_id=student.id,
        channel=NotificationDeliveryAttempt.Channel.WHATSAPP,
        category=NotificationDeliveryAttempt.Category.FEE_REMINDER,
        subject="Fee Alert",
        message_body="Please pay term fee.",
    )
    assert len(attempts) == 1
    wa_attempt = attempts[0]
    assert wa_attempt.status == NotificationDeliveryAttempt.Status.DELIVERED
    assert wa_attempt.is_simulated is False
    assert wa_attempt.simulated_provider_ref == long_wamid
    assert mock_wa_post.call_args[1]["json"]["template"]["name"] == "custom_school_alert_v1"

    # Webhook "failed" status clears delivered_at
    wh_res = process_whatsapp_webhook_statuses(
        {
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "statuses": [
                                    {
                                        "id": long_wamid,
                                        "status": "failed",
                                        "errors": [{"code": 131026, "title": "Undeliverable"}],
                                    }
                                ]
                            }
                        }
                    ]
                }
            ]
        }
    )
    assert wh_res["updated"] == 1
    wa_attempt.refresh_from_db()
    assert wa_attempt.status == NotificationDeliveryAttempt.Status.FAILED
    assert wa_attempt.delivered_at is None
    assert "131026" in wa_attempt.last_error

    # Other channels (EMAIL, PUSH, SMS) also route cleanly via dispatch_student_alert_to_guardians
    for ch in (
        NotificationDeliveryAttempt.Channel.EMAIL,
        NotificationDeliveryAttempt.Channel.PUSH,
        NotificationDeliveryAttempt.Channel.SMS,
    ):
        ch_attempts = dispatch_student_alert_to_guardians(
            school=school,
            branch=branch,
            student_id=student.id,
            channel=ch,
            category=NotificationDeliveryAttempt.Category.CIRCULAR,
            subject="Circular",
            message_body="School notice",
        )
        assert len(ch_attempts) == 1
        assert ch_attempts[0].status == NotificationDeliveryAttempt.Status.DELIVERED

    # Deliveries API also uses WHATSAPP_TEST_TEMPLATE_NAME
    api_client.force_authenticate(user=admin)
    api_res = api_client.post(
        "/api/v1/notifications/deliveries/",
        {
            "recipient_user_id": str(parent.id),
            "channel": "whatsapp",
            "category": "circular",
            "subject": "API Notice",
            "message_body": "Via API",
        },
        format="json",
        **_auth_headers(school, branch),
    )
    assert api_res.status_code == 201
    assert mock_wa_post.call_args[1]["json"]["template"]["name"] == "custom_school_alert_v1"
