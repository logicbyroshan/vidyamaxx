"""
VidyaFloww Payment Gateway Read Selectors & Reconciliation Summaries
"""

from decimal import Decimal
from typing import Any, Dict, Optional
from django.db.models import Q, Sum
from django.db.models.functions import Coalesce

from modules.finance.models import StudentFeeInvoice
from .models import PaymentGatewayOrder, PaymentRefundRecord


def get_scoped_orders(
    *,
    school_id,
    branch_id=None,
    status: Optional[str] = None,
    reconciliation_status: Optional[str] = None,
    provider: Optional[str] = None,
):
    qs = (
        PaymentGatewayOrder.objects.for_school(school_id)
        .for_branch(branch_id)
        .select_related("invoice", "receipt")
        .prefetch_related("refunds")
        .annotate(
            processed_refunded_inr=Coalesce(
                Sum(
                    "refunds__amount_inr",
                    filter=Q(refunds__status=PaymentRefundRecord.Status.PROCESSED),
                ),
                Decimal("0.00"),
            )
        )
    )
    if status:
        qs = qs.filter(status=status)
    if reconciliation_status:
        qs = qs.filter(reconciliation_status=reconciliation_status)
    if provider:
        qs = qs.filter(provider=provider)
    return qs


def get_scoped_refunds(
    *,
    school_id,
    branch_id=None,
    order_id=None,
    status: Optional[str] = None,
):
    qs = (
        PaymentRefundRecord.objects.for_school(school_id)
        .for_branch(branch_id)
        .select_related("order", "order__invoice", "receipt")
    )
    if order_id:
        qs = qs.filter(order_id=order_id)
    if status:
        qs = qs.filter(status=status)
    return qs


def get_payable_invoices(*, school_id, branch_id=None):
    return (
        StudentFeeInvoice.objects.for_school(school_id)
        .for_branch(branch_id)
        .filter(due_amount_inr__gt=Decimal("0.00"))
        .order_by("-created_at")
    )


def build_reconciliation_metrics(*, school_id, branch_id=None) -> Dict[str, Any]:
    orders = list(get_scoped_orders(school_id=school_id, branch_id=branch_id))
    settled_statuses = {
        PaymentGatewayOrder.Status.PAID,
        PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
        PaymentGatewayOrder.Status.REFUNDED,
    }

    total_orders = len(orders)
    created_orders = 0
    paid_orders = 0
    failed_orders = 0
    partially_refunded_orders = 0
    refunded_orders = 0

    matched_count = 0
    pending_count = 0
    discrepancy_count = 0

    total_settled_inr = Decimal("0.00")
    total_refunded_inr = Decimal("0.00")
    net_reconciled_inr = Decimal("0.00")
    discrepancy_orders = []

    for order in orders:
        if order.status == PaymentGatewayOrder.Status.CREATED:
            created_orders += 1
        elif order.status == PaymentGatewayOrder.Status.PAID:
            paid_orders += 1
        elif order.status == PaymentGatewayOrder.Status.FAILED:
            failed_orders += 1
        elif order.status == PaymentGatewayOrder.Status.PARTIALLY_REFUNDED:
            partially_refunded_orders += 1
        elif order.status == PaymentGatewayOrder.Status.REFUNDED:
            refunded_orders += 1

        if order.reconciliation_status == PaymentGatewayOrder.ReconciliationStatus.MATCHED:
            matched_count += 1
        elif order.reconciliation_status == PaymentGatewayOrder.ReconciliationStatus.DISCREPANCY:
            discrepancy_count += 1
            discrepancy_orders.append(order)
        else:
            pending_count += 1

        refunded_for_order = Decimal(
            str(getattr(order, "processed_refunded_inr", Decimal("0.00")) or Decimal("0.00"))
        )
        total_refunded_inr += refunded_for_order

        if order.status in settled_statuses:
            total_settled_inr += order.amount_inr
            if order.reconciliation_status == PaymentGatewayOrder.ReconciliationStatus.MATCHED:
                net_reconciled_inr += max(Decimal("0.00"), order.amount_inr - refunded_for_order)

    net_settled_inr = max(Decimal("0.00"), total_settled_inr - total_refunded_inr)

    return {
        "total_orders": total_orders,
        "created_orders": created_orders,
        "paid_orders": paid_orders,
        "failed_orders": failed_orders,
        "partially_refunded_orders": partially_refunded_orders,
        "refunded_orders": refunded_orders,
        "matched_count": matched_count,
        "pending_count": pending_count,
        "discrepancy_count": discrepancy_count,
        "total_settled_inr": f"{total_settled_inr:.2f}",
        "total_refunded_inr": f"{total_refunded_inr:.2f}",
        "net_settled_inr": f"{net_settled_inr:.2f}",
        "net_reconciled_inr": f"{net_reconciled_inr:.2f}",
        "discrepancy_orders": discrepancy_orders,
    }


def build_refunds_summary(*, school_id, branch_id=None) -> Dict[str, Any]:
    refunds = list(get_scoped_refunds(school_id=school_id, branch_id=branch_id))
    processed_count = 0
    failed_count = 0
    total_refunded_inr = Decimal("0.00")

    for refund in refunds:
        if refund.status == PaymentRefundRecord.Status.PROCESSED:
            processed_count += 1
            total_refunded_inr += refund.amount_inr
        else:
            failed_count += 1

    return {
        "total_refunds": len(refunds),
        "processed_count": processed_count,
        "failed_count": failed_count,
        "total_refunded_inr": f"{total_refunded_inr:.2f}",
    }
