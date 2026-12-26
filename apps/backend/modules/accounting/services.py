"""
Accounting Services — Atomic Write Operations (Chart of Accounts, Journal Posting, Reversal & Period Close)
"""

from decimal import Decimal
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from core.organizations.models import School
from platform_services.audit.models import AuditEvent
from platform_services.audit.services import record_audit_event

from .models import AccountingPeriod, ChartOfAccount, JournalEntry, JournalLine
from .selectors import (
    compute_period_closing_snapshot,
    scoped_accounts,
    scoped_entries,
)

ZERO = Decimal("0.00")


class AccountingValidationError(Exception):
    """Domain validation error mapped to HTTP 400."""


class AccountingConflictError(Exception):
    """Domain state conflict mapped to HTTP 409."""


def _assert_date_not_in_closed_period(
    school,
    branch,
    target_date,
    *,
    action_label: str,
) -> None:
    """Locks any periods covering target_date and rejects writes inside a CLOSED period."""
    overlapping_periods = list(
        AccountingPeriod.objects.select_for_update()
        .filter(
            school=school,
            branch=branch,
            start_date__lte=target_date,
            end_date__gte=target_date,
        )
        .order_by("start_date", "id")
    )
    for period in overlapping_periods:
        if period.status == AccountingPeriod.Status.CLOSED:
            raise AccountingValidationError(
                f"Cannot {action_label} for {target_date.isoformat()}: accounting period "
                f"'{period.name}' ({period.start_date.isoformat()} to {period.end_date.isoformat()}) is closed."
            )


def _next_entry_number(school, entry_date) -> str:
    # Lock the School row so concurrent first-of-year entries cannot both compute JE-YYYY-0001.
    School.objects.select_for_update().get(id=school.id)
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

    entry_date = data["entry_date"]
    _assert_date_not_in_closed_period(
        request.school,
        request.branch,
        entry_date,
        action_label="post journal entry",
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

    # Reject reversal if either the original entry's date or the reversal date is in a CLOSED period.
    _assert_date_not_in_closed_period(
        request.school,
        request.branch,
        original.entry_date,
        action_label="reverse journal entry from original date",
    )
    if effective_date != original.entry_date:
        _assert_date_not_in_closed_period(
            request.school,
            request.branch,
            effective_date,
            action_label="post reversal entry",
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


def _actor_name(user) -> str:
    if not user:
        return "System"
    return getattr(user, "full_name", "") or getattr(user, "email", "") or "System"


@transaction.atomic
def create_accounting_period(
    school,
    branch,
    user,
    name: str,
    start_date,
    end_date,
) -> AccountingPeriod:
    cleaned_name = (name or "").strip()
    if not cleaned_name:
        raise AccountingValidationError("Accounting period name cannot be blank.")
    if start_date is None or end_date is None:
        raise AccountingValidationError("Both start_date and end_date are required.")
    if end_date < start_date:
        raise AccountingValidationError(
            "Period end_date cannot be earlier than start_date."
        )

    existing_periods = list(
        AccountingPeriod.objects.select_for_update()
        .filter(school=school, branch=branch)
        .order_by("start_date", "id")
    )
    for existing in existing_periods:
        if existing.name.strip().lower() == cleaned_name.lower():
            raise AccountingConflictError(
                f"An accounting period named '{cleaned_name}' already exists for this branch."
            )
        if start_date <= existing.end_date and existing.start_date <= end_date:
            raise AccountingValidationError(
                f"Date range {start_date.isoformat()} to {end_date.isoformat()} overlaps with "
                f"existing period '{existing.name}' ({existing.start_date.isoformat()} to "
                f"{existing.end_date.isoformat()})."
            )

    try:
        period = AccountingPeriod.objects.create(
            school=school,
            branch=branch,
            created_by_id=getattr(user, "pk", None),
            name=cleaned_name,
            start_date=start_date,
            end_date=end_date,
            status=AccountingPeriod.Status.OPEN,
        )
    except IntegrityError as exc:
        raise AccountingConflictError(
            f"An accounting period named '{cleaned_name}' already exists for this branch."
        ) from exc

    record_audit_event(
        action="ACCOUNTING_PERIOD_CREATED",
        category=AuditEvent.Category.FINANCE,
        status=AuditEvent.Status.SUCCESS,
        school_id=school.id,
        tenant_id=getattr(school, "tenant_id", None),
        actor_user_id=getattr(user, "pk", None),
        actor_name=_actor_name(user),
        actor_role_label="SCHOOL_ADMIN",
        target_type="AccountingPeriod",
        target_id=str(period.id),
        metadata={
            "name": period.name,
            "start_date": period.start_date.isoformat(),
            "end_date": period.end_date.isoformat(),
            "branch_id": str(branch.id) if branch else None,
        },
    )
    return period


@transaction.atomic
def close_accounting_period(
    school,
    branch,
    user,
    period_id,
    closing_notes: str = "",
) -> AccountingPeriod:
    period = get_object_or_404(
        AccountingPeriod.objects.select_for_update().filter(
            school=school, branch=branch
        ),
        pk=period_id,
    )
    if period.status == AccountingPeriod.Status.CLOSED:
        raise AccountingConflictError(
            f"Accounting period '{period.name}' is already closed."
        )

    snapshot = compute_period_closing_snapshot(
        school, branch, period.start_date, period.end_date
    )
    if not snapshot["is_balanced"]:
        raise AccountingValidationError(
            f"Cannot close accounting period '{period.name}': trial balance is out of balance "
            f"(debits {snapshot['total_debit_inr']:.2f} != credits {snapshot['total_credit_inr']:.2f})."
        )

    now = timezone.now()
    cleaned_notes = (closing_notes or "").strip()[:255]

    period.status = AccountingPeriod.Status.CLOSED
    period.closed_at = now
    period.closed_by = user if getattr(user, "pk", None) else None
    period.closing_notes = cleaned_notes
    period.closing_total_debit_inr = snapshot["total_debit_inr"]
    period.closing_total_credit_inr = snapshot["total_credit_inr"]
    period.closing_net_surplus_inr = snapshot["net_surplus_inr"]
    period.updated_by_id = getattr(user, "pk", None)
    period.save(
        update_fields=[
            "status",
            "closed_at",
            "closed_by",
            "closing_notes",
            "closing_total_debit_inr",
            "closing_total_credit_inr",
            "closing_net_surplus_inr",
            "updated_by_id",
            "updated_at",
        ]
    )

    record_audit_event(
        action="ACCOUNTING_PERIOD_CLOSED",
        category=AuditEvent.Category.FINANCE,
        status=AuditEvent.Status.SUCCESS,
        school_id=school.id,
        tenant_id=getattr(school, "tenant_id", None),
        actor_user_id=getattr(user, "pk", None),
        actor_name=_actor_name(user),
        actor_role_label="SCHOOL_ADMIN",
        target_type="AccountingPeriod",
        target_id=str(period.id),
        metadata={
            "name": period.name,
            "start_date": period.start_date.isoformat(),
            "end_date": period.end_date.isoformat(),
            "closing_notes": cleaned_notes,
            "closing_total_debit_inr": f"{snapshot['total_debit_inr']:.2f}",
            "closing_total_credit_inr": f"{snapshot['total_credit_inr']:.2f}",
            "closing_net_surplus_inr": f"{snapshot['net_surplus_inr']:.2f}",
            "branch_id": str(branch.id) if branch else None,
        },
    )
    return (
        AccountingPeriod.objects.select_related("closed_by")
        .filter(school=school, branch=branch)
        .get(pk=period.pk)
    )


@transaction.atomic
def reopen_accounting_period(
    school,
    branch,
    user,
    period_id,
    reason: str,
) -> AccountingPeriod:
    cleaned_reason = (reason or "").strip()
    if not cleaned_reason:
        raise AccountingValidationError(
            "A reopen reason is required to reopen a closed accounting period."
        )

    period = get_object_or_404(
        AccountingPeriod.objects.select_for_update().filter(
            school=school, branch=branch
        ),
        pk=period_id,
    )
    if period.status != AccountingPeriod.Status.CLOSED:
        raise AccountingConflictError(
            f"Accounting period '{period.name}' is not closed and cannot be reopened."
        )

    now = timezone.now()
    period.status = AccountingPeriod.Status.OPEN
    period.reopened_at = now
    period.reopen_reason = cleaned_reason[:255]
    period.updated_by_id = getattr(user, "pk", None)
    period.save(
        update_fields=[
            "status",
            "reopened_at",
            "reopen_reason",
            "updated_by_id",
            "updated_at",
        ]
    )

    record_audit_event(
        action="ACCOUNTING_PERIOD_REOPENED",
        category=AuditEvent.Category.FINANCE,
        status=AuditEvent.Status.WARNING,
        school_id=school.id,
        tenant_id=getattr(school, "tenant_id", None),
        actor_user_id=getattr(user, "pk", None),
        actor_name=_actor_name(user),
        actor_role_label="SCHOOL_ADMIN",
        target_type="AccountingPeriod",
        target_id=str(period.id),
        metadata={
            "name": period.name,
            "start_date": period.start_date.isoformat(),
            "end_date": period.end_date.isoformat(),
            "reason": cleaned_reason[:255],
            "branch_id": str(branch.id) if branch else None,
        },
    )
    return (
        AccountingPeriod.objects.select_related("closed_by")
        .filter(school=school, branch=branch)
        .get(pk=period.pk)
    )
