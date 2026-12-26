from django.urls import path
from .views import (
    MyStaffProfilePayslipsView,
    PayrollRunAddPayslipView,
    PayrollRunDetailView,
    PayrollRunFinalizeView,
    PayrollRunListCreateView,
    PayslipDetailView,
    PayslipLineItemCreateView,
    PayslipLineItemDeleteView,
    StaffDetailView,
    StaffDocumentListCreateView,
    StaffDossierFieldListCreateView,
    StaffExitView,
    StaffHistoryView,
    StaffListCreateView,
)

urlpatterns = [
    path("", StaffListCreateView.as_view(), name="staff-list-create"),
    path("my-profile/", MyStaffProfilePayslipsView.as_view(), name="staff-my-profile"),
    path("<uuid:pk>/", StaffDetailView.as_view(), name="staff-detail"),
    path("<uuid:pk>/exit/", StaffExitView.as_view(), name="staff-exit"),
    path("<uuid:pk>/history/", StaffHistoryView.as_view(), name="staff-history"),
    path("<uuid:pk>/documents/", StaffDocumentListCreateView.as_view(), name="staff-documents"),
    path("dossier-fields/", StaffDossierFieldListCreateView.as_view(), name="staff-dossier-fields"),
    # ─── Payroll Ledger (School Admin Only) ─────────────────────────────────
    path("payroll/runs/", PayrollRunListCreateView.as_view(), name="payroll-run-list-create"),
    path("payroll/runs/<uuid:run_id>/", PayrollRunDetailView.as_view(), name="payroll-run-detail"),
    path(
        "payroll/runs/<uuid:run_id>/payslips/",
        PayrollRunAddPayslipView.as_view(),
        name="payroll-run-add-payslip",
    ),
    path(
        "payroll/runs/<uuid:run_id>/finalize/",
        PayrollRunFinalizeView.as_view(),
        name="payroll-run-finalize",
    ),
    path(
        "payroll/payslips/<uuid:payslip_id>/",
        PayslipDetailView.as_view(),
        name="payroll-payslip-detail",
    ),
    path(
        "payroll/payslips/<uuid:payslip_id>/line-items/",
        PayslipLineItemCreateView.as_view(),
        name="payroll-line-item-create",
    ),
    path(
        "payroll/payslips/<uuid:payslip_id>/line-items/<uuid:item_id>/",
        PayslipLineItemDeleteView.as_view(),
        name="payroll-line-item-delete",
    ),
]
