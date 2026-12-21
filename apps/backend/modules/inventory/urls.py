from django.urls import path

from .views import (
    AssetMaintenanceCompleteView,
    AssetMaintenanceView,
    Delivery,
    InventoryDisposalsView,
    Orders,
    StockIssueReturnView,
    StockIssuesView,
)

urlpatterns = [
    path("", Orders.as_view(), name="purchasing-orders"),
    path("issues/", StockIssuesView.as_view(), name="inventory-issues"),
    path("issues/<uuid:pk>/return/", StockIssueReturnView.as_view(), name="inventory-issue-return"),
    path("maintenance/", AssetMaintenanceView.as_view(), name="inventory-maintenance"),
    path(
        "maintenance/<uuid:pk>/complete/",
        AssetMaintenanceCompleteView.as_view(),
        name="inventory-maintenance-complete",
    ),
    path("disposals/", InventoryDisposalsView.as_view(), name="inventory-disposals"),
    path("<uuid:pk>/", Delivery.as_view(), name="purchasing-order-delivery"),
]
