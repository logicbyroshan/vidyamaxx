from django.urls import path
from .views import (
    AssessLateFineView,
    ChartOfAccountListCreateView,
    FeeLedgerListView,
    FeePaymentCollectView,
    FeeReceiptDetailView,
    FeeReceiptReverseView,
    FeeStructureDetailView,
    FeeStructureGenerateInvoicesView,
    FeeStructureListCreateView,
    FinanceStudentLookupView,
    ScholarshipGrantListCreateView,
    StudentFeeInvoiceExportView,
    StudentFeeInvoiceListCreateView,
)
from .setup_views import (
    ConcessionTypeDetailView,
    ConcessionTypeListCreateView,
    PaymentModeDetailView,
    PaymentModeListCreateView,
    ReceiptSetupView,
)

urlpatterns = [
    path("structures/", FeeStructureListCreateView.as_view(), name="finance-structures"),
    path("structures/<uuid:pk>/", FeeStructureDetailView.as_view(), name="finance-structure-detail"),
    path(
        "structures/<uuid:pk>/generate-invoices/",
        FeeStructureGenerateInvoicesView.as_view(),
        name="finance-structure-generate-invoices",
    ),
    path("students/lookup/", FinanceStudentLookupView.as_view(), name="finance-student-lookup"),
    path("invoices/", StudentFeeInvoiceListCreateView.as_view(), name="finance-invoices"),
    path("invoices/export/", StudentFeeInvoiceExportView.as_view(), name="finance-invoices-export"),
    path(
        "invoices/<uuid:pk>/assess-late-fine/",
        AssessLateFineView.as_view(),
        name="finance-invoice-assess-late-fine",
    ),
    path("collect/", FeePaymentCollectView.as_view(), name="finance-collect"),
    path("receipts/<uuid:pk>/", FeeReceiptDetailView.as_view(), name="finance-receipt-detail"),
    path("receipts/<uuid:pk>/reverse/", FeeReceiptReverseView.as_view(), name="finance-receipt-reverse"),
    path("ledger/", FeeLedgerListView.as_view(), name="finance-ledger"),
    path("scholarships/", ScholarshipGrantListCreateView.as_view(), name="finance-scholarships"),
    path("accounts/", ChartOfAccountListCreateView.as_view(), name="finance-accounts"),
    path("payment-modes/", PaymentModeListCreateView.as_view(), name="finance-payment-modes"),
    path("payment-modes/<uuid:pk>/", PaymentModeDetailView.as_view(), name="finance-payment-mode-detail"),
    path("concession-types/", ConcessionTypeListCreateView.as_view(), name="finance-concession-types"),
    path("concession-types/<uuid:pk>/", ConcessionTypeDetailView.as_view(), name="finance-concession-type-detail"),
    path("receipt-setup/", ReceiptSetupView.as_view(), name="finance-receipt-setup"),
]
