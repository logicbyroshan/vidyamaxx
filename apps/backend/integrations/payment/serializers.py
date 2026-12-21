"""
VidyaFloww Payment Gateway Sandbox, Reconciliation & Refund Serializers
"""

from decimal import Decimal
from rest_framework import serializers
from modules.finance.models import StudentFeeInvoice
from .models import PaymentGatewayOrder, PaymentRefundRecord


class CreatePaymentOrderSerializer(serializers.Serializer):
    invoice_id = serializers.UUIDField()
    amount_inr = serializers.DecimalField(max_digits=12, decimal_places=2)
    provider = serializers.ChoiceField(
        choices=PaymentGatewayOrder.Provider.choices,
        default=PaymentGatewayOrder.Provider.RAZORPAY,
    )
    currency = serializers.CharField(max_length=8, required=False, default="INR")
    idempotency_key = serializers.CharField(
        max_length=120, required=False, allow_blank=True, default=""
    )
    sandbox = serializers.BooleanField(required=False, default=None, allow_null=True)


class VerifyRazorpayCheckoutSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(max_length=100)
    razorpay_payment_id = serializers.CharField(max_length=100)
    razorpay_signature = serializers.CharField(max_length=255)


class SimulateOrderOutcomeSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=["succeeded", "failed", "retry"])
    failure_code = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    failure_reason = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    payment_mode = serializers.CharField(
        max_length=50, required=False, allow_blank=True, default=""
    )


class CreateRefundSerializer(serializers.Serializer):
    order_id = serializers.UUIDField()
    amount_inr = serializers.DecimalField(max_digits=12, decimal_places=2)
    reason = serializers.CharField(max_length=255)
    idempotency_key = serializers.CharField(
        max_length=120, required=False, allow_blank=True, default=""
    )
    sandbox = serializers.BooleanField(required=False, default=None, allow_null=True)


class VerifyRazorpayCheckoutSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(max_length=100)
    razorpay_payment_id = serializers.CharField(max_length=100)
    razorpay_signature = serializers.CharField(max_length=255)


class PaymentWebhookInputSerializer(serializers.Serializer):
    invoice_id = serializers.UUIDField()
    payment_id = serializers.CharField(max_length=100)
    amount_inr = serializers.DecimalField(max_digits=12, decimal_places=2)
    payment_mode = serializers.CharField(max_length=50, default="Razorpay Online")
    event_id = serializers.CharField(max_length=100)
    order_id = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )


class PayableInvoiceSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentFeeInvoice
        fields = [
            "id",
            "invoice_number",
            "admission_number",
            "student_name",
            "class_section_label",
            "net_assessed_fee_inr",
            "paid_amount_inr",
            "due_amount_inr",
            "status",
        ]


class PaymentGatewayOrderSerializer(serializers.ModelSerializer):
    order_id = serializers.CharField(source="provider_order_id", read_only=True)
    mode = serializers.SerializerMethodField()
    amount_paise = serializers.SerializerMethodField()
    invoice_number = serializers.CharField(source="invoice.invoice_number", read_only=True)
    admission_number = serializers.CharField(source="invoice.admission_number", read_only=True)
    student_name = serializers.CharField(source="invoice.student_name", read_only=True)
    class_section_label = serializers.CharField(
        source="invoice.class_section_label", read_only=True
    )
    invoice_due_amount_inr = serializers.DecimalField(
        source="invoice.due_amount_inr", max_digits=12, decimal_places=2, read_only=True
    )
    invoice_status = serializers.CharField(source="invoice.status", read_only=True)
    receipt_number = serializers.SerializerMethodField()
    receipt_status = serializers.SerializerMethodField()
    refunded_amount_inr = serializers.SerializerMethodField()
    remaining_refundable_inr = serializers.SerializerMethodField()

    class Meta:
        model = PaymentGatewayOrder
        fields = [
            "id",
            "order_id",
            "provider_order_id",
            "provider_payment_id",
            "provider",
            "mode",
            "is_sandbox",
            "invoice",
            "invoice_number",
            "admission_number",
            "student_name",
            "class_section_label",
            "invoice_due_amount_inr",
            "invoice_status",
            "amount_inr",
            "amount_paise",
            "currency",
            "status",
            "reconciliation_status",
            "attempt_count",
            "failure_code",
            "failure_reason",
            "receipt",
            "receipt_number",
            "receipt_status",
            "refunded_amount_inr",
            "remaining_refundable_inr",
            "settled_at",
            "reconciled_at",
            "reconciliation_notes",
            "idempotency_key",
            "branch",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_mode(self, obj: PaymentGatewayOrder) -> str:
        if obj.is_sandbox:
            return "sandbox"
        if obj.provider == PaymentGatewayOrder.Provider.RAZORPAY:
            return "razorpay_test"
        return "live"

    def get_amount_paise(self, obj: PaymentGatewayOrder) -> int:
        return int((obj.amount_inr * Decimal("100")).quantize(Decimal("1")))

    def get_receipt_number(self, obj: PaymentGatewayOrder) -> str:
        return obj.receipt.receipt_number if obj.receipt_id and obj.receipt else ""

    def get_receipt_status(self, obj: PaymentGatewayOrder) -> str:
        return obj.receipt.status if obj.receipt_id and obj.receipt else ""

    def _compute_refunded(self, obj: PaymentGatewayOrder) -> Decimal:
        annotated = getattr(obj, "processed_refunded_inr", None)
        if annotated is not None:
            return Decimal(str(annotated)).quantize(Decimal("0.01"))
        total = Decimal("0.00")
        for r in obj.refunds.all():
            if r.status == PaymentRefundRecord.Status.PROCESSED:
                total += r.amount_inr
        return total.quantize(Decimal("0.01"))

    def get_refunded_amount_inr(self, obj: PaymentGatewayOrder) -> str:
        return f"{self._compute_refunded(obj):.2f}"

    def get_remaining_refundable_inr(self, obj: PaymentGatewayOrder) -> str:
        if obj.status not in {
            PaymentGatewayOrder.Status.PAID,
            PaymentGatewayOrder.Status.PARTIALLY_REFUNDED,
        }:
            return "0.00"
        remaining = max(Decimal("0.00"), obj.amount_inr - self._compute_refunded(obj))
        return f"{remaining:.2f}"


class PaymentRefundRecordSerializer(serializers.ModelSerializer):
    provider_order_id = serializers.CharField(
        source="order.provider_order_id", read_only=True
    )
    provider = serializers.CharField(source="order.provider", read_only=True)
    order_status = serializers.CharField(source="order.status", read_only=True)
    invoice_id = serializers.UUIDField(source="order.invoice_id", read_only=True)
    invoice_number = serializers.CharField(
        source="order.invoice.invoice_number", read_only=True
    )
    student_name = serializers.CharField(
        source="order.invoice.student_name", read_only=True
    )
    admission_number = serializers.CharField(
        source="order.invoice.admission_number", read_only=True
    )
    receipt_number = serializers.SerializerMethodField()

    class Meta:
        model = PaymentRefundRecord
        fields = [
            "id",
            "order",
            "provider_order_id",
            "provider",
            "order_status",
            "invoice_id",
            "invoice_number",
            "student_name",
            "admission_number",
            "receipt",
            "receipt_number",
            "refund_reference",
            "amount_inr",
            "reason",
            "status",
            "is_sandbox",
            "idempotency_key",
            "processed_at",
            "branch",
            "created_at",
        ]
        read_only_fields = fields

    def get_receipt_number(self, obj: PaymentRefundRecord) -> str:
        return obj.receipt.receipt_number if obj.receipt_id and obj.receipt else ""
