from rest_framework import serializers
from .models import (
    Guardian,
    Student,
    StudentDossierFieldConfig,
    StudentEnrollment,
    StudentGuardianLink,
    StudentLifecycleEvent,
)


class StudentEnrollmentSerializer(serializers.ModelSerializer):
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    class_name = serializers.CharField(source="grade_class.name", read_only=True)
    section_name = serializers.CharField(source="section.name", read_only=True, default="")

    class Meta:
        model = StudentEnrollment
        fields = [
            "id",
            "academic_session",
            "session_name",
            "grade_class",
            "class_name",
            "section",
            "section_name",
            "roll_number",
            "house_name",
            "enrollment_status",
            "promoted_from",
            "final_gpa",
            "final_attendance_pct",
            "remarks",
            "created_at",
        ]


class StudentLifecycleEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentLifecycleEvent
        fields = [
            "id",
            "event_type",
            "from_session_label",
            "to_session_label",
            "from_class_label",
            "to_class_label",
            "reason",
            "created_at",
        ]


class StudentSerializer(serializers.ModelSerializer):
    admission_number = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    student_type_name = serializers.CharField(source="student_type.name", read_only=True, default="")

    def validate_status(self, value):
        if value == Student.Status.GRADUATED and getattr(self.instance, "status", None) != value:
            raise serializers.ValidationError("Use the alumni graduation workflow.")
        return value

    class Meta:
        model = Student
        fields = [
            "id",
            "admission_number",
            "full_name",
            "date_of_birth",
            "gender",
            "blood_group",
            "category_quota",
            "religion",
            "subcategory",
            "student_type",
            "student_type_name",
            "aadhaar_masked",
            "avatar_url",
            "status",
            "joined_date",
            "current_academic_session",
            "current_grade_class",
            "current_section",
            "current_roll_number",
            "class_section_label",
            "house_name",
            "class_teacher_name",
            "primary_guardian_name",
            "mother_name",
            "guardian_phone",
            "guardian_email",
            "guardian_occupation",
            "guardian_qualification",
            "address",
            "city",
            "transport_opted",
            "transport_route_label",
            "bus_stop_label",
            "fee_status",
            "fee_dues_inr",
            "attendance_pct",
            "gpa",
            "medical_notes",
            "custom_fields_json",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "student_type_name"]


class PromoteStudentSerializer(serializers.Serializer):
    target_session_id = serializers.UUIDField()
    target_grade_class_id = serializers.UUIDField()
    target_section_id = serializers.UUIDField(required=False, allow_null=True)
    new_roll_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    final_gpa = serializers.DecimalField(max_digits=4, decimal_places=2, required=False, allow_null=True)
    final_attendance_pct = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, allow_null=True)
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


class BulkAssignSectionSerializer(serializers.Serializer):
    student_ids = serializers.ListField(
        child=serializers.UUIDField(),
        min_length=1,
        max_length=200,
    )
    target_grade_class_id = serializers.UUIDField()
    target_section_id = serializers.UUIDField(required=False, allow_null=True)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class LifecycleActionSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class StudentDossierFieldSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentDossierFieldConfig
        fields = ["id", "field_key", "label", "category", "field_type", "is_visible", "is_custom"]
        read_only_fields = ["id"]


class StudentHistoryCreateSerializer(serializers.Serializer):
    event_type = serializers.ChoiceField(
        choices=[
            StudentLifecycleEvent.EventType.REMARK,
            StudentLifecycleEvent.EventType.DISCIPLINE_NOTE,
        ],
        default=StudentLifecycleEvent.EventType.REMARK,
    )
    reason = serializers.CharField(max_length=2000)

    def validate_reason(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Reason / remark text is required.")
        return cleaned


class GuardianSerializer(serializers.ModelSerializer):
    linked_students = serializers.SerializerMethodField()

    class Meta:
        model = Guardian
        fields = [
            "id",
            "user_id",
            "full_name",
            "relationship",
            "phone",
            "email",
            "occupation",
            "annual_income_inr",
            "is_emergency_contact",
            "linked_students",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "user_id", "created_at", "updated_at"]

    def get_linked_students(self, obj):
        links = getattr(obj, "prefetched_student_links", None)
        if links is None:
            links = obj.student_links.select_related("student").all()
        return [
            {
                "link_id": str(link.id),
                "student_id": str(link.student_id),
                "student_name": link.student.full_name,
                "admission_number": link.student.admission_number,
                "class_section_label": link.student.class_section_label,
                "relationship": link.relationship,
                "is_primary_contact": link.is_primary_contact,
            }
            for link in links
            if link.student and link.student.deleted_at is None
        ]


class GuardianWriteSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False)
    guardian_id = serializers.UUIDField(required=False)
    student_id = serializers.UUIDField(required=False, allow_null=True)
    full_name = serializers.CharField(max_length=150, required=False)
    relationship = serializers.CharField(max_length=30, required=False, default="father")
    phone = serializers.CharField(max_length=25, required=False)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    occupation = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    annual_income_inr = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, allow_null=True
    )
    is_emergency_contact = serializers.BooleanField(required=False, default=True)
    is_primary_contact = serializers.BooleanField(required=False, default=False)
