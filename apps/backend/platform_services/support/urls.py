from django.urls import path

from .views import (
    AccessEndView,
    AccessGrantActivityView,
    AccessGrantListCreateView,
    AccessGrantRevokeView,
    AccessRedeemView,
    AttachmentDownloadView,
    StaffAccessGrantListView,
    TicketDetailView,
    TicketListCreateView,
    TicketMessageCreateView,
)

urlpatterns = [
    path("tickets/", TicketListCreateView.as_view(), name="support-tickets"),
    path("tickets/<uuid:pk>/", TicketDetailView.as_view(), name="support-ticket-detail"),
    path("tickets/<uuid:pk>/messages/", TicketMessageCreateView.as_view(), name="support-ticket-messages"),
    path("attachments/<uuid:pk>/download/", AttachmentDownloadView.as_view(), name="support-attachment"),
    path("access/grants/", AccessGrantListCreateView.as_view(), name="support-access-grants"),
    path("access/grants/<uuid:pk>/revoke/", AccessGrantRevokeView.as_view(), name="support-access-revoke"),
    path("access/grants/<uuid:pk>/activity/", AccessGrantActivityView.as_view(), name="support-access-activity"),
    path("access/staff/grants/", StaffAccessGrantListView.as_view(), name="support-access-staff-grants"),
    path("access/redeem/", AccessRedeemView.as_view(), name="support-access-redeem"),
    path("access/end/", AccessEndView.as_view(), name="support-access-end"),
]
