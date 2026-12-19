from rest_framework import serializers

from .models import StaffLeave


class Application(serializers.ModelSerializer):
    name = serializers.CharField(source="employee.user.full_name", read_only=True)

    class Meta:
        model = StaffLeave
        fields = ["id", "name", "start", "end", "reason", "status", "remarks", "created_at", "decided_at"]
        read_only_fields = ["id", "status", "remarks", "created_at", "decided_at"]

    def validate(self, attrs):
        if attrs["end"] < attrs["start"]:
            raise serializers.ValidationError("Invalid leave dates.")
        return attrs


class Decision(serializers.Serializer):
    status = serializers.ChoiceField(choices=[StaffLeave.Status.APPROVED, StaffLeave.Status.REJECTED])
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
