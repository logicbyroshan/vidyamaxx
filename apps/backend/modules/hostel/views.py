from django.db import IntegrityError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess
from core.permissions.models import WorkDivision
from . import selectors, services
from .serializers import Assignment, BedInput, BedOutput, Release


class HostelView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.HOSTEL


class Beds(HostelView):
    serializer_class = BedInput

    def get(self, request):
        return Response({"results": BedOutput(selectors.list_beds(request), many=True).data})

    def post(self, request):
        data = BedInput(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            bed = services.create_bed(request, data.validated_data)
        except IntegrityError:
            return Response({"detail": "Bed already exists."}, status=409)
        return Response({"id": bed.pk}, status=201)


class CheckIn(HostelView):
    serializer_class = Assignment

    def post(self, request, pk):
        data = Assignment(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            stay = services.check_in(request, pk, **data.validated_data)
        except IntegrityError:
            return Response({"detail": "Bed or student already assigned."}, status=409)
        return Response({"stay": stay.pk}, status=201)


class CheckOut(HostelView):
    serializer_class = Release
    required_action = "edit"

    def post(self, request, pk):
        data = Release(data=request.data)
        data.is_valid(raise_exception=True)
        services.check_out(request, pk, **data.validated_data)
        return Response(status=204)
