"""
VidyaFloww Tenant-Scoped Chart of Accounts, Double-Entry Journal & General Ledger Models
"""

from decimal import Decimal
from django.conf import settings
from django.db import models
from common.models import TenantScopedModel


class ChartOfAccount(TenantScopedModel):
    class AccountType(models.TextChoices):
        ASSET = "ASSET", "Asset"
        LIABILITY = "LIABILITY", "Liability"
        INCOME = "INCOME", "Income"
        EXPENSE = "EXPENSE", "Expense"
        EQUITY = "EQUITY", "Equity"

    account_code = models.CharField(max_length=50)
    account_name = models.CharField(max_length=150)
    account_type = models.CharField(
        max_length=20, choices=AccountType.choices, default=AccountType.INCOME
    )
    balance_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )

    class Meta:
        db_table = "accounting_chart_of_account"
        ordering = ["account_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "account_code"], name="uq_coa_school_code"
            )
        ]

    @property
    def is_debit_normal(self) -> bool:
        return self.account_type in {self.AccountType.ASSET, self.AccountType.EXPENSE}

    def __str__(self):
        return f"{self.account_code} - {self.account_name}"


class JournalEntry(TenantScopedModel):
    """Immutable double-entry journal header; corrections are posted via reversal entries."""

    class Status(models.TextChoices):
        POSTED = "POSTED", "Posted"
        REVERSED = "REVERSED", "Reversed"

    entry_number = models.CharField(max_length=40)
    entry_date = models.DateField(db_index=True)
    description = models.CharField(max_length=255)
    reference = models.CharField(max_length=100, blank=True, default="")
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.POSTED, db_index=True
    )
    reversed_entry = models.OneToOneField(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="reversal_entry",
    )
    reversed_at = models.DateTimeField(null=True, blank=True)
    reversal_reason = models.CharField(max_length=255, blank=True, default="")
    total_debit_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    total_credit_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )

    class Meta:
        db_table = "accounting_journal_entry"
        ordering = ["-entry_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "entry_number"],
                name="uq_journal_entry_school_number",
            ),
            models.CheckConstraint(
                condition=models.Q(total_debit_inr=models.F("total_credit_inr"))
                & models.Q(total_debit_inr__gt=Decimal("0.00")),
                name="ck_journal_entry_balanced_positive",
            ),
        ]

    def __str__(self):
        return f"{self.entry_number} ({self.entry_date})"


class JournalLine(TenantScopedModel):
    """Individual single-sided debit or credit line belonging to a JournalEntry."""

    entry = models.ForeignKey(
        JournalEntry,
        on_delete=models.CASCADE,
        related_name="lines",
    )
    account = models.ForeignKey(
        ChartOfAccount,
        on_delete=models.PROTECT,
        related_name="journal_lines",
    )
    line_number = models.PositiveSmallIntegerField(default=1)
    description = models.CharField(max_length=255, blank=True, default="")
    debit_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    credit_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )

    class Meta:
        db_table = "accounting_journal_line"
        ordering = ["entry_id", "line_number", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(debit_inr__gte=Decimal("0.00"))
                & models.Q(credit_inr__gte=Decimal("0.00"))
                & (
                    (
                        models.Q(debit_inr__gt=Decimal("0.00"))
                        & models.Q(credit_inr=Decimal("0.00"))
                    )
                    | (
                        models.Q(credit_inr__gt=Decimal("0.00"))
                        & models.Q(debit_inr=Decimal("0.00"))
                    )
                ),
                name="ck_journal_line_single_sided_positive",
            ),
        ]

    def __str__(self):
        return f"{self.entry_id}#{self.line_number} Dr:{self.debit_inr} Cr:{self.credit_inr}"


class AccountingPeriod(TenantScopedModel):
    """Fiscal close period governing journal posting/reversal immutability and statement snapshots."""

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        CLOSED = "CLOSED", "Closed"

    name = models.CharField(max_length=120)
    start_date = models.DateField(db_index=True)
    end_date = models.DateField(db_index=True)
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.OPEN, db_index=True
    )
    closed_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="closed_accounting_periods",
    )
    closing_notes = models.CharField(max_length=255, blank=True, default="")
    reopened_at = models.DateTimeField(null=True, blank=True)
    reopen_reason = models.CharField(max_length=255, blank=True, default="")
    closing_total_debit_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    closing_total_credit_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    closing_net_surplus_inr = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )

    class Meta:
        db_table = "accounting_period"
        ordering = ["-start_date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="ck_accounting_period_valid_dates",
            ),
            models.UniqueConstraint(
                fields=["school", "branch", "name"],
                condition=models.Q(branch__isnull=False),
                name="uq_accounting_period_school_branch_name",
            ),
            models.UniqueConstraint(
                fields=["school", "name"],
                condition=models.Q(branch__isnull=True),
                name="uq_accounting_period_school_null_branch_name",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.start_date} to {self.end_date}) [{self.status}]"
