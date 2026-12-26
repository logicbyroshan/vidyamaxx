from django.urls import path
from .views import (
    AttendanceBulkMarkView,
    AttendanceCorrectionListView,
    AttendanceDossierView,
    AttendanceRecordListView,
    AttendanceRosterView,
    LeaveApplicationDecideView,
    LeaveApplicationListCreateView,
    StaffAbsenceReportView,
)

urlpatterns = [
    path("records/", AttendanceRecordListView.as_view(), name="attendance-records"),
    path("roster/", AttendanceRosterView.as_view(), name="attendance-roster"),
    path("roster/<uuid:pk>/", AttendanceDossierView.as_view(), name="attendance-dossier"),
    path("corrections/", AttendanceCorrectionListView.as_view(), name="attendance-corrections"),
    path("staff-absences/", StaffAbsenceReportView.as_view(), name="attendance-staff-absences"),
    path("mark-bulk/", AttendanceBulkMarkView.as_view(), name="attendance-mark-bulk"),
    path("leaves/", LeaveApplicationListCreateView.as_view(), name="attendance-leaves"),
    path("leaves/<uuid:pk>/decide/", LeaveApplicationDecideView.as_view(), name="attendance-leave-decide"),
]
