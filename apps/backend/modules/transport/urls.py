from django.urls import path
from .views import PassDetail, PassList, TripDetail, TripList, TripLocations

urlpatterns = [
    path("passes/", PassList.as_view(), name="transport-passes"),
    path("passes/<uuid:pk>/", PassDetail.as_view(), name="transport-release"),
    path("trips/", TripList.as_view(), name="transport-trips"),
    path("trips/<uuid:pk>/", TripDetail.as_view(), name="transport-trip-detail"),
    path("trips/<uuid:pk>/locations/", TripLocations.as_view(), name="transport-trip-locations"),
]
