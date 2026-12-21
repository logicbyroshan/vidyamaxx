"""
VidyaFloww Payment Gateway Sandbox, Failure Recovery, Reconciliation,
Refunds & Signed Webhook Views
"""

from decimal import Decimal
from django.conf import settings
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError
from common.permissions import HasWorkDivisionAccess, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from modules.finance.models import StudentFeeInvoice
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
)
from .services import (
    create_payment_order,
    create_sandbox_payment_order,
    process_sandbox_refund,
    process_signed_webhook_settlement,
    reconcile_payment_order,
    simulate_sandbox_order_outcome,
    verify_razorpay_signature,
)


def sandbox_enabled():
    return getattr(settings, "PAYMENT_SANDBOX_ENABLED", False)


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

        if not sandbox_enabled():
            invoice = get_object_or_404(
                StudentFeeInvoice, pk=d["invoice_id"], school=request.school, branch=request.branch
            )
            order, is_live = create_payment_order(
                invoice_number=invoice.invoice_number,
                amount_inr=d["amount_inr"],
                provider=d["provider"],
            )
            return Response(
                {"success": True, "live_gateway": is_live, "order": order},
                status=status.HTTP_201_CREATED,
            )

        idem_key = d.get("idempotency_key") or request.META.get("HTTP_IDEMPOTENCY_KEY", "")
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
                "sandbox_mode": True,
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
                "sandbox_mode": True,
                "data": refunds_data,
                "results": refunds_data,
                "refunds": refunds_data,
                "summary": summary,
            }
        )

    @extend_schema(operation_id="v1_integrations_payment_create_refund")
    def post(self, request):
        require_sandbox()
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = CreateRefundSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        idem_key = d.get("idempotency_key") or request.META.get("HTTP_IDEMPOTENCY_KEY", "")
        refund, order, idempotent_replay = process_sandbox_refund(
            school=request.school,
            branch=getattr(request, "branch", None),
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
                "sandbox_mode": True,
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

    permission_classes = [AllowAny]
    serializer_class = PaymentWebhookInputSerializer

    @extend_schema(operation_id="v1_integrations_payment_webhook")
    def post(self, request):
        signature = request.META.get("HTTP_X_RAZORPAY_SIGNATURE", "")
        if not verify_razorpay_signature(request.body, signature):
            raise ForbiddenActionError(
                message="Invalid or missing payment gateway HMAC signature.",
                code="INVALID_WEBHOOK_SIGNATURE",
            )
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
