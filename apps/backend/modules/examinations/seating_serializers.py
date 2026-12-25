from rest_framework import serializers

from modules.students.models import Student

from .models import ExamSeat, ExamSeatingPlan


class SeatingPlanInput(serializers.Serializer):
    examination = serializers.UUIDField()
    exam_date = serializers.DateField()
    sitting = serializers.ChoiceField(choices=ExamSeatingPlan.Sitting.choices)
    room = serializers.CharField(max_length=80)
    capacity = serializers.IntegerField(min_value=1, max_value=250)
    students = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=250,
    )
    updated_at = serializers.DateTimeField(required=False)

    def validate(self, attrs):
        students = attrs["students"]
        if len(students) != len(set(students)):
            raise serializers.ValidationError({"students": "Select each student only once."})
        if len(students) > attrs["capacity"]:
            raise serializers.ValidationError({"students": "The room does not have enough seats."})
        return attrs


class SeatingStudentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Student
        fields = ("id", "admission_number", "full_name", "class_section_label")


class ExamSeatSerializer(serializers.ModelSerializer):
    student = SeatingStudentSerializer(read_only=True)

    class Meta:
        model = ExamSeat
        fields = ("number", "student")


class SeatingPlanSerializer(serializers.ModelSerializer):
    exam_name = serializers.CharField(source="examination.name")
    assigned_count = serializers.IntegerField()

    class Meta:
        model = ExamSeatingPlan
        fields = (
            "id", "examination", "exam_name", "exam_date", "sitting", "room", "capacity",
            "assigned_count", "updated_at",
        )


class SeatingPlanDetailSerializer(SeatingPlanSerializer):
    seats = ExamSeatSerializer(many=True, read_only=True)
    assigned_count = serializers.IntegerField(source="seats.count")

    class Meta(SeatingPlanSerializer.Meta):
        fields = (*SeatingPlanSerializer.Meta.fields, "seats")
