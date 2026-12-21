"""
VidyaFloww Acceptance Tests — Razorpay Test Checkout (rzp_test_* Only),
Checkout HMAC Verification, Nested Razorpay Webhooks, Tenant/Branch Isolation & RBAC.

All test data, keys, and signing secrets are 100% synthetic local placeholders.
All outbound HTTP requests are mocked; zero real network calls occur.
"""

import hashlib
import hmac
import json
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
import requests

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from integrations.payment.models import PaymentGatewayOrder, PaymentRefundRecord
from modules.finance.models import FeeReceipt, StudentFeeInvoice
from platform_services.audit.models import AuditEvent

BASE_URL = "/api/v1/integrations/payment"
ORDERS_URL = f"{BASE_URL}/orders/"
WEBHOOK_URL = f"{BASE_URL}/webhook/"

SYNTHETIC_TEST_KEY_ID = "rzp_test_synthetic_0001"
SYNTHETIC_TEST_SECRET = "synthetic_rzp_test_secret_0001"
SYNTHETIC_WEBHOOK_SECRET = "synthetic_rzp_webhook_secret_0001"


def _auth_headers(school, branch=None):
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    return headers


def _create_invoice(
    *,
    school,
    branch,
    invoice_number: str,
    admission_number: str = "SYN-RZP-001",
    student_name: str = "Synthetic Test Learner",
    net_amount: Decimal = Decimal("8000.00"),
    paid_amount: Decimal = Decimal("0.00"),
):
    due_amount = max(Decimal("0.00"), net_amount - paid_amount)
    inv_status = (
        StudentFeeInvoice.Status.CLEARED
        if due_amount == Decimal("0.00")
        else StudentFeeInvoice.Status.PENDING
    )
    return StudentFeeInvoice.objects.create(
        school=school,
        branch=branch,
        invoice_number=invoice_number,
        admission_number=admission_number,
        student_name=student_name,
        class_section_label="9-B",
        gross_fee_inr=net_amount,
        scholarship_relief_inr=Decimal("0.00"),
        net_assessed_fee_inr=net_amount,
        paid_amount_inr=paid_amount,
        due_amount_inr=due_amount,
        status=inv_status,
    )


def _sign_checkout(order_id: str, payment_id: str, secret: str) -> str:
    payload = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def _sign_webhook(raw_body: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


def _mock_razorpay_orders_post(monkeypatch, provider_order_id: str = "order_test_syn_001"):
    mock_resp = MagicMock()
    mock_resp.raise_for_status.return_value = None
    mock_resp.json.return_value = {"id": provider_order_id, "status": "created"}
    mock_post = MagicMock(return_value=mock_resp)
    monkeypatch.setattr(requests, "post", mock_post)
    return mock_post


@pytest.mark.django_db
class TestRazorpayTestCheckout:
    def test_rejects_live_key_and_missing_credentials(
        self, api_client, saas_ecosystem, monkeypatch
    ):
        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-RZP-LIVE-REJECT",
            net_amount=Decimal("5000.00"),
        )

        def _forbid_http(*args, **kwargs):
            raise AssertionError("Outbound HTTP call must not run when key validation fails!")

        monkeypatch.setattr(requests, "post", _forbid_http)

        api_client.force_authenticate(user=admin_a)
        headers = _auth_headers(school_a, branch_a1)

        # Reject rzp_live_* key
        monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_live_forbidden_key")
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_TEST_SECRET)
        res_live = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "2500.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **headers,
        )
        assert res_live.status_code == 400
        assert res_live.data["code"] == "LIVE_KEY_FORBIDDEN_IN_TEST_MODE"
        assert PaymentGatewayOrder.objects.filter(school=school_a).count() == 0

        # Reject non-test arbitrary key
        monkeypatch.setenv("RAZORPAY_KEY_ID", "arbitrary_non_test_key")
        res_non_test = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "2500.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **headers,
        )
        assert res_non_test.status_code == 400
        assert res_non_test.data["code"] == "LIVE_KEY_FORBIDDEN_IN_TEST_MODE"

        # Reject missing credentials
        monkeypatch.delenv("RAZORPAY_KEY_ID", raising=False)
        monkeypatch.delenv("RAZORPAY_KEY_SECRET", raising=False)
        res_missing = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "2500.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **headers,
        )
        assert res_missing.status_code == 400
        assert res_missing.data["code"] == "RAZORPAY_TEST_NOT_CONFIGURED"

    def test_test_order_creation_validation_idempotency_and_persistence(
        self, api_client, saas_ecosystem, monkeypatch, settings
    ):
        settings.RAZORPAY_TEST_MODE_ENABLED = True
        monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_TEST_KEY_ID)
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_TEST_SECRET)
        mock_post = _mock_razorpay_orders_post(monkeypatch, "order_test_syn_create_01")

        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-RZP-CREATE-01",
            net_amount=Decimal("6000.00"),
        )
        cleared_invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-RZP-CLEARED-01",
            net_amount=Decimal("3000.00"),
            paid_amount=Decimal("3000.00"),
        )

        api_client.force_authenticate(user=admin_a)
        headers = _auth_headers(school_a, branch_a1)

        # Reject CLEARED invoice
        res_cleared = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(cleared_invoice.id),
                "amount_inr": "500.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **headers,
        )
        assert res_cleared.status_code == 400
        assert res_cleared.data["code"] == "INVOICE_ALREADY_PAID"
        assert mock_post.call_count == 0

        # Reject overpayment
        res_over = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "6000.01",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **headers,
        )
        assert res_over.status_code == 400
        assert res_over.data["code"] == "OVERPAYMENT_NOT_ALLOWED"
        assert mock_post.call_count == 0

        # Valid Razorpay test order creation
        res_create = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "4500.00",
                "provider": "razorpay",
                "sandbox": False,
                "idempotency_key": "rzp-test-idem-001",
            },
            format="json",
            **headers,
        )
        assert res_create.status_code == 201
        assert res_create.data["success"] is True
        assert res_create.data["live_gateway"] is True
        assert res_create.data["mode"] == "razorpay_test"
        assert res_create.data["key_id"] == SYNTHETIC_TEST_KEY_ID
        assert res_create.data["provider_order_id"] == "order_test_syn_create_01"
        assert res_create.data["amount_paise"] == 450000
        assert res_create.data["order"]["is_sandbox"] is False
        assert res_create.data["order"]["status"] == "created"
        assert mock_post.call_count == 1

        persisted = PaymentGatewayOrder.objects.get(id=res_create.data["order_id"])
        assert persisted.is_sandbox is False
        assert persisted.status == PaymentGatewayOrder.Status.CREATED
        assert persisted.provider_order_id == "order_test_syn_create_01"
        assert persisted.amount_inr == Decimal("4500.00")

        # Idempotent replay returns same order without calling requests.post again
        res_replay = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "4500.00",
                "provider": "razorpay",
                "sandbox": False,
                "idempotency_key": "rzp-test-idem-001",
            },
            format="json",
            **headers,
        )
        assert res_replay.status_code == 200
        assert res_replay.data["idempotent_replay"] is True
        assert res_replay.data["order_id"] == res_create.data["order_id"]
        assert mock_post.call_count == 1

    def test_verify_checkout_hmac_validation_settlement_and_idempotency(
        self, api_client, saas_ecosystem, monkeypatch
    ):
        monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_TEST_KEY_ID)
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_TEST_SECRET)
        _mock_razorpay_orders_post(monkeypatch, "order_test_syn_verify_01")
        provider_payment = MagicMock()
        provider_payment.json.return_value = {
            "id": "pay_test_syn_001",
            "order_id": "order_test_syn_verify_01",
            "status": "captured",
            "amount": 700000,
            "currency": "INR",
        }
        monkeypatch.setattr("requests.get", MagicMock(return_value=provider_payment))

        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-RZP-VERIFY-01",
            net_amount=Decimal("7000.00"),
        )
        api_client.force_authenticate(user=admin_a)
        headers = _auth_headers(school_a, branch_a1)

        create_res = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "7000.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **headers,
        )
        order_uuid = create_res.data["order_id"]
        verify_url = f"{ORDERS_URL}{order_uuid}/verify-checkout/"

        # Wrong order ID rejected
        res_wrong_order = api_client.post(
            verify_url,
            {
                "razorpay_order_id": "order_wrong_999",
                "razorpay_payment_id": "pay_test_syn_001",
                "razorpay_signature": _sign_checkout(
                    "order_wrong_999", "pay_test_syn_001", SYNTHETIC_TEST_SECRET
                ),
            },
            format="json",
            **headers,
        )
        assert res_wrong_order.status_code == 400
        assert res_wrong_order.data["code"] == "ORDER_ID_MISMATCH"

        # Tampered HMAC signature rejected
        res_bad_sig = api_client.post(
            verify_url,
            {
                "razorpay_order_id": "order_test_syn_verify_01",
                "razorpay_payment_id": "pay_test_syn_001",
                "razorpay_signature": "tampered_invalid_signature_0000",
            },
            format="json",
            **headers,
        )
        assert res_bad_sig.status_code == 403
        assert res_bad_sig.data["code"] == "INVALID_CHECKOUT_SIGNATURE"
        invoice.refresh_from_db()
        assert invoice.due_amount_inr == Decimal("7000.00")

        # Valid HMAC signature settles order & invoice
        valid_sig = _sign_checkout(
            "order_test_syn_verify_01", "pay_test_syn_001", SYNTHETIC_TEST_SECRET
        )
        res_ok = api_client.post(
            verify_url,
            {
                "razorpay_order_id": "order_test_syn_verify_01",
                "razorpay_payment_id": "pay_test_syn_001",
                "razorpay_signature": valid_sig,
            },
            format="json",
            **headers,
        )
        assert res_ok.status_code == 200
        assert res_ok.data["success"] is True
        assert res_ok.data["idempotent_replay"] is False
        assert res_ok.data["order"]["status"] == "paid"
        assert res_ok.data["order"]["provider_payment_id"] == "pay_test_syn_001"
        assert res_ok.data["receipt"]["amount_inr"] == "7000.00"

        invoice.refresh_from_db()
        assert invoice.status == StudentFeeInvoice.Status.CLEARED
        assert invoice.due_amount_inr == Decimal("0.00")

        assert AuditEvent.objects.filter(
            school_id=school_a.id,
            action="PAYMENT_TEST_CHECKOUT_VERIFIED",
            target_id=order_uuid,
        ).exists()

        # Idempotent replay on second verify-checkout call
        res_replay = api_client.post(
            verify_url,
            {
                "razorpay_order_id": "order_test_syn_verify_01",
                "razorpay_payment_id": "pay_test_syn_001",
                "razorpay_signature": valid_sig,
            },
            format="json",
            **headers,
        )
        assert res_replay.status_code == 200
        assert res_replay.data["idempotent_replay"] is True
        assert FeeReceipt.objects.filter(invoice=invoice).count() == 1


@pytest.mark.django_db
class TestRazorpayNestedWebhooks:
    def test_nested_payment_captured_and_refund_processed_webhooks(
        self, api_client, saas_ecosystem, monkeypatch
    ):
        monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_TEST_KEY_ID)
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_TEST_SECRET)
        monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", SYNTHETIC_WEBHOOK_SECRET)
        _mock_razorpay_orders_post(monkeypatch, "order_test_wh_cap_01")

        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-WH-CAP-01",
            net_amount=Decimal("5000.00"),
        )
        api_client.force_authenticate(user=admin_a)
        create_res = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "5000.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **_auth_headers(school_a, branch_a1),
        )
        order_uuid = create_res.data["order_id"]

        # Nested payment.captured webhook (500000 paise = 5000.00 INR)
        captured_payload = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_wh_syn_001",
                        "order_id": "order_test_wh_cap_01",
                        "amount": 500000,
                        "currency": "INR",
                        "method": "upi",
                    }
                }
            },
        }
        raw_cap = json.dumps(captured_payload).encode("utf-8")

        # Invalid signature rejected
        bad_res = api_client.post(
            WEBHOOK_URL,
            data=raw_cap,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE="bad_sig",
            HTTP_X_RAZORPAY_EVENT_ID="evt_cap_001",
        )
        assert bad_res.status_code == 403

        # Valid signature settles order & invoice
        ok_res = api_client.post(
            WEBHOOK_URL,
            data=raw_cap,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(raw_cap, SYNTHETIC_WEBHOOK_SECRET),
            HTTP_X_RAZORPAY_EVENT_ID="evt_cap_001",
        )
        assert ok_res.status_code == 201
        assert ok_res.data["event"] == "payment.captured"
        assert ok_res.data["order_id"] == order_uuid
        assert ok_res.data["order_status"] == "paid"

        invoice.refresh_from_db()
        assert invoice.status == StudentFeeInvoice.Status.CLEARED

        # Duplicate payment.captured webhook is idempotent
        replay_res = api_client.post(
            WEBHOOK_URL,
            data=raw_cap,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(raw_cap, SYNTHETIC_WEBHOOK_SECRET),
            HTTP_X_RAZORPAY_EVENT_ID="evt_cap_001",
        )
        assert replay_res.status_code == 200
        assert replay_res.data["idempotent_replay"] is True

        # Nested refund.processed webhook (partial refund 200000 paise = 2000.00 INR)
        refund_payload = {
            "event": "refund.processed",
            "payload": {
                "refund": {
                    "entity": {
                        "id": "rfnd_wh_syn_001",
                        "payment_id": "pay_wh_syn_001",
                        "amount": 200000,
                        "notes": {"reason": "Partial fee adjustment"},
                    }
                }
            },
        }
        raw_ref = json.dumps(refund_payload).encode("utf-8")
        ref_res = api_client.post(
            WEBHOOK_URL,
            data=raw_ref,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(raw_ref, SYNTHETIC_WEBHOOK_SECRET),
            HTTP_X_RAZORPAY_EVENT_ID="evt_rfnd_001",
        )
        assert ref_res.status_code == 201
        assert ref_res.data["event"] == "refund.processed"
        assert ref_res.data["order_status"] == "partially_refunded"
        assert PaymentRefundRecord.objects.filter(refund_reference="rfnd_wh_syn_001").exists()

        invoice.refresh_from_db()
        assert invoice.due_amount_inr == Decimal("2000.00")

    def test_nested_payment_failed_webhook(self, api_client, saas_ecosystem, monkeypatch):
        monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_TEST_KEY_ID)
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_TEST_SECRET)
        monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", SYNTHETIC_WEBHOOK_SECRET)
        _mock_razorpay_orders_post(monkeypatch, "order_test_wh_fail_01")

        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-WH-FAIL-01",
            net_amount=Decimal("4000.00"),
        )
        api_client.force_authenticate(user=admin_a)
        create_res = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "4000.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **_auth_headers(school_a, branch_a1),
        )
        order_uuid = create_res.data["order_id"]

        failed_payload = {
            "event": "payment.failed",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_wh_fail_001",
                        "order_id": "order_test_wh_fail_01",
                        "error_code": "BAD_REQUEST_ERROR",
                        "error_description": "Card declined by issuer",
                    }
                }
            },
        }
        raw_fail = json.dumps(failed_payload).encode("utf-8")
        fail_res = api_client.post(
            WEBHOOK_URL,
            data=raw_fail,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=_sign_webhook(raw_fail, SYNTHETIC_WEBHOOK_SECRET),
            HTTP_X_RAZORPAY_EVENT_ID="evt_fail_001",
        )
        assert fail_res.status_code == 200
        assert fail_res.data["event"] == "payment.failed"
        assert fail_res.data["order_status"] == "failed"

        order = PaymentGatewayOrder.objects.get(id=order_uuid)
        assert order.status == PaymentGatewayOrder.Status.FAILED
        assert order.failure_code == "BAD_REQUEST_ERROR"
        invoice.refresh_from_db()
        assert invoice.due_amount_inr == Decimal("4000.00")


@pytest.mark.django_db
class TestRazorpayTestCheckoutIsolationAndRBAC:
    def test_two_branch_and_two_school_isolation(self, api_client, saas_ecosystem, monkeypatch):
        monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_TEST_KEY_ID)
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_TEST_SECRET)
        _mock_razorpay_orders_post(monkeypatch, "order_test_iso_a1")

        school_a = saas_ecosystem["school_a"]
        school_b = saas_ecosystem["school_b"]
        branch_a1 = saas_ecosystem["branch_a1"]
        branch_b1 = saas_ecosystem["branch_b1"]
        admin_a = saas_ecosystem["school_admin_a"]
        admin_b = saas_ecosystem["school_admin_b"]

        branch_a2 = Branch.objects.create(
            school=school_a,
            code="CMP-RZP-02",
            name="Springfield North Campus",
            city="New Delhi",
            is_primary=False,
        )

        inv_a1 = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-RZP-ISO-A1",
            net_amount=Decimal("5000.00"),
        )

        api_client.force_authenticate(user=admin_a)
        hdr_a1 = _auth_headers(school_a, branch_a1)
        hdr_a2 = _auth_headers(school_a, branch_a2)

        create_res = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(inv_a1.id),
                "amount_inr": "5000.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **hdr_a1,
        )
        order_uuid = create_res.data["order_id"]
        sig = _sign_checkout("order_test_iso_a1", "pay_iso_01", SYNTHETIC_TEST_SECRET)

        # Branch A2 cannot verify Branch A1's order
        res_cross_branch = api_client.post(
            f"{ORDERS_URL}{order_uuid}/verify-checkout/",
            {
                "razorpay_order_id": "order_test_iso_a1",
                "razorpay_payment_id": "pay_iso_01",
                "razorpay_signature": sig,
            },
            format="json",
            **hdr_a2,
        )
        assert res_cross_branch.status_code == 404

        # School B cannot verify School A's order
        api_client.force_authenticate(user=admin_b)
        res_cross_school = api_client.post(
            f"{ORDERS_URL}{order_uuid}/verify-checkout/",
            {
                "razorpay_order_id": "order_test_iso_a1",
                "razorpay_payment_id": "pay_iso_01",
                "razorpay_signature": sig,
            },
            format="json",
            **_auth_headers(school_b, branch_b1),
        )
        assert res_cross_school.status_code == 404

    def test_rbac_denies_unauthorized_roles_and_enforces_branch_scope(
        self, api_client, saas_ecosystem, monkeypatch
    ):
        monkeypatch.setenv("RAZORPAY_KEY_ID", SYNTHETIC_TEST_KEY_ID)
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", SYNTHETIC_TEST_SECRET)
        _mock_razorpay_orders_post(monkeypatch, "order_test_rbac_01")

        school_a = saas_ecosystem["school_a"]
        tenant = saas_ecosystem["tenant"]
        branch_a1 = saas_ecosystem["branch_a1"]
        staff_a = saas_ecosystem["staff_a"]
        m_staff_a = saas_ecosystem["m_staff_a"]

        branch_a2 = Branch.objects.create(
            school=school_a,
            code="CMP-RZP-03",
            name="Springfield South Campus",
            city="New Delhi",
            is_primary=False,
        )

        student_user = User.objects.create_user(
            email="syn.rzp.student@example.edu.in",
            password="SyntheticPassword!123",
            full_name="Synthetic Student",
            is_verified=True,
        )
        Membership.objects.create(
            user=student_user,
            tenant=tenant,
            school=school_a,
            default_branch=branch_a1,
            user_type=UserType.STUDENT,
        )

        parent_user = User.objects.create_user(
            email="syn.rzp.parent@example.edu.in",
            password="SyntheticPassword!123",
            full_name="Synthetic Parent",
            is_verified=True,
        )
        Membership.objects.create(
            user=parent_user,
            tenant=tenant,
            school=school_a,
            default_branch=branch_a1,
            user_type=UserType.PARENT,
        )

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-RZP-RBAC-01",
            net_amount=Decimal("3000.00"),
        )
        hdr_a1 = _auth_headers(school_a, branch_a1)
        hdr_a2 = _auth_headers(school_a, branch_a2)

        for denied_user in (student_user, parent_user, staff_a):
            api_client.force_authenticate(user=denied_user)
            res = api_client.post(
                ORDERS_URL,
                {
                    "invoice_id": str(invoice.id),
                    "amount_inr": "1000.00",
                    "provider": "razorpay",
                    "sandbox": False,
                },
                format="json",
                **hdr_a1,
            )
            assert res.status_code == 403

        StaffResponsibilityAssignment.objects.create(
            school=school_a,
            membership=m_staff_a,
            work_division=WorkDivision.FEES_FINANCE,
            submodule_code="*",
            actions=["view", "create"],
            branch_ids=[str(branch_a1.id)],
        )

        api_client.force_authenticate(user=staff_a)
        ok_res = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "1000.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **hdr_a1,
        )
        assert ok_res.status_code == 201

        # Denied in branch_a2
        denied_branch = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "1000.00",
                "provider": "razorpay",
                "sandbox": False,
            },
            format="json",
            **hdr_a2,
        )
        assert denied_branch.status_code == 403
