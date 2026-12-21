from django.urls import path
from .views import (
    NotificationConsentView,
    NotificationDeliveryListCreateView,
    NotificationDeliveryRetryView,
    NotificationListView,
    NotificationMarkAllReadView,
)

urlpatterns = [
    path("", NotificationListView.as_view(), name="notification-list"),
    path("mark-all-read/", NotificationMarkAllReadView.as_view(), name="notification-mark-all-read"),
    path("consent/", NotificationConsentView.as_view(), name="notification-consent"),
    path("deliveries/", NotificationDeliveryListCreateView.as_view(), name="notification-delivery-list-create"),
    path("deliveries/<uuid:pk>/retry/", NotificationDeliveryRetryView.as_view(), name="notification-delivery-retry"),
]
