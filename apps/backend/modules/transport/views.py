import uuid

from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from rest_framework.views import APIView
from common.permissions import HasWorkDivisionAccess, IsAuthenticatedTenantMember, request_has_role
from core.permissions.models import WorkDivision
from core.users.models import UserType
from . import selectors, services
from .serializers import (
    Assignment,
    LocationInput,
    LocationRecord,
    PassRecord,
    PickupEventInput,
    PickupEventRecord,
    TripRecord,
    TripStart,
    TripTrackingInput,
)


class TransportAccess(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.TRANSPORT


class PassList(TransportAccess):
    serializer_class = Assignment

    def get(self, request):
        records = (
            selectors.passes(request)
            .select_related("student")
            .order_by("route__route_code", "stop", "student__admission_number")[:500]
        )
        return Response({"results": PassRecord(records, many=True).data, "routes": selectors.availability(request)})

    def post(self, request):
        payload = Assignment(data=request.data)
        payload.is_valid(raise_exception=True)
        record = services.assign(request, **payload.validated_data)
        return Response({"data": PassRecord(record).data}, status=201)


class PassDetail(TransportAccess):
    def delete(self, request, pk):
        services.release(request, pk)
        return Response(status=204)


class TransportPagination(LimitOffsetPagination):
    default_limit = 50
    max_limit = 100


class TripList(TransportAccess):
    serializer_class = TripRecord

    def get(self, request):
        records = selectors.trips(request).select_related("route")
        paginator = TransportPagination()
        page = paginator.paginate_queryset(records, request, view=self)
        return paginator.get_paginated_response(TripRecord(page, many=True).data)

    def post(self, request):
        payload = TripStart(data=request.data)
        payload.is_valid(raise_exception=True)
        trip = services.start_trip(request, **payload.validated_data)
        return Response(TripRecord(trip).data, status=201)


class TripDetail(TransportAccess):
    serializer_class = TripRecord

    def patch(self, request, pk):
        return Response(TripRecord(services.finish_trip(request, pk)).data)


class TripTracking(TransportAccess):
    serializer_class = TripRecord
    required_action = "edit"

    def post(self, request, pk):
        return self._update(request, pk)

    def patch(self, request, pk):
        return self._update(request, pk)

    def _update(self, request, pk):
        payload = TripTrackingInput(data=request.data)
        payload.is_valid(raise_exception=True)
        trip = services.set_trip_live_tracking(request, pk, **payload.validated_data)
        return Response(TripRecord(trip).data)


class TripLocations(TransportAccess):
    serializer_class = LocationRecord

    def get(self, request, pk):
        trip = get_object_or_404(selectors.trips(request), pk=pk)
        records = trip.locations.filter(school_id=trip.school_id, branch_id=trip.branch_id)
        paginator = TransportPagination()
        page = paginator.paginate_queryset(records, request, view=self)
        return paginator.get_paginated_response(LocationRecord(page, many=True).data)

    def post(self, request, pk):
        payload = LocationInput(data=request.data)
        payload.is_valid(raise_exception=True)
        point = services.record_location(request, pk, **payload.validated_data)
        return Response(LocationRecord(point).data, status=201)


class TripRiders(TransportAccess):
    def get(self, request, pk):
        trip = get_object_or_404(selectors.trips(request), pk=pk)
        riders = selectors.trip_riders(request, trip)[:300]
        return Response({"results": PassRecord(riders, many=True).data})


class TripPickupEvents(TransportAccess):
    serializer_class = PickupEventRecord

    def get(self, request, pk):
        trip = get_object_or_404(selectors.trips(request), pk=pk)
        records = trip.pickup_events.filter(
            school_id=trip.school_id, branch_id=trip.branch_id
        ).select_related("student")
        paginator = TransportPagination()
        page = paginator.paginate_queryset(records, request, view=self)
        return paginator.get_paginated_response(PickupEventRecord(page, many=True).data)

    def post(self, request, pk):
        payload = PickupEventInput(data=request.data)
        payload.is_valid(raise_exception=True)
        event, delivery = services.record_pickup_event(request, pk, **payload.validated_data)
        data = PickupEventRecord(event).data
        data["delivery"] = delivery
        return Response(data, status=201)


class FamilyLiveTracking(APIView):
    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        membership = getattr(request, "membership", None)
        if membership is None or not request_has_role(request, UserType.STUDENT, UserType.PARENT):
            raise PermissionDenied("Only linked student and parent accounts can access family live tracking.")
        student_id_param = (request.query_params.get("student_id") or "").strip()
        target_student_id = None
        if student_id_param:
            try:
                target_student_id = uuid.UUID(student_id_param)
            except ValueError as exc:
                raise ValidationError({"student_id": "Invalid student_id format."}) from exc
            if not selectors.family_students(request).filter(id=target_student_id).exists():
                raise PermissionDenied("You do not have access to this student's transport tracking.")
        results = selectors.family_live_tracking_payload(request, student_id=target_student_id)
        return Response({"results": results, "is_simulated_alerts": True})
