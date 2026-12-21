"""
VidyaFloww Payment Gateway Sandbox Orders & Refund Ledger Models
"""

from decimal import Decimal
from django.db import models
from common.models import TenantScopedModel


class PaymentGatewayOrder(TenantScopedModel):
    """
    Tracks gateway payment orders (local deterministic sandbox or webhook-settled),
    checkout failure/retry attempts, receipt linkage, and reconciliation status.
    """

    class Provider(models.TextChoices):
        RAZORPAY = "razorpay", "Razorpay"
        CASHFREE = "cashfree", "Cashfree"
        SANDBOX_UPI = "sandbox_upi", "Sandbox UPI"

    class Status(models.TextChoices):
        CREATED = "created", "Created"
        PAID = "paid", "Paid"
        FAILED = "failed", "Failed"
        PARTIALLY_REFUNDED = "partially_refunded", "Partially Refunded"
        REFUNDED = "refunded", "Refunded"

    class ReconciliationStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        MATCHED = "matched", "Matched"
        DISCREPANCY = "discrepancy", "Discrepancy"

    invoice = models.ForeignKey(
        "finance.StudentFeeInvoice",
        on_delete=models.PROTECT,
        related_name="gateway_orders",
    )
    provider = models.CharField(
        max_length=32,
        choices=Provider.choices,
        default=Provider.RAZORPAY,
    )
    provider_order_id = models.CharField(max_length=100, db_index=True)
    provider_payment_id = models.CharField(max_length=100, blank=True, default="")
    amount_inr = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=8, default="INR")
    is_sandbox = models.BooleanField(default=True)
    status = models.CharField(
        max_length=24,
        choices=Status.choices,
        default=Status.CREATED,
        db_index=True,
    )
    reconciliation_status = models.CharField(
        max_length=20,
        choices=ReconciliationStatus.choices,
        default=ReconciliationStatus.PENDING,
        db_index=True,
    )
    attempt_count = models.PositiveSmallIntegerField(default=1)
    failure_code = models.CharField(max_length=64, blank=True, default="")
    failure_reason = models.CharField(max_length=255, blank=True, default="")
    receipt = models.ForeignKey(
        "finance.FeeReceipt",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="gateway_orders",
    )
    settled_at = models.DateTimeField(null=True, blank=True)
    reconciled_at = models.DateTimeField(null=True, blank=True)
    reconciliation_notes = models.CharField(max_length=255, blank=True, default="")
    idempotency_key = models.CharField(max_length=120, blank=True, default="")

    class Meta:
        db_table = "payment_gateway_order"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["school", "status", "created_at"],
                name="idx_pg_order_school_status_ts",
            ),
            models.Index(
                fields=["school", "reconciliation_status"],
                name="idx_pg_order_school_recon",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount_inr__gt=Decimal("0.00")),
                name="chk_pg_order_amount_positive",
            ),
            models.UniqueConstraint(
                fields=["school", "provider_order_id"],
                name="uq_pg_order_school_provider_order_id",
            ),
            models.UniqueConstraint(
                fields=["school", "idempotency_key"],
                condition=~models.Q(idempotency_key=""),
                name="uq_pg_order_school_idempotency",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.provider_order_id} ({self.status})"


class PaymentRefundRecord(TenantScopedModel):
    """
    Immutable audit-backed record of local sandbox / gateway refunds linked to a
    settled PaymentGatewayOrder and corresponding FeeReceipt.
    """

    class Status(models.TextChoices):
        PROCESSED = "processed", "Processed"
        FAILED = "failed", "Failed"

    order = models.ForeignKey(
        PaymentGatewayOrder,
        on_delete=models.PROTECT,
        related_name="refunds",
    )
    receipt = models.ForeignKey(
        "finance.FeeReceipt",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="gateway_refunds",
    )
    refund_reference = models.CharField(max_length=100, db_index=True)
    amount_inr = models.DecimalField(max_digits=12, decimal_places=2)
    reason = models.CharField(max_length=255)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PROCESSED,
        db_index=True,
    )
    is_sandbox = models.BooleanField(default=True)
    idempotency_key = models.CharField(max_length=120, blank=True, default="")
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "payment_refund_record"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["school", "order", "status"],
                name="idx_pg_refund_school_order",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount_inr__gt=Decimal("0.00")),
                name="chk_pg_refund_amount_positive",
            ),
            models.UniqueConstraint(
                fields=["school", "refund_reference"],
                name="uq_pg_refund_school_reference",
            ),
            models.UniqueConstraint(
                fields=["school", "idempotency_key"],
                condition=~models.Q(idempotency_key=""),
                name="uq_pg_refund_school_idempotency",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.refund_reference} ({self.amount_inr} INR)"
