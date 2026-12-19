from rest_framework.response import Response
from rest_framework.views import APIView
from common.permissions import HasWorkDivisionAccess
from core.permissions.models import WorkDivision
from . import selectors, services
from .serializers import Assignment, PassRecord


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
