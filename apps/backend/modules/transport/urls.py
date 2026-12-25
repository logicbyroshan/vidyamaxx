from django.urls import path
from .views import (
    FamilyLiveTracking,
    PassDetail,
    PassList,
    TripDetail,
    TripList,
    TripLocations,
    TripPickupEvents,
    TripRiders,
    TripTracking,
)

urlpatterns = [
    path("passes/", PassList.as_view(), name="transport-passes"),
    path("passes/<uuid:pk>/", PassDetail.as_view(), name="transport-release"),
    path("trips/", TripList.as_view(), name="transport-trips"),
    path("trips/<uuid:pk>/", TripDetail.as_view(), name="transport-trip-detail"),
    path("trips/<uuid:pk>/tracking/", TripTracking.as_view(), name="transport-trip-tracking"),
    path("trips/<uuid:pk>/locations/", TripLocations.as_view(), name="transport-trip-locations"),
    path("trips/<uuid:pk>/riders/", TripRiders.as_view(), name="transport-trip-riders"),
    path("trips/<uuid:pk>/pickup-events/", TripPickupEvents.as_view(), name="transport-trip-pickup-events"),
    path("family/live-tracking/", FamilyLiveTracking.as_view(), name="transport-family-live-tracking"),
]
