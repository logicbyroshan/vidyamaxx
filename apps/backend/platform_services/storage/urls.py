from django.urls import path
from .views import (
    FileDownloadView,
    FileUploadView,
    StorageQuarantineView,
    StorageReadinessStatusView,
)

urlpatterns = [
    path("files/", FileUploadView.as_view(), name="storage-file-upload"),
    path("files/<uuid:pk>/download/", FileDownloadView.as_view(), name="storage-file-download"),
    path("status/", StorageReadinessStatusView.as_view(), name="storage-readiness-status"),
    path("quarantine/", StorageQuarantineView.as_view(), name="storage-quarantine-list"),
    path("quarantine/<uuid:pk>/action/", StorageQuarantineView.as_view(), name="storage-quarantine-action"),
]
