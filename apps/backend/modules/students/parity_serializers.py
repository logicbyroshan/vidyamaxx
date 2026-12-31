"""
Serializers for Students & Admissions parity features:
- Type Master & Reference-Value Masters (Religion, Subcategory, Guardian Qualifications, Guardian Occupations)
- Bulk Student Update (uniform or per-row, dry-run preview & commit)
- Canonical Roll Number Generation (/api/v1/students/roll-numbers/generate/)
- Student Gate-Pass Issue, Exit & Return
- Suspension Letter Preset & Disciplinary Issuance
"""

from rest_framework import serializers

from .models import (
    Student,
    StudentGatePass,
    StudentReferenceValue,
    StudentSuspensionRecord,
    StudentTypeMaster,
)


class StudentTypeMasterSerializer(serializers.ModelSerializer):
    code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")

    class Meta:
        model = StudentTypeMaster
        fields = ["id", "code", "name", "description", "sort_order", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class StudentReferenceValueSerializer(serializers.ModelSerializer):
    code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")

    class Meta:
        model = StudentReferenceValue
        fields = [
            "id",
            "category",
            "code",
            "label",
            "description",
            "sort_order",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class BulkStudentUpdateFieldsSerializer(serializers.Serializer):
    house_name = serializers.CharField(max_length=60, required=False, allow_blank=True)
    student_type_id = serializers.UUIDField(required=False, allow_null=True)
    religion = serializers.CharField(max_length=80, required=False, allow_blank=True)
    subcategory = serializers.CharField(max_length=80, required=False, allow_blank=True)
    category_quota = serializers.CharField(max_length=30, required=False, allow_blank=True)
    guardian_qualification = serializers.CharField(max_length=120, required=False, allow_blank=True)
    guardian_occupation = serializers.CharField(max_length=120, required=False, allow_blank=True)
    transport_opted = serializers.BooleanField(required=False)
    transport_route_label = serializers.CharField(max_length=120, required=False, allow_blank=True)
    bus_stop_label = serializers.CharField(max_length=120, required=False, allow_blank=True)
    status = serializers.ChoiceField(choices=Student.Status.choices, required=False)


class BulkStudentUpdateRowSerializer(BulkStudentUpdateFieldsSerializer):
    student_id = serializers.UUIDField()


class BulkStudentUpdateSerializer(serializers.Serializer):
    student_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        allow_empty=False,
        max_length=250,
    )
    updates = BulkStudentUpdateFieldsSerializer(required=False)
    rows = BulkStudentUpdateRowSerializer(many=True, required=False, max_length=250)
    dry_run = serializers.BooleanField(required=False, default=True)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        has_rows = bool(attrs.get("rows"))
        has_bulk = bool(attrs.get("student_ids")) and bool(attrs.get("updates"))
        if not has_rows and not has_bulk:
            raise serializers.ValidationError(
                "Provide either `rows` (per-student updates) or both `student_ids` and `updates`."
            )
        return attrs


class RollNumberManualAssignmentSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()
    roll_number = serializers.CharField(max_length=20, allow_blank=True)


class RollNumberGenerateSerializer(serializers.Serializer):
    academic_session_id = serializers.UUIDField(required=False, allow_null=True)
    grade_class_id = serializers.UUIDField(required=False, allow_null=True)
    section_id = serializers.UUIDField(required=False, allow_null=True)
    sort_by = serializers.ChoiceField(
        choices=["name", "admission_number", "existing", "manual"],
        default="name",
    )
    prefix = serializers.CharField(max_length=12, required=False, allow_blank=True, default="")
    start = serializers.IntegerField(min_value=1, max_value=99999, default=1)
    padding = serializers.IntegerField(min_value=0, max_value=6, default=2)
    per_section = serializers.BooleanField(required=False, default=True)
    dry_run = serializers.BooleanField(required=False, default=False)
    include_inactive = serializers.BooleanField(required=False, default=False)
    assignments = RollNumberManualAssignmentSerializer(many=True, required=False, max_length=500)

    def validate(self, attrs):
        if not attrs.get("grade_class_id") and not attrs.get("section_id"):
            raise serializers.ValidationError(
                "Either `grade_class_id` or `section_id` is required to generate roll numbers."
            )
        if attrs.get("sort_by") == "manual" and not attrs.get("dry_run") and not attrs.get("assignments"):
            raise serializers.ValidationError(
                "`assignments` is required when committing manual roll numbers."
            )
        return attrs


class StudentGatePassSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section_label = serializers.CharField(source="student.class_section_label", read_only=True)
    house_name = serializers.CharField(source="student.house_name", read_only=True)

    class Meta:
        model = StudentGatePass
        fields = [
            "id",
            "pass_number",
            "student",
            "student_name",
            "admission_number",
            "class_section_label",
            "house_name",
            "pass_type",
            "reason",
            "pickup_person_name",
            "pickup_relation",
            "pickup_phone",
            "issued_by_id",
            "issued_by_name",
            "issue_date",
            "expected_exit_at",
            "expected_return_at",
            "actual_exit_at",
            "actual_return_at",
            "status",
            "remarks",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "pass_number",
            "issued_by_id",
            "issued_by_name",
            "actual_exit_at",
            "actual_return_at",
            "status",
            "created_at",
            "updated_at",
        ]


class StudentGatePassCreateSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()
    pass_type = serializers.ChoiceField(
        choices=StudentGatePass.PassType.choices,
        default=StudentGatePass.PassType.EARLY_EXIT,
    )
    reason = serializers.CharField(max_length=1000)
    pickup_person_name = serializers.CharField(max_length=150)
    pickup_relation = serializers.CharField(max_length=60, required=False, allow_blank=True, default="Parent")
    pickup_phone = serializers.CharField(max_length=25, required=False, allow_blank=True, default="")
    issue_date = serializers.DateField(required=False)
    expected_exit_at = serializers.DateTimeField(required=False, allow_null=True)
    expected_return_at = serializers.DateTimeField(required=False, allow_null=True)
    remarks = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")

    def validate_reason(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Reason is required.")
        return cleaned

    def validate_pickup_person_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Pickup person / guardian name is required.")
        return cleaned


class StudentGatePassActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["exit", "return", "cancel"])
    remarks = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    timestamp = serializers.DateTimeField(required=False, allow_null=True)


class StudentSuspensionRecordSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section_label = serializers.CharField(source="student.class_section_label", read_only=True)
    guardian_name = serializers.CharField(source="student.primary_guardian_name", read_only=True)
    guardian_phone = serializers.CharField(source="student.guardian_phone", read_only=True)
    certificate_id = serializers.UUIDField(source="certificate.id", read_only=True, default=None)
    verification_hash = serializers.CharField(source="certificate.verification_hash", read_only=True, default="")
    certificate_status = serializers.CharField(source="certificate.status", read_only=True, default="")

    class Meta:
        model = StudentSuspensionRecord
        fields = [
            "id",
            "student",
            "student_name",
            "admission_number",
            "class_section_label",
            "guardian_name",
            "guardian_phone",
            "certificate_id",
            "serial_number",
            "verification_hash",
            "certificate_status",
            "reason",
            "incident_summary",
            "incident_date",
            "effective_from",
            "effective_until",
            "duration_days",
            "conditions",
            "issued_by_id",
            "issued_by_name",
            "status",
            "lifted_at",
            "lift_remarks",
            "previous_student_status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "serial_number",
            "issued_by_id",
            "issued_by_name",
            "status",
            "lifted_at",
            "lift_remarks",
            "previous_student_status",
            "created_at",
            "updated_at",
        ]


class IssueSuspensionLetterSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()
    reason = serializers.CharField(max_length=255)
    incident_summary = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")
    incident_date = serializers.DateField(required=False)
    effective_from = serializers.DateField(required=False)
    effective_until = serializers.DateField(required=False, allow_null=True)
    duration_days = serializers.IntegerField(min_value=1, max_value=365, required=False, default=1)
    conditions = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    suspend_student = serializers.BooleanField(required=False, default=True)

    def validate(self, attrs):
        start = attrs.get("effective_from")
        end = attrs.get("effective_until")
        if start and end and end < start:
            raise serializers.ValidationError(
                {"effective_until": "Effective until date cannot be earlier than effective from date."}
            )
        return attrs


class LiftSuspensionLetterSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            StudentSuspensionRecord.Status.LIFTED,
            StudentSuspensionRecord.Status.COMPLETED,
            StudentSuspensionRecord.Status.REVOKED,
        ],
        default=StudentSuspensionRecord.Status.LIFTED,
    )
    remarks = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    restore_student_status = serializers.BooleanField(required=False, default=True)
