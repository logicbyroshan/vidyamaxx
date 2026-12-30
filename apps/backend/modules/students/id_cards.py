from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import request_has_role, resolve_user_tenant_context
from core.users.models import UserType
from .models import Student, StudentIdCardState
from .views import _scope_students_for_membership


class SchoolAdminOrExecutive(BasePermission):
    message = "Only School Administrators or Executives can access student ID cards."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return bool(
            membership
            and request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE)
        )


class CardFilters(serializers.Serializer):
    search = serializers.CharField(required=False, allow_blank=True, max_length=150)
    page = serializers.IntegerField(min_value=1, max_value=100000, default=1)


class CardStageUpdateSerializer(serializers.Serializer):
    stage = serializers.ChoiceField(choices=StudentIdCardState.Stage.choices)
    source = serializers.ChoiceField(
        choices=StudentIdCardState.Source.choices,
        required=False,
        default=StudentIdCardState.Source.INTERNAL,
    )


class StudentCards(APIView):
    permission_classes = [SchoolAdminOrExecutive]
    serializer_class = CardFilters

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        filters = CardFilters(data=request.query_params)
        filters.is_valid(raise_exception=True)
        query = filters.validated_data.get("search", "")
        start = (filters.validated_data["page"] - 1) * 100
        students = _scope_students_for_membership(
            Student.objects.filter(
                school=request.school, branch=request.branch, status=Student.Status.ACTIVE
            ),
            request,
            membership,
        )
        if query:
            students = students.filter(
                Q(full_name__icontains=query)
                | Q(admission_number__icontains=query)
                | Q(class_section_label__iexact=query)
            )
        total = students.count()
        page_rows = list(
            students.order_by("class_section_label", "admission_number")
            .select_related("id_card_state")[start : start + 100]
        )
        results = []
        for s in page_rows:
            state = getattr(s, "id_card_state", None)
            results.append(
                {
                    "id": str(s.id),
                    "full_name": s.full_name,
                    "admission_number": s.admission_number,
                    "current_roll_number": s.current_roll_number,
                    "class_section_label": s.class_section_label,
                    "avatar_url": s.avatar_url,
                    "stage": state.stage if state else StudentIdCardState.Stage.PENDING,
                    "source": state.source if state else StudentIdCardState.Source.INTERNAL,
                    "updated_at": state.updated_at.isoformat() if state else s.updated_at.isoformat(),
                }
            )
        return Response({"results": results, "count": total})


class StudentCardStageUpdateView(APIView):
    permission_classes = [SchoolAdminOrExecutive]
    serializer_class = CardStageUpdateSerializer

    def patch(self, request, student_id):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        student = get_object_or_404(
            Student.objects.for_school(request.school.id).for_branch(getattr(branch, "id", None)),
            id=student_id,
        )
        serializer = CardStageUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        state, _ = StudentIdCardState.objects.update_or_create(
            student=student,
            defaults={
                "school": request.school,
                "branch": student.branch or branch,
                "stage": serializer.validated_data["stage"],
                "source": serializer.validated_data.get("source", StudentIdCardState.Source.INTERNAL),
                "updated_by_id": membership.user_id,
            },
        )
        return Response(
            {
                "success": True,
                "id": str(student.id),
                "stage": state.stage,
                "source": state.source,
                "updated_at": state.updated_at.isoformat(),
            },
            status=status.HTTP_200_OK,
        )
