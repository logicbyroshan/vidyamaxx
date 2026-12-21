"""
Accounting Selectors — School & Branch Scoped Reads (Accounts, Journals, Ledger, Trial Balance, Periods & Statements)
"""

from decimal import Decimal
from django.db.models import Sum
from django.shortcuts import get_object_or_404

from .models import AccountingPeriod, ChartOfAccount, JournalEntry, JournalLine

ZERO = Decimal("0.00")


def scoped_accounts(request):
    return ChartOfAccount.objects.filter(school=request.school, branch=request.branch)


def scoped_entries(request):
    return JournalEntry.objects.filter(school=request.school, branch=request.branch)


def scoped_lines(request):
    return JournalLine.objects.filter(
        school=request.school,
        branch=request.branch,
        entry__school=request.school,
        entry__branch=request.branch,
        account__school=request.school,
        account__branch=request.branch,
    )


def scoped_periods(request):
    return AccountingPeriod.objects.filter(school=request.school, branch=request.branch)


def list_periods(request, *, status_filter=None):
    qs = scoped_periods(request).select_related("closed_by")
    if status_filter:
        qs = qs.filter(status=status_filter)
    return qs.order_by("-start_date", "-created_at")


def get_period(request, pk):
    return get_object_or_404(
        scoped_periods(request).select_related("closed_by"),
        pk=pk,
    )


def list_accounts(request):
    return scoped_accounts(request).order_by("account_code")


def list_entries(request, *, status_filter=None, date_from=None, date_to=None):
    qs = (
        scoped_entries(request)
        .select_related("reversed_entry", "reversal_entry")
        .prefetch_related("lines__account")
    )
    if status_filter:
        qs = qs.filter(status=status_filter)
    if date_from:
        qs = qs.filter(entry_date__gte=date_from)
    if date_to:
        qs = qs.filter(entry_date__lte=date_to)
    return qs.order_by("-entry_date", "-created_at")


def get_entry_detail(request, pk):
    qs = (
        scoped_entries(request)
        .select_related("reversed_entry", "reversal_entry")
        .prefetch_related("lines__account")
    )
    return get_object_or_404(qs, pk=pk)


def _format_decimal(value: Decimal) -> str:
    return f"{value:.2f}"


def get_account_ledger(request, *, account_id, date_from=None, date_to=None):
    account = get_object_or_404(scoped_accounts(request), pk=account_id)
    base_lines = scoped_lines(request).filter(account=account)

    opening_balance = ZERO
    if date_from:
        prior_agg = base_lines.filter(entry__entry_date__lt=date_from).aggregate(
            total_debit=Sum("debit_inr"),
            total_credit=Sum("credit_inr"),
        )
        prior_debit = prior_agg["total_debit"] or ZERO
        prior_credit = prior_agg["total_credit"] or ZERO
        opening_balance = (
            prior_debit - prior_credit
            if account.is_debit_normal
            else prior_credit - prior_debit
        )

    period_lines = base_lines.select_related("entry")
    if date_from:
        period_lines = period_lines.filter(entry__entry_date__gte=date_from)
    if date_to:
        period_lines = period_lines.filter(entry__entry_date__lte=date_to)
    period_lines = period_lines.order_by(
        "entry__entry_date", "entry__created_at", "line_number", "created_at"
    )

    running = opening_balance
    total_debit = ZERO
    total_credit = ZERO
    postings = []

    for line in period_lines:
        total_debit += line.debit_inr
        total_credit += line.credit_inr
        if account.is_debit_normal:
            running += line.debit_inr - line.credit_inr
        else:
            running += line.credit_inr - line.debit_inr

        postings.append(
            {
                "line_id": str(line.id),
                "entry_id": str(line.entry_id),
                "entry_number": line.entry.entry_number,
                "entry_date": line.entry.entry_date.isoformat(),
                "description": line.description or line.entry.description,
                "entry_description": line.entry.description,
                "reference": line.entry.reference,
                "status": line.entry.status,
                "is_reversal": line.entry.reversed_entry_id is not None,
                "debit_inr": _format_decimal(line.debit_inr),
                "credit_inr": _format_decimal(line.credit_inr),
                "running_balance_inr": _format_decimal(running),
            }
        )

    return {
        "account": {
            "id": str(account.id),
            "account_code": account.account_code,
            "account_name": account.account_name,
            "account_type": account.account_type,
            "normal_side": "DEBIT" if account.is_debit_normal else "CREDIT",
            "balance_inr": _format_decimal(account.balance_inr),
        },
        "date_from": date_from.isoformat() if date_from else None,
        "date_to": date_to.isoformat() if date_to else None,
        "opening_balance_inr": _format_decimal(opening_balance),
        "total_debit_inr": _format_decimal(total_debit),
        "total_credit_inr": _format_decimal(total_credit),
        "closing_balance_inr": _format_decimal(running),
        "entries": postings,
    }


def get_trial_balance(request, *, as_of=None, date_from=None, date_to=None):
    accounts = list(scoped_accounts(request).order_by("account_code"))
    lines_qs = scoped_lines(request)
    if as_of:
        lines_qs = lines_qs.filter(entry__entry_date__lte=as_of)
    if date_from:
        lines_qs = lines_qs.filter(entry__entry_date__gte=date_from)
    if date_to:
        lines_qs = lines_qs.filter(entry__entry_date__lte=date_to)

    agg_rows = lines_qs.values("account_id").annotate(
        total_debit=Sum("debit_inr"),
        total_credit=Sum("credit_inr"),
    )
    totals_by_account = {
        row["account_id"]: (
            row["total_debit"] or ZERO,
            row["total_credit"] or ZERO,
        )
        for row in agg_rows
    }

    grand_total_debit = ZERO
    grand_total_credit = ZERO
    grand_net_debit = ZERO
    grand_net_credit = ZERO
    rows = []

    for account in accounts:
        acct_debit, acct_credit = totals_by_account.get(account.id, (ZERO, ZERO))
        diff = acct_debit - acct_credit
        net_debit = diff if diff > ZERO else ZERO
        net_credit = -diff if diff < ZERO else ZERO

        grand_total_debit += acct_debit
        grand_total_credit += acct_credit
        grand_net_debit += net_debit
        grand_net_credit += net_credit

        rows.append(
            {
                "account_id": str(account.id),
                "account_code": account.account_code,
                "account_name": account.account_name,
                "account_type": account.account_type,
                "total_debit_inr": _format_decimal(acct_debit),
                "total_credit_inr": _format_decimal(acct_credit),
                "net_debit_inr": _format_decimal(net_debit),
                "net_credit_inr": _format_decimal(net_credit),
            }
        )

    is_balanced = (
        grand_total_debit == grand_total_credit
        and grand_net_debit == grand_net_credit
    )

    return {
        "as_of": as_of.isoformat() if as_of else None,
        "date_from": date_from.isoformat() if date_from else None,
        "date_to": date_to.isoformat() if date_to else None,
        "accounts": rows,
        "totals": {
            "total_debit_inr": _format_decimal(grand_total_debit),
            "total_credit_inr": _format_decimal(grand_total_credit),
            "net_debit_inr": _format_decimal(grand_net_debit),
            "net_credit_inr": _format_decimal(grand_net_credit),
            "is_balanced": is_balanced,
        },
    }


def _serialize_period_summary(period: AccountingPeriod | None):
    if period is None:
        return None
    return {
        "id": str(period.id),
        "name": period.name,
        "start_date": period.start_date.isoformat(),
        "end_date": period.end_date.isoformat(),
        "status": period.status,
    }


def compute_period_closing_snapshot(school, branch, start_date, end_date) -> dict:
    """Computes trial balance and income-statement surplus totals for a scoped period range."""
    accounts = list(
        ChartOfAccount.objects.filter(school=school, branch=branch).order_by("account_code")
    )
    lines_qs = JournalLine.objects.filter(
        school=school,
        branch=branch,
        entry__school=school,
        entry__branch=branch,
        account__school=school,
        account__branch=branch,
        entry__entry_date__gte=start_date,
        entry__entry_date__lte=end_date,
    )
    agg_rows = lines_qs.values("account_id").annotate(
        total_debit=Sum("debit_inr"),
        total_credit=Sum("credit_inr"),
    )
    totals_by_account = {
        row["account_id"]: (
            row["total_debit"] or ZERO,
            row["total_credit"] or ZERO,
        )
        for row in agg_rows
    }

    grand_total_debit = ZERO
    grand_total_credit = ZERO
    grand_net_debit = ZERO
    grand_net_credit = ZERO
    total_income = ZERO
    total_expense = ZERO

    for account in accounts:
        acct_debit, acct_credit = totals_by_account.get(account.id, (ZERO, ZERO))
        diff = acct_debit - acct_credit
        net_debit = diff if diff > ZERO else ZERO
        net_credit = -diff if diff < ZERO else ZERO

        grand_total_debit += acct_debit
        grand_total_credit += acct_credit
        grand_net_debit += net_debit
        grand_net_credit += net_credit

        if account.account_type == ChartOfAccount.AccountType.INCOME:
            total_income += acct_credit - acct_debit
        elif account.account_type == ChartOfAccount.AccountType.EXPENSE:
            total_expense += acct_debit - acct_credit

    is_balanced = (
        grand_total_debit == grand_total_credit
        and grand_net_debit == grand_net_credit
    )
    return {
        "total_debit_inr": grand_total_debit,
        "total_credit_inr": grand_total_credit,
        "net_debit_inr": grand_net_debit,
        "net_credit_inr": grand_net_credit,
        "total_income_inr": total_income,
        "total_expense_inr": total_expense,
        "net_surplus_inr": total_income - total_expense,
        "is_balanced": is_balanced,
    }


def get_income_statement(request, *, period=None, date_from=None, date_to=None):
    effective_from = period.start_date if period is not None else date_from
    effective_to = period.end_date if period is not None else date_to

    accounts = list(
        scoped_accounts(request)
        .filter(
            account_type__in=[
                ChartOfAccount.AccountType.INCOME,
                ChartOfAccount.AccountType.EXPENSE,
            ]
        )
        .order_by("account_code")
    )
    lines_qs = scoped_lines(request).filter(
        account__account_type__in=[
            ChartOfAccount.AccountType.INCOME,
            ChartOfAccount.AccountType.EXPENSE,
        ]
    )
    if effective_from:
        lines_qs = lines_qs.filter(entry__entry_date__gte=effective_from)
    if effective_to:
        lines_qs = lines_qs.filter(entry__entry_date__lte=effective_to)

    agg_rows = lines_qs.values("account_id").annotate(
        total_debit=Sum("debit_inr"),
        total_credit=Sum("credit_inr"),
    )
    totals_by_account = {
        row["account_id"]: (
            row["total_debit"] or ZERO,
            row["total_credit"] or ZERO,
        )
        for row in agg_rows
    }

    income_rows = []
    expense_rows = []
    total_income = ZERO
    total_expense = ZERO

    for account in accounts:
        acct_debit, acct_credit = totals_by_account.get(account.id, (ZERO, ZERO))
        if account.account_type == ChartOfAccount.AccountType.INCOME:
            net_amount = acct_credit - acct_debit
            total_income += net_amount
            income_rows.append(
                {
                    "account_id": str(account.id),
                    "account_code": account.account_code,
                    "account_name": account.account_name,
                    "debit_inr": _format_decimal(acct_debit),
                    "credit_inr": _format_decimal(acct_credit),
                    "net_amount_inr": _format_decimal(net_amount),
                }
            )
        else:
            net_amount = acct_debit - acct_credit
            total_expense += net_amount
            expense_rows.append(
                {
                    "account_id": str(account.id),
                    "account_code": account.account_code,
                    "account_name": account.account_name,
                    "debit_inr": _format_decimal(acct_debit),
                    "credit_inr": _format_decimal(acct_credit),
                    "net_amount_inr": _format_decimal(net_amount),
                }
            )

    net_surplus = total_income - total_expense

    return {
        "period": _serialize_period_summary(period),
        "date_from": effective_from.isoformat() if effective_from else None,
        "date_to": effective_to.isoformat() if effective_to else None,
        "income_rows": income_rows,
        "expense_rows": expense_rows,
        "total_income_inr": _format_decimal(total_income),
        "total_expense_inr": _format_decimal(total_expense),
        "net_surplus_inr": _format_decimal(net_surplus),
        "is_surplus": net_surplus >= ZERO,
    }


def get_balance_sheet(request, *, period=None, as_of=None):
    effective_as_of = period.end_date if period is not None else as_of

    accounts = list(scoped_accounts(request).order_by("account_code"))
    lines_qs = scoped_lines(request)
    if effective_as_of:
        lines_qs = lines_qs.filter(entry__entry_date__lte=effective_as_of)

    agg_rows = lines_qs.values("account_id").annotate(
        total_debit=Sum("debit_inr"),
        total_credit=Sum("credit_inr"),
    )
    totals_by_account = {
        row["account_id"]: (
            row["total_debit"] or ZERO,
            row["total_credit"] or ZERO,
        )
        for row in agg_rows
    }

    asset_rows = []
    liability_rows = []
    equity_rows = []
    total_assets = ZERO
    total_liabilities = ZERO
    total_equity = ZERO
    retained_income = ZERO
    retained_expense = ZERO

    for account in accounts:
        acct_debit, acct_credit = totals_by_account.get(account.id, (ZERO, ZERO))
        if account.account_type == ChartOfAccount.AccountType.ASSET:
            net_amount = acct_debit - acct_credit
            total_assets += net_amount
            asset_rows.append(
                {
                    "account_id": str(account.id),
                    "account_code": account.account_code,
                    "account_name": account.account_name,
                    "debit_inr": _format_decimal(acct_debit),
                    "credit_inr": _format_decimal(acct_credit),
                    "net_amount_inr": _format_decimal(net_amount),
                }
            )
        elif account.account_type == ChartOfAccount.AccountType.LIABILITY:
            net_amount = acct_credit - acct_debit
            total_liabilities += net_amount
            liability_rows.append(
                {
                    "account_id": str(account.id),
                    "account_code": account.account_code,
                    "account_name": account.account_name,
                    "debit_inr": _format_decimal(acct_debit),
                    "credit_inr": _format_decimal(acct_credit),
                    "net_amount_inr": _format_decimal(net_amount),
                }
            )
        elif account.account_type == ChartOfAccount.AccountType.EQUITY:
            net_amount = acct_credit - acct_debit
            total_equity += net_amount
            equity_rows.append(
                {
                    "account_id": str(account.id),
                    "account_code": account.account_code,
                    "account_name": account.account_name,
                    "debit_inr": _format_decimal(acct_debit),
                    "credit_inr": _format_decimal(acct_credit),
                    "net_amount_inr": _format_decimal(net_amount),
                }
            )
        elif account.account_type == ChartOfAccount.AccountType.INCOME:
            retained_income += acct_credit - acct_debit
        elif account.account_type == ChartOfAccount.AccountType.EXPENSE:
            retained_expense += acct_debit - acct_credit

    retained_surplus = retained_income - retained_expense
    total_liabilities_and_equity = total_liabilities + total_equity + retained_surplus
    difference = total_assets - total_liabilities_and_equity

    return {
        "period": _serialize_period_summary(period),
        "as_of": effective_as_of.isoformat() if effective_as_of else None,
        "asset_rows": asset_rows,
        "liability_rows": liability_rows,
        "equity_rows": equity_rows,
        "total_assets_inr": _format_decimal(total_assets),
        "total_liabilities_inr": _format_decimal(total_liabilities),
        "total_equity_inr": _format_decimal(total_equity),
        "retained_surplus_inr": _format_decimal(retained_surplus),
        "total_liabilities_and_equity_inr": _format_decimal(total_liabilities_and_equity),
        "difference_inr": _format_decimal(difference),
        "is_balanced": difference == ZERO,
    }
