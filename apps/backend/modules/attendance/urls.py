from django.urls import path
from .views import (
    AttendanceBulkMarkView,
    AttendanceCorrectionListView,
    AttendanceDossierView,
    AttendanceNotifyParentsView,
    AttendanceRecordListView,
    AttendanceRosterView,
    AttendanceSubmitView,
    LeaveApplicationDecideView,
    LeaveApplicationListCreateView,
    FamilyLeaveCreateView,
    StaffAbsenceReportView,
)

urlpatterns = [
    path("records/", AttendanceRecordListView.as_view(), name="attendance-records"),
    path("roster/", AttendanceRosterView.as_view(), name="attendance-roster"),
    path("roster/<uuid:pk>/", AttendanceDossierView.as_view(), name="attendance-dossier"),
    path("corrections/", AttendanceCorrectionListView.as_view(), name="attendance-corrections"),
    path("staff-absences/", StaffAbsenceReportView.as_view(), name="attendance-staff-absences"),
    path("mark-bulk/", AttendanceBulkMarkView.as_view(), name="attendance-mark-bulk"),
    path("submit/", AttendanceSubmitView.as_view(), name="attendance-submit"),
    path("notify-parents/", AttendanceNotifyParentsView.as_view(), name="attendance-notify-parents"),
    path("leaves/", LeaveApplicationListCreateView.as_view(), name="attendance-leaves"),
    path("leaves/family/", FamilyLeaveCreateView.as_view(), name="attendance-family-leave-create"),
    path("leaves/<uuid:pk>/decide/", LeaveApplicationDecideView.as_view(), name="attendance-leave-decide"),
]
