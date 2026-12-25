"""Alumni self-service endpoints, verified graduate identity, and same-school job/application privacy."""

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import resolve_user_tenant_context
from core.accounts.models import User
from core.users.models import Membership
from platform_services.audit.services import record_audit_event
from .alumni import AlumniSerializer, SchoolAdmin, directory
from .alumni_job_services import audit, job_is_open
from .models import AlumniJob, AlumniJobApplication, AlumniRecord


def resolve_verified_alumnus(request):
    """Return the authenticated user's verified AlumniRecord in the active school, or None."""
    if not request.user.is_authenticated or not getattr(request, "school", None):
        return None
    return (
        AlumniRecord.objects.select_related("student", "verified_user")
        .filter(
            school_id=request.school.id,
            verified_user_id=request.user.pk,
            identity_verified_at__isnull=False,
            student__school_id=request.school.id,
            student__deleted_at__isnull=True,
        )
        .first()
    )


class AuthenticatedSchoolMember(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        member = resolve_user_tenant_context(request, require_school=True)
        return bool(member)


class VerifiedAlumniPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        member = resolve_user_tenant_context(request, require_school=True)
        if not member:
            return False
        alumnus = resolve_verified_alumnus(request)
        if not alumnus:
            return False
        request.verified_alumnus = alumnus
        return True


class VerifyIdentityInput(serializers.Serializer):
    user_id = serializers.UUIDField(required=False)
    email = serializers.EmailField(required=False)

    def validate(self, attrs):
        if not attrs.get("user_id") and not attrs.get("email"):
            raise serializers.ValidationError("Provide either a user ID or an email address.")
        return attrs


class SelfProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    school_name = serializers.CharField(source="school.name", read_only=True)
    verified_email = serializers.CharField(source="verified_user.email", read_only=True)

    class Meta:
        model = AlumniRecord
        fields = (
            "id",
            "full_name",
            "admission_number",
            "school_name",
            "graduated_on",
            "final_class",
            "outcome",
            "organization",
            "position",
            "verified_email",
            "identity_verified_at",
        )
        read_only_fields = fields


class SelfJobSerializer(serializers.ModelSerializer):
    is_open = serializers.SerializerMethodField()
    has_applied = serializers.SerializerMethodField()

    class Meta:
        model = AlumniJob
        fields = ("id", "title", "organization", "location", "description", "closes_on", "is_open", "has_applied")
        read_only_fields = fields

    def get_is_open(self, job):
        return job_is_open(job)

    def get_has_applied(self, job):
        applied_ids = self.context.get("applied_job_ids", set())
        return job.id in applied_ids


class SelfApplicationSerializer(serializers.ModelSerializer):
    job_id = serializers.UUIDField(source="job.id", read_only=True)
    job_title = serializers.CharField(source="job.title", read_only=True)
    organization = serializers.CharField(source="job.organization", read_only=True)
    location = serializers.CharField(source="job.location", read_only=True)
    closes_on = serializers.DateField(source="job.closes_on", read_only=True)
    can_withdraw = serializers.SerializerMethodField()

    class Meta:
        model = AlumniJobApplication
        fields = (
            "id",
            "job_id",
            "job_title",
            "organization",
            "location",
            "closes_on",
            "status",
            "can_withdraw",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_can_withdraw(self, obj):
        return obj.status in (
            AlumniJobApplication.Status.SUBMITTED,
            AlumniJobApplication.Status.SHORTLISTED,
        )


def _same_school_open_jobs(school_id):
    today = timezone.localdate()
    return AlumniJob.objects.filter(school_id=school_id, closed_at__isnull=True).filter(
        Q(closes_on__isnull=True) | Q(closes_on__gte=today)
    )


class AlumniVerifyIdentityView(APIView):
    permission_classes = [SchoolAdmin]
    serializer_class = VerifyIdentityInput

    @transaction.atomic
    def post(self, request, pk):
        record = get_object_or_404(
            directory(request).select_related("student", "verified_user").select_for_update(of=("self",)),
            pk=pk,
        )
        serializer = VerifyIdentityInput(data=request.data)
        serializer.is_valid(raise_exception=True)

        user_id = serializer.validated_data.get("user_id")
        email = serializer.validated_data.get("email")
        user_qs = User.objects.all()
        if user_id:
            target_user = user_qs.filter(pk=user_id).first()
        else:
            target_user = user_qs.filter(email__iexact=email).first()

        if not target_user:
            raise ValidationError("No user account found matching the provided details.")

        if not Membership.objects.filter(
            user=target_user, school_id=request.school.id, is_active=True
        ).exists():
            raise ValidationError("This user does not have an active membership in this school.")

        if (
            AlumniRecord.objects.filter(school_id=request.school.id, verified_user=target_user)
            .exclude(pk=record.pk)
            .exists()
        ):
            raise ValidationError("This user account is already linked to another alumni record in this school.")

        record.verified_user = target_user
        record.identity_verified_at = timezone.now()
        record.identity_verified_by = request.user
        record.updated_by_id = request.user.pk
        try:
            record.save(
                update_fields=[
                    "verified_user",
                    "identity_verified_at",
                    "identity_verified_by",
                    "updated_by_id",
                    "updated_at",
                ]
            )
        except IntegrityError:
            raise ValidationError("This user account is already linked to another alumni record in this school.")

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=request.user.pk,
            actor_role_label=request.membership.user_type,
            category="Students",
            action="ALUMNI_IDENTITY_VERIFIED",
            target_type="AlumniRecord",
            target_id=str(record.pk),
            metadata={"verified_user_id": str(target_user.pk)},
        )
        return Response(AlumniSerializer(record).data)


class AlumniRevokeIdentityView(APIView):
    permission_classes = [SchoolAdmin]

    @transaction.atomic
    def _revoke(self, request, pk):
        record = get_object_or_404(
            directory(request).select_related("student", "verified_user").select_for_update(of=("self",)),
            pk=pk,
        )
        previous_user_id = str(record.verified_user_id) if record.verified_user_id else None
        record.verified_user = None
        record.identity_verified_at = None
        record.identity_verified_by = None
        record.updated_by_id = request.user.pk
        record.save(
            update_fields=[
                "verified_user",
                "identity_verified_at",
                "identity_verified_by",
                "updated_by_id",
                "updated_at",
            ]
        )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=request.user.pk,
            actor_role_label=request.membership.user_type,
            category="Students",
            action="ALUMNI_IDENTITY_REVOKED",
            target_type="AlumniRecord",
            target_id=str(record.pk),
            metadata={"previous_verified_user_id": previous_user_id},
        )
        return Response(AlumniSerializer(record).data)

    def post(self, request, pk):
        return self._revoke(request, pk)

    def delete(self, request, pk):
        return self._revoke(request, pk)


class AlumniSelfProfileView(APIView):
    permission_classes = [AuthenticatedSchoolMember]

    def get(self, request):
        alumnus = resolve_verified_alumnus(request)
        if not alumnus:
            return Response({"is_verified": False, "profile": None})
        return Response({"is_verified": True, "profile": SelfProfileSerializer(alumnus).data})


class AlumniSelfJobsView(APIView):
    permission_classes = [VerifiedAlumniPermission]

    def get(self, request):
        alumnus = request.verified_alumnus
        open_jobs = _same_school_open_jobs(request.school.id)
        applied_job_ids = set(
            AlumniJobApplication.objects.filter(
                school_id=request.school.id, alumnus_id=alumnus.pk
            ).values_list("job_id", flat=True)
        )
        serializer = SelfJobSerializer(open_jobs, many=True, context={"applied_job_ids": applied_job_ids})
        return Response({"results": serializer.data})


class AlumniSelfJobApplyView(APIView):
    permission_classes = [VerifiedAlumniPermission]

    @transaction.atomic
    def post(self, request, job_id):
        alumnus = request.verified_alumnus
        job = get_object_or_404(
            AlumniJob.objects.filter(school_id=request.school.id).select_for_update(),
            pk=job_id,
        )
        if not job_is_open(job):
            raise ValidationError("This job is closed to applications.")

        application, created = AlumniJobApplication.objects.get_or_create(
            job=job,
            alumnus=alumnus,
            defaults={
                "school_id": job.school_id,
                "branch_id": job.branch_id,
                "status": AlumniJobApplication.Status.SUBMITTED,
                "notes": "",
                "created_by_id": request.user.pk,
            },
        )
        if not created:
            raise ValidationError("You have already applied for this job.")

        audit(request.membership, application, "ALUMNI_SELF_APPLICATION_SUBMITTED")
        return Response(SelfApplicationSerializer(application).data, status=status.HTTP_201_CREATED)


class AlumniSelfApplicationsView(APIView):
    permission_classes = [VerifiedAlumniPermission]

    def get(self, request):
        alumnus = request.verified_alumnus
        applications = (
            AlumniJobApplication.objects.filter(
                school_id=request.school.id,
                alumnus_id=alumnus.pk,
            )
            .select_related("job")
            .order_by("-created_at", "pk")
        )
        return Response({"results": SelfApplicationSerializer(applications, many=True).data})


class AlumniSelfApplicationWithdrawView(APIView):
    permission_classes = [VerifiedAlumniPermission]

    @transaction.atomic
    def post(self, request, pk):
        alumnus = request.verified_alumnus
        application = get_object_or_404(
            AlumniJobApplication.objects.select_related("job")
            .select_for_update(of=("self",))
            .filter(school_id=request.school.id, alumnus_id=alumnus.pk),
            pk=pk,
        )
        if application.status not in (
            AlumniJobApplication.Status.SUBMITTED,
            AlumniJobApplication.Status.SHORTLISTED,
        ):
            raise ValidationError("Only submitted or shortlisted applications can be withdrawn.")

        application.status = AlumniJobApplication.Status.WITHDRAWN
        application.updated_by_id = request.user.pk
        application.save(update_fields=["status", "updated_by_id", "updated_at"])
        audit(request.membership, application, "ALUMNI_APPLICATION_WITHDRAWN")
        return Response(SelfApplicationSerializer(application).data)
