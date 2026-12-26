"""
VidyaFloww Payment Gateway Sandbox, Failure Recovery, Reconciliation,
Refunds & Signed Webhook Views
"""

from decimal import Decimal
import uuid
from django.conf import settings
from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError, VidyaFlowError
from common.permissions import HasWorkDivisionAccess, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from modules.finance.views import FeeReceiptSerializer, StudentFeeInvoiceSerializer

from .models import PaymentGatewayOrder
from .selectors import (
    build_reconciliation_metrics,
    build_refunds_summary,
    get_payable_invoices,
    get_scoped_orders,
    get_scoped_refunds,
)
from .serializers import (
    CreatePaymentOrderSerializer,
    CreateRefundSerializer,
    PayableInvoiceSummarySerializer,
    PaymentGatewayOrderSerializer,
    PaymentRefundRecordSerializer,
    PaymentWebhookInputSerializer,
    SimulateOrderOutcomeSerializer,
    VerifyRazorpayCheckoutSerializer,
)
from .services import (
    create_razorpay_test_order,
    create_sandbox_payment_order,
    get_payment_provider_status,
    process_razorpay_test_refund,
    process_sandbox_refund,
    process_signed_webhook_failure,
    process_signed_webhook_refund,
    process_signed_webhook_settlement,
    razorpay_test_mode_enabled,
    reconcile_payment_order,
    simulate_sandbox_order_outcome,
    verify_and_settle_razorpay_test_checkout,
    verify_razorpay_signature,
)


def sandbox_enabled():
    return bool(getattr(settings, "PAYMENT_SANDBOX_ENABLED", False))


def require_sandbox():
    if not sandbox_enabled():
        raise ForbiddenActionError(message="Payment simulation is disabled.", code="SANDBOX_DISABLED")


class PaymentOrderListCreateView(APIView):
    """
    Lists school+branch-scoped PaymentGatewayOrders (with summary & payable invoices)
    and creates local deterministic sandbox payment orders.
    """

    work_division = WorkDivision.FEES_FINANCE
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = CreatePaymentOrderSerializer

    @extend_schema(operation_id="v1_integrations_payment_list_orders")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = branch.id if branch else None

        order_status = request.query_params.get("status") or None
        recon_status = request.query_params.get("reconciliation_status") or None
        provider = request.query_params.get("provider") or None

        orders_qs = get_scoped_orders(
            school_id=request.school.id,
            branch_id=branch_id,
            status=order_status,
            reconciliation_status=recon_status,
            provider=provider,
        )
        orders_data = PaymentGatewayOrderSerializer(orders_qs, many=True).data

        metrics = build_reconciliation_metrics(
            school_id=request.school.id,
            branch_id=branch_id,
        )
        summary = {k: v for k, v in metrics.items() if k != "discrepancy_orders"}

        payable_invoices = PayableInvoiceSummarySerializer(
            get_payable_invoices(school_id=request.school.id, branch_id=branch_id),
            many=True,
        ).data

        return Response(
            {
                "success": True,
                "sandbox_mode": sandbox_enabled(),
                "razorpay_test_mode": razorpay_test_mode_enabled(),
                "provider_readiness": get_payment_provider_status(),
                "data": orders_data,
                "results": orders_data,
                "orders": orders_data,
                "summary": summary,
                "available_invoices": payable_invoices,
            }
        )

    @extend_schema(operation_id="v1_integrations_payment_create_order")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = CreatePaymentOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        idem_key = d.get("idempotency_key") or request.META.get("HTTP_IDEMPOTENCY_KEY", "")
        requested_sandbox = d.get("sandbox")
        use_razorpay_test = (requested_sandbox is False) or (
            requested_sandbox is None
            and razorpay_test_mode_enabled()
            and not sandbox_enabled()
        )

        if use_razorpay_test:
            order, key_id, created = create_razorpay_test_order(
                school=request.school,
                branch=getattr(request, "branch", None),
                actor_membership=membership,
                invoice_id=d["invoice_id"],
                amount_inr=Decimal(str(d["amount_inr"])),
                provider=d["provider"],
                currency=d.get("currency", "INR"),
                idempotency_key=idem_key,
            )
            order_data = PaymentGatewayOrderSerializer(order).data
            return Response(
                {
                    "success": True,
                    "live_gateway": True,
                    "sandbox_mode": False,
                    "razorpay_test_mode": True,
                    "mode": "razorpay_test",
                    "idempotent_replay": not created,
                    "key_id": key_id,
                    "order_id": str(order.id),
                    "provider_order_id": order.provider_order_id,
                    "amount_paise": order_data["amount_paise"],
                    "currency": order.currency,
                    "order": {
                        **order_data,
                        "mode": "razorpay_test",
                        "key_id": key_id,
                    },
                    "data": order_data,
                },
                status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
            )

        require_sandbox()
        order, created = create_sandbox_payment_order(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            invoice_id=d["invoice_id"],
            amount_inr=Decimal(str(d["amount_inr"])),
            provider=d["provider"],
            currency=d.get("currency", "INR"),
            idempotency_key=idem_key,
        )
        order_data = PaymentGatewayOrderSerializer(order).data
        return Response(
            {
                "success": True,
                "live_gateway": not order.is_sandbox,
                "sandbox_mode": order.is_sandbox,
                "idempotent_replay": not created,
                "order": order_data,
                "data": order_data,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


# Preserve backwards-compatible symbol name
PaymentOrderCreateView = PaymentOrderListCreateView


class PaymentOrderSimulateView(APIView):
    """
    Atomically simulates local sandbox checkout outcomes:
    'succeeded' (settle + issue FeeReceipt), 'failed', or 'retry' (recover failed order).
    """

    work_division = WorkDivision.FEES_FINANCE
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = SimulateOrderOutcomeSerializer

    @extend_schema(operation_id="v1_integrations_payment_simulate_order")
    def post(self, request, pk):
        require_sandbox()
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = SimulateOrderOutcomeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        order, receipt, idempotent_replay = simulate_sandbox_order_outcome(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            order_id=pk,
            outcome=d["outcome"],
            failure_code=d.get("failure_code", ""),
            failure_reason=d.get("failure_reason", ""),
            payment_mode=d.get("payment_mode", ""),
        )
        order_data = PaymentGatewayOrderSerializer(order).data
        payload = {
            "success": True,
            "sandbox_mode": True,
            "idempotent_replay": idempotent_replay,
            "order": order_data,
            "data": order_data,
            "receipt": FeeReceiptSerializer(receipt).data if receipt else None,
            "invoice": StudentFeeInvoiceSerializer(order.invoice).data,
        }
        return Response(payload, status=status.HTTP_200_OK)


class PaymentRazorpayVerifyCheckoutView(APIView):
    """
    Verifies Razorpay Test Checkout HMAC-SHA256 signature and atomically
    settles the PaymentGatewayOrder into a FeeReceipt.
    """

    work_division = WorkDivision.FEES_FINANCE
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = VerifyRazorpayCheckoutSerializer

    @extend_schema(operation_id="v1_integrations_payment_verify_checkout")
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = VerifyRazorpayCheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        order, receipt, idempotent_replay = verify_and_settle_razorpay_test_checkout(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            order_id=pk,
            razorpay_order_id=d["razorpay_order_id"],
            razorpay_payment_id=d["razorpay_payment_id"],
            razorpay_signature=d["razorpay_signature"],
        )
        order_data = PaymentGatewayOrderSerializer(order).data
        return Response(
            {
                "success": True,
                "mode": "razorpay_test",
                "idempotent_replay": idempotent_replay,
                "order": order_data,
                "data": order_data,
                "receipt": FeeReceiptSerializer(receipt).data if receipt else None,
                "invoice": StudentFeeInvoiceSerializer(order.invoice).data,
            },
            status=status.HTTP_200_OK,
        )


class PaymentOrderReconcileView(APIView):
    """
    Reconciles a settled or refunded PaymentGatewayOrder against its linked FeeReceipt.
    """

    work_division = WorkDivision.FEES_FINANCE
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = PaymentGatewayOrderSerializer

    @extend_schema(operation_id="v1_integrations_payment_reconcile_order")
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        order = reconcile_payment_order(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            order_id=pk,
        )
        order_data = PaymentGatewayOrderSerializer(order).data
        return Response(
            {
                "success": True,
                "reconciliation_status": order.reconciliation_status,
                "discrepancy": (
                    order.reconciliation_status
                    == PaymentGatewayOrder.ReconciliationStatus.DISCREPANCY
                ),
                "order": order_data,
                "data": order_data,
            },
            status=status.HTTP_200_OK,
        )


class PaymentReconciliationSummaryView(APIView):
    """
    Returns school+branch-scoped payment reconciliation summary & discrepancy items.
    """

    work_division = WorkDivision.FEES_FINANCE
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = PaymentGatewayOrderSerializer

    @extend_schema(operation_id="v1_integrations_payment_reconciliation_summary")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = branch.id if branch else None

        metrics = build_reconciliation_metrics(
            school_id=request.school.id,
            branch_id=branch_id,
        )
        discrepancy_orders = metrics.pop("discrepancy_orders")
        discrepancies_data = PaymentGatewayOrderSerializer(
            discrepancy_orders, many=True
        ).data

        summary = {
            **metrics,
            "discrepancies": discrepancies_data,
        }
        return Response(
            {
                "success": True,
                "sandbox_mode": sandbox_enabled(),
                "razorpay_test_mode": razorpay_test_mode_enabled(),
                "provider_readiness": get_payment_provider_status(),
                "data": summary,
                **summary,
            }
        )


class PaymentRefundListCreateView(APIView):
    """
    Lists school+branch-scoped PaymentRefundRecords and processes atomic local
    sandbox partial/full refunds with idempotency support.
    """

    work_division = WorkDivision.FEES_FINANCE
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = CreateRefundSerializer

    @extend_schema(operation_id="v1_integrations_payment_list_refunds")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = branch.id if branch else None

        order_id = request.query_params.get("order_id") or None
        refund_status = request.query_params.get("status") or None

        refunds_qs = get_scoped_refunds(
            school_id=request.school.id,
            branch_id=branch_id,
            order_id=order_id,
            status=refund_status,
        )
        refunds_data = PaymentRefundRecordSerializer(refunds_qs, many=True).data
        summary = build_refunds_summary(
            school_id=request.school.id,
            branch_id=branch_id,
        )
        return Response(
            {
                "success": True,
                "sandbox_mode": sandbox_enabled(),
                "razorpay_test_mode": razorpay_test_mode_enabled(),
                "data": refunds_data,
                "results": refunds_data,
                "refunds": refunds_data,
                "summary": summary,
            }
        )

    @extend_schema(operation_id="v1_integrations_payment_create_refund")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = CreateRefundSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        branch = getattr(request, "branch", None)
        branch_id = branch.id if branch else None
        idem_key = d.get("idempotency_key") or request.META.get("HTTP_IDEMPOTENCY_KEY", "")
        requested_sandbox = d.get("sandbox")

        if requested_sandbox is True:
            use_razorpay_test = False
        elif requested_sandbox is False:
            use_razorpay_test = True
        elif razorpay_test_mode_enabled():
            if not sandbox_enabled():
                use_razorpay_test = True
            else:
                target_order = (
                    PaymentGatewayOrder.objects.for_school(request.school.id)
                    .for_branch(branch_id)
                    .filter(id=d["order_id"])
                    .only("id", "is_sandbox")
                    .first()
                )
                use_razorpay_test = bool(target_order and not target_order.is_sandbox)
        else:
            use_razorpay_test = False

        if use_razorpay_test:
            refund, order, idempotent_replay = process_razorpay_test_refund(
                school=request.school,
                branch=branch,
                actor_membership=membership,
                order_id=d["order_id"],
                amount_inr=Decimal(str(d["amount_inr"])),
                reason=d["reason"],
                idempotency_key=idem_key,
            )
            refund_data = PaymentRefundRecordSerializer(refund).data
            order_data = PaymentGatewayOrderSerializer(order).data
            return Response(
                {
                    "success": True,
                    "live_gateway": True,
                    "sandbox_mode": False,
                    "razorpay_test_mode": True,
                    "mode": "razorpay_test",
                    "idempotent_replay": idempotent_replay,
                    "refund": refund_data,
                    "order": order_data,
                    "invoice": StudentFeeInvoiceSerializer(order.invoice).data,
                    "data": refund_data,
                },
                status=status.HTTP_200_OK if idempotent_replay else status.HTTP_201_CREATED,
            )

        require_sandbox()
        refund, order, idempotent_replay = process_sandbox_refund(
            school=request.school,
            branch=branch,
            actor_membership=membership,
            order_id=d["order_id"],
            amount_inr=Decimal(str(d["amount_inr"])),
            reason=d["reason"],
            idempotency_key=idem_key,
        )
        refund_data = PaymentRefundRecordSerializer(refund).data
        order_data = PaymentGatewayOrderSerializer(order).data
        return Response(
            {
                "success": True,
                "live_gateway": False,
                "sandbox_mode": True,
                "razorpay_test_mode": razorpay_test_mode_enabled(),
                "mode": "sandbox",
                "idempotent_replay": idempotent_replay,
                "refund": refund_data,
                "order": order_data,
                "invoice": StudentFeeInvoiceSerializer(order.invoice).data,
                "data": refund_data,
            },
            status=status.HTTP_200_OK if idempotent_replay else status.HTTP_201_CREATED,
        )


class PaymentGatewayWebhookView(APIView):
    """
    Trusted server-to-server webhook endpoint verifying X-Razorpay-Signature HMAC
    before atomically posting an idempotent FeeReceipt and updating any matching
    PaymentGatewayOrder.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = []
    serializer_class = PaymentWebhookInputSerializer

    @extend_schema(operation_id="v1_integrations_payment_webhook")
    def post(self, request):
        signature = request.META.get("HTTP_X_RAZORPAY_SIGNATURE", "")
        if not verify_razorpay_signature(request.body, signature):
            raise ForbiddenActionError(
                message="Invalid or missing payment gateway HMAC signature.",
                code="INVALID_WEBHOOK_SIGNATURE",
            )
        if isinstance(request.data, dict) and "event" in request.data and "payload" in request.data:
            return self._handle_razorpay_envelope(request)

        serializer = PaymentWebhookInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        receipt, created, matched_order = process_signed_webhook_settlement(
            invoice_id=d["invoice_id"],
            payment_id=d["payment_id"],
            amount_inr=Decimal(str(d["amount_inr"])),
            payment_mode=d.get("payment_mode", "Razorpay Online"),
            event_id=d["event_id"],
            order_id=d.get("order_id", ""),
        )
        response_data = {
            "success": True,
            "receipt_id": str(receipt.id),
            "receipt_number": receipt.receipt_number,
            "idempotent_replay": not created,
        }
        if matched_order is not None:
            response_data["order_id"] = str(matched_order.id)
            response_data["provider_order_id"] = matched_order.provider_order_id
            response_data["order_status"] = matched_order.status

        return Response(
            response_data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def _handle_razorpay_envelope(self, request):
        event_type = str(request.data.get("event") or "").strip()
        payload = request.data.get("payload") or {}
        raw_event_id = (
            request.META.get("HTTP_X_RAZORPAY_EVENT_ID")
            or request.data.get("event_id")
            or ""
        ).strip()

        if event_type == "payment.captured":
            entity = (payload.get("payment") or {}).get("entity") or {}
            payment_id = str(entity.get("id") or "").strip()
            provider_order_id = str(entity.get("order_id") or "").strip()
            amount_paise = entity.get("amount")
            if not payment_id or amount_paise is None:
                raise VidyaFlowError(
                    message="Razorpay payment.captured payload missing payment id or amount.",
                    code="INVALID_WEBHOOK_PAYLOAD",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            amount_inr = (Decimal(str(amount_paise)) / Decimal("100")).quantize(Decimal("0.01"))
            notes = entity.get("notes") if isinstance(entity.get("notes"), dict) else {}
            invoice_id = notes.get("invoice_id")
            if not invoice_id and provider_order_id:
                invoice_id = (
                    PaymentGatewayOrder.objects.filter(provider_order_id=provider_order_id)
                    .values_list("invoice_id", flat=True)
                    .first()
                )
            if not invoice_id:
                raise Http404("Invoice not found for Razorpay payment.captured webhook.")

            try:
                parsed_invoice_id = uuid.UUID(str(invoice_id))
            except ValueError as exc:
                raise VidyaFlowError(
                    message="Invalid invoice_id in Razorpay webhook notes.",
                    code="INVALID_WEBHOOK_PAYLOAD",
                    status_code=status.HTTP_400_BAD_REQUEST,
                ) from exc

            method = str(entity.get("method") or "").strip()
            payment_mode = f"Razorpay ({method.upper()})" if method else "Razorpay Online"
            event_id = raw_event_id or f"payment.captured:{payment_id}"

            receipt, created, matched_order = process_signed_webhook_settlement(
                invoice_id=parsed_invoice_id,
                payment_id=payment_id,
                amount_inr=amount_inr,
                payment_mode=payment_mode,
                event_id=event_id,
                order_id=provider_order_id,
            )
            response_data = {
                "success": True,
                "event": event_type,
                "receipt_id": str(receipt.id),
                "receipt_number": receipt.receipt_number,
                "idempotent_replay": not created,
            }
            if matched_order is not None:
                response_data["order_id"] = str(matched_order.id)
                response_data["provider_order_id"] = matched_order.provider_order_id
                response_data["order_status"] = matched_order.status
            return Response(
                response_data,
                status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
            )

        if event_type == "payment.failed":
            entity = (payload.get("payment") or {}).get("entity") or {}
            payment_id = str(entity.get("id") or "").strip()
            provider_order_id = str(entity.get("order_id") or "").strip()
            if not provider_order_id:
                raise VidyaFlowError(
                    message="Razorpay payment.failed payload missing order_id.",
                    code="INVALID_WEBHOOK_PAYLOAD",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            failure_code = str(entity.get("error_code") or "GATEWAY_PAYMENT_FAILED")[:64]
            failure_reason = str(
                entity.get("error_description")
                or entity.get("error_reason")
                or "Payment failed at Razorpay gateway"
            )[:255]
            event_id = raw_event_id or f"payment.failed:{payment_id or provider_order_id}"
            order, idempotent_replay = process_signed_webhook_failure(
                provider_order_id=provider_order_id,
                payment_id=payment_id,
                failure_code=failure_code,
                failure_reason=failure_reason,
                event_id=event_id,
            )
            return Response(
                {
                    "success": True,
                    "event": event_type,
                    "order_id": str(order.id),
                    "provider_order_id": order.provider_order_id,
                    "order_status": order.status,
                    "idempotent_replay": idempotent_replay,
                },
                status=status.HTTP_200_OK,
            )

        if event_type == "refund.processed":
            entity = (payload.get("refund") or {}).get("entity") or {}
            refund_id = str(entity.get("id") or "").strip()
            payment_id = str(entity.get("payment_id") or "").strip()
            amount_paise = entity.get("amount")
            if not payment_id or amount_paise is None:
                raise VidyaFlowError(
                    message="Razorpay refund.processed payload missing payment_id or amount.",
                    code="INVALID_WEBHOOK_PAYLOAD",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            amount_inr = (Decimal(str(amount_paise)) / Decimal("100")).quantize(Decimal("0.01"))
            notes = entity.get("notes") if isinstance(entity.get("notes"), dict) else {}
            reason = str(notes.get("reason") or "Razorpay webhook refund processed")[:255]
            event_id = raw_event_id or f"refund.processed:{refund_id or payment_id}"
            refund, order, idempotent_replay = process_signed_webhook_refund(
                payment_id=payment_id,
                refund_id=refund_id,
                amount_inr=amount_inr,
                reason=reason,
                event_id=event_id,
            )
            return Response(
                {
                    "success": True,
                    "event": event_type,
                    "refund_id": str(refund.id),
                    "refund_reference": refund.refund_reference,
                    "order_id": str(order.id),
                    "provider_order_id": order.provider_order_id,
                    "order_status": order.status,
                    "idempotent_replay": idempotent_replay,
                },
                status=status.HTTP_200_OK if idempotent_replay else status.HTTP_201_CREATED,
            )

        raise VidyaFlowError(
            message=f"Unsupported Razorpay webhook event '{event_type}'.",
            code="UNSUPPORTED_WEBHOOK_EVENT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


class PaymentProviderStatusView(APIView):
    """
    Non-secret payment sandbox vs Razorpay Test Mode readiness endpoint.
    """

    work_division = WorkDivision.FEES_FINANCE
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = CreatePaymentOrderSerializer

    @extend_schema(operation_id="v1_integrations_payment_provider_status")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        payload = get_payment_provider_status()
        return Response({"success": True, **payload, "data": payload})
