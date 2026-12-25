from django.urls import path
from .alumni import AlumniDirectory, AlumniPlacement
from .alumni_jobs import (
    AlumniJobApplicationsView,
    AlumniJobApplicationStatusView,
    AlumniJobCloseView,
    AlumniJobsView,
)
from .id_cards import StudentCards
from .views import (
    StudentDetailView,
    StudentDossierFieldListCreateView,
    StudentListCreateView,
    StudentPromoteView,
    StudentReadmitView,
    StudentWithdrawView,
)

urlpatterns = [
    path("id-cards/", StudentCards.as_view(), name="student-id-cards"),
    path("alumni/", AlumniDirectory.as_view(), name="alumni-directory"),
    path("alumni/<uuid:pk>/", AlumniPlacement.as_view(), name="alumni-placement"),
    path("alumni/jobs/", AlumniJobsView.as_view(), name="alumni-jobs"),
    path("alumni/jobs/<uuid:job_id>/close/", AlumniJobCloseView.as_view(), name="alumni-job-close"),
    path("alumni/jobs/<uuid:job_id>/applications/", AlumniJobApplicationsView.as_view(), name="alumni-job-applications"),
    path("alumni/jobs/<uuid:job_id>/applications/<uuid:pk>/", AlumniJobApplicationStatusView.as_view(), name="alumni-job-application-status"),
    path("", StudentListCreateView.as_view(), name="student-list-create"),
    path("dossier-fields/", StudentDossierFieldListCreateView.as_view(), name="student-dossier-fields"),
    path("<uuid:pk>/", StudentDetailView.as_view(), name="student-detail"),
    path("<uuid:pk>/promote/", StudentPromoteView.as_view(), name="student-promote"),
    path("<uuid:pk>/withdraw/", StudentWithdrawView.as_view(), name="student-withdraw"),
    path("<uuid:pk>/readmit/", StudentReadmitView.as_view(), name="student-readmit"),
]
