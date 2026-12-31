from django.urls import path
from .views import (
    DelegationTargetsView,
    DelegationUpdateView,
    ResponsibilityHistoryView,
    ResponsibilityListCreateView,
    ResponsibilityRevokeView,
    SecurityPolicyView,
)
from .executive_views import (
    SchoolExecutiveDetailView,
    SchoolExecutiveListCreateView,
)
from .account_ops import (
    BulkLoginCreateView,
    EligibleAccountsListView,
    StaffCredentialListView,
    StaffCredentialUpdateView,
    UserIdReportView,
)

from .teacher_tasks import TeacherTaskView

urlpatterns = [
    path("delegation/tasks/", TeacherTaskView.as_view(), name="own-operational-tasks"),
    path("delegation/tasks/<uuid:membership_id>/", TeacherTaskView.as_view(), name="delegate-operational-tasks"),
    path("responsibilities/", ResponsibilityListCreateView.as_view(), name="responsibility-list-create"),
    path("responsibilities/<uuid:pk>/", ResponsibilityRevokeView.as_view(), name="responsibility-revoke"),
    path("responsibilities/history/", ResponsibilityHistoryView.as_view(), name="responsibility-history"),
    path("policies/", SecurityPolicyView.as_view(), name="security-policies"),
    path("delegation/targets/", DelegationTargetsView.as_view(), name="delegation-targets"),
    path("delegation/<uuid:membership_id>/", DelegationUpdateView.as_view(), name="delegation-update"),
    path("accounts/eligible/", EligibleAccountsListView.as_view(), name="accounts-eligible"),
    path("accounts/bulk-create/", BulkLoginCreateView.as_view(), name="accounts-bulk-create"),
    path("accounts/staff/", StaffCredentialListView.as_view(), name="accounts-staff-list"),
    path("accounts/staff/<uuid:staff_id>/credentials/", StaffCredentialUpdateView.as_view(), name="accounts-staff-credentials"),
    path("accounts/user-id-report/", UserIdReportView.as_view(), name="accounts-user-id-report"),
    path("executives/", SchoolExecutiveListCreateView.as_view(), name="school-executives-list-create"),
    path("executives/<uuid:membership_id>/", SchoolExecutiveDetailView.as_view(), name="school-executives-detail"),
]
