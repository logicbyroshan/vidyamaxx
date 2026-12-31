from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    scope_operational_branch,
    effective_roles,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.students.models import Student
from .models import PeriodSlotDefinition, ProxySubstitution, TimetableEntry
from .services import assign_timetable_entry


class IsSchoolAdminOnly(BasePermission):
    """Only the School Admin (Principal) may create, edit, or delete timetable schedules."""

    message = "Only the School Admin can modify the timetable."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return bool(membership and request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL))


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
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = TimetableEntry.objects.for_school(request.school.id).for_branch(branch_id)
        roles = effective_roles(request)
        is_privileged = request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        )
        if not is_privileged:
            if UserType.TEACHER in roles:
                from modules.hr.models import StaffProfile

                profiles = list(
                    StaffProfile.objects.for_school(request.school.id).filter(
                        Q(user_id=request.user.id) | Q(membership_id=membership.id)
                    )
                )
                if profiles:
                    profile_ids = [p.id for p in profiles]
                    profile_names = [p.full_name for p in profiles if p.full_name]
                    t_q = Q(staff_id__in=profile_ids)
                    for nm in profile_names:
                        t_q |= Q(teacher_name__iexact=nm)
                    qs = qs.filter(t_q)
                else:
                    teacher_name = (getattr(request.user, "full_name", "") or "").strip()
                    if teacher_name:
                        qs = qs.filter(teacher_name__iexact=teacher_name)
                    else:
                        qs = qs.none()
            elif UserType.STUDENT in roles or UserType.PARENT in roles:
                stu_qs = (
                    Student.objects.for_school(request.school.id)
                    .for_branch(branch_id)
                    .filter(status=Student.Status.ACTIVE)
                )
                if UserType.PARENT in roles and UserType.STUDENT not in roles:
                    stu_qs = stu_qs.filter(
                        guardian_links__school=request.school,
                        guardian_links__guardian__school=request.school,
                        guardian_links__guardian__user=request.user,
                    )
                elif UserType.STUDENT in roles and UserType.PARENT not in roles:
                    stu_qs = stu_qs.filter(user=request.user)
                else:
                    stu_qs = stu_qs.filter(
                        Q(user=request.user)
                        | Q(
                            guardian_links__school=request.school,
                            guardian_links__guardian__school=request.school,
                            guardian_links__guardian__user=request.user,
                        )
                    )
                labels = {
                    lbl.strip()
                    for lbl in stu_qs.values_list("class_section_label", flat=True)
                    if lbl and lbl.strip()
                }
                if not labels:
                    qs = qs.none()
                else:
                    variants = set()
                    for lbl in labels:
                        variants.add(lbl)
                        if lbl.lower().startswith("class "):
                            stripped = lbl[6:].strip()
                            if stripped:
                                variants.add(stripped)
                        else:
                            variants.add(f"Class {lbl}")
                    cls_q = Q()
                    for variant in variants:
                        cls_q |= Q(class_section_label__iexact=variant)
                    qs = qs.filter(cls_q)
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
    work_submodule = "timetable.substitutions"
    serializer_class = ProxySubstitutionSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [(IsSchoolAdminOnly | HasWorkDivisionAccess)()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = ProxySubstitution.objects.for_school(request.school.id).for_branch(
            getattr(request, "branch", None).id if getattr(request, "branch", None) else None
        )
        payload = ProxySubstitutionSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = ProxySubstitutionSerializer(data=request.data)
        serializer.fields["timetable_entry"].queryset = scope_operational_branch(
            TimetableEntry.objects.for_school(request.school.id), request
        )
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


class ProxySubstitutionDetailView(APIView):
    work_division = WorkDivision.TIMETABLE
    work_submodule = "timetable.substitutions"
    serializer_class = ProxySubstitutionSerializer
    permission_classes = [IsSchoolAdminOnly | HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        sub = get_object_or_404(
            scope_operational_branch(ProxySubstitution.objects.for_school(request.school.id), request),
            id=pk,
        )
        serializer = ProxySubstitutionSerializer(sub, data=request.data, partial=True)
        serializer.fields["timetable_entry"].queryset = scope_operational_branch(
            TimetableEntry.objects.for_school(request.school.id), request
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=membership.user_id)
        payload = ProxySubstitutionSerializer(updated).data
        return Response({"success": True, "data": payload, "substitution": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        sub = get_object_or_404(
            scope_operational_branch(ProxySubstitution.objects.for_school(request.school.id), request),
            id=pk,
        )
        sub.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class PeriodSlotDefinitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PeriodSlotDefinition
        fields = [
            "id",
            "period_number",
            "label",
            "start_time",
            "end_time",
            "slot_type",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class PeriodSlotListCreateView(APIView):
    work_division = WorkDivision.TIMETABLE
    serializer_class = PeriodSlotDefinitionSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [IsSchoolAdminOnly()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = PeriodSlotDefinition.objects.for_school(request.school.id).order_by("period_number")
        payload = PeriodSlotDefinitionSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = PeriodSlotDefinitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        slot, created = PeriodSlotDefinition.objects.update_or_create(
            school=request.school,
            period_number=serializer.validated_data["period_number"],
            defaults={
                "branch": getattr(request, "branch", None),
                "label": serializer.validated_data["label"],
                "start_time": serializer.validated_data.get("start_time", "08:00 AM"),
                "end_time": serializer.validated_data.get("end_time", "08:45 AM"),
                "slot_type": serializer.validated_data.get("slot_type", PeriodSlotDefinition.SlotType.LECTURE),
                "updated_by_id": membership.user_id,
            },
        )
        payload = PeriodSlotDefinitionSerializer(slot).data
        return Response(
            {"success": True, "data": payload, "period": payload},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class PeriodSlotDetailView(APIView):
    work_division = WorkDivision.TIMETABLE
    serializer_class = PeriodSlotDefinitionSerializer
    permission_classes = [IsSchoolAdminOnly]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        slot = get_object_or_404(PeriodSlotDefinition, id=pk, school=request.school)
        serializer = PeriodSlotDefinitionSerializer(slot, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=membership.user_id)
        payload = PeriodSlotDefinitionSerializer(updated).data
        return Response({"success": True, "data": payload, "period": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        slot = get_object_or_404(PeriodSlotDefinition, id=pk, school=request.school)
        slot.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})
