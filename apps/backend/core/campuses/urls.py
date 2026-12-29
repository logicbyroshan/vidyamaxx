from django.urls import path
from .views import BranchDetailView, BranchListCreateView
from .setup_views import (
    EntityImportTemplateView,
    EntityImportView,
    IntegrationCatalogSetupView,
    IntegrationCatalogTestView,
    OpenAIKeySetupView,
    SchoolContactProfileView,
)

urlpatterns = [
    path("branches/", BranchListCreateView.as_view(), name="branch-list-create"),
    path("branches/<uuid:pk>/", BranchDetailView.as_view(), name="branch-detail"),
    path("profile/contact/", SchoolContactProfileView.as_view(), name="school-profile-contact"),
    path("integrations/openai/", OpenAIKeySetupView.as_view(), name="school-openai-setup"),
    path("integrations/catalog/", IntegrationCatalogSetupView.as_view(), name="school-integrations-catalog"),
    path("integrations/catalog/test/", IntegrationCatalogTestView.as_view(), name="school-integrations-catalog-test"),
    path("imports/<str:entity>/template/", EntityImportTemplateView.as_view(), name="school-import-template"),
    path("imports/<str:entity>/", EntityImportView.as_view(), name="school-import-execute"),
]
