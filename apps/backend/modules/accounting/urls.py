"""
Accounting URL Routes — Mounted at /api/v1/accounting/
"""

from django.urls import path

from .views import (
    AccountLedgerView,
    ChartOfAccountListCreateView,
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
]
