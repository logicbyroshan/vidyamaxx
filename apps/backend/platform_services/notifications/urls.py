from django.urls import path
from .views import (
    NotificationChannelStatusView,
    NotificationConsentView,
    NotificationDeliveryListCreateView,
    NotificationDeliveryRetryView,
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationMarkReadView,
)

urlpatterns = [
    path("", NotificationListView.as_view(), name="notification-list"),
    path("<uuid:pk>/read/", NotificationMarkReadView.as_view(), name="notification-mark-read"),
    path("mark-all-read/", NotificationMarkAllReadView.as_view(), name="notification-mark-all-read"),
    path("channel-status/", NotificationChannelStatusView.as_view(), name="notification-channel-status"),
    path("consent/", NotificationConsentView.as_view(), name="notification-consent"),
    path("deliveries/", NotificationDeliveryListCreateView.as_view(), name="notification-delivery-list-create"),
    path("deliveries/<uuid:pk>/retry/", NotificationDeliveryRetryView.as_view(), name="notification-delivery-retry"),
]
