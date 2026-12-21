"""
Accounting Services — Atomic Write Operations (Chart of Accounts, Journal Posting & Reversal)
"""

from decimal import Decimal
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from .models import ChartOfAccount, JournalEntry, JournalLine
from .selectors import scoped_accounts, scoped_entries

ZERO = Decimal("0.00")


class AccountingValidationError(Exception):
    """Domain validation error mapped to HTTP 400."""


class AccountingConflictError(Exception):
    """Domain state conflict mapped to HTTP 409."""


def _next_entry_number(school, entry_date) -> str:
    prefix = f"JE-{entry_date.year}-"
    existing = (
        JournalEntry.objects.select_for_update()
        .filter(school=school, entry_number__startswith=prefix)
        .values_list("entry_number", flat=True)
    )
    max_seq = 0
    for number in existing:
        suffix = number[len(prefix):]
        if suffix.isdigit():
            max_seq = max(max_seq, int(suffix))
    return f"{prefix}{max_seq + 1:04d}"


def _apply_balance_delta(account: ChartOfAccount, debit: Decimal, credit: Decimal) -> None:
    if account.is_debit_normal:
        account.balance_inr += debit - credit
    else:
        account.balance_inr += credit - debit


@transaction.atomic
def create_account(request, data: dict) -> ChartOfAccount:
    try:
        return ChartOfAccount.objects.create(
            school=request.school,
            branch=request.branch,
            created_by_id=request.user.pk,
            account_code=data["account_code"],
            account_name=data["account_name"],
            account_type=data["account_type"],
            balance_inr=ZERO,
        )
    except IntegrityError as exc:
        raise AccountingConflictError(
            "An account with this code already exists for this school."
        ) from exc


@transaction.atomic
def post_journal_entry(request, data: dict) -> JournalEntry:
    lines_data = data["lines"]
    if len(lines_data) < 2:
        raise AccountingValidationError("A double-entry journal requires at least two lines.")

    total_debit = sum((line["debit_inr"] for line in lines_data), ZERO)
    total_credit = sum((line["credit_inr"] for line in lines_data), ZERO)
    if total_debit <= ZERO or total_debit != total_credit:
        raise AccountingValidationError(
            "Journal entry must be strictly balanced with positive totals."
        )

    account_ids = sorted({line["account_id"] for line in lines_data})
    locked_accounts = list(
        scoped_accounts(request)
        .select_for_update()
        .filter(id__in=account_ids)
        .order_by("id")
    )
    accounts_by_id = {acc.id: acc for acc in locked_accounts}
    if len(accounts_by_id) != len(account_ids):
        raise AccountingValidationError(
            "One or more accounts do not exist in the active school and branch."
        )

    entry_date = data["entry_date"]
    entry = JournalEntry.objects.create(
        school=request.school,
        branch=request.branch,
        created_by_id=request.user.pk,
        entry_number=_next_entry_number(request.school, entry_date),
        entry_date=entry_date,
        description=data["description"],
        reference=data.get("reference", ""),
        status=JournalEntry.Status.POSTED,
        total_debit_inr=total_debit,
        total_credit_inr=total_credit,
    )

    line_objects = []
    for idx, line in enumerate(lines_data, start=1):
        account = accounts_by_id[line["account_id"]]
        debit = line["debit_inr"]
        credit = line["credit_inr"]
        line_objects.append(
            JournalLine(
                school=request.school,
                branch=request.branch,
                created_by_id=request.user.pk,
                entry=entry,
                account=account,
                line_number=idx,
                description=line.get("description", ""),
                debit_inr=debit,
                credit_inr=credit,
            )
        )
        _apply_balance_delta(account, debit, credit)

    JournalLine.objects.bulk_create(line_objects)
    now = timezone.now()
    for account in locked_accounts:
        account.updated_by_id = request.user.pk
        account.updated_at = now
    ChartOfAccount.objects.bulk_update(
        locked_accounts, ["balance_inr", "updated_by_id", "updated_at"]
    )

    return (
        scoped_entries(request)
        .select_related("reversed_entry", "reversal_entry")
        .prefetch_related("lines__account")
        .get(pk=entry.pk)
    )


@transaction.atomic
def reverse_journal_entry(request, pk, *, reason: str, reversal_date=None):
    original = get_object_or_404(
        scoped_entries(request).select_for_update(),
        pk=pk,
    )
    if original.reversed_entry_id is not None:
        raise AccountingConflictError("Cannot reverse a reversal journal entry.")
    if (
        original.status == JournalEntry.Status.REVERSED
        or JournalEntry.objects.filter(reversed_entry=original).exists()
    ):
        raise AccountingConflictError("Journal entry has already been reversed.")

    today = timezone.localdate()
    effective_date = reversal_date or max(today, original.entry_date)
    if effective_date < original.entry_date:
        raise AccountingValidationError(
            "Reversal date cannot be earlier than the original entry date."
        )

    original_lines = list(
        original.lines.order_by("line_number", "created_at")
    )
    if len(original_lines) < 2:
        raise AccountingConflictError("Original journal entry has invalid lines.")

    account_ids = sorted({line.account_id for line in original_lines})
    locked_accounts = list(
        scoped_accounts(request)
        .select_for_update()
        .filter(id__in=account_ids)
        .order_by("id")
    )
    accounts_by_id = {acc.id: acc for acc in locked_accounts}
    if len(accounts_by_id) != len(account_ids):
        raise AccountingConflictError(
            "One or more accounts from the original entry are no longer available in this branch."
        )

    now = timezone.now()
    reversal_description = f"Reversal of {original.entry_number}: {reason}"[:255]
    reversal = JournalEntry.objects.create(
        school=request.school,
        branch=request.branch,
        created_by_id=request.user.pk,
        entry_number=_next_entry_number(request.school, effective_date),
        entry_date=effective_date,
        description=reversal_description,
        reference=original.entry_number,
        status=JournalEntry.Status.POSTED,
        reversed_entry=original,
        total_debit_inr=original.total_credit_inr,
        total_credit_inr=original.total_debit_inr,
    )

    reversal_lines = []
    for idx, orig_line in enumerate(original_lines, start=1):
        account = accounts_by_id[orig_line.account_id]
        swapped_debit = orig_line.credit_inr
        swapped_credit = orig_line.debit_inr
        reversal_lines.append(
            JournalLine(
                school=request.school,
                branch=request.branch,
                created_by_id=request.user.pk,
                entry=reversal,
                account=account,
                line_number=idx,
                description=orig_line.description,
                debit_inr=swapped_debit,
                credit_inr=swapped_credit,
            )
        )
        _apply_balance_delta(account, swapped_debit, swapped_credit)

    JournalLine.objects.bulk_create(reversal_lines)

    original.status = JournalEntry.Status.REVERSED
    original.reversed_at = now
    original.reversal_reason = reason
    original.updated_by_id = request.user.pk
    original.save(
        update_fields=["status", "reversed_at", "reversal_reason", "updated_by_id", "updated_at"]
    )

    for account in locked_accounts:
        account.updated_by_id = request.user.pk
        account.updated_at = now
    ChartOfAccount.objects.bulk_update(
        locked_accounts, ["balance_inr", "updated_by_id", "updated_at"]
    )

    reversal_loaded = (
        scoped_entries(request)
        .select_related("reversed_entry", "reversal_entry")
        .prefetch_related("lines__account")
        .get(pk=reversal.pk)
    )
    original_loaded = (
        scoped_entries(request)
        .select_related("reversed_entry", "reversal_entry")
        .prefetch_related("lines__account")
        .get(pk=original.pk)
    )
    return original_loaded, reversal_loaded
