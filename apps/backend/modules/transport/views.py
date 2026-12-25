from django.shortcuts import get_object_or_404
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from rest_framework.views import APIView
from common.permissions import HasWorkDivisionAccess
from core.permissions.models import WorkDivision
from . import selectors, services
from .serializers import Assignment, LocationInput, LocationRecord, PassRecord, TripRecord, TripStart


class TransportAccess(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.TRANSPORT


class PassList(TransportAccess):
    serializer_class = Assignment

    def get(self, request):
        records = selectors.passes(request).select_related("student")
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
