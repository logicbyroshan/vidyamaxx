from django.urls import path
from .exports import SchoolReportExport
from .statutory import StatutoryReportsView
from .views import (
    ComplianceFilingListCreateView,
    CrossPlatformAIAssistView,
    DashboardCommandSummaryView,
    DecoupledSubsystemsContractView,
    InstitutionalStatisticsView,
    ReportsListCreateView,
    TeacherDashboardSummaryView,
)

urlpatterns = [
    path("dashboard/", DashboardCommandSummaryView.as_view(), name="analytics-dashboard"),
    path("teacher-dashboard/", TeacherDashboardSummaryView.as_view(), name="analytics-teacher-dashboard"),
    path("statistics/", InstitutionalStatisticsView.as_view(), name="analytics-statistics"),
    path("reports/", ReportsListCreateView.as_view(), name="analytics-reports"),
    path("reports/export/", SchoolReportExport.as_view(), name="analytics-report-export"),
    path("reports/statutory/", StatutoryReportsView.as_view(), name="analytics-reports-statutory"),
    path("compliance/", ComplianceFilingListCreateView.as_view(), name="analytics-compliance"),
    path("ai/assist/", CrossPlatformAIAssistView.as_view(), name="analytics-ai-assist"),
    path("subsystems/", DecoupledSubsystemsContractView.as_view(), name="analytics-subsystems"),
]
