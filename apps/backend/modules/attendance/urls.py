from django.urls import path
from .views import (
    AttendanceBulkMarkView,
    AttendanceDossierView,
    AttendanceRecordListView,
    AttendanceRosterView,
    LeaveApplicationDecideView,
    LeaveApplicationListCreateView,
)

urlpatterns = [
    path("records/", AttendanceRecordListView.as_view(), name="attendance-records"),
    path("roster/", AttendanceRosterView.as_view(), name="attendance-roster"),
    path("roster/<uuid:pk>/", AttendanceDossierView.as_view(), name="attendance-dossier"),
    path("mark-bulk/", AttendanceBulkMarkView.as_view(), name="attendance-mark-bulk"),
    path("leaves/", LeaveApplicationListCreateView.as_view(), name="attendance-leaves"),
    path("leaves/<uuid:pk>/decide/", LeaveApplicationDecideView.as_view(), name="attendance-leave-decide"),
]
