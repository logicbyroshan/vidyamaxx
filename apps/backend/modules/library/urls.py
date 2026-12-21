from django.urls import path

from .views import (
    BookSearchView,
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
]
