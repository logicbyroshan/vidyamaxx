from django.urls import path
from .alumni import AlumniDirectory, AlumniPlacement
from .alumni_jobs import (
    AlumniJobApplicationsView,
    AlumniJobApplicationStatusView,
    AlumniJobCloseView,
    AlumniJobsView,
)
from .alumni_self_service import (
    AlumniRevokeIdentityView,
    AlumniSelfApplicationsView,
    AlumniSelfApplicationWithdrawView,
    AlumniSelfJobApplyView,
    AlumniSelfJobsView,
    AlumniSelfProfileView,
    AlumniVerifyIdentityView,
)
from .id_cards import StudentCards, StudentCardStageUpdateView
from .views import (
    GuardianListCreateView,
    StudentAssignSectionView,
    StudentDetailView,
    StudentDocumentListCreateView,
    StudentDossierFieldListCreateView,
    StudentGuardiansView,
    StudentHistoryView,
    StudentListCreateView,
    StudentPromoteView,
    StudentReadmitView,
    StudentWithdrawView,
)

urlpatterns = [
    path("id-cards/", StudentCards.as_view(), name="student-id-cards"),
    path("id-cards/<uuid:student_id>/", StudentCardStageUpdateView.as_view(), name="student-id-card-stage"),
    path("guardians/", GuardianListCreateView.as_view(), name="student-guardians-directory"),
    path("alumni/", AlumniDirectory.as_view(), name="alumni-directory"),
    path("alumni/me/", AlumniSelfProfileView.as_view(), name="alumni-self-profile"),
    path("alumni/me/jobs/", AlumniSelfJobsView.as_view(), name="alumni-self-jobs"),
    path("alumni/me/jobs/<uuid:job_id>/apply/", AlumniSelfJobApplyView.as_view(), name="alumni-self-job-apply"),
    path("alumni/me/applications/", AlumniSelfApplicationsView.as_view(), name="alumni-self-applications"),
    path("alumni/me/applications/<uuid:pk>/withdraw/", AlumniSelfApplicationWithdrawView.as_view(), name="alumni-self-application-withdraw"),
    path("alumni/<uuid:pk>/", AlumniPlacement.as_view(), name="alumni-placement"),
    path("alumni/<uuid:pk>/verify-identity/", AlumniVerifyIdentityView.as_view(), name="alumni-verify-identity"),
    path("alumni/<uuid:pk>/revoke-identity/", AlumniRevokeIdentityView.as_view(), name="alumni-revoke-identity"),
    path("alumni/jobs/", AlumniJobsView.as_view(), name="alumni-jobs"),
    path("alumni/jobs/<uuid:job_id>/close/", AlumniJobCloseView.as_view(), name="alumni-job-close"),
    path("alumni/jobs/<uuid:job_id>/applications/", AlumniJobApplicationsView.as_view(), name="alumni-job-applications"),
    path("alumni/jobs/<uuid:job_id>/applications/<uuid:pk>/", AlumniJobApplicationStatusView.as_view(), name="alumni-job-application-status"),
    path("", StudentListCreateView.as_view(), name="student-list-create"),
    path("assign-section/", StudentAssignSectionView.as_view(), name="student-assign-section"),
    path("dossier-fields/", StudentDossierFieldListCreateView.as_view(), name="student-dossier-fields"),
    path("<uuid:pk>/", StudentDetailView.as_view(), name="student-detail"),
    path("<uuid:pk>/promote/", StudentPromoteView.as_view(), name="student-promote"),
    path("<uuid:pk>/withdraw/", StudentWithdrawView.as_view(), name="student-withdraw"),
    path("<uuid:pk>/readmit/", StudentReadmitView.as_view(), name="student-readmit"),
    path("<uuid:pk>/history/", StudentHistoryView.as_view(), name="student-history"),
    path("<uuid:pk>/documents/", StudentDocumentListCreateView.as_view(), name="student-documents"),
    path("<uuid:pk>/guardians/", StudentGuardiansView.as_view(), name="student-guardians"),
]
