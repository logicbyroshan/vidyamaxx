from django.urls import path

from .views import (
    BarcodeScanView,
    BookSearchView,
    FinePayView,
    FinesView,
    FineWaiveView,
    HoldCancelView,
    HoldFulfillView,
    HoldsView,
    RenewView,
)

urlpatterns = [
    path("loans/<uuid:pk>/renew/", RenewView.as_view(), name="ops-library-loan-renew"),
    path("holds/", HoldsView.as_view(), name="ops-library-holds"),
    path("holds/<uuid:pk>/cancel/", HoldCancelView.as_view(), name="ops-library-hold-cancel"),
    path("holds/<uuid:pk>/fulfill/", HoldFulfillView.as_view(), name="ops-library-hold-fulfill"),
    path("search/", BookSearchView.as_view(), name="ops-library-search"),
    path("fines/", FinesView.as_view(), name="ops-library-fines"),
    path("fines/<uuid:pk>/pay/", FinePayView.as_view(), name="ops-library-fine-pay"),
    path("fines/<uuid:pk>/waive/", FineWaiveView.as_view(), name="ops-library-fine-waive"),
    path("scan/", BarcodeScanView.as_view(), name="ops-library-scan"),
]
