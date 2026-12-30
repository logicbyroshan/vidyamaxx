"""School-admin graduation and private placement register."""

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import request_has_role, resolve_user_tenant_context
from core.users.models import UserType
from platform_services.audit.services import record_audit_event
from .models import AlumniRecord, Student, StudentEnrollment, StudentLifecycleEvent
from .services import change_student_lifecycle_status


class SchoolAdmin(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        member = resolve_user_tenant_context(request, require_school=True)
        return bool(member and request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL))


class GraduationInput(serializers.Serializer):
    admission_number = serializers.CharField(max_length=50)
    graduated_on = serializers.DateField()

    def validate_graduated_on(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Graduation cannot be in the future.")
        return value


class AlumniSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    is_verified = serializers.SerializerMethodField()
    verified_user_id = serializers.UUIDField(read_only=True)
    verified_user_email = serializers.SerializerMethodField()

    class Meta:
        model = AlumniRecord
        fields = [
            "id",
            "full_name",
            "admission_number",
            "graduated_on",
            "final_class",
            "outcome",
            "organization",
            "position",
            "is_verified",
            "verified_user_id",
            "verified_user_email",
            "identity_verified_at",
        ]
        read_only_fields = [
            "id",
            "graduated_on",
            "final_class",
            "is_verified",
            "verified_user_id",
            "verified_user_email",
            "identity_verified_at",
        ]

    def get_is_verified(self, obj):
        return bool(obj.verified_user_id and obj.identity_verified_at)

    def get_verified_user_email(self, obj):
        if obj.verified_user_id and getattr(obj, "verified_user", None):
            return obj.verified_user.email
        return None

    def validate(self, attrs):
        outcome = attrs.get("outcome", self.instance.outcome)
        if outcome in (AlumniRecord.Outcome.PLACED, AlumniRecord.Outcome.STUDYING):
            if not attrs.get("organization", self.instance.organization):
                raise serializers.ValidationError({"organization": "Enter an employer or institution."})
        else:
            attrs.update(organization="", position="")
        return attrs


def directory(request):
    return AlumniRecord.objects.for_school(request.school.id).for_branch(
        getattr(request.branch, "id", None)
    ).filter(student__school=request.school, student__deleted_at__isnull=True)


@transaction.atomic
def graduate(request, admission_number, graduated_on):
    students = Student.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
    student = get_object_or_404(students.select_for_update(), admission_number=admission_number)
    if student.status not in (Student.Status.ACTIVE, Student.Status.GRADUATED) or AlumniRecord.objects.filter(
        student=student
    ).exists():
        raise serializers.ValidationError("Student is inactive or already registered.")
    if student.date_of_birth and graduated_on <= student.date_of_birth:
        raise serializers.ValidationError("Graduation must follow birth.")
    record = AlumniRecord.objects.create(
        student=student, school=request.school, branch=student.branch, graduated_on=graduated_on,
        final_class=student.class_section_label, created_by_id=request.user.pk,
    )
    StudentEnrollment.objects.filter(
        student=student, school=request.school, enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE,
    ).update(enrollment_status=StudentEnrollment.EnrollmentStatus.GRADUATED,
             updated_by_id=request.user.pk, updated_at=timezone.now())
    change_student_lifecycle_status(
        student=student, new_status=Student.Status.GRADUATED,
        event_type=StudentLifecycleEvent.EventType.GRADUATED, reason=graduated_on.isoformat(),
        actor_membership=request.membership,
    )
    return record


class AlumniDirectory(APIView):
    permission_classes = [SchoolAdmin]
    serializer_class = GraduationInput

    def get(self, request):
        records = directory(request).select_related("student", "verified_user").order_by(
            "-graduated_on", "student__full_name"
        )
        return Response({"results": AlumniSerializer(records, many=True).data})

    def post(self, request):
        serializer = GraduationInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(AlumniSerializer(graduate(request, **serializer.validated_data)).data, status=201)


class AlumniPlacement(APIView):
    permission_classes = [SchoolAdmin]
    serializer_class = AlumniSerializer

    @transaction.atomic
    def patch(self, request, pk):
        record = get_object_or_404(directory(request).select_for_update(), pk=pk)
        serializer = AlumniSerializer(record, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by_id=request.user.pk)
        record_audit_event(
            school_id=request.school.id, tenant_id=request.school.tenant_id, actor_user_id=request.user.pk,
            category="Students", action="ALUMNI_PLACEMENT_UPDATED", target_type="AlumniRecord",
            target_id=str(pk), metadata={"outcome": record.outcome},
        )
        return Response(serializer.data)
