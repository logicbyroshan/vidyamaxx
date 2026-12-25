"""
VidyaFloww Transport Route & Student Commute Summary Models (Work Division #14)
"""

from django.conf import settings
from django.db import models
from common.models import TenantScopedModel


class TransportRouteRecord(TenantScopedModel):
    route_code = models.CharField(max_length=40)
    route_name = models.CharField(max_length=150)
    vehicle_number = models.CharField(max_length=40, blank=True, default="")
    driver_name = models.CharField(max_length=120, blank=True, default="")
    driver_phone = models.CharField(max_length=25, blank=True, default="")
    capacity = models.PositiveSmallIntegerField(default=40)
    assigned_students_count = models.PositiveSmallIntegerField(default=0)
    route_details = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "transport_route_record"
        ordering = ["route_code"]


class TransportPass(TenantScopedModel):
    route = models.ForeignKey(TransportRouteRecord, related_name="passes", on_delete=models.PROTECT)
    student = models.OneToOneField("students.Student", on_delete=models.PROTECT)
    stop = models.CharField(max_length=120)

    class Meta:
        ordering = ["route__route_code", "student__admission_number"]


class TransportTrip(TenantScopedModel):
    class Direction(models.TextChoices):
        PICKUP = "PICKUP", "Pickup"
        DROPOFF = "DROPOFF", "Drop-off"

    route = models.ForeignKey(TransportRouteRecord, related_name="trips", on_delete=models.PROTECT)
    direction = models.CharField(max_length=8, choices=Direction.choices)
    vehicle_number = models.CharField(max_length=40)
    driver_name = models.CharField(max_length=120)
    ended_at = models.DateTimeField(null=True, blank=True)
    live_tracking_enabled = models.BooleanField(default=False)
    tracking_revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["school", "branch", "-created_at"], name="trip_school_branch_recent")]
        constraints = [
            models.UniqueConstraint(
                fields=["route"], condition=models.Q(ended_at__isnull=True), name="transport_one_open_route_trip"
            )
        ]


class TransportTripLocation(TenantScopedModel):
    class Source(models.TextChoices):
        MANUAL = "MANUAL", "Manual entry"
        BROWSER_GPS = "BROWSER_GPS", "Browser GPS"
        DEVICE = "DEVICE", "External GPS device"

    trip = models.ForeignKey(TransportTrip, related_name="locations", on_delete=models.CASCADE)
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    source = models.CharField(max_length=16, choices=Source.choices, default=Source.MANUAL)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["trip", "-created_at"], name="trip_location_recent")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(latitude__gte=-90, latitude__lte=90, longitude__gte=-180, longitude__lte=180),
                name="valid_transport_location",
            )
        ]


class TransportPickupEvent(TenantScopedModel):
    class EventType(models.TextChoices):
        ARRIVING = "ARRIVING", "Arriving"
        BOARDED = "BOARDED", "Boarded"
        PICKED_UP = "PICKED_UP", "Picked up"
        DROPPED_OFF = "DROPPED_OFF", "Dropped off"

    trip = models.ForeignKey(TransportTrip, related_name="pickup_events", on_delete=models.CASCADE)
    student = models.ForeignKey("students.Student", related_name="transport_pickup_events", on_delete=models.PROTECT)
    stop = models.CharField(max_length=120, blank=True, default="")
    event_type = models.CharField(max_length=16, choices=EventType.choices)
    triggered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="triggered_pickup_events",
    )
    notified_count = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["trip", "-created_at"], name="trip_pickup_event_recent")]
        constraints = [
            models.UniqueConstraint(
                fields=["trip", "student", "event_type"],
                name="uq_transport_pickup_trip_student_event",
            )
        ]
