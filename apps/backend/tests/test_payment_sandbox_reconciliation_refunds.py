"""
VidyaFloww Acceptance Tests — Payment Sandbox Simulation, Failure Recovery,
Reconciliation, Refunds, Signed Webhook Replay, Tenant/Branch Isolation & RBAC.

All test data and signing secrets are 100% synthetic local placeholders.
Zero outbound network requests are performed.
"""

import hashlib
import hmac
import json
from decimal import Decimal

import pytest
from django.db.models import Sum

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from integrations.payment.models import PaymentGatewayOrder, PaymentRefundRecord
from modules.finance.models import FeeReceipt, FeeTransaction, StudentFeeInvoice
from modules.finance.services import reverse_fee_receipt
from platform_services.audit.models import AuditEvent

BASE_URL = "/api/v1/integrations/payment"
ORDERS_URL = f"{BASE_URL}/orders/"
RECONCILIATION_URL = f"{BASE_URL}/reconciliation/"
REFUNDS_URL = f"{BASE_URL}/refunds/"
WEBHOOK_URL = f"{BASE_URL}/webhook/"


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
    admission_number: str = "SYN-ADM-001",
    student_name: str = "Synthetic Learner",
    net_amount: Decimal = Decimal("10000.00"),
    paid_amount: Decimal = Decimal("0.00"),
):
    due_amount = max(Decimal("0.00"), net_amount - paid_amount)
    status = (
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
        class_section_label="10-A",
        gross_fee_inr=net_amount,
        scholarship_relief_inr=Decimal("0.00"),
        net_assessed_fee_inr=net_amount,
        paid_amount_inr=paid_amount,
        due_amount_inr=due_amount,
        status=status,
    )


def _sign_webhook(raw_body: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


@pytest.mark.django_db
class TestPaymentSandboxLifecycle:
    def test_sandbox_order_creation_is_local_and_validates_bounds(
        self, api_client, saas_ecosystem, monkeypatch
    ):
        # Even if gateway env vars existed, sandbox mode must NEVER issue outbound HTTP calls
        monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_synthetic_unused")
        monkeypatch.setenv("RAZORPAY_KEY_SECRET", "synthetic_unused_secret")
        try:
            import requests

            def _forbid_http(*args, **kwargs):
                raise AssertionError("Outbound HTTP call attempted during sandbox order creation!")

            monkeypatch.setattr(requests, "post", _forbid_http)
        except ImportError:
            pass

        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-1001",
            net_amount=Decimal("10000.00"),
        )
        paid_invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-1002-PAID",
            net_amount=Decimal("5000.00"),
            paid_amount=Decimal("5000.00"),
        )

        api_client.force_authenticate(user=admin_a)
        headers = _auth_headers(school_a, branch_a1)

        # Reject zero amount
        res_zero = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(invoice.id), "amount_inr": "0.00", "provider": "razorpay"},
            format="json",
            **headers,
        )
        assert res_zero.status_code == 400
        assert res_zero.data["code"] == "INVALID_AMOUNT"

        # Reject negative amount
        res_neg = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(invoice.id), "amount_inr": "-100.00", "provider": "cashfree"},
            format="json",
            **headers,
        )
        assert res_neg.status_code == 400
        assert res_neg.data["code"] == "INVALID_AMOUNT"

        # Reject overpayment exceeding due_amount_inr
        res_over = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(invoice.id), "amount_inr": "10000.01", "provider": "razorpay"},
            format="json",
            **headers,
        )
        assert res_over.status_code == 400
        assert res_over.data["code"] == "OVERPAYMENT_NOT_ALLOWED"

        # Reject already-cleared invoice
        res_cleared = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(paid_invoice.id), "amount_inr": "100.00", "provider": "sandbox_upi"},
            format="json",
            **headers,
        )
        assert res_cleared.status_code == 400
        assert res_cleared.data["code"] == "INVOICE_ALREADY_PAID"

        # Valid sandbox order creation with idempotency key
        res_create = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "4000.00",
                "provider": "sandbox_upi",
                "idempotency_key": "syn-order-idem-1",
            },
            format="json",
            **headers,
        )
        assert res_create.status_code == 201
        assert res_create.data["success"] is True
        assert res_create.data["live_gateway"] is False
        assert res_create.data["sandbox_mode"] is True
        order_data = res_create.data["order"]
        assert order_data["provider"] == "sandbox_upi"
        assert order_data["mode"] == "sandbox"
        assert order_data["status"] == "created"
        assert order_data["reconciliation_status"] == "pending"
        assert order_data["amount_paise"] == 400000
        assert order_data["provider_order_id"].startswith("order_sandbox_")
        assert order_data["order_id"] == order_data["provider_order_id"]

        # Idempotent replay returns exact same order with 200
        res_replay = api_client.post(
            ORDERS_URL,
            {
                "invoice_id": str(invoice.id),
                "amount_inr": "4000.00",
                "provider": "sandbox_upi",
                "idempotency_key": "syn-order-idem-1",
            },
            format="json",
            **headers,
        )
        assert res_replay.status_code == 200
        assert res_replay.data["idempotent_replay"] is True
        assert res_replay.data["order"]["id"] == order_data["id"]
        assert PaymentGatewayOrder.objects.filter(school=school_a).count() == 1

        # GET orders returns orders, summary, and available payable invoices (excluding cleared)
        res_list = api_client.get(ORDERS_URL, **headers)
        assert res_list.status_code == 200
        assert len(res_list.data["orders"]) == 1
        assert res_list.data["summary"]["created_orders"] == 1
        payable_ids = {inv["id"] for inv in res_list.data["available_invoices"]}
        assert str(invoice.id) in payable_ids
        assert str(paid_invoice.id) not in payable_ids

        assert AuditEvent.objects.filter(
            school_id=school_a.id, action="PAYMENT_SANDBOX_ORDER_CREATED"
        ).exists()

    def test_failure_recovery_retry_and_idempotent_settlement(
        self, api_client, saas_ecosystem
    ):
        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-2001",
            net_amount=Decimal("12000.00"),
        )
        api_client.force_authenticate(user=admin_a)
        headers = _auth_headers(school_a, branch_a1)

        order_res = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(invoice.id), "amount_inr": "12000.00", "provider": "razorpay"},
            format="json",
            **headers,
        )
        assert order_res.status_code == 201
        order_id = order_res.data["order"]["id"]
        simulate_url = f"{ORDERS_URL}{order_id}/simulate/"

        # Step 1: Simulate checkout failure -> invoice remains completely untouched
        fail_res = api_client.post(
            simulate_url,
            {
                "outcome": "failed",
                "failure_code": "ISSUER_BANK_TIMEOUT",
                "failure_reason": "Synthetic timeout at issuer bank",
            },
            format="json",
            **headers,
        )
        assert fail_res.status_code == 200
        assert fail_res.data["order"]["status"] == "failed"
        assert fail_res.data["order"]["failure_code"] == "ISSUER_BANK_TIMEOUT"
        assert fail_res.data["order"]["failure_reason"] == "Synthetic timeout at issuer bank"
        assert fail_res.data["receipt"] is None

        invoice.refresh_from_db()
        assert invoice.paid_amount_inr == Decimal("0.00")
        assert invoice.due_amount_inr == Decimal("12000.00")
        assert invoice.status == StudentFeeInvoice.Status.PENDING
        assert FeeReceipt.objects.filter(invoice=invoice).count() == 0

        # Cannot settle a failed order without retrying first
        bad_settle = api_client.post(
            simulate_url, {"outcome": "succeeded"}, format="json", **headers
        )
        assert bad_settle.status_code == 409
        assert bad_settle.data["code"] == "ORDER_FAILED_RETRY_REQUIRED"

        # Step 2: Retry failed order -> status returns to created, attempt_count increments
        retry_res = api_client.post(
            simulate_url, {"outcome": "retry"}, format="json", **headers
        )
        assert retry_res.status_code == 200
        assert retry_res.data["order"]["status"] == "created"
        assert retry_res.data["order"]["attempt_count"] == 2
        assert retry_res.data["order"]["failure_code"] == ""
        assert retry_res.data["order"]["failure_reason"] == ""

        # Step 3: Simulate checkout success -> FeeReceipt created, invoice Cleared
        success_res = api_client.post(
            simulate_url, {"outcome": "succeeded"}, format="json", **headers
        )
        assert success_res.status_code == 200
        assert success_res.data["idempotent_replay"] is False
        assert success_res.data["order"]["status"] == "paid"
        assert success_res.data["order"]["settled_at"] is not None
        assert success_res.data["receipt"] is not None
        first_receipt_id = success_res.data["receipt"]["id"]

        invoice.refresh_from_db()
        assert invoice.paid_amount_inr == Decimal("12000.00")
        assert invoice.due_amount_inr == Decimal("0.00")
        assert invoice.status == StudentFeeInvoice.Status.CLEARED
        assert FeeReceipt.objects.filter(invoice=invoice).count() == 1
        assert FeeTransaction.objects.filter(invoice=invoice).count() == 1

        # Step 4: Replay simulate success -> idempotent, zero double-charge
        replay_res = api_client.post(
            simulate_url, {"outcome": "succeeded"}, format="json", **headers
        )
        assert replay_res.status_code == 200
        assert replay_res.data["idempotent_replay"] is True
        assert replay_res.data["receipt"]["id"] == first_receipt_id
        invoice.refresh_from_db()
        assert invoice.paid_amount_inr == Decimal("12000.00")
        assert FeeReceipt.objects.filter(invoice=invoice).count() == 1
        assert FeeTransaction.objects.filter(invoice=invoice).count() == 1

        actions = set(
            AuditEvent.objects.filter(school_id=school_a.id).values_list("action", flat=True)
        )
        assert {
            "PAYMENT_SANDBOX_FAILED",
            "PAYMENT_SANDBOX_RETRIED",
            "PAYMENT_SANDBOX_SETTLED",
        }.issubset(actions)

    def test_reconciliation_matched_and_discrepancy_detection(
        self, api_client, saas_ecosystem
    ):
        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]
        m_admin_a = saas_ecosystem["m_admin_a"]

        inv_ok = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-3001",
            net_amount=Decimal("8000.00"),
        )
        inv_mismatch = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-3002",
            net_amount=Decimal("6000.00"),
        )
        api_client.force_authenticate(user=admin_a)
        headers = _auth_headers(school_a, branch_a1)

        # Create order 1 (will be matched)
        o1_id = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(inv_ok.id), "amount_inr": "8000.00", "provider": "razorpay"},
            format="json",
            **headers,
        ).data["order"]["id"]

        # Unsettled order cannot be reconciled
        unsettled_res = api_client.post(
            f"{ORDERS_URL}{o1_id}/reconcile/", {}, format="json", **headers
        )
        assert unsettled_res.status_code == 400
        assert unsettled_res.data["code"] == "ORDER_NOT_SETTLED"

        # Settle & reconcile order 1 -> matched
        api_client.post(
            f"{ORDERS_URL}{o1_id}/simulate/", {"outcome": "succeeded"}, format="json", **headers
        )
        rec1 = api_client.post(f"{ORDERS_URL}{o1_id}/reconcile/", {}, format="json", **headers)
        assert rec1.status_code == 200
        assert rec1.data["reconciliation_status"] == "matched"
        assert rec1.data["discrepancy"] is False
        assert rec1.data["order"]["reconciled_at"] is not None

        # Create & settle order 2, then reverse its receipt outside gateway refund -> discrepancy!
        o2_id = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(inv_mismatch.id), "amount_inr": "6000.00", "provider": "cashfree"},
            format="json",
            **headers,
        ).data["order"]["id"]
        api_client.post(
            f"{ORDERS_URL}{o2_id}/simulate/", {"outcome": "succeeded"}, format="json", **headers
        )
        o2_obj = PaymentGatewayOrder.objects.select_related("receipt").get(pk=o2_id)
        reverse_fee_receipt(
            receipt=o2_obj.receipt,
            actor_membership=m_admin_a,
            reason="Manual back-office reversal without gateway refund",
        )

        rec2 = api_client.post(f"{ORDERS_URL}{o2_id}/reconcile/", {}, format="json", **headers)
        assert rec2.status_code == 200
        assert rec2.data["reconciliation_status"] == "discrepancy"
        assert rec2.data["discrepancy"] is True

        # Check reconciliation summary endpoint
        summary_res = api_client.get(RECONCILIATION_URL, **headers)
        assert summary_res.status_code == 200
        assert summary_res.data["total_orders"] == 2
        assert summary_res.data["paid_orders"] == 2
        assert summary_res.data["matched_count"] == 1
        assert summary_res.data["discrepancy_count"] == 1
        assert summary_res.data["total_settled_inr"] == "14000.00"
        assert summary_res.data["net_reconciled_inr"] == "8000.00"
        assert len(summary_res.data["discrepancies"]) == 1
        assert summary_res.data["discrepancies"][0]["id"] == o2_id

        assert (
            AuditEvent.objects.filter(school_id=school_a.id, action="PAYMENT_RECONCILED").count()
            == 2
        )

    def test_partial_remaining_and_single_shot_refunds_with_idempotency(
        self, api_client, saas_ecosystem
    ):
        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-4001",
            net_amount=Decimal("10000.00"),
        )
        api_client.force_authenticate(user=admin_a)
        headers = _auth_headers(school_a, branch_a1)

        order_id = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(invoice.id), "amount_inr": "10000.00", "provider": "razorpay"},
            format="json",
            **headers,
        ).data["order"]["id"]

        # Reject refund on unsettled order
        unpaid_refund = api_client.post(
            REFUNDS_URL,
            {"order_id": order_id, "amount_inr": "1000.00", "reason": "Premature refund"},
            format="json",
            **headers,
        )
        assert unpaid_refund.status_code == 409
        assert unpaid_refund.data["code"] == "ORDER_NOT_REFUNDABLE"

        # Settle order
        api_client.post(
            f"{ORDERS_URL}{order_id}/simulate/", {"outcome": "succeeded"}, format="json", **headers
        )

        # Partial refund of 3000.00 with idempotency key
        part_res = api_client.post(
            REFUNDS_URL,
            {
                "order_id": order_id,
                "amount_inr": "3000.00",
                "reason": "Synthetic transport waiver adjustment",
                "idempotency_key": "syn-refund-part-1",
            },
            format="json",
            **headers,
        )
        assert part_res.status_code == 201
        assert part_res.data["idempotent_replay"] is False
        assert part_res.data["order"]["status"] == "partially_refunded"
        assert part_res.data["order"]["refunded_amount_inr"] == "3000.00"
        assert part_res.data["order"]["remaining_refundable_inr"] == "7000.00"

        invoice.refresh_from_db()
        assert invoice.paid_amount_inr == Decimal("7000.00")
        assert invoice.due_amount_inr == Decimal("3000.00")
        assert invoice.status == StudentFeeInvoice.Status.PENDING

        # Idempotent replay of exact same refund key -> 200 OK, no double debit
        replay_part = api_client.post(
            REFUNDS_URL,
            {
                "order_id": order_id,
                "amount_inr": "3000.00",
                "reason": "Synthetic transport waiver adjustment",
                "idempotency_key": "syn-refund-part-1",
            },
            format="json",
            **headers,
        )
        assert replay_part.status_code == 200
        assert replay_part.data["idempotent_replay"] is True
        assert replay_part.data["refund"]["id"] == part_res.data["refund"]["id"]
        invoice.refresh_from_db()
        assert invoice.paid_amount_inr == Decimal("7000.00")

        # Over-refund rejection (> remaining 7000.00)
        over_res = api_client.post(
            REFUNDS_URL,
            {
                "order_id": order_id,
                "amount_inr": "7000.01",
                "reason": "Excess refund attempt",
            },
            format="json",
            **headers,
        )
        assert over_res.status_code == 400
        assert over_res.data["code"] == "REFUND_EXCEEDS_REMAINING"

        # Remaining refund of 7000.00 -> completes full refund & reverses receipt cleanly
        rem_res = api_client.post(
            REFUNDS_URL,
            {
                "order_id": order_id,
                "amount_inr": "7000.00",
                "reason": "Synthetic full withdrawal refund",
                "idempotency_key": "syn-refund-rem-2",
            },
            format="json",
            **headers,
        )
        assert rem_res.status_code == 201
        assert rem_res.data["order"]["status"] == "refunded"
        assert rem_res.data["order"]["remaining_refundable_inr"] == "0.00"

        invoice.refresh_from_db()
        assert invoice.paid_amount_inr == Decimal("0.00")
        assert invoice.due_amount_inr == Decimal("10000.00")
        assert invoice.status == StudentFeeInvoice.Status.PENDING

        order_obj = PaymentGatewayOrder.objects.select_related("receipt").get(pk=order_id)
        assert order_obj.receipt.status == FeeReceipt.Status.REVERSED

        # Verify double-entry ledger sums cleanly to 0.00 (+10000 - 3000 - 7000)
        net_ledger = FeeTransaction.objects.filter(invoice=invoice).aggregate(
            total=Sum("amount_inr")
        )["total"]
        assert net_ledger == Decimal("0.00")

        # Reconciling the fully refunded order should match cleanly
        rec_after = api_client.post(
            f"{ORDERS_URL}{order_id}/reconcile/", {}, format="json", **headers
        )
        assert rec_after.status_code == 200
        assert rec_after.data["reconciliation_status"] == "matched"

        # Single-shot full refund on a fresh invoice delegates cleanly to reverse_fee_receipt
        inv2 = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-4002",
            net_amount=Decimal("5000.00"),
        )
        o2_id = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(inv2.id), "amount_inr": "5000.00", "provider": "sandbox_upi"},
            format="json",
            **headers,
        ).data["order"]["id"]
        api_client.post(
            f"{ORDERS_URL}{o2_id}/simulate/", {"outcome": "succeeded"}, format="json", **headers
        )
        full_res = api_client.post(
            REFUNDS_URL,
            {
                "order_id": o2_id,
                "amount_inr": "5000.00",
                "reason": "Synthetic duplicate payment full refund",
            },
            format="json",
            **headers,
        )
        assert full_res.status_code == 201
        assert full_res.data["order"]["status"] == "refunded"
        inv2.refresh_from_db()
        assert inv2.paid_amount_inr == Decimal("0.00")
        assert inv2.due_amount_inr == Decimal("5000.00")
        assert PaymentRefundRecord.objects.filter(school=school_a).count() == 3

        refunds_list = api_client.get(REFUNDS_URL, **headers)
        assert refunds_list.status_code == 200
        assert refunds_list.data["summary"]["total_refunds"] == 3
        assert refunds_list.data["summary"]["total_refunded_inr"] == "15000.00"

    def test_signed_webhook_verification_idempotent_replay_and_order_sync(
        self, api_client, saas_ecosystem, monkeypatch
    ):
        synthetic_secret = "synthetic_webhook_hmac_test_secret_placeholder"
        monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", synthetic_secret)

        school_a = saas_ecosystem["school_a"]
        branch_a1 = saas_ecosystem["branch_a1"]
        admin_a = saas_ecosystem["school_admin_a"]

        invoice = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-INV-5001",
            net_amount=Decimal("7500.00"),
        )
        api_client.force_authenticate(user=admin_a)
        order_res = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(invoice.id), "amount_inr": "7500.00", "provider": "razorpay"},
            format="json",
            **_auth_headers(school_a, branch_a1),
        )
        provider_order_id = order_res.data["order"]["provider_order_id"]
        order_pk = order_res.data["order"]["id"]

        # Unauthenticated webhook caller
        api_client.force_authenticate(user=None)

        payload_dict = {
            "invoice_id": str(invoice.id),
            "payment_id": "pay_syn_webhook_9001",
            "amount_inr": "7500.00",
            "payment_mode": "Razorpay Online",
            "event_id": "evt_syn_9001",
            "order_id": provider_order_id,
        }
        raw_body = json.dumps(payload_dict).encode("utf-8")

        # Invalid signature -> 403
        bad_sig_res = api_client.post(
            WEBHOOK_URL,
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE="invalid_signature_hex",
        )
        assert bad_sig_res.status_code == 403
        assert bad_sig_res.data["code"] == "INVALID_WEBHOOK_SIGNATURE"

        # Valid HMAC-SHA256 signature -> 201 Created & syncs matching PaymentGatewayOrder
        valid_sig = _sign_webhook(raw_body, synthetic_secret)
        ok_res = api_client.post(
            WEBHOOK_URL,
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=valid_sig,
        )
        assert ok_res.status_code == 201
        assert ok_res.data["success"] is True
        assert ok_res.data["idempotent_replay"] is False
        assert ok_res.data["order_id"] == order_pk
        assert ok_res.data["order_status"] == "paid"

        order_obj = PaymentGatewayOrder.objects.get(pk=order_pk)
        assert order_obj.status == PaymentGatewayOrder.Status.PAID
        assert order_obj.provider_payment_id == "pay_syn_webhook_9001"
        assert str(order_obj.receipt_id) == ok_res.data["receipt_id"]

        invoice.refresh_from_db()
        assert invoice.paid_amount_inr == Decimal("7500.00")
        assert invoice.due_amount_inr == Decimal("0.00")
        assert invoice.status == StudentFeeInvoice.Status.CLEARED

        # Replaying same webhook event -> 200 OK idempotent replay, no double-credit
        replay_res = api_client.post(
            WEBHOOK_URL,
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=valid_sig,
        )
        assert replay_res.status_code == 200
        assert replay_res.data["idempotent_replay"] is True
        assert replay_res.data["receipt_id"] == ok_res.data["receipt_id"]
        assert FeeReceipt.objects.filter(invoice=invoice).count() == 1


@pytest.mark.django_db
class TestPaymentIsolationAndRBAC:
    def test_two_school_and_two_branch_isolation(self, api_client, saas_ecosystem):
        school_a = saas_ecosystem["school_a"]
        school_b = saas_ecosystem["school_b"]
        branch_a1 = saas_ecosystem["branch_a1"]
        branch_b1 = saas_ecosystem["branch_b1"]
        admin_a = saas_ecosystem["school_admin_a"]
        admin_b = saas_ecosystem["school_admin_b"]

        branch_a2 = Branch.objects.create(
            school=school_a,
            code="CMP-02",
            name="Springfield West Campus",
            city="New Delhi",
            is_primary=False,
        )

        inv_a1 = _create_invoice(
            school=school_a,
            branch=branch_a1,
            invoice_number="SYN-ISO-A1",
            net_amount=Decimal("5000.00"),
        )
        inv_a2 = _create_invoice(
            school=school_a,
            branch=branch_a2,
            invoice_number="SYN-ISO-A2",
            net_amount=Decimal("6000.00"),
        )
        inv_b1 = _create_invoice(
            school=school_b,
            branch=branch_b1,
            invoice_number="SYN-ISO-B1",
            net_amount=Decimal("7000.00"),
        )

        # Admin A in Branch A1 creates & settles order in Branch A1
        api_client.force_authenticate(user=admin_a)
        hdr_a1 = _auth_headers(school_a, branch_a1)
        hdr_a2 = _auth_headers(school_a, branch_a2)

        o_a1_id = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(inv_a1.id), "amount_inr": "5000.00", "provider": "razorpay"},
            format="json",
            **hdr_a1,
        ).data["order"]["id"]
        api_client.post(
            f"{ORDERS_URL}{o_a1_id}/simulate/", {"outcome": "succeeded"}, format="json", **hdr_a1
        )

        # Admin A in Branch A1 CANNOT create order for Branch A2's invoice (branch isolation fix)
        cross_branch_create = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(inv_a2.id), "amount_inr": "2000.00", "provider": "razorpay"},
            format="json",
            **hdr_a1,
        )
        assert cross_branch_create.status_code == 404

        # Admin A in Branch A1 CANNOT create order for School B's invoice
        cross_school_create = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(inv_b1.id), "amount_inr": "2000.00", "provider": "razorpay"},
            format="json",
            **hdr_a1,
        )
        assert cross_school_create.status_code == 404

        # Admin A in Branch A2 creates order for Branch A2
        o_a2_id = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(inv_a2.id), "amount_inr": "6000.00", "provider": "cashfree"},
            format="json",
            **hdr_a2,
        ).data["order"]["id"]

        # Branch A1 list & reconciliation MUST NOT see Branch A2's order, and vice versa
        list_a1 = api_client.get(ORDERS_URL, **hdr_a1)
        assert {o["id"] for o in list_a1.data["orders"]} == {o_a1_id}
        list_a2 = api_client.get(ORDERS_URL, **hdr_a2)
        assert {o["id"] for o in list_a2.data["orders"]} == {o_a2_id}

        # Branch A2 actor CANNOT simulate, reconcile, or refund Branch A1's order
        assert (
            api_client.post(
                f"{ORDERS_URL}{o_a1_id}/reconcile/", {}, format="json", **hdr_a2
            ).status_code
            == 404
        )
        assert (
            api_client.post(
                REFUNDS_URL,
                {"order_id": o_a1_id, "amount_inr": "1000.00", "reason": "Cross branch test"},
                format="json",
                **hdr_a2,
            ).status_code
            == 404
        )
        assert (
            api_client.post(
                f"{ORDERS_URL}{o_a2_id}/simulate/",
                {"outcome": "succeeded"},
                format="json",
                **hdr_a1,
            ).status_code
            == 404
        )

        # School B admin sees zero School A orders and cannot touch School A orders
        api_client.force_authenticate(user=admin_b)
        hdr_b1 = _auth_headers(school_b, branch_b1)
        assert api_client.get(ORDERS_URL, **hdr_b1).data["orders"] == []
        assert (
            api_client.post(
                f"{ORDERS_URL}{o_a1_id}/reconcile/", {}, format="json", **hdr_b1
            ).status_code
            == 404
        )
        assert (
            api_client.post(
                REFUNDS_URL,
                {"order_id": o_a1_id, "amount_inr": "1000.00", "reason": "Cross school test"},
                format="json",
                **hdr_b1,
            ).status_code
            == 404
        )

    def test_unauthorized_roles_denied_and_scoped_staff_enforced(
        self, api_client, saas_ecosystem
    ):
        school_a = saas_ecosystem["school_a"]
        tenant = saas_ecosystem["tenant"]
        branch_a1 = saas_ecosystem["branch_a1"]
        staff_a = saas_ecosystem["staff_a"]
        m_staff_a = saas_ecosystem["m_staff_a"]

        branch_a2 = Branch.objects.create(
            school=school_a,
            code="CMP-03",
            name="Springfield East Campus",
            city="New Delhi",
            is_primary=False,
        )

        student_user = User.objects.create_user(
            email="syn.student@example.edu.in",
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
            email="syn.parent@example.edu.in",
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
            invoice_number="SYN-RBAC-01",
            net_amount=Decimal("4000.00"),
        )
        hdr_a1 = _auth_headers(school_a, branch_a1)
        hdr_a2 = _auth_headers(school_a, branch_a2)

        # STUDENT, PARENT, and unscoped TEACHER must all receive 403 across all endpoints
        for denied_user in (student_user, parent_user, staff_a):
            api_client.force_authenticate(user=denied_user)
            assert api_client.get(ORDERS_URL, **hdr_a1).status_code == 403
            assert (
                api_client.post(
                    ORDERS_URL,
                    {"invoice_id": str(invoice.id), "amount_inr": "1000.00"},
                    format="json",
                    **hdr_a1,
                ).status_code
                == 403
            )
            assert api_client.get(RECONCILIATION_URL, **hdr_a1).status_code == 403
            assert api_client.get(REFUNDS_URL, **hdr_a1).status_code == 403

        # Grant TEACHER scoped FEES_FINANCE responsibility restricted to branch_a1
        StaffResponsibilityAssignment.objects.create(
            school=school_a,
            membership=m_staff_a,
            work_division=WorkDivision.FEES_FINANCE,
            submodule_code="*",
            actions=["view", "create"],
            branch_ids=[str(branch_a1.id)],
        )

        api_client.force_authenticate(user=staff_a)
        # Allowed in branch_a1
        ok_create = api_client.post(
            ORDERS_URL,
            {"invoice_id": str(invoice.id), "amount_inr": "1000.00", "provider": "sandbox_upi"},
            format="json",
            **hdr_a1,
        )
        assert ok_create.status_code == 201
        assert api_client.get(RECONCILIATION_URL, **hdr_a1).status_code == 200

        # Denied in branch_a2 (outside staff branch scope)
        assert api_client.get(ORDERS_URL, **hdr_a2).status_code == 403
        assert api_client.get(RECONCILIATION_URL, **hdr_a2).status_code == 403
