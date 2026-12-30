import base64
import binascii

from django.db.models import Q
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from .models import LearningResource, LessonPlan, OnlineClassSession, TeachingDiaryEntry


class LessonPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = LessonPlan
        fields = [
            "id",
            "plan_code",
            "class_section_label",
            "subject_name",
            "teacher_name",
            "unit_title",
            "topic_title",
            "scheduled_date",
            "duration_minutes",
            "pedagogy_method",
            "learning_objectives",
            "completion_pct",
            "status",
            "hod_remarks",
            "custom_fields_json",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class TeachingDiaryEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = TeachingDiaryEntry
        fields = [
            "id",
            "entry_date",
            "period_label",
            "class_section_label",
            "subject_name",
            "teacher_name",
            "topic_covered",
            "homework_assigned",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class LearningResourceSerializer(serializers.ModelSerializer):
    note_body = serializers.CharField(required=False, allow_blank=True, max_length=128000)
    pdf_data = serializers.CharField(required=False, allow_blank=True, write_only=True, max_length=5592408)

    def validate(self, attrs):
        encoded = attrs.pop("pdf_data", None)
        if encoded is not None:
            try:
                decoded = base64.b64decode(encoded, validate=True) if encoded else None
            except (ValueError, binascii.Error) as exc:
                raise serializers.ValidationError({"pdf_data": "Invalid PDF encoding."}) from exc
            if decoded and (len(decoded) > 4 * 1024 * 1024 or not decoded.startswith(b"%PDF-")):
                raise serializers.ValidationError({"pdf_data": "Select a PDF up to 4 MB."})
            attrs["pdf_bytes"] = decoded
            if not decoded:
                attrs["pdf_name"] = ""
            elif not attrs.get("pdf_name"):
                attrs["pdf_name"] = "notes.pdf"
        return attrs

    class Meta:
        model = LearningResource
        fields = [
            "id",
            "resource_code",
            "title",
            "subject_name",
            "class_label",
            "resource_type",
            "file_url",
            "uploaded_by_name",
            "note_body",
            "pdf_name",
            "pdf_data",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class OnlineClassSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = OnlineClassSession
        fields = [
            "id",
            "session_code",
            "title",
            "class_section_label",
            "subject_name",
            "teacher_name",
            "scheduled_start",
            "duration_minutes",
            "meeting_url",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class LessonPlanListCreateView(APIView):
    work_division = WorkDivision.TEACHING
    serializer_class = LessonPlanSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [IsInstitutionalStaffOrAdmin()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = LessonPlan.objects.for_school(request.school.id)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(teacher_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        class_sec = request.query_params.get("class_section")
        if class_sec:
            qs = qs.filter(class_section_label__iexact=class_sec)
        payload = LessonPlanSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = LessonPlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        plan = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = LessonPlanSerializer(plan).data
        return Response({"success": True, "data": payload, "lesson_plan": payload}, status=status.HTTP_201_CREATED)


class LessonPlanDetailView(APIView):
    work_division = WorkDivision.TEACHING
    serializer_class = LessonPlanSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def _get_plan(self, request, pk, membership):
        qs = LessonPlan.objects.filter(school=request.school)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(teacher_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        return get_object_or_404(qs, id=pk)

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        plan = self._get_plan(request, pk, membership)
        serializer = LessonPlanSerializer(plan, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        plan = serializer.save(updated_by_id=membership.user_id)
        payload = LessonPlanSerializer(plan).data
        return Response({"success": True, "data": payload, "lesson_plan": payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        plan = self._get_plan(request, pk, membership)
        plan.soft_delete(by_user_id=membership.user_id)
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}}, status=status.HTTP_200_OK)


class TeachingDiaryListCreateView(APIView):
    work_division = WorkDivision.TEACHING
    serializer_class = TeachingDiaryEntrySerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [IsInstitutionalStaffOrAdmin()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = TeachingDiaryEntry.objects.for_school(request.school.id)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(teacher_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        payload = TeachingDiaryEntrySerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = TeachingDiaryEntrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = TeachingDiaryEntrySerializer(entry).data
        return Response({"success": True, "data": payload, "diary": payload}, status=status.HTTP_201_CREATED)


class TeachingDiaryDetailView(APIView):
    work_division = WorkDivision.TEACHING
    serializer_class = TeachingDiaryEntrySerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def _get_entry(self, request, pk, membership):
        qs = TeachingDiaryEntry.objects.for_school(request.school.id)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(teacher_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        return get_object_or_404(qs, id=pk)

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        entry = self._get_entry(request, pk, membership)
        serializer = TeachingDiaryEntrySerializer(entry, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        entry = serializer.save(updated_by_id=membership.user_id)
        payload = TeachingDiaryEntrySerializer(entry).data
        return Response({"success": True, "data": payload, "diary": payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        entry = self._get_entry(request, pk, membership)
        entry.soft_delete(by_user_id=membership.user_id)
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}}, status=status.HTTP_200_OK)


class LearningResourceListCreateView(APIView):
    work_division = WorkDivision.LEARNING_RESOURCES
    serializer_class = LearningResourceSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = LearningResource.objects.for_school(request.school.id).for_branch(
            getattr(request.branch, "id", None)
        )
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(created_by_id__isnull=True, uploaded_by_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        payload = LearningResourceSerializer(qs.defer("pdf_bytes"), many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = LearningResourceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        res_obj = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = LearningResourceSerializer(res_obj).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class LearningResourceDetailView(APIView):
    work_division = WorkDivision.LEARNING_RESOURCES
    serializer_class = LearningResourceSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def _get_resource(self, request, pk, membership):
        qs = LearningResource.objects.for_school(request.school.id).for_branch(
            getattr(request.branch, "id", None)
        )
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(created_by_id__isnull=True, uploaded_by_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        return get_object_or_404(qs, id=pk)

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        res_obj = self._get_resource(request, pk, membership)
        serializer = LearningResourceSerializer(res_obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        res_obj = serializer.save(updated_by_id=membership.user_id)
        payload = LearningResourceSerializer(res_obj).data
        return Response({"success": True, "data": payload})

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        resource = self._get_resource(request, pk, membership)
        if not resource.pdf_bytes:
            raise Http404("This note has no stored PDF.")
        response = HttpResponse(bytes(resource.pdf_bytes), content_type="application/pdf")
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Disposition"] = "attachment"
        return response

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        res_obj = self._get_resource(request, pk, membership)
        res_obj.soft_delete(by_user_id=membership.user_id)
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}}, status=status.HTTP_200_OK)


class OnlineClassSessionListCreateView(APIView):
    work_division = WorkDivision.ONLINE_CLASSES
    serializer_class = OnlineClassSessionSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [IsInstitutionalStaffOrAdmin()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = OnlineClassSession.objects.for_school(request.school.id)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(teacher_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        payload = OnlineClassSessionSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = OnlineClassSessionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sess = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = OnlineClassSessionSerializer(sess).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class OnlineClassSessionDetailView(APIView):
    work_division = WorkDivision.ONLINE_CLASSES
    serializer_class = OnlineClassSessionSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def _get_session(self, request, pk, membership):
        qs = OnlineClassSession.objects.filter(school=request.school)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            own_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                own_q |= Q(teacher_name__iexact=teacher_name)
            qs = qs.filter(own_q)
        return get_object_or_404(qs, id=pk)

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        sess = self._get_session(request, pk, membership)
        serializer = OnlineClassSessionSerializer(sess, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        sess = serializer.save(updated_by_id=membership.user_id)
        payload = OnlineClassSessionSerializer(sess).data
        return Response({"success": True, "data": payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        sess = self._get_session(request, pk, membership)
        sess.soft_delete(by_user_id=membership.user_id)
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}}, status=status.HTTP_200_OK)
