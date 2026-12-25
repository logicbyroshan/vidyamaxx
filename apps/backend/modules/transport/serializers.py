from rest_framework import serializers

from .models import TransportTrip, TransportTripLocation


class Assignment(serializers.Serializer):
    route = serializers.UUIDField()
    admission_number = serializers.CharField(max_length=50)
    stop = serializers.CharField(max_length=120)


class PassRecord(serializers.Serializer):
    id = serializers.UUIDField()
    route = serializers.UUIDField(source="route_id")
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
        fields = ["id", "route", "route_name", "direction", "vehicle_number", "driver_name", "created_at", "ended_at"]


class LocationInput(serializers.Serializer):
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-90, max_value=90)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-180, max_value=180)


class LocationRecord(serializers.ModelSerializer):
    class Meta:
        model = TransportTripLocation
        fields = ["id", "latitude", "longitude", "created_at"]
