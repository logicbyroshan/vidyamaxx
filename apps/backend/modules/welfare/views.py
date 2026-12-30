from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsInstitutionalStaffOrAdmin, request_has_role
from core.users.models import UserType
from . import selectors, services
from .serializers import Application, AssignClassCoverSerializer, Decision


class LeaveRequests(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = Application

    def get(self, request):
        if not request_has_role(
            request,
            UserType.TEACHER,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
        ):
            raise PermissionDenied()
        rows = list(selectors.visible_leave(request).select_related("employee__user"))
        affected_counts, covered_counts = services.build_leave_cover_counts(request.school, rows)
        return Response(
            {
                "results": Application(
                    rows,
                    many=True,
                    context={"affected_counts": affected_counts, "covered_counts": covered_counts},
                ).data
            }
        )

    def post(self, request):
        if request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL) and not request_has_role(
            request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE
        ):
            raise PermissionDenied()
        if not request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
            raise PermissionDenied()
        payload = Application(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services.apply(request, payload.validated_data)
        return Response(Application(row).data, status=201)


class PrincipalDecision(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = Decision

    def post(self, request, pk):
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
        ):
            raise PermissionDenied()
        payload = Decision(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services.decide(request, pk, payload.validated_data)
        return Response(Application(row).data)


class AffectedClassesView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request, pk):
        if not request_has_role(
            request,
            UserType.TEACHER,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
        ):
            raise PermissionDenied()
        return Response(services.get_affected_classes_payload(request, pk))


class AssignClassCoverView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = AssignClassCoverSerializer

    def post(self, request, pk):
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
        ):
            raise PermissionDenied()
        payload = AssignClassCoverSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        saved = services.assign_cover(request, pk, payload.validated_data["assignments"])
        return Response(
            {
                "success": True,
                "assigned_count": len(saved),
                "data": services.get_affected_classes_payload(request, pk),
            }
        )
