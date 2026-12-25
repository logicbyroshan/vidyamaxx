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
            "assigned_count", "is_published", "published_at", "updated_at",
        )


class SeatingPlanDetailSerializer(SeatingPlanSerializer):
    seats = ExamSeatSerializer(many=True, read_only=True)
    assigned_count = serializers.IntegerField(source="seats.count")

    class Meta(SeatingPlanSerializer.Meta):
        fields = (*SeatingPlanSerializer.Meta.fields, "seats")


class FamilyExamSeatSerializer(serializers.ModelSerializer):
    plan_id = serializers.UUIDField(source="plan.id", read_only=True)
    examination_id = serializers.UUIDField(source="plan.examination_id", read_only=True)
    exam_name = serializers.CharField(source="plan.examination.name", read_only=True)
    exam_code = serializers.CharField(source="plan.examination.code", read_only=True)
    exam_date = serializers.DateField(source="plan.exam_date", read_only=True)
    sitting = serializers.CharField(source="plan.sitting", read_only=True)
    room = serializers.CharField(source="plan.room", read_only=True)
    seat_number = serializers.IntegerField(source="number", read_only=True)
    published_at = serializers.DateTimeField(source="plan.published_at", read_only=True)
    student_id = serializers.UUIDField(source="student.id", read_only=True)
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section_label = serializers.CharField(source="student.class_section_label", read_only=True)

    class Meta:
        model = ExamSeat
        fields = (
            "id",
            "plan_id",
            "examination_id",
            "exam_name",
            "exam_code",
            "exam_date",
            "sitting",
            "room",
            "seat_number",
            "published_at",
            "student_id",
            "student_name",
            "admission_number",
            "class_section_label",
        )
