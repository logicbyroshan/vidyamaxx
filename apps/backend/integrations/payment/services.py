"""
VidyaFloww Payment Gateway Sandbox Simulation, Failure Recovery,
Reconciliation, Refunds & Signed Webhook Services

All sandbox operations are 100% local and deterministic — no outbound network
requests are ever issued in sandbox mode.
"""

import hashlib
import hmac
import logging
import os
import uuid
from decimal import Decimal
from typing import Any, Dict, Optional, Tuple
from urllib.parse import quote

import requests

from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.db.models.functions import Coalesce
from django.http import Http404
from django.utils import timezone
from rest_framework import status

from common.exceptions import ConflictError, ForbiddenActionError, VidyaFlowError
from core.users.models import Membership, UserType
from modules.finance.models import FeeReceipt, FeeTransaction, StudentFeeInvoice
from modules.finance.services import (
    _sync_student_fee_summary,
    collect_fee_payment,
    reverse_fee_receipt,
)
from platform_services.audit.services import record_audit_event

from .models import PaymentGatewayOrder, PaymentRefundRecord

logger = logging.getLogger("vidyafloww.integrations.payment")

PROVIDER_SANDBOX_MODE_LABELS = {
    PaymentGatewayOrder.Provider.RAZORPAY: "Razorpay Sandbox",
    PaymentGatewayOrder.Provider.CASHFREE: "Cashfree Sandbox",
    PaymentGatewayOrder.Provider.SANDBOX_UPI: "Sandbox UPI",
}


def razorpay_test_mode_enabled() -> bool:
    """
    Return True when Razorpay Test Mode (rzp_test_*) is enabled via Django settings
    or environment variable RAZORPAY_TEST_MODE_ENABLED (default False).
    """
    setting_val = getattr(settings, "RAZORPAY_TEST_MODE_ENABLED", None)
    if setting_val is not None:
        if isinstance(setting_val, bool):
            return setting_val
        return str(setting_val).strip().lower() in {"1", "true", "yes", "on"}
    if getattr(settings, "RAZORPAY_PROVIDER_TEST_MODE", False):
        return True
    env_val = os.getenv("RAZORPAY_TEST_MODE_ENABLED", "")
    return env_val.strip().lower() in {"1", "true", "yes", "on"}


def _get_razorpay_test_credentials() -> Tuple[str, str]:
    """
    Resolve and strictly validate Razorpay test credentials.
    Rejects live (rzp_live_*) or non-test keys so live charges can never happen.
    """
    key_id = (
        getattr(settings, "RAZORPAY_KEY_ID", None)
        or os.getenv("RAZORPAY_KEY_ID", "")
    ).strip()
    key_secret = (
        getattr(settings, "RAZORPAY_KEY_SECRET", None)
        or os.getenv("RAZORPAY_KEY_SECRET", "")
    ).strip()
    if not key_id or not key_secret:
        raise VidyaFlowError(
            message="Razorpay test credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are required.",
            code="RAZORPAY_TEST_NOT_CONFIGURED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if not key_id.startswith("rzp_test_"):
        raise VidyaFlowError(
            message=(
                "Live or non-test Razorpay keys are strictly forbidden in test mode. "
                "Only 'rzp_test_*' keys are permitted."
            ),
            code="LIVE_KEY_FORBIDDEN_IN_TEST_MODE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return key_id, key_secret


def verify_razorpay_signature(
    raw_body: bytes, signature: str, secret: str | None = None
) -> bool:
    """Verify Razorpay X-Razorpay-Signature HMAC-SHA256 digest using constant-time compare."""
    webhook_secret = (
        secret
        or getattr(settings, "RAZORPAY_WEBHOOK_SECRET", None)
        or os.getenv("RAZORPAY_WEBHOOK_SECRET", "")
    )
    if not webhook_secret or not signature:
        return False
    expected = hmac.new(
        webhook_secret.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


def verify_cashfree_signature(
    timestamp: str, raw_body: bytes, signature: str, secret: str | None = None
) -> bool:
    """Verify Cashfree webhook signature (HMAC-SHA256 over timestamp + body)."""
    webhook_secret = (
        secret
        or getattr(settings, "CASHFREE_WEBHOOK_SECRET", None)
        or os.getenv("CASHFREE_WEBHOOK_SECRET", "")
    )
    if not webhook_secret or not signature:
        return False
    signed_payload = timestamp.encode("utf-8") + raw_body
    expected = hmac.new(
        webhook_secret.encode("utf-8"), signed_payload, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


def create_payment_order(
    *,
    invoice_number: str,
    amount_inr: Decimal,
    currency: str = "INR",
    provider: str = "razorpay",
    sandbox: bool = True,
) -> Tuple[Dict[str, Any], bool]:
    """
    Generate a local deterministic sandbox order payload.
    Never performs outbound HTTP requests when `sandbox=True` (the default).
    """
    amount_dec = Decimal(str(amount_inr)).quantize(Decimal("0.01"))
    amount_paise = int((amount_dec * Decimal("100")).quantize(Decimal("1")))

    if not sandbox:
        if provider != PaymentGatewayOrder.Provider.RAZORPAY:
            raise VidyaFlowError(
                message="Only Razorpay is supported for non-sandbox test checkout orders.",
                code="UNSUPPORTED_TEST_PROVIDER",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        key_id, key_secret = _get_razorpay_test_credentials()
        import requests

        try:
            resp = requests.post(
                "https://api.razorpay.com/v1/orders",
                auth=(key_id, key_secret),
                json={
                    "amount": amount_paise,
                    "currency": currency,
                    "receipt": invoice_number[:40],
                    "payment_capture": 1,
                },
                timeout=10,
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.RequestException as exc:
            logger.warning("Razorpay test order creation failed: %s", exc)
            raise VidyaFlowError(
                message="Unable to create order with Razorpay test gateway.",
                code="RAZORPAY_GATEWAY_ERROR",
                status_code=status.HTTP_502_BAD_GATEWAY,
            ) from exc

        return {
            "provider": "razorpay",
            "mode": "razorpay_test",
            "order_id": data["id"],
            "amount_inr": f"{amount_dec:.2f}",
            "amount_paise": amount_paise,
            "currency": currency,
            "key_id": key_id,
        }, True

    sandbox_order_id = f"order_sandbox_{uuid.uuid4().hex[:14]}"
    logger.info(
        "Payment order generated in local sandbox mode invoice=%s provider=%s order=%s",
        invoice_number,
        provider,
        sandbox_order_id,
    )
    return {
        "provider": provider,
        "mode": "sandbox",
        "order_id": sandbox_order_id,
        "amount_inr": f"{amount_dec:.2f}",
        "amount_paise": amount_paise,
        "currency": currency,
    }, False


def _recalculate_invoice_balance(invoice: StudentFeeInvoice) -> None:
    total_payable = (invoice.net_assessed_fee_inr or Decimal("0.00")) + (
        invoice.late_fine_inr or Decimal("0.00")
    )
    invoice.due_amount_inr = max(
        Decimal("0.00"), total_payable - (invoice.paid_amount_inr or Decimal("0.00"))
    )
    today = timezone.localdate()
    if invoice.due_amount_inr <= Decimal("0.00"):
        invoice.status = StudentFeeInvoice.Status.CLEARED
    elif (
        (invoice.due_date is not None and today > invoice.due_date)
        or (invoice.late_fine_inr and invoice.late_fine_inr > Decimal("0.00"))
    ):
        invoice.status = StudentFeeInvoice.Status.OVERDUE
    else:
        invoice.status = StudentFeeInvoice.Status.PENDING
    invoice.save(update_fields=["paid_amount_inr", "due_amount_inr", "status", "updated_at"])

    if invoice.student_id:
        _sync_student_fee_summary(invoice.student)


def _actor_fields(actor_membership) -> Tuple[Optional[uuid.UUID], str, str]:
    if not actor_membership:
        return None, "Payment Sandbox", "SYSTEM"
    return (
        actor_membership.user_id,
        actor_membership.user.full_name,
        actor_membership.user_type,
    )


def _validate_payable_invoice_and_amount(
    invoice: StudentFeeInvoice, amount_inr: Decimal
) -> Decimal:
    amount_dec = Decimal(str(amount_inr)).quantize(Decimal("0.01"))
    if amount_dec <= Decimal("0.00"):
        raise VidyaFlowError(
            message="Order amount must be greater than zero.",
            code="INVALID_AMOUNT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if (
        invoice.due_amount_inr <= Decimal("0.00")
        or invoice.status == StudentFeeInvoice.Status.CLEARED
    ):
        raise VidyaFlowError(
            message=f"Invoice '{invoice.invoice_number}' is already cleared with zero due balance.",
            code="INVOICE_ALREADY_PAID",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if amount_dec > invoice.due_amount_inr:
        raise VidyaFlowError(
            message=(
                f"Order amount ({amount_dec}) exceeds invoice due balance "
                f"({invoice.due_amount_inr})."
            ),
            code="OVERPAYMENT_NOT_ALLOWED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return amount_dec


@transaction.atomic
def create_razorpay_test_order(
    *,
    school,
    branch,
    actor_membership,
    invoice_id,
    amount_inr: Decimal,
    provider: str = PaymentGatewayOrder.Provider.RAZORPAY,
    currency: str = "INR",
    idempotency_key: str = "",
) -> Tuple[PaymentGatewayOrder, str, bool]:
    """
    Atomically validates test-mode credentials (rzp_test_* only), school+branch
    ownership, and invoice due balance, then creates a Razorpay test order and
    persists a PaymentGatewayOrder (is_sandbox=False, status='created').
    Returns (order, key_id, created).
    """
    key_id, _key_secret = _get_razorpay_test_credentials()
    branch_id = branch.id if branch else None
    clean_idem = (idempotency_key or "").strip()

    if clean_idem:
        existing = (
            PaymentGatewayOrder.objects.for_school(school.id)
            .select_related("invoice", "receipt")
            .prefetch_related("refunds")
            .filter(idempotency_key=clean_idem)
            .first()
        )
        if existing:
            if (
                branch_id is not None
                and existing.branch_id is not None
                and existing.branch_id != branch_id
            ):
                raise ConflictError(
                    message="Idempotency key already used in a different branch scope.",
                    code="IDEMPOTENCY_SCOPE_CONFLICT",
                )
            return existing, key_id, False

    invoice = (
        StudentFeeInvoice.objects.select_for_update()
        .for_school(school.id)
        .for_branch(branch_id)
        .filter(id=invoice_id)
        .first()
    )
    if not invoice:
        raise Http404("Invoice not found in active school and branch scope.")

    amount_dec = _validate_payable_invoice_and_amount(invoice, amount_inr)

    order_payload, _is_live = create_payment_order(
        invoice_number=invoice.invoice_number,
        amount_inr=amount_dec,
        currency=currency,
        provider=provider,
        sandbox=False,
    )

    actor_id, actor_name, actor_role = _actor_fields(actor_membership)
    order = PaymentGatewayOrder.objects.create(
        school=school,
        branch=invoice.branch or branch,
        created_by_id=actor_id,
        updated_by_id=actor_id,
        invoice=invoice,
        provider=provider,
        provider_order_id=order_payload["order_id"],
        amount_inr=amount_dec,
        currency=currency,
        is_sandbox=False,
        status=PaymentGatewayOrder.Status.CREATED,
        reconciliation_status=PaymentGatewayOrder.ReconciliationStatus.PENDING,
        attempt_count=1,
        idempotency_key=clean_idem,
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_role,
        category="Finance",
        action="PAYMENT_TEST_ORDER_CREATED",
        target_type="PaymentGatewayOrder",
        target_id=str(order.id),
        metadata={
            "provider_order_id": order.provider_order_id,
            "provider": order.provider,
            "invoice_number": invoice.invoice_number,
            "amount_inr": f"{order.amount_inr:.2f}",
            "is_sandbox": False,
            "mode": "razorpay_test",
        },
    )
    return order, key_id, True


@transaction.atomic
def verify_and_settle_razorpay_test_checkout(
    *,
    school,
    branch,
    actor_membership,
    order_id,
    razorpay_order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str,
) -> Tuple[PaymentGatewayOrder, FeeReceipt, bool]:
    """
    Verifies Razorpay Checkout HMAC-SHA256 signature for a test-mode order,
    settles the invoice idempotently via collect_fee_payment, updates
    PaymentGatewayOrder, and records PAYMENT_TEST_CHECKOUT_VERIFIED audit event.
    Returns (order, receipt, idempotent_replay).
    """
    branch_id = branch.id if branch else None
    order = (
        PaymentGatewayOrder.objects.select_for_update()
        .for_school(school.id)
        .for_branch(branch_id)
        .select_related("invoice", "receipt")
        .filter(id=order_id)
        .first()
    )
    if not order:
        raise Http404("Payment order not found in active school and branch scope.")

    clean_rzp_order_id = (razorpay_order_id or "").strip()
    clean_rzp_payment_id = (razorpay_payment_id or "").strip()
    clean_signature = (razorpay_signature or "").strip()

    if clean_rzp_order_id != order.provider_order_id:
        raise VidyaFlowError(
            message="Razorpay order ID does not match this payment order.",
            code="ORDER_ID_MISMATCH",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    key_id, key_secret = _get_razorpay_test_credentials()
    signed_payload = f"{clean_rzp_order_id}|{clean_rzp_payment_id}".encode("utf-8")
    expected_sig = hmac.new(
        key_secret.encode("utf-8"), signed_payload, hashlib.sha256
    ).hexdigest()
    if not clean_signature or not hmac.compare_digest(expected_sig, clean_signature):
        raise ForbiddenActionError(
            message="Invalid Razorpay checkout signature.",
            code="INVALID_CHECKOUT_SIGNATURE",
        )

    if order.status == PaymentGatewayOrder.Status.PAID and order.receipt_id:
        return order, order.receipt, True

    if order.status in {
        PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
        PaymentGatewayOrder.Status.REFUNDED,
    }:
        raise ConflictError(
            message="Cannot settle an order that has already been refunded.",
            code="ORDER_ALREADY_REFUNDED",
        )

    try:
        provider_response = requests.get(
            f"https://api.razorpay.com/v1/payments/{quote(clean_rzp_payment_id, safe='')}",
            auth=(key_id, key_secret),
            timeout=10,
        )
        provider_response.raise_for_status()
        payment = provider_response.json()
    except (requests.RequestException, ValueError) as exc:
        raise VidyaFlowError(
            message="Could not verify the payment with Razorpay. Try again later.",
            code="PAYMENT_PROVIDER_UNAVAILABLE",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from exc

    if not isinstance(payment, dict) or (
        payment.get("id") != clean_rzp_payment_id
        or payment.get("order_id") != order.provider_order_id
        or payment.get("status") != "captured"
        or payment.get("amount") != int(order.amount_inr * 100)
        or payment.get("currency") != order.currency
    ):
        raise ConflictError(
            message="Razorpay has not confirmed a matching captured payment.",
            code="PAYMENT_CAPTURE_NOT_CONFIRMED",
        )

    invoice = StudentFeeInvoice.objects.select_for_update().get(pk=order.invoice_id)
    if order.amount_inr > invoice.due_amount_inr:
        raise VidyaFlowError(
            message=(
                f"Order amount ({order.amount_inr}) exceeds current invoice due balance "
                f"({invoice.due_amount_inr})."
            ),
            code="OVERPAYMENT_NOT_ALLOWED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    actor_id, actor_name, actor_role = _actor_fields(actor_membership)
    suffix = clean_rzp_payment_id[-12:].upper() if len(clean_rzp_payment_id) >= 4 else str(order.id).replace("-", "")[:12].upper()
    receipt_num = f"GW-RZP-{suffix}"

    receipt, created = collect_fee_payment(
        invoice=invoice,
        actor_membership=actor_membership,
        amount_inr=order.amount_inr,
        receipt_number=receipt_num,
        payment_mode="Razorpay Test Checkout",
        period_label="Razorpay Test Checkout Settlement",
        idempotency_key=f"razorpay-test-order:{order.id}",
    )

    order.provider_payment_id = clean_rzp_payment_id[:100]
    order.receipt = receipt
    order.status = PaymentGatewayOrder.Status.PAID
    order.settled_at = order.settled_at or timezone.now()
    order.failure_code = ""
    order.failure_reason = ""
    order.updated_by_id = actor_id
    order.save(
        update_fields=[
            "provider_payment_id",
            "receipt",
            "status",
            "settled_at",
            "failure_code",
            "failure_reason",
            "updated_by_id",
            "updated_at",
        ]
    )
    order.invoice = invoice

    if created:
        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=actor_id,
            actor_name=actor_name,
            actor_role_label=actor_role,
            category="Finance",
            action="PAYMENT_TEST_CHECKOUT_VERIFIED",
            target_type="PaymentGatewayOrder",
            target_id=str(order.id),
            metadata={
                "provider_order_id": order.provider_order_id,
                "provider_payment_id": order.provider_payment_id,
                "receipt_number": receipt.receipt_number,
                "amount_inr": f"{order.amount_inr:.2f}",
                "mode": "razorpay_test",
            },
        )
    return order, receipt, not created


@transaction.atomic
def create_sandbox_payment_order(
    *,
    school,
    branch,
    actor_membership,
    invoice_id,
    amount_inr: Decimal,
    provider: str = PaymentGatewayOrder.Provider.RAZORPAY,
    currency: str = "INR",
    idempotency_key: str = "",
) -> Tuple[PaymentGatewayOrder, bool]:
    """
    Atomically validates school+branch ownership and invoice due balance, then
    persists a local sandbox PaymentGatewayOrder without any external HTTP call.
    """
    branch_id = branch.id if branch else None
    clean_idem = (idempotency_key or "").strip()

    if clean_idem:
        existing = (
            PaymentGatewayOrder.objects.for_school(school.id)
            .select_related("invoice", "receipt")
            .prefetch_related("refunds")
            .filter(idempotency_key=clean_idem)
            .first()
        )
        if existing:
            if (
                branch_id is not None
                and existing.branch_id is not None
                and existing.branch_id != branch_id
            ):
                raise ConflictError(
                    message="Idempotency key already used in a different branch scope.",
                    code="IDEMPOTENCY_SCOPE_CONFLICT",
                )
            return existing, False

    invoice = (
        StudentFeeInvoice.objects.select_for_update()
        .for_school(school.id)
        .for_branch(branch_id)
        .filter(id=invoice_id)
        .first()
    )
    if not invoice:
        raise Http404("Invoice not found in active school and branch scope.")

    amount_dec = Decimal(str(amount_inr)).quantize(Decimal("0.01"))
    if amount_dec <= Decimal("0.00"):
        raise VidyaFlowError(
            message="Order amount must be greater than zero.",
            code="INVALID_AMOUNT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if invoice.due_amount_inr <= Decimal("0.00") or invoice.status == StudentFeeInvoice.Status.CLEARED:
        raise VidyaFlowError(
            message=f"Invoice '{invoice.invoice_number}' is already cleared with zero due balance.",
            code="INVOICE_ALREADY_PAID",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if amount_dec > invoice.due_amount_inr:
        raise VidyaFlowError(
            message=f"Order amount ({amount_dec}) exceeds invoice due balance ({invoice.due_amount_inr}).",
            code="OVERPAYMENT_NOT_ALLOWED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    order_payload, _is_live = create_payment_order(
        invoice_number=invoice.invoice_number,
        amount_inr=amount_dec,
        currency=currency,
        provider=provider,
        sandbox=True,
    )

    actor_id, actor_name, actor_role = _actor_fields(actor_membership)
    order = PaymentGatewayOrder.objects.create(
        school=school,
        branch=invoice.branch or branch,
        created_by_id=actor_id,
        updated_by_id=actor_id,
        invoice=invoice,
        provider=provider,
        provider_order_id=order_payload["order_id"],
        amount_inr=amount_dec,
        currency=currency,
        is_sandbox=True,
        status=PaymentGatewayOrder.Status.CREATED,
        reconciliation_status=PaymentGatewayOrder.ReconciliationStatus.PENDING,
        attempt_count=1,
        idempotency_key=clean_idem,
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_role,
        category="Finance",
        action="PAYMENT_SANDBOX_ORDER_CREATED",
        target_type="PaymentGatewayOrder",
        target_id=str(order.id),
        metadata={
            "provider_order_id": order.provider_order_id,
            "provider": order.provider,
            "invoice_number": invoice.invoice_number,
            "amount_inr": f"{order.amount_inr:.2f}",
            "is_sandbox": True,
        },
    )
    return order, True


@transaction.atomic
def simulate_sandbox_order_outcome(
    *,
    school,
    branch,
    actor_membership,
    order_id,
    outcome: str,
    failure_code: str = "",
    failure_reason: str = "",
    payment_mode: str = "",
) -> Tuple[PaymentGatewayOrder, Optional[FeeReceipt], bool]:
    """
    Atomically simulates local sandbox checkout transitions:
      - 'succeeded': settles CREATED order -> posts idempotent FeeReceipt -> marks PAID
      - 'failed': transitions CREATED order -> FAILED (invoice balance untouched)
      - 'retry': recovers FAILED order -> CREATED & increments attempt_count
    Returns (order, receipt, idempotent_replay).
    """
    branch_id = branch.id if branch else None
    order = (
        PaymentGatewayOrder.objects.select_for_update()
        .for_school(school.id)
        .for_branch(branch_id)
        .select_related("invoice", "receipt")
        .filter(id=order_id)
        .first()
    )
    if not order:
        raise Http404("Payment order not found in active school and branch scope.")

    actor_id, actor_name, actor_role = _actor_fields(actor_membership)

    if outcome == "succeeded":
        if order.status == PaymentGatewayOrder.Status.PAID and order.receipt_id:
            return order, order.receipt, True

        if order.status in {
            PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
            PaymentGatewayOrder.Status.REFUNDED,
        }:
            raise ConflictError(
                message="Cannot settle an order that has already been refunded.",
                code="ORDER_ALREADY_REFUNDED",
            )

        if order.status == PaymentGatewayOrder.Status.FAILED:
            raise ConflictError(
                message="Failed order must be retried before settling.",
                code="ORDER_FAILED_RETRY_REQUIRED",
            )

        invoice = StudentFeeInvoice.objects.select_for_update().get(pk=order.invoice_id)
        if order.amount_inr > invoice.due_amount_inr:
            raise VidyaFlowError(
                message=(
                    f"Order amount ({order.amount_inr}) exceeds current invoice due balance "
                    f"({invoice.due_amount_inr})."
                ),
                code="OVERPAYMENT_NOT_ALLOWED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        resolved_mode = (
            payment_mode.strip()
            or PROVIDER_SANDBOX_MODE_LABELS.get(order.provider, "Sandbox Online")
        )
        receipt_num = f"GW-SBX-{str(order.id).replace('-', '')[:12].upper()}"
        provider_payment_id = (
            order.provider_payment_id
            or f"pay_sandbox_{str(order.id).replace('-', '')[:14]}"
        )

        receipt, created = collect_fee_payment(
            invoice=invoice,
            actor_membership=actor_membership,
            amount_inr=order.amount_inr,
            receipt_number=receipt_num,
            payment_mode=resolved_mode,
            period_label="Local Sandbox Gateway Settlement",
            idempotency_key=f"sandbox-order:{order.id}",
        )

        order.provider_payment_id = provider_payment_id
        order.receipt = receipt
        order.status = PaymentGatewayOrder.Status.PAID
        order.settled_at = order.settled_at or timezone.now()
        order.failure_code = ""
        order.failure_reason = ""
        order.updated_by_id = actor_id
        order.save(
            update_fields=[
                "provider_payment_id",
                "receipt",
                "status",
                "settled_at",
                "failure_code",
                "failure_reason",
                "updated_by_id",
                "updated_at",
            ]
        )
        order.invoice = invoice

        if created:
            record_audit_event(
                school_id=school.id,
                tenant_id=school.tenant_id,
                actor_user_id=actor_id,
                actor_name=actor_name,
                actor_role_label=actor_role,
                category="Finance",
                action="PAYMENT_SANDBOX_SETTLED",
                target_type="PaymentGatewayOrder",
                target_id=str(order.id),
                metadata={
                    "provider_order_id": order.provider_order_id,
                    "provider_payment_id": provider_payment_id,
                    "receipt_number": receipt.receipt_number,
                    "amount_inr": f"{order.amount_inr:.2f}",
                    "attempt_count": order.attempt_count,
                },
            )
        return order, receipt, not created

    if outcome == "failed":
        if order.status != PaymentGatewayOrder.Status.CREATED:
            raise ConflictError(
                message=f"Cannot mark order in '{order.status}' state as failed.",
                code="INVALID_ORDER_STATE",
            )

        clean_code = (failure_code or "").strip()[:64] or "SANDBOX_DECLINED"
        clean_reason = (
            (failure_reason or "").strip()[:255]
            or "Simulated checkout decline in local sandbox"
        )
        order.status = PaymentGatewayOrder.Status.FAILED
        order.failure_code = clean_code
        order.failure_reason = clean_reason
        order.updated_by_id = actor_id
        order.save(
            update_fields=[
                "status",
                "failure_code",
                "failure_reason",
                "updated_by_id",
                "updated_at",
            ]
        )

        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=actor_id,
            actor_name=actor_name,
            actor_role_label=actor_role,
            category="Finance",
            action="PAYMENT_SANDBOX_FAILED",
            target_type="PaymentGatewayOrder",
            target_id=str(order.id),
            status="Warning",
            metadata={
                "provider_order_id": order.provider_order_id,
                "failure_code": clean_code,
                "failure_reason": clean_reason,
                "attempt_count": order.attempt_count,
            },
        )
        return order, None, False

    if outcome == "retry":
        if order.status != PaymentGatewayOrder.Status.FAILED:
            raise ConflictError(
                message="Only failed orders can be retried.",
                code="ORDER_NOT_FAILED",
            )

        invoice = StudentFeeInvoice.objects.select_for_update().get(pk=order.invoice_id)
        if order.amount_inr > invoice.due_amount_inr:
            raise VidyaFlowError(
                message=(
                    f"Cannot retry order: amount ({order.amount_inr}) exceeds current invoice due "
                    f"balance ({invoice.due_amount_inr})."
                ),
                code="OVERPAYMENT_NOT_ALLOWED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        order.status = PaymentGatewayOrder.Status.CREATED
        order.attempt_count = int(order.attempt_count) + 1
        order.failure_code = ""
        order.failure_reason = ""
        order.updated_by_id = actor_id
        order.save(
            update_fields=[
                "status",
                "attempt_count",
                "failure_code",
                "failure_reason",
                "updated_by_id",
                "updated_at",
            ]
        )

        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=actor_id,
            actor_name=actor_name,
            actor_role_label=actor_role,
            category="Finance",
            action="PAYMENT_SANDBOX_RETRIED",
            target_type="PaymentGatewayOrder",
            target_id=str(order.id),
            metadata={
                "provider_order_id": order.provider_order_id,
                "attempt_count": order.attempt_count,
            },
        )
        return order, None, False

    raise VidyaFlowError(
        message=f"Unsupported sandbox simulation outcome '{outcome}'.",
        code="INVALID_SIMULATION_OUTCOME",
        status_code=status.HTTP_400_BAD_REQUEST,
    )


@transaction.atomic
def reconcile_payment_order(
    *,
    school,
    branch,
    actor_membership,
    order_id,
) -> PaymentGatewayOrder:
    """
    Verifies a settled/refunded PaymentGatewayOrder against its linked FeeReceipt
    and processed PaymentRefundRecords, marking it 'matched' or 'discrepancy'.
    """
    branch_id = branch.id if branch else None
    order = (
        PaymentGatewayOrder.objects.select_for_update()
        .for_school(school.id)
        .for_branch(branch_id)
        .select_related("invoice", "receipt")
        .filter(id=order_id)
        .first()
    )
    if not order:
        raise Http404("Payment order not found in active school and branch scope.")

    if order.status in {
        PaymentGatewayOrder.Status.CREATED,
        PaymentGatewayOrder.Status.FAILED,
    }:
        raise VidyaFlowError(
            message="Only settled or refunded payment orders can be reconciled.",
            code="ORDER_NOT_SETTLED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    total_refunded = (
        order.refunds.filter(status=PaymentRefundRecord.Status.PROCESSED).aggregate(
            total=Coalesce(Sum("amount_inr"), Decimal("0.00"))
        )["total"]
    )
    total_refunded = Decimal(str(total_refunded)).quantize(Decimal("0.01"))
    receipt = order.receipt

    discrepancy_reason = ""
    if receipt is None:
        discrepancy_reason = "No linked FeeReceipt found for settled gateway order."
    elif receipt.school_id != order.school_id or receipt.invoice_id != order.invoice_id:
        discrepancy_reason = "Linked FeeReceipt does not match order school or invoice."
    elif receipt.amount_inr != order.amount_inr:
        discrepancy_reason = (
            f"Amount mismatch: order is {order.amount_inr:.2f} INR but receipt "
            f"{receipt.receipt_number} is {receipt.amount_inr:.2f} INR."
        )
    elif (
        order.status == PaymentGatewayOrder.Status.PAID
        and receipt.status == FeeReceipt.Status.REVERSED
    ):
        discrepancy_reason = (
            f"Receipt {receipt.receipt_number} is reversed without a corresponding gateway refund."
        )
    elif (
        order.status == PaymentGatewayOrder.Status.PARTIALLY_REFUNDED
        and receipt.status != FeeReceipt.Status.ISSUED
    ):
        discrepancy_reason = (
            f"Partially refunded order expects active receipt, found {receipt.status}."
        )
    elif order.status == PaymentGatewayOrder.Status.REFUNDED and (
        total_refunded != order.amount_inr or receipt.status != FeeReceipt.Status.REVERSED
    ):
        discrepancy_reason = (
            "Fully refunded order does not align with receipt reversal state or refunded total."
        )

    actor_id, actor_name, actor_role = _actor_fields(actor_membership)
    now = timezone.now()

    if discrepancy_reason:
        order.reconciliation_status = PaymentGatewayOrder.ReconciliationStatus.DISCREPANCY
        order.reconciliation_notes = discrepancy_reason[:255]
        audit_status = "Warning"
    else:
        net_inr = max(Decimal("0.00"), order.amount_inr - total_refunded)
        order.reconciliation_status = PaymentGatewayOrder.ReconciliationStatus.MATCHED
        order.reconciliation_notes = (
            f"Matched with receipt {receipt.receipt_number} "
            f"(settled {order.amount_inr:.2f}, refunded {total_refunded:.2f}, net {net_inr:.2f} INR)."
        )[:255]
        audit_status = "Success"

    order.reconciled_at = now
    order.updated_by_id = actor_id
    order.save(
        update_fields=[
            "reconciliation_status",
            "reconciliation_notes",
            "reconciled_at",
            "updated_by_id",
            "updated_at",
        ]
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_role,
        category="Finance",
        action="PAYMENT_RECONCILED",
        target_type="PaymentGatewayOrder",
        target_id=str(order.id),
        status=audit_status,
        metadata={
            "provider_order_id": order.provider_order_id,
            "reconciliation_status": order.reconciliation_status,
            "reconciliation_notes": order.reconciliation_notes,
            "receipt_number": receipt.receipt_number if receipt else "",
        },
    )
    return order


def _lookup_existing_refund_by_idempotency(
    *, school_id, branch_id, clean_idem: str
) -> Optional[PaymentRefundRecord]:
    if not clean_idem:
        return None
    existing_refund = (
        PaymentRefundRecord.objects.for_school(school_id)
        .select_related("order", "order__invoice", "receipt")
        .filter(idempotency_key=clean_idem)
        .first()
    )
    if existing_refund:
        if (
            branch_id is not None
            and existing_refund.branch_id is not None
            and existing_refund.branch_id != branch_id
        ):
            raise ConflictError(
                message="Refund idempotency key already used in a different branch scope.",
                code="IDEMPOTENCY_SCOPE_CONFLICT",
            )
    return existing_refund


def _validate_refund_request(
    *,
    order: PaymentGatewayOrder,
    amount_inr: Decimal,
    reason: str,
) -> Tuple[Decimal, str, Decimal]:
    if order.status not in {
        PaymentGatewayOrder.Status.PAID,
        PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
    }:
        raise ConflictError(
            message=f"Cannot refund order in '{order.status}' state.",
            code="ORDER_NOT_REFUNDABLE",
        )

    clean_reason = (reason or "").strip()
    if not clean_reason:
        raise VidyaFlowError(
            message="A refund reason is required for financial audit compliance.",
            code="REFUND_REASON_REQUIRED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    refund_amount = Decimal(str(amount_inr)).quantize(Decimal("0.01"))
    if refund_amount <= Decimal("0.00"):
        raise VidyaFlowError(
            message="Refund amount must be greater than zero.",
            code="INVALID_REFUND_AMOUNT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    prior_refunded = (
        order.refunds.filter(status=PaymentRefundRecord.Status.PROCESSED).aggregate(
            total=Coalesce(Sum("amount_inr"), Decimal("0.00"))
        )["total"]
    )
    prior_refunded = Decimal(str(prior_refunded)).quantize(Decimal("0.01"))
    remaining_refundable = max(Decimal("0.00"), order.amount_inr - prior_refunded)

    if refund_amount > remaining_refundable:
        raise VidyaFlowError(
            message=(
                f"Refund amount ({refund_amount:.2f}) exceeds remaining refundable balance "
                f"({remaining_refundable:.2f})."
            ),
            code="REFUND_EXCEEDS_REMAINING",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return refund_amount, clean_reason, prior_refunded


def _apply_order_refund_ledger(
    *,
    school,
    actor_membership,
    order: PaymentGatewayOrder,
    refund_amount: Decimal,
    prior_refunded: Decimal,
    clean_reason: str,
    refund_reference: str,
    clean_idem: str,
    is_sandbox: bool,
    audit_action: str,
    narration_prefix: str,
) -> Tuple[PaymentRefundRecord, PaymentGatewayOrder]:
    actor_id, actor_name, actor_role = _actor_fields(actor_membership)
    now = timezone.now()
    new_total_refunded = (prior_refunded + refund_amount).quantize(Decimal("0.01"))
    is_full_refund = new_total_refunded >= order.amount_inr

    invoice = StudentFeeInvoice.objects.select_for_update().get(pk=order.invoice_id)
    receipt = (
        FeeReceipt.objects.select_for_update().filter(pk=order.receipt_id).first()
        if order.receipt_id
        else None
    )

    if (
        is_full_refund
        and prior_refunded == Decimal("0.00")
        and receipt is not None
        and receipt.status == FeeReceipt.Status.ISSUED
    ):
        reverse_fee_receipt(
            receipt=receipt,
            actor_membership=actor_membership,
            reason=f"{narration_prefix} {refund_reference}: {clean_reason}"[:255],
        )
        invoice.refresh_from_db()
        receipt.refresh_from_db()
    else:
        if receipt is not None:
            FeeTransaction.objects.create(
                school=order.school,
                branch=order.branch,
                created_by_id=actor_id,
                invoice=invoice,
                receipt=receipt,
                transaction_type=FeeTransaction.TransactionType.DEBIT_REVERSAL,
                amount_inr=-refund_amount,
                narration=f"{narration_prefix} ({refund_reference}): {clean_reason}"[:255],
            )

        invoice.paid_amount_inr = max(Decimal("0.00"), invoice.paid_amount_inr - refund_amount)
        _recalculate_invoice_balance(invoice)

        if (
            is_full_refund
            and receipt is not None
            and receipt.status == FeeReceipt.Status.ISSUED
        ):
            receipt.status = FeeReceipt.Status.REVERSED
            receipt.reversal_reason = (
                f"Fully refunded via {narration_prefix.lower()} ({refund_reference}): {clean_reason}"
            )[:255]
            receipt.reversed_by_id = actor_id
            receipt.reversed_at = now
            receipt.updated_by_id = actor_id
            receipt.save(
                update_fields=[
                    "status",
                    "reversal_reason",
                    "reversed_by_id",
                    "reversed_at",
                    "updated_by_id",
                    "updated_at",
                ]
            )
            record_audit_event(
                school_id=school.id,
                tenant_id=school.tenant_id,
                actor_user_id=actor_id,
                actor_name=actor_name,
                actor_role_label=actor_role,
                category="Finance",
                action="FEE_RECEIPT_REVERSED",
                target_type="FeeReceipt",
                target_id=str(receipt.id),
                status="Warning",
                metadata={
                    "receipt_number": receipt.receipt_number,
                    "reversed_amount_inr": f"{receipt.amount_inr:.2f}",
                    "reason": receipt.reversal_reason,
                },
            )

    refund_record = PaymentRefundRecord.objects.create(
        school=order.school,
        branch=order.branch,
        created_by_id=actor_id,
        updated_by_id=actor_id,
        order=order,
        receipt=receipt,
        refund_reference=refund_reference,
        amount_inr=refund_amount,
        reason=clean_reason[:255],
        status=PaymentRefundRecord.Status.PROCESSED,
        is_sandbox=is_sandbox,
        idempotency_key=clean_idem,
        processed_at=now,
    )

    order.status = (
        PaymentGatewayOrder.Status.REFUNDED
        if is_full_refund
        else PaymentGatewayOrder.Status.PARTIALLY_REFUNDED
    )
    order.reconciliation_status = PaymentGatewayOrder.ReconciliationStatus.PENDING
    order.reconciliation_notes = "Re-reconciliation pending after refund."
    order.updated_by_id = actor_id
    order.save(
        update_fields=[
            "status",
            "reconciliation_status",
            "reconciliation_notes",
            "updated_by_id",
            "updated_at",
        ]
    )
    order.invoice = invoice
    if receipt is not None:
        order.receipt = receipt

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_role,
        category="Finance",
        action=audit_action,
        target_type="PaymentRefundRecord",
        target_id=str(refund_record.id),
        metadata={
            "refund_reference": refund_reference,
            "order_id": str(order.id),
            "provider_order_id": order.provider_order_id,
            "amount_inr": f"{refund_amount:.2f}",
            "total_refunded_inr": f"{new_total_refunded:.2f}",
            "order_status": order.status,
            "reason": clean_reason,
            "is_sandbox": is_sandbox,
        },
    )
    return refund_record, order


@transaction.atomic
def process_sandbox_refund(
    *,
    school,
    branch,
    actor_membership,
    order_id,
    amount_inr: Decimal,
    reason: str,
    idempotency_key: str = "",
) -> Tuple[PaymentRefundRecord, PaymentGatewayOrder, bool]:
    """
    Atomically processes a local sandbox partial or full refund against a PAID or
    PARTIALLY_REFUNDED PaymentGatewayOrder, keeping FeeReceipt, FeeTransaction,
    and StudentFeeInvoice balances 100% consistent.
    """
    branch_id = branch.id if branch else None
    clean_idem = (idempotency_key or "").strip()

    existing_refund = _lookup_existing_refund_by_idempotency(
        school_id=school.id, branch_id=branch_id, clean_idem=clean_idem
    )
    if existing_refund:
        return existing_refund, existing_refund.order, True

    order = (
        PaymentGatewayOrder.objects.select_for_update()
        .for_school(school.id)
        .for_branch(branch_id)
        .select_related("invoice", "receipt")
        .filter(id=order_id)
        .first()
    )
    if not order:
        raise Http404("Payment order not found in active school and branch scope.")

    refund_amount, clean_reason, prior_refunded = _validate_refund_request(
        order=order, amount_inr=amount_inr, reason=reason
    )
    refund_reference = f"rfnd_sandbox_{uuid.uuid4().hex[:14]}"
    refund_record, updated_order = _apply_order_refund_ledger(
        school=school,
        actor_membership=actor_membership,
        order=order,
        refund_amount=refund_amount,
        prior_refunded=prior_refunded,
        clean_reason=clean_reason,
        refund_reference=refund_reference,
        clean_idem=clean_idem,
        is_sandbox=True,
        audit_action="PAYMENT_SANDBOX_REFUNDED",
        narration_prefix="Sandbox refund",
    )
    return refund_record, updated_order, False


@transaction.atomic
def process_razorpay_test_refund(
    *,
    school,
    branch,
    actor_membership,
    order_id,
    amount_inr: Decimal,
    reason: str,
    idempotency_key: str = "",
) -> Tuple[PaymentRefundRecord, PaymentGatewayOrder, bool]:
    """
    Issues a Razorpay Test Mode refund via POST /v1/payments/{provider_payment_id}/refund
    using rzp_test_* credentials only, then atomically updates local FeeReceipt,
    FeeTransaction, StudentFeeInvoice, and PaymentRefundRecord.
    """
    if not razorpay_test_mode_enabled():
        raise ForbiddenActionError(
            message="Razorpay test mode is disabled.",
            code="RAZORPAY_TEST_MODE_DISABLED",
        )

    key_id, key_secret = _get_razorpay_test_credentials()
    branch_id = branch.id if branch else None
    clean_idem = (idempotency_key or "").strip()

    existing_refund = _lookup_existing_refund_by_idempotency(
        school_id=school.id, branch_id=branch_id, clean_idem=clean_idem
    )
    if existing_refund:
        return existing_refund, existing_refund.order, True

    order = (
        PaymentGatewayOrder.objects.select_for_update()
        .for_school(school.id)
        .for_branch(branch_id)
        .select_related("invoice", "receipt")
        .filter(id=order_id)
        .first()
    )
    if not order:
        raise Http404("Payment order not found in active school and branch scope.")

    if order.is_sandbox:
        raise ConflictError(
            message="Cannot issue a Razorpay test-mode refund for a local sandbox order.",
            code="SANDBOX_ORDER_NOT_RAZORPAY_TEST",
        )

    if not order.provider_payment_id:
        raise VidyaFlowError(
            message="Order is missing a Razorpay provider_payment_id for gateway refund.",
            code="MISSING_PROVIDER_PAYMENT_ID",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    refund_amount, clean_reason, prior_refunded = _validate_refund_request(
        order=order, amount_inr=amount_inr, reason=reason
    )
    amount_paise = int((refund_amount * Decimal("100")).quantize(Decimal("1")))

    try:
        resp = requests.post(
            f"https://api.razorpay.com/v1/payments/{quote(order.provider_payment_id, safe='')}/refund",
            auth=(key_id, key_secret),
            json={
                "amount": amount_paise,
                "notes": {
                    "reason": clean_reason[:255],
                    "order_id": str(order.id),
                },
            },
            timeout=10,
        )
        resp.raise_for_status()
        rzp_data = resp.json()
    except (requests.RequestException, ValueError) as exc:
        logger.warning("Razorpay test refund failed order=%s err=%s", order.id, exc)
        raise VidyaFlowError(
            message="Unable to process refund with Razorpay test gateway.",
            code="RAZORPAY_GATEWAY_ERROR",
            status_code=status.HTTP_502_BAD_GATEWAY,
        ) from exc

    refund_reference = (
        str(rzp_data.get("id") or "").strip()[:100]
        if isinstance(rzp_data, dict)
        else ""
    ) or f"rfnd_rzp_{uuid.uuid4().hex[:14]}"

    refund_record, updated_order = _apply_order_refund_ledger(
        school=school,
        actor_membership=actor_membership,
        order=order,
        refund_amount=refund_amount,
        prior_refunded=prior_refunded,
        clean_reason=clean_reason,
        refund_reference=refund_reference,
        clean_idem=clean_idem,
        is_sandbox=False,
        audit_action="PAYMENT_TEST_REFUNDED",
        narration_prefix="Razorpay test refund",
    )
    return refund_record, updated_order, False


@transaction.atomic
def process_signed_webhook_settlement(
    *,
    invoice_id,
    payment_id: str,
    amount_inr: Decimal,
    payment_mode: str,
    event_id: str,
    order_id: str = "",
) -> Tuple[FeeReceipt, bool, Optional[PaymentGatewayOrder]]:
    """
    Atomically settles a verified webhook event into an idempotent FeeReceipt and
    synchronizes any matching PaymentGatewayOrder.
    """
    invoice = (
        StudentFeeInvoice.objects.select_for_update()
        .select_related("school")
        .filter(id=invoice_id)
        .first()
    )
    if not invoice:
        raise Http404("Invoice not found.")

    system_actor = (
        Membership.objects.select_related("user")
        .filter(
            school_id=invoice.school_id,
            is_active=True,
            user_type__in=[
                UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
                UserType.SCHOOL_EXECUTIVE,
                UserType.PLATFORM_ADMIN,
                UserType.TEACHER,
            ],
        )
        .order_by("created_at")
        .first()
    )
    if not system_actor:
        raise VidyaFlowError(
            message="No active school membership to record receipt.",
            code="TENANT_CONFIG_ERROR",
        )

    amount_dec = Decimal(str(amount_inr)).quantize(Decimal("0.01"))

    matched_order: Optional[PaymentGatewayOrder] = None
    clean_order_ref = (order_id or "").strip()
    orders_qs = PaymentGatewayOrder.objects.select_for_update().for_school(invoice.school_id)

    if clean_order_ref:
        matched_order = orders_qs.filter(
            invoice=invoice, provider_order_id=clean_order_ref
        ).first()
        if not matched_order:
            try:
                parsed_uuid = uuid.UUID(clean_order_ref)
            except ValueError:
                parsed_uuid = None
            if parsed_uuid:
                matched_order = orders_qs.filter(invoice=invoice, id=parsed_uuid).first()

    if not matched_order and payment_id:
        matched_order = orders_qs.filter(
            invoice=invoice, provider_payment_id=payment_id[:100]
        ).first()

    if not matched_order:
        existing_wh_receipt = FeeReceipt.objects.filter(
            school=invoice.school, idempotency_key=f"webhook:{event_id}"
        ).first()
        if existing_wh_receipt:
            matched_order = orders_qs.filter(receipt=existing_wh_receipt).first()
            if matched_order is None:
                return existing_wh_receipt, False, None

    if not matched_order:
        matched_order = (
            orders_qs.filter(
                invoice=invoice,
                amount_inr=amount_dec,
                status=PaymentGatewayOrder.Status.CREATED,
            )
            .order_by("-created_at")
            .first()
        )

    if matched_order is not None:
        if (
            matched_order.status
            in {
                PaymentGatewayOrder.Status.PAID,
                PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
                PaymentGatewayOrder.Status.REFUNDED,
            }
            and matched_order.receipt_id
        ):
            return matched_order.receipt, False, matched_order

        candidate_keys = [
            f"razorpay-test-order:{matched_order.id}",
            f"sandbox-order:{matched_order.id}",
            f"webhook:{event_id}",
        ]
        existing_receipt = (
            FeeReceipt.objects.filter(
                school=invoice.school, idempotency_key__in=candidate_keys
            )
            .order_by("created_at")
            .first()
        )
        if existing_receipt is not None:
            receipt = existing_receipt
            created = False
        else:
            settlement_idem = (
                f"sandbox-order:{matched_order.id}"
                if matched_order.is_sandbox
                else f"razorpay-test-order:{matched_order.id}"
            )
            receipt, created = collect_fee_payment(
                invoice=invoice,
                actor_membership=system_actor,
                amount_inr=amount_dec,
                receipt_number=f"GW-{payment_id[:32]}",
                payment_mode=payment_mode or "Razorpay Online",
                period_label="Online Gateway Webhook Settlement",
                idempotency_key=settlement_idem,
            )

        if (
            matched_order.status
            not in {
                PaymentGatewayOrder.Status.PAID,
                PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
                PaymentGatewayOrder.Status.REFUNDED,
            }
            or not matched_order.receipt_id
        ):
            matched_order.provider_payment_id = payment_id[:100]
            matched_order.receipt = receipt
            if matched_order.status not in {
                PaymentGatewayOrder.Status.PAID,
                PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
                PaymentGatewayOrder.Status.REFUNDED,
            }:
                matched_order.status = PaymentGatewayOrder.Status.PAID
            matched_order.settled_at = (
                matched_order.settled_at or receipt.paid_at or timezone.now()
            )
            matched_order.failure_code = ""
            matched_order.failure_reason = ""
            matched_order.updated_by_id = system_actor.user_id
            matched_order.save(
                update_fields=[
                    "provider_payment_id",
                    "receipt",
                    "status",
                    "settled_at",
                    "failure_code",
                    "failure_reason",
                    "updated_by_id",
                    "updated_at",
                ]
            )
        return receipt, created, matched_order

    receipt, created = collect_fee_payment(
        invoice=invoice,
        actor_membership=system_actor,
        amount_inr=amount_dec,
        receipt_number=f"GW-{payment_id[:32]}",
        payment_mode=payment_mode or "Razorpay Online",
        period_label="Online Gateway Webhook Settlement",
        idempotency_key=f"webhook:{event_id}",
    )
    matched_order = orders_qs.filter(receipt=receipt).first()
    return receipt, created, matched_order


def _resolve_system_actor(school_id) -> Membership:
    system_actor = (
        Membership.objects.select_related("user")
        .filter(
            school_id=school_id,
            is_active=True,
            user_type__in=[
                UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
                UserType.SCHOOL_EXECUTIVE,
                UserType.PLATFORM_ADMIN,
                UserType.TEACHER,
            ],
        )
        .order_by("created_at")
        .first()
    )
    if not system_actor:
        raise VidyaFlowError(
            message="No active school membership to record gateway event.",
            code="TENANT_CONFIG_ERROR",
        )
    return system_actor


@transaction.atomic
def process_signed_webhook_failure(
    *,
    provider_order_id: str,
    payment_id: str,
    failure_code: str,
    failure_reason: str,
    event_id: str,
) -> Tuple[PaymentGatewayOrder, bool]:
    """
    Atomically marks a CREATED PaymentGatewayOrder as FAILED upon receiving
    a verified Razorpay 'payment.failed' webhook event.
    """
    order = (
        PaymentGatewayOrder.objects.select_for_update()
        .select_related("invoice")
        .filter(provider_order_id=provider_order_id)
        .first()
    )
    if not order:
        raise Http404("Payment order not found for webhook failure event.")

    if order.status in {
        PaymentGatewayOrder.Status.PAID,
        PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
        PaymentGatewayOrder.Status.REFUNDED,
    }:
        return order, True

    if order.status == PaymentGatewayOrder.Status.FAILED:
        return order, True

    system_actor = _resolve_system_actor(order.school_id)
    actor_id, actor_name, actor_role = _actor_fields(system_actor)
    clean_code = (failure_code or "").strip()[:64] or "GATEWAY_PAYMENT_FAILED"
    clean_reason = (failure_reason or "").strip()[:255] or "Payment failed at gateway"

    order.status = PaymentGatewayOrder.Status.FAILED
    if payment_id:
        order.provider_payment_id = payment_id[:100]
    order.failure_code = clean_code
    order.failure_reason = clean_reason
    order.updated_by_id = actor_id
    order.save(
        update_fields=[
            "status",
            "provider_payment_id",
            "failure_code",
            "failure_reason",
            "updated_by_id",
            "updated_at",
        ]
    )

    record_audit_event(
        school_id=order.school_id,
        tenant_id=order.school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_role,
        category="Finance",
        action="PAYMENT_WEBHOOK_FAILED",
        target_type="PaymentGatewayOrder",
        target_id=str(order.id),
        status="Warning",
        metadata={
            "event_id": event_id,
            "provider_order_id": order.provider_order_id,
            "provider_payment_id": order.provider_payment_id,
            "failure_code": clean_code,
            "failure_reason": clean_reason,
        },
    )
    return order, False


@transaction.atomic
def process_signed_webhook_refund(
    *,
    payment_id: str,
    refund_id: str,
    amount_inr: Decimal,
    reason: str,
    event_id: str,
) -> Tuple[PaymentRefundRecord, PaymentGatewayOrder, bool]:
    """
    Atomically records a verified Razorpay 'refund.processed' webhook event
    against the matching PaymentGatewayOrder, updating FeeReceipt, FeeTransaction,
    and StudentFeeInvoice balances idempotently.
    """
    order = (
        PaymentGatewayOrder.objects.select_for_update()
        .select_related("school", "invoice", "receipt")
        .filter(provider_payment_id=payment_id)
        .first()
    )
    if not order:
        raise Http404("Payment order not found for webhook refund event.")

    clean_idem = f"webhook-refund:{event_id}" if event_id else f"webhook-refund:{refund_id}"
    existing_refund = (
        PaymentRefundRecord.objects.for_school(order.school_id)
        .select_related("order", "order__invoice", "receipt")
        .filter(idempotency_key=clean_idem)
        .first()
    )
    if not existing_refund and refund_id:
        existing_refund = (
            PaymentRefundRecord.objects.for_school(order.school_id)
            .select_related("order", "order__invoice", "receipt")
            .filter(refund_reference=refund_id)
            .first()
        )
    if existing_refund:
        return existing_refund, existing_refund.order, True

    if order.status not in {
        PaymentGatewayOrder.Status.PAID,
        PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
    }:
        raise ConflictError(
            message=f"Cannot refund order in '{order.status}' state.",
            code="ORDER_NOT_REFUNDABLE",
        )

    refund_amount = Decimal(str(amount_inr)).quantize(Decimal("0.01"))
    if refund_amount <= Decimal("0.00"):
        raise VidyaFlowError(
            message="Refund amount must be greater than zero.",
            code="INVALID_REFUND_AMOUNT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    prior_refunded = (
        order.refunds.filter(status=PaymentRefundRecord.Status.PROCESSED).aggregate(
            total=Coalesce(Sum("amount_inr"), Decimal("0.00"))
        )["total"]
    )
    prior_refunded = Decimal(str(prior_refunded)).quantize(Decimal("0.01"))
    remaining_refundable = max(Decimal("0.00"), order.amount_inr - prior_refunded)
    if refund_amount > remaining_refundable:
        raise VidyaFlowError(
            message=(
                f"Refund amount ({refund_amount:.2f}) exceeds remaining refundable balance "
                f"({remaining_refundable:.2f})."
            ),
            code="REFUND_EXCEEDS_REMAINING",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    system_actor = _resolve_system_actor(order.school_id)
    actor_id, actor_name, actor_role = _actor_fields(system_actor)
    now = timezone.now()
    clean_reason = (reason or "").strip()[:255] or "Razorpay webhook refund processed"
    refund_reference = (refund_id or "").strip()[:100] or f"rfnd_wh_{uuid.uuid4().hex[:14]}"
    new_total_refunded = (prior_refunded + refund_amount).quantize(Decimal("0.01"))
    is_full_refund = new_total_refunded >= order.amount_inr

    invoice = StudentFeeInvoice.objects.select_for_update().get(pk=order.invoice_id)
    receipt = (
        FeeReceipt.objects.select_for_update().filter(pk=order.receipt_id).first()
        if order.receipt_id
        else None
    )

    if (
        is_full_refund
        and prior_refunded == Decimal("0.00")
        and receipt is not None
        and receipt.status == FeeReceipt.Status.ISSUED
    ):
        reverse_fee_receipt(
            receipt=receipt,
            actor_membership=system_actor,
            reason=f"Gateway refund {refund_reference}: {clean_reason}"[:255],
        )
        invoice.refresh_from_db()
        receipt.refresh_from_db()
    else:
        if receipt is not None:
            FeeTransaction.objects.create(
                school=order.school,
                branch=order.branch,
                created_by_id=actor_id,
                invoice=invoice,
                receipt=receipt,
                transaction_type=FeeTransaction.TransactionType.DEBIT_REVERSAL,
                amount_inr=-refund_amount,
                narration=f"Gateway webhook refund ({refund_reference}): {clean_reason}"[:255],
            )
        invoice.paid_amount_inr = max(Decimal("0.00"), invoice.paid_amount_inr - refund_amount)
        _recalculate_invoice_balance(invoice)

        if (
            is_full_refund
            and receipt is not None
            and receipt.status == FeeReceipt.Status.ISSUED
        ):
            receipt.status = FeeReceipt.Status.REVERSED
            receipt.reversal_reason = (
                f"Fully refunded via gateway webhook ({refund_reference}): {clean_reason}"
            )[:255]
            receipt.reversed_by_id = actor_id
            receipt.reversed_at = now
            receipt.updated_by_id = actor_id
            receipt.save(
                update_fields=[
                    "status",
                    "reversal_reason",
                    "reversed_by_id",
                    "reversed_at",
                    "updated_by_id",
                    "updated_at",
                ]
            )

    refund_record = PaymentRefundRecord.objects.create(
        school=order.school,
        branch=order.branch,
        created_by_id=actor_id,
        updated_by_id=actor_id,
        order=order,
        receipt=receipt,
        refund_reference=refund_reference,
        amount_inr=refund_amount,
        reason=clean_reason,
        status=PaymentRefundRecord.Status.PROCESSED,
        is_sandbox=order.is_sandbox,
        idempotency_key=clean_idem,
        processed_at=now,
    )

    order.status = (
        PaymentGatewayOrder.Status.REFUNDED
        if is_full_refund
        else PaymentGatewayOrder.Status.PARTIALLY_REFUNDED
    )
    order.reconciliation_status = PaymentGatewayOrder.ReconciliationStatus.PENDING
    order.reconciliation_notes = "Re-reconciliation pending after webhook refund."
    order.updated_by_id = actor_id
    order.save(
        update_fields=[
            "status",
            "reconciliation_status",
            "reconciliation_notes",
            "updated_by_id",
            "updated_at",
        ]
    )
    order.invoice = invoice
    if receipt is not None:
        order.receipt = receipt

    record_audit_event(
        school_id=order.school_id,
        tenant_id=order.school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=actor_role,
        category="Finance",
        action="PAYMENT_WEBHOOK_REFUNDED",
        target_type="PaymentRefundRecord",
        target_id=str(refund_record.id),
        metadata={
            "event_id": event_id,
            "refund_reference": refund_reference,
            "order_id": str(order.id),
            "provider_order_id": order.provider_order_id,
            "amount_inr": f"{refund_amount:.2f}",
            "order_status": order.status,
        },
    )
    return refund_record, order, False


def get_payment_provider_status() -> Dict[str, Any]:
    """
    Return strictly non-secret readiness status for local payment sandbox simulation
    vs Razorpay Test Mode (rzp_test_*). Never returns key values or webhook secrets.
    """
    sb_enabled = bool(getattr(settings, "PAYMENT_SANDBOX_ENABLED", False))
    rzp_flag = razorpay_test_mode_enabled()

    key_id = (
        getattr(settings, "RAZORPAY_KEY_ID", None) or os.getenv("RAZORPAY_KEY_ID", "")
    ).strip()
    key_secret = (
        getattr(settings, "RAZORPAY_KEY_SECRET", None)
        or os.getenv("RAZORPAY_KEY_SECRET", "")
    ).strip()
    webhook_secret = (
        getattr(settings, "RAZORPAY_WEBHOOK_SECRET", None)
        or os.getenv("RAZORPAY_WEBHOOK_SECRET", "")
    ).strip()

    live_key_rejected = bool(key_id and not key_id.startswith("rzp_test_"))
    rzp_creds_valid = bool(key_id.startswith("rzp_test_") and key_secret)
    rzp_ready = rzp_flag and rzp_creds_valid

    if rzp_ready:
        active_mode = "razorpay_test_mode"
        is_simulated = False
        blocker = (
            ""
            if webhook_secret
            else "RAZORPAY_WEBHOOK_SECRET is unset; webhook signature verification will fail closed (403)."
        )
    elif sb_enabled:
        active_mode = "local_sandbox_simulation"
        is_simulated = True
        if live_key_rejected:
            blocker = (
                "Non-test Razorpay key prefix detected and rejected; configure rzp_test_* "
                "with RAZORPAY_TEST_MODE_ENABLED=1 for gateway testing."
            )
        elif not rzp_flag:
            blocker = (
                "Local deterministic sandbox is active (no outbound gateway calls). "
                "Set RAZORPAY_TEST_MODE_ENABLED=1 and rzp_test_* credentials for Razorpay Test Mode."
            )
        else:
            blocker = (
                "RAZORPAY_TEST_MODE_ENABLED=1 is active without valid rzp_test_* RAZORPAY_KEY_ID / "
                "RAZORPAY_KEY_SECRET; falling back to local sandbox simulation."
            )
    else:
        active_mode = "unconfigured"
        is_simulated = False
        blocker = (
            "Non-test Razorpay key prefix detected and blocked."
            if live_key_rejected
            else "Both PAYMENT_SANDBOX_ENABLED and RAZORPAY_TEST_MODE_ENABLED (with rzp_test_* keys) are disabled."
        )

    return {
        "active_mode": active_mode,
        "is_simulated": is_simulated,
        "sandbox_enabled": sb_enabled,
        "razorpay_test_mode_enabled": rzp_flag,
        "razorpay_credentials_configured": rzp_creds_valid,
        "razorpay_webhook_secret_configured": bool(webhook_secret),
        "live_keys_blocked": True,
        "live_key_rejected": live_key_rejected,
        "environment_blocker": blocker,
    }
