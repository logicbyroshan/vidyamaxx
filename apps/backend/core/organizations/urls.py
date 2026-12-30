from django.urls import path
from .provisioning_views import (
    ProvisioningTenantDetailView,
    ProvisioningTenantListCreateView,
)
from .views import (
    CurrentSchoolView,
    LicenseActivationView,
    PlatformDualAdminView,
    PlatformModuleAddonRequestView,
    PlatformModuleSchoolsView,
    PlatformSchoolModuleSettingsView,
    PlatformSubscriptionCreateView,
    SchoolModuleSettingsView,
    PlatformSubscriptionView,
    SubscriptionCancelView,
    SubscriptionPaymentMethodView,
)

urlpatterns = [
    path("schools/module-settings/", SchoolModuleSettingsView.as_view(), name="school-module-settings"),
    path("platform/module-schools/", PlatformModuleSchoolsView.as_view(), name="platform-module-schools"),
    path("platform/module-schools/<uuid:school_id>/", PlatformSchoolModuleSettingsView.as_view(), name="platform-school-module-settings"),
    path("platform/module-schools/<uuid:school_id>/request-addon/", PlatformModuleAddonRequestView.as_view(), name="platform-school-module-addon-request"),
    path("platform/subscription/activate/", LicenseActivationView.as_view(), name="subscription-activate"),
    path("schools/current/", CurrentSchoolView.as_view(), name="school-current"),
    path("platform/subscription/", PlatformSubscriptionView.as_view(), name="platform-subscription"),
    path("platform/subscriptions/create/", PlatformSubscriptionCreateView.as_view(), name="platform-subscription-create"),
    path("platform/dual-admin/", PlatformDualAdminView.as_view(), name="platform-dual-admin"),
    path("platform/subscription/payment-method/", SubscriptionPaymentMethodView.as_view(), name="subscription-payment-method"),
    path("platform/subscription/cancel/", SubscriptionCancelView.as_view(), name="subscription-cancel"),
    path("provisioning/tenants/", ProvisioningTenantListCreateView.as_view(), name="provisioning-tenants"),
    path("provisioning/tenants/<uuid:tenant_id>/", ProvisioningTenantDetailView.as_view(), name="provisioning-tenant-detail"),
]
