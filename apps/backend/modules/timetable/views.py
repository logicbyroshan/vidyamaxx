from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    IsAuthenticatedTenantMember,
    effective_roles,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from rest_framework.permissions import BasePermission
from .models import ProxySubstitution, TimetableEntry
from .services import assign_timetable_entry


class IsSchoolAdminOnly(BasePermission):
    """Only the School Admin (Principal) may create, edit, or delete timetable schedules."""

    message = "Only the School Admin can modify the timetable."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return bool(membership and request_has_role(request, UserType.SCHOOL_ADMIN))


class TimetableEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = TimetableEntry
        fields = [
            "id",
            "class_section_label",
            "day_of_week",
            "period_number",
            "time_label",
            "subject_code",
            "subject_name",
            "teacher_name",
            "room_label",
            "entry_type",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class ProxySubstitutionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProxySubstitution
        fields = [
            "id",
            "substitution_date",
            "timetable_entry",
            "class_section_label",
            "period_number",
            "subject_name",
            "absent_teacher_name",
            "substitute_teacher_name",
            "reason",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class TimetableEntryListCreateView(APIView):
    work_division = WorkDivision.TIMETABLE
    serializer_class = TimetableEntrySerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [IsSchoolAdminOnly()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = TimetableEntry.objects.for_school(request.school.id).for_branch(
            getattr(request, "branch", None).id if getattr(request, "branch", None) else None
        )
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            if teacher_name:
                qs = qs.filter(teacher_name__iexact=teacher_name)
            else:
                qs = qs.none()
        class_sec = request.query_params.get("class_section")
        if class_sec:
            qs = qs.filter(class_section_label__iexact=class_sec)
        teacher = request.query_params.get("teacher")
        if teacher:
            qs = qs.filter(teacher_name__icontains=teacher)
        day = request.query_params.get("day")
        if day:
            qs = qs.filter(day_of_week__iexact=day)
        payload = TimetableEntrySerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = TimetableEntrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = assign_timetable_entry(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            validated_data=serializer.validated_data,
        )
        payload = TimetableEntrySerializer(entry).data
        return Response(
            {"success": True, "data": payload, "entry": payload},
            status=status.HTTP_201_CREATED,
        )


class TimetableEntryDetailView(APIView):
    work_division = WorkDivision.TIMETABLE
    serializer_class = TimetableEntrySerializer
    permission_classes = [IsSchoolAdminOnly]

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        entry = get_object_or_404(TimetableEntry, id=pk, school=request.school)
        entry.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class ProxySubstitutionListCreateView(APIView):
    work_division = WorkDivision.TIMETABLE
    serializer_class = ProxySubstitutionSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [IsSchoolAdminOnly()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = ProxySubstitution.objects.for_school(request.school.id).for_branch(
            getattr(request, "branch", None).id if getattr(request, "branch", None) else None
        )
        payload = ProxySubstitutionSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = ProxySubstitutionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sub = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = ProxySubstitutionSerializer(sub).data
        return Response(
            {"success": True, "data": payload, "substitution": payload},
            status=status.HTTP_201_CREATED,
        )
