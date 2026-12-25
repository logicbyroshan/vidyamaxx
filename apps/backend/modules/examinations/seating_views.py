from django.db.models import Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess, IsAuthenticatedTenantMember
from core.permissions.models import WorkDivision

from .models import ExamSeat, ExamSeatingPlan
from .seating_selectors import (
    family_exam_seats,
    seating_cycles,
    seating_plans,
    seating_scope,
    seating_students,
)
from .seating_serializers import (
    FamilyExamSeatSerializer,
    SeatingPlanDetailSerializer,
    SeatingPlanInput,
    SeatingPlanSerializer,
    SeatingStudentSerializer,
)
from .seating_services import (
    delete_seating_plan,
    publish_seating_plan,
    save_seating_plan,
    unpublish_seating_plan,
)


class SeatingPage(LimitOffsetPagination):
    default_limit = 25
    max_limit = 100


class SeatingRegister(APIView):
    work_division = WorkDivision.EXAMINATIONS
    work_submodule = "seating"
    permission_classes = [HasWorkDivisionAccess]


class SeatingPlanListView(SeatingRegister):
    serializer_class = SeatingPlanSerializer

    def get(self, request):
        scope = seating_scope(request)
        search = request.query_params.get("q", "").strip()[:100]
        paginator = SeatingPage()
        page = paginator.paginate_queryset(seating_plans(scope, search), request)
        return paginator.get_paginated_response(SeatingPlanSerializer(page, many=True).data)

    def post(self, request):
        scope = seating_scope(request)
        serializer = SeatingPlanInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        plan = save_seating_plan(scope, request.user, serializer.validated_data)
        return Response(SeatingPlanDetailSerializer(plan).data, status=status.HTTP_201_CREATED)


class SeatingPlanDetailView(SeatingRegister):
    serializer_class = SeatingPlanDetailSerializer

    def get(self, request, pk):
        scope = seating_scope(request)
        plan = get_object_or_404(
            ExamSeatingPlan.objects.filter(**scope).select_related("examination").prefetch_related(
                Prefetch("seats", queryset=ExamSeat.objects.filter(**scope).select_related("student"))
            ),
            pk=pk,
        )
        return Response(SeatingPlanDetailSerializer(plan).data)

    def put(self, request, pk):
        scope = seating_scope(request)
        serializer = SeatingPlanInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        plan = save_seating_plan(scope, request.user, serializer.validated_data, pk=pk)
        return Response(SeatingPlanDetailSerializer(plan).data)

    def delete(self, request, pk):
        scope = seating_scope(request)
        delete_seating_plan(scope, request.user, pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


class SeatingCycleOptionsView(SeatingRegister):
    def get(self, request):
        scope = seating_scope(request)
        search = request.query_params.get("q", "").strip()[:100]
        cycles = seating_cycles(scope).filter(Q(name__icontains=search) | Q(code__icontains=search))
        paginator = SeatingPage()
        page = paginator.paginate_queryset(
            cycles.values("id", "name", "code", "start_date", "end_date"), request,
        )
        return paginator.get_paginated_response(page)


class SeatingRosterQuery(serializers.Serializer):
    examination = serializers.UUIDField()
    q = serializers.CharField(required=False, allow_blank=True, max_length=100)


class SeatingRosterView(SeatingRegister):
    serializer_class = SeatingStudentSerializer

    def get(self, request):
        scope = seating_scope(request)
        params = SeatingRosterQuery(data=request.query_params)
        params.is_valid(raise_exception=True)
        cycle = get_object_or_404(seating_cycles(scope), pk=params.validated_data["examination"])
        search = params.validated_data.get("q", "")
        students = seating_students(scope, cycle).filter(
            Q(full_name__icontains=search)
            | Q(admission_number__icontains=search)
            | Q(class_section_label__icontains=search)
        )
        paginator = SeatingPage()
        page = paginator.paginate_queryset(students, request)
        return paginator.get_paginated_response(SeatingStudentSerializer(page, many=True).data)


class SeatingPlanPublishView(SeatingRegister):
    required_action = "edit"
    serializer_class = SeatingPlanDetailSerializer

    def post(self, request, pk):
        scope = seating_scope(request)
        plan = publish_seating_plan(scope, request.user, pk)
        return Response(SeatingPlanDetailSerializer(plan).data)


class SeatingPlanUnpublishView(SeatingRegister):
    required_action = "edit"
    serializer_class = SeatingPlanDetailSerializer

    def post(self, request, pk):
        scope = seating_scope(request)
        plan = unpublish_seating_plan(scope, request.user, pk)
        return Response(SeatingPlanDetailSerializer(plan).data)


class MyExamSeatsView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = FamilyExamSeatSerializer

    def get(self, request):
        seats = family_exam_seats(request)
        return Response({"results": FamilyExamSeatSerializer(seats, many=True).data})
