from django.db.models import Q
from rest_framework import serializers
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import request_has_role, resolve_user_tenant_context
from core.users.models import UserType
from .models import Student
from .views import _scope_students_for_membership


class SchoolAdminOrExecutive(BasePermission):
    message = "Only School Administrators or Executives can access student ID cards."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return bool(
            membership
            and request_has_role(request, UserType.SCHOOL_ADMIN, UserType.SCHOOL_EXECUTIVE)
        )


class CardFilters(serializers.Serializer):
    search = serializers.CharField(required=False, allow_blank=True, max_length=150)
    page = serializers.IntegerField(min_value=1, max_value=100000, default=1)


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
                Q(full_name__icontains=query) | Q(admission_number__icontains=query)
                | Q(class_section_label__iexact=query)
            )
        cards = students.order_by("class_section_label", "admission_number").values(
            "id", "full_name", "admission_number", "current_roll_number", "class_section_label", "avatar_url"
        )
        return Response({"results": list(cards[start:start + 100]), "count": students.count()})
