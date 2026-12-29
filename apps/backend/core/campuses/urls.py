from django.urls import path
from .views import BranchDetailView, BranchListCreateView
from .setup_views import (
    EntityImportTemplateView,
    EntityImportView,
    OpenAIKeySetupView,
)

urlpatterns = [
    path("branches/", BranchListCreateView.as_view(), name="branch-list-create"),
    path("branches/<uuid:pk>/", BranchDetailView.as_view(), name="branch-detail"),
    path("integrations/openai/", OpenAIKeySetupView.as_view(), name="school-openai-setup"),
    path("imports/<str:entity>/template/", EntityImportTemplateView.as_view(), name="school-import-template"),
    path("imports/<str:entity>/", EntityImportView.as_view(), name="school-import-execute"),
]
