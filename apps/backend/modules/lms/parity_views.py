"""
Parity API views for LMS / Teaching:
- Daily Class-Work Register/Report (+ CSV Export)
- Lesson Plan Field Master (school-scoped configurable field definitions)
"""

import csv
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from modules.academics.models import GradeClass, Section
from .models import DailyClassWorkEntry, LessonPlanFieldDefinition


class DailyClassWorkSerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyClassWorkEntry
        fields = [
            "id",
            "entry_date",
            "period_label",
            "grade_class",
            "section",
            "class_section_label",
            "subject_name",
            "teacher_name",
            "topic_covered",
            "classwork_summary",
            "homework_note",
            "completion_status",
            "remarks",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class LessonPlanFieldDefinitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = LessonPlanFieldDefinition
        fields = [
            "id",
            "code",
            "label",
            "field_type",
            "options_json",
            "is_required",
            "sort_order",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


def _filter_classwork(qs, params):
    if params.get("date_from"):
        qs = qs.filter(entry_date__gte=params["date_from"])
    if params.get("date_to"):
        qs = qs.filter(entry_date__lte=params["date_to"])
    if params.get("class_section"):
        qs = qs.filter(class_section_label__iexact=params["class_section"])
    if params.get("subject"):
        qs = qs.filter(subject_name__icontains=params["subject"])
    if params.get("teacher"):
        qs = qs.filter(teacher_name__icontains=params["teacher"])
    if params.get("status"):
        qs = qs.filter(completion_status=params["status"])
    return qs


class DailyClassWorkListCreateView(APIView):
    work_division = WorkDivision.TEACHING

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = _filter_classwork(
            DailyClassWorkEntry.objects.for_school(request.school.id).for_branch(branch_id),
            request.query_params,
        )
        data = DailyClassWorkSerializer(qs[:500], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        ser = DailyClassWorkSerializer(data=request.data)
        ser.fields["grade_class"].queryset = GradeClass.objects.for_school(request.school.id).for_branch(branch_id)
        ser.fields["section"].queryset = Section.objects.for_school(request.school.id).for_branch(branch_id)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=request.school, branch=branch, created_by_id=membership.user_id)
        return Response({"success": True, "data": DailyClassWorkSerializer(obj).data}, status=status.HTTP_201_CREATED)


class DailyClassWorkDetailView(APIView):
    work_division = WorkDivision.TEACHING
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        obj = get_object_or_404(
            DailyClassWorkEntry.objects.for_school(request.school.id).for_branch(branch_id), id=pk
        )
        ser = DailyClassWorkSerializer(obj, data=request.data, partial=True)
        ser.fields["grade_class"].queryset = GradeClass.objects.for_school(request.school.id).for_branch(branch_id)
        ser.fields["section"].queryset = Section.objects.for_school(request.school.id).for_branch(branch_id)
        ser.is_valid(raise_exception=True)
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": DailyClassWorkSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        obj = get_object_or_404(
            DailyClassWorkEntry.objects.for_school(request.school.id).for_branch(branch_id), id=pk
        )
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class DailyClassWorkExportView(APIView):
    work_division = WorkDivision.TEACHING
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = _filter_classwork(
            DailyClassWorkEntry.objects.for_school(request.school.id).for_branch(branch_id),
            request.query_params,
        )
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="daily-classwork-register.csv"'
        writer = csv.writer(response)
        writer.writerow([
            "Date",
            "Period",
            "Class/Section",
            "Subject",
            "Teacher",
            "Topic Covered",
            "Classwork Summary",
            "Homework Note",
            "Status",
            "Remarks",
        ])
        for row in qs[:2000]:
            writer.writerow([
                row.entry_date.isoformat(),
                row.period_label,
                row.class_section_label,
                row.subject_name,
                row.teacher_name,
                row.topic_covered,
                row.classwork_summary,
                row.homework_note,
                row.completion_status,
                row.remarks,
            ])
        return response


class LessonPlanFieldListCreateView(APIView):
    work_division = WorkDivision.TEACHING
    required_action = "manage"

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = LessonPlanFieldDefinition.objects.for_school(request.school.id)
        if request.query_params.get("active_only") in ("true", "1"):
            qs = qs.filter(is_active=True)
        data = LessonPlanFieldDefinitionSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = LessonPlanFieldDefinitionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        code = ser.validated_data["code"].strip().lower().replace(" ", "_")
        if LessonPlanFieldDefinition.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(message=f"Field code '{code}' already exists.", code="DUPLICATE_LP_FIELD")
        obj = ser.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            code=code,
            created_by_id=membership.user_id,
        )
        return Response(
            {"success": True, "data": LessonPlanFieldDefinitionSerializer(obj).data},
            status=status.HTTP_201_CREATED,
        )


class LessonPlanFieldDetailView(APIView):
    work_division = WorkDivision.TEACHING
    required_action = "manage"
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(LessonPlanFieldDefinition.objects.for_school(request.school.id), id=pk)
        ser = LessonPlanFieldDefinitionSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        if "code" in ser.validated_data:
            code = ser.validated_data["code"].strip().lower().replace(" ", "_")
            if LessonPlanFieldDefinition.objects.filter(school=request.school, code=code).exclude(id=obj.id).exists():
                raise ConflictError(message=f"Field code '{code}' already exists.", code="DUPLICATE_LP_FIELD")
            ser.validated_data["code"] = code
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": LessonPlanFieldDefinitionSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(LessonPlanFieldDefinition.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})
