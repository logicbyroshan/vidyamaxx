"""
Accounting Serializers — Input Validation & Response Representations
"""

from decimal import Decimal
from django.utils import timezone
from rest_framework import serializers

from .models import AccountingPeriod, ChartOfAccount, JournalEntry, JournalLine


class ChartOfAccountCreateSerializer(serializers.Serializer):
    account_code = serializers.CharField(max_length=50)
    account_name = serializers.CharField(max_length=150)
    account_type = serializers.ChoiceField(choices=ChartOfAccount.AccountType.choices)

    def validate_account_code(self, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Account code cannot be blank.")
        return cleaned

    def validate_account_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Account name cannot be blank.")
        return cleaned


class ChartOfAccountOutputSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChartOfAccount
        fields = [
            "id",
            "account_code",
            "account_name",
            "account_type",
            "balance_inr",
            "branch_id",
            "created_at",
        ]


class JournalLineInputSerializer(serializers.Serializer):
    account_id = serializers.UUIDField()
    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    debit_inr = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, default=Decimal("0.00")
    )
    credit_inr = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, default=Decimal("0.00")
    )

    def validate(self, attrs):
        debit = attrs.get("debit_inr", Decimal("0.00"))
        credit = attrs.get("credit_inr", Decimal("0.00"))
        if debit < Decimal("0.00") or credit < Decimal("0.00"):
            raise serializers.ValidationError("Debit and credit amounts must be non-negative.")
        if debit > Decimal("0.00") and credit > Decimal("0.00"):
            raise serializers.ValidationError("A journal line cannot have both debit and credit amounts.")
        if debit == Decimal("0.00") and credit == Decimal("0.00"):
            raise serializers.ValidationError("A journal line must have either a positive debit or credit amount.")
        attrs["description"] = attrs.get("description", "").strip()
        return attrs


class JournalEntryCreateSerializer(serializers.Serializer):
    entry_date = serializers.DateField(required=False, default=timezone.localdate)
    description = serializers.CharField(max_length=255)
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    lines = JournalLineInputSerializer(many=True)

    def validate_description(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Description cannot be blank.")
        return cleaned

    def validate_reference(self, value: str) -> str:
        return value.strip()

    def validate_lines(self, lines):
        if len(lines) < 2:
            raise serializers.ValidationError(
                "A double-entry journal requires at least two lines."
            )
        distinct_accounts = {line["account_id"] for line in lines}
        if len(distinct_accounts) < 2:
            raise serializers.ValidationError(
                "A double-entry journal must reference at least two distinct accounts."
            )
        total_debit = sum((line["debit_inr"] for line in lines), Decimal("0.00"))
        total_credit = sum((line["credit_inr"] for line in lines), Decimal("0.00"))
        if total_debit <= Decimal("0.00") or total_credit <= Decimal("0.00"):
            raise serializers.ValidationError("Journal totals must be greater than zero.")
        if total_debit != total_credit:
            raise serializers.ValidationError(
                f"Journal entry is not balanced: total debits ({total_debit}) must equal total credits ({total_credit})."
            )
        return lines


class JournalLineOutputSerializer(serializers.ModelSerializer):
    account_id = serializers.UUIDField(source="account.id", read_only=True)
    account_code = serializers.CharField(source="account.account_code", read_only=True)
    account_name = serializers.CharField(source="account.account_name", read_only=True)
    account_type = serializers.CharField(source="account.account_type", read_only=True)

    class Meta:
        model = JournalLine
        fields = [
            "id",
            "line_number",
            "account_id",
            "account_code",
            "account_name",
            "account_type",
            "description",
            "debit_inr",
            "credit_inr",
        ]


class JournalEntryOutputSerializer(serializers.ModelSerializer):
    lines = JournalLineOutputSerializer(many=True, read_only=True)
    reversed_entry_id = serializers.UUIDField(read_only=True)
    reversal_entry_id = serializers.SerializerMethodField()
    is_reversal = serializers.SerializerMethodField()

    class Meta:
        model = JournalEntry
        fields = [
            "id",
            "entry_number",
            "entry_date",
            "description",
            "reference",
            "status",
            "is_reversal",
            "reversed_entry_id",
            "reversal_entry_id",
            "reversed_at",
            "reversal_reason",
            "total_debit_inr",
            "total_credit_inr",
            "branch_id",
            "created_at",
            "lines",
        ]

    def get_reversal_entry_id(self, obj):
        reversal = getattr(obj, "reversal_entry", None)
        return str(reversal.id) if reversal else None

    def get_is_reversal(self, obj) -> bool:
        return obj.reversed_entry_id is not None


class JournalEntryReverseSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255)
    reversal_date = serializers.DateField(required=False, allow_null=True)

    def validate_reason(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Reversal reason is required.")
        return cleaned


class AccountingPeriodCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    start_date = serializers.DateField()
    end_date = serializers.DateField()

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Period name cannot be blank.")
        return cleaned

    def validate(self, attrs):
        if attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError(
                {"end_date": "End date cannot be earlier than start date."}
            )
        return attrs


class AccountingPeriodCloseSerializer(serializers.Serializer):
    closing_notes = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )

    def validate_closing_notes(self, value: str) -> str:
        return value.strip()


class AccountingPeriodReopenSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255)

    def validate_reason(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Reopen reason is required.")
        return cleaned


class AccountingPeriodOutputSerializer(serializers.ModelSerializer):
    closed_by_id = serializers.UUIDField(read_only=True)
    closed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = AccountingPeriod
        fields = [
            "id",
            "name",
            "start_date",
            "end_date",
            "status",
            "closed_at",
            "closed_by_id",
            "closed_by_name",
            "closing_notes",
            "reopened_at",
            "reopen_reason",
            "closing_total_debit_inr",
            "closing_total_credit_inr",
            "closing_net_surplus_inr",
            "branch_id",
            "created_at",
            "updated_at",
        ]

    def get_closed_by_name(self, obj) -> str | None:
        if obj.closed_by_id and obj.closed_by:
            return obj.closed_by.full_name or obj.closed_by.email
        return None
