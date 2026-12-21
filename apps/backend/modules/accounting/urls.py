"""
Accounting URL Routes — Mounted at /api/v1/accounting/
"""

from django.urls import path

from .views import (
    AccountLedgerView,
    AccountingPeriodCloseView,
    AccountingPeriodListCreateView,
    AccountingPeriodReopenView,
    BalanceSheetView,
    ChartOfAccountListCreateView,
    IncomeStatementView,
    JournalEntryDetailView,
    JournalEntryListCreateView,
    JournalEntryReverseView,
    TrialBalanceView,
)

urlpatterns = [
    path("accounts/", ChartOfAccountListCreateView.as_view(), name="accounting-accounts"),
    path("entries/", JournalEntryListCreateView.as_view(), name="accounting-entries"),
    path("entries/<uuid:pk>/", JournalEntryDetailView.as_view(), name="accounting-entry-detail"),
    path("entries/<uuid:pk>/reverse/", JournalEntryReverseView.as_view(), name="accounting-entry-reverse"),
    path("ledger/", AccountLedgerView.as_view(), name="accounting-ledger"),
    path("ledger/<uuid:account_id>/", AccountLedgerView.as_view(), name="accounting-account-ledger"),
    path("trial-balance/", TrialBalanceView.as_view(), name="accounting-trial-balance"),
    path("periods/", AccountingPeriodListCreateView.as_view(), name="accounting-periods"),
    path("periods/<uuid:pk>/close/", AccountingPeriodCloseView.as_view(), name="accounting-period-close"),
    path("periods/<uuid:pk>/reopen/", AccountingPeriodReopenView.as_view(), name="accounting-period-reopen"),
    path("statements/income-statement/", IncomeStatementView.as_view(), name="accounting-income-statement"),
    path("statements/balance-sheet/", BalanceSheetView.as_view(), name="accounting-balance-sheet"),
]
