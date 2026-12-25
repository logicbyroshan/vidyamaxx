from rest_framework import serializers

from .models import TransportPickupEvent, TransportTrip, TransportTripLocation


class Assignment(serializers.Serializer):
    route = serializers.UUIDField()
    admission_number = serializers.CharField(max_length=50)
    stop = serializers.CharField(max_length=120)


class PassRecord(serializers.Serializer):
    id = serializers.UUIDField()
    route = serializers.UUIDField(source="route_id")
    student = serializers.UUIDField(source="student_id")
    admission_number = serializers.CharField(source="student.admission_number")
    student_name = serializers.CharField(source="student.full_name")
    stop = serializers.CharField()


class TripStart(serializers.Serializer):
    route = serializers.UUIDField()
    direction = serializers.ChoiceField(choices=TransportTrip.Direction.choices)


class TripRecord(serializers.ModelSerializer):
    route_name = serializers.CharField(source="route.route_name")

    class Meta:
        model = TransportTrip
        fields = [
            "id",
            "route",
            "route_name",
            "direction",
            "vehicle_number",
            "driver_name",
            "live_tracking_enabled",
            "tracking_revoked_at",
            "created_at",
            "ended_at",
        ]


class TripTrackingInput(serializers.Serializer):
    live_tracking_enabled = serializers.BooleanField()


class LocationInput(serializers.Serializer):
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-90, max_value=90)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-180, max_value=180)
    source = serializers.ChoiceField(
        choices=TransportTripLocation.Source.choices,
        default=TransportTripLocation.Source.MANUAL,
        required=False,
    )


class LocationRecord(serializers.ModelSerializer):
    class Meta:
        model = TransportTripLocation
        fields = ["id", "latitude", "longitude", "source", "created_at"]


class PickupEventInput(serializers.Serializer):
    student = serializers.UUIDField()
    event_type = serializers.ChoiceField(choices=TransportPickupEvent.EventType.choices)
    stop = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")


class PickupEventRecord(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name")
    admission_number = serializers.CharField(source="student.admission_number")

    class Meta:
        model = TransportPickupEvent
        fields = [
            "id",
            "trip",
            "student",
            "student_name",
            "admission_number",
            "stop",
            "event_type",
            "triggered_by",
            "notified_count",
            "created_at",
        ]
