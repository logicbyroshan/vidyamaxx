from rest_framework import serializers

from .models import StaffLeave


class SubstituteAssignmentInput(serializers.Serializer):
    date = serializers.DateField()
    timetable_entry_id = serializers.UUIDField(required=False, allow_null=True)
    class_section_label = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    period_number = serializers.IntegerField(min_value=1, max_value=12, required=False, default=1)
    subject_name = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    substitute_staff_id = serializers.UUIDField()


class AssignClassCoverSerializer(serializers.Serializer):
    assignments = SubstituteAssignmentInput(many=True, allow_empty=False)


class Application(serializers.ModelSerializer):
    name = serializers.CharField(source="employee.user.full_name", read_only=True)
    days_count = serializers.SerializerMethodField()
    covered_count = serializers.SerializerMethodField()
    affected_count = serializers.SerializerMethodField()

    class Meta:
        model = StaffLeave
        fields = [
            "id",
            "name",
            "start",
            "end",
            "days_count",
            "covered_count",
            "affected_count",
            "reason",
            "status",
            "remarks",
            "created_at",
            "decided_at",
        ]
        read_only_fields = ["id", "status", "remarks", "created_at", "decided_at"]

    def get_days_count(self, obj) -> int:
        return (obj.end - obj.start).days + 1

    def get_covered_count(self, obj) -> int:
        covered_map = self.context.get("covered_counts")
        if covered_map is None:
            return 0
        return covered_map.get(obj.id, 0)

    def get_affected_count(self, obj) -> int:
        affected_map = self.context.get("affected_counts")
        if affected_map is None:
            return 0
        return affected_map.get(obj.id, 0)

    def validate(self, attrs):
        if attrs["end"] < attrs["start"]:
            raise serializers.ValidationError("Invalid leave dates.")
        return attrs


class Decision(serializers.Serializer):
    status = serializers.ChoiceField(choices=[StaffLeave.Status.APPROVED, StaffLeave.Status.REJECTED])
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    substitutions = SubstituteAssignmentInput(many=True, required=False, default=list)
