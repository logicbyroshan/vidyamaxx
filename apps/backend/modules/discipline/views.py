from django.db import transaction
from django.db.models import Avg, Exists, F, OuterRef, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied

from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.communication.models import CircularBroadcast
from modules.medical.models import InfirmaryVisitLog
from modules.welfare.models import CounsellingRecord
from platform_services.audit.services import record_audit_event
from platform_services.forms.models import SurveyCampaign, SurveyVote
from .models import GrievanceTicket


class InfirmaryVisitSerializer(serializers.ModelSerializer):
    class Meta:
        model = InfirmaryVisitLog
        fields = [
            "id",
            "admission_number",
            "student_name",
            "class_section_label",
            "visit_date",
            "symptoms",
            "treatment_given",
            "nurse_or_doctor_name",
            "parent_notified",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class CounsellingRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = CounsellingRecord
        fields = [
            "id",
            "admission_number",
            "student_name",
            "counsellor_name",
            "session_date",
            "category",
            "confidential_notes",
            "follow_up_date",
            "is_strictly_confidential",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class CircularBroadcastSerializer(serializers.ModelSerializer):
    class Meta:
        model = CircularBroadcast
        fields = ["id", "circular_number", "title", "audience", "channel", "message_body", "status", "created_at"]
        read_only_fields = ["id", "created_at"]


class SurveyCampaignSerializer(serializers.ModelSerializer):
    has_voted = serializers.SerializerMethodField()

    class Meta:
        model = SurveyCampaign
        fields = [
            "id",
            "survey_code",
            "title",
            "target_audience",
            "category",
            "responses_count",
            "total_target",
            "satisfaction_score",
            "status",
            "end_date_label",
            "key_finding",
            "has_voted",
            "created_at",
        ]
        read_only_fields = ["id", "has_voted", "created_at"]

    def get_has_voted(self, obj):
        if hasattr(obj, "has_voted"):
            return bool(obj.has_voted)
        membership = self.context.get("membership")
        if membership is None:
            return False
        return SurveyVote.objects.filter(survey=obj, voter=membership).exists()


class GrievanceTicketSerializer(serializers.ModelSerializer):
    class Meta:
        model = GrievanceTicket
        fields = [
            "id",
            "ticket_number",
            "complainant_type",
            "complainant_name",
            "category",
            "subject",
            "description",
            "priority",
            "assigned_officer",
            "status",
            "resolution_notes",
            "expected_sla",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class InfirmaryVisitListCreateView(APIView):
    work_division = WorkDivision.STUDENT_HEALTH
    serializer_class = InfirmaryVisitSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = InfirmaryVisitLog.objects.for_school(request.school.id)
        from common.pagination import paginate_api_queryset
        return paginate_api_queryset(
            request,
            qs,
            InfirmaryVisitSerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=200,
        )

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = InfirmaryVisitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        visit = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = InfirmaryVisitSerializer(visit).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class CounsellingRecordListCreateView(APIView):
    """
    Strictly enforces confidential RBAC on BOTH GET and POST:
    General STAFF without `counselling_support` responsibility cannot read confidential notes.
    """

    work_division = WorkDivision.COUNSELLING_SUPPORT
    serializer_class = CounsellingRecordSerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = CounsellingRecord.objects.for_school(request.school.id)
        from common.pagination import paginate_api_queryset
        return paginate_api_queryset(
            request,
            qs,
            CounsellingRecordSerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=200,
        )

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = CounsellingRecordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        rec = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Security",
            action="CONFIDENTIAL_COUNSELLING_RECORD_CREATED",
            target_type="CounsellingRecord",
            target_id=str(rec.id),
            metadata={"admission_number": rec.admission_number},
        )
        payload = CounsellingRecordSerializer(rec).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class CircularBroadcastListCreateView(APIView):
    work_division = WorkDivision.COMMUNICATION
    serializer_class = CircularBroadcastSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()]

    @staticmethod
    def _normalize_class_label(value: str) -> str:
        s = (value or "").strip()
        if s.lower().endswith(" students"):
            s = s[:-9].strip()
        if s.lower().startswith("class "):
            s = s[6:].strip()
        return s

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = CircularBroadcast.objects.for_school(request.school.id).for_branch(
            getattr(request.branch, "id", None)
        )
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            qs = qs.filter(
                Q(status__iexact="Published", audience__in=["All", "Teachers", "Staff", "Faculty"])
                | Q(created_by_id=membership.user_id)
            )
        payload = CircularBroadcastSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            from modules.timetable.models import TimetableEntry

            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            allowed_map = {}
            if teacher_name:
                for lbl in (
                    TimetableEntry.objects.for_school(request.school.id)
                    .filter(teacher_name__iexact=teacher_name)
                    .values_list("class_section_label", flat=True)
                ):
                    norm = self._normalize_class_label(lbl)
                    if norm:
                        allowed_map[norm.lower()] = norm
            req_norm = self._normalize_class_label(request.data.get("audience", ""))
            matched = allowed_map.get(req_norm.lower()) if req_norm else None
            if not matched:
                raise PermissionDenied(
                    "Teachers can only send announcements to students in their assigned classes."
                )
            data = request.data.copy()
            data["audience"] = f"Class {matched} Students"
            data["channel"] = "In-App"
            data["status"] = "Published"
            serializer = CircularBroadcastSerializer(data=data)
            serializer.is_valid(raise_exception=True)
            circ = serializer.save(
                school=request.school,
                branch=getattr(request, "branch", None),
                created_by_id=membership.user_id,
            )
            payload = CircularBroadcastSerializer(circ).data
            return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)

        if not HasWorkDivisionAccess().has_permission(request, self):
            raise PermissionDenied("You do not have permission to publish school-wide circulars.")

        serializer = CircularBroadcastSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        circ = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = CircularBroadcastSerializer(circ).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class CircularBroadcastDetailView(APIView):
    work_division = WorkDivision.COMMUNICATION
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = CircularBroadcastSerializer

    def _get_circular(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        qs = CircularBroadcast.objects.for_school(request.school.id).for_branch(
            getattr(request.branch, "id", None)
        )
        return get_object_or_404(qs, pk=pk)

    def get(self, request, pk):
        circ = self._get_circular(request, pk)
        return Response({"success": True, "data": CircularBroadcastSerializer(circ).data})

    def patch(self, request, pk):
        circ = self._get_circular(request, pk)
        serializer = CircularBroadcastSerializer(circ, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"success": True, "data": serializer.data})

    def delete(self, request, pk):
        circ = self._get_circular(request, pk)
        circ.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SurveyCampaignListCreateView(APIView):
    work_division = WorkDivision.SURVEYS_FORMS
    serializer_class = SurveyCampaignSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = SurveyCampaign.objects.for_school(request.school.id).annotate(
            has_voted=Exists(SurveyVote.objects.filter(survey_id=OuterRef("pk"), voter=membership))
        )
        payload = SurveyCampaignSerializer(qs, many=True, context={"membership": membership}).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = SurveyCampaignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        surv = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = SurveyCampaignSerializer(surv, context={"membership": membership}).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class SurveyCampaignDetailView(APIView):
    work_division = WorkDivision.SURVEYS_FORMS
    serializer_class = SurveyCampaignSerializer
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        surv = get_object_or_404(SurveyCampaign, id=pk, school=request.school)
        if "status" in request.data and request.data["status"] not in ("Active", "Completed"):
            return Response(
                {"success": False, "code": "INVALID_STATUS", "message": "Status must be Active or Completed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = SurveyCampaignSerializer(surv, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        surv = serializer.save(updated_by_id=membership.user_id)
        payload = SurveyCampaignSerializer(surv, context={"membership": membership}).data
        return Response({"success": True, "data": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        surv = get_object_or_404(SurveyCampaign, id=pk, school=request.school)
        surv.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SurveyCampaignVoteView(APIView):
    work_division = WorkDivision.SURVEYS_FORMS
    serializer_class = SurveyCampaignSerializer
    permission_classes = [IsAuthenticatedTenantMember]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        raw_rating = request.data.get("rating", 5)
        try:
            rating = int(raw_rating)
        except (TypeError, ValueError):
            return Response(
                {"success": False, "code": "INVALID_RATING", "message": "Rating must be an integer between 1 and 5."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not 1 <= rating <= 5:
            return Response(
                {"success": False, "code": "INVALID_RATING", "message": "Rating must be between 1 and 5."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        comment = str(request.data.get("comment") or "").strip()[:1000]

        with transaction.atomic():
            surv = get_object_or_404(SurveyCampaign.objects.select_for_update(), id=pk, school=request.school)
            if (surv.status or "").strip().lower() != "active":
                return Response(
                    {"success": False, "code": "SURVEY_CLOSED", "message": "This survey is no longer accepting responses."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            _, created = SurveyVote.objects.get_or_create(
                survey=surv,
                voter=membership,
                defaults={
                    "school": request.school,
                    "branch": getattr(request, "branch", None),
                    "created_by_id": membership.user_id,
                    "rating": rating,
                    "comment": comment,
                },
            )
            if not created:
                return Response(
                    {"success": False, "code": "ALREADY_VOTED", "message": "You have already submitted a response for this survey."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            avg_rating = SurveyVote.objects.filter(survey=surv).aggregate(avg=Avg("rating"))["avg"]
            update_fields = {"responses_count": F("responses_count") + 1}
            if avg_rating is not None:
                update_fields["satisfaction_score"] = f"{(avg_rating / 5.0) * 100:.1f}%"
            SurveyCampaign.objects.filter(id=surv.id).update(**update_fields)
            surv.refresh_from_db()

        payload = SurveyCampaignSerializer(surv, context={"membership": membership}).data
        payload["has_voted"] = True
        return Response({"success": True, "data": payload})


class GrievanceTicketListCreateView(APIView):
    work_division = WorkDivision.COMPLAINTS_GRIEVANCES
    serializer_class = GrievanceTicketSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()]

    def _is_self_scoped(self, request):
        if request_has_role(request, UserType.PARENT, UserType.STUDENT):
            return True
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            return True
        if not HasWorkDivisionAccess().has_permission(request, self):
            raise PermissionDenied()
        return False

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        self_scoped = self._is_self_scoped(request)
        qs = GrievanceTicket.objects.for_school(request.school.id).for_branch(request.branch.id if request.branch else None)
        if self_scoped:
            qs = qs.filter(created_by_id=request.user.id)
        status_param = request.query_params.get("status")
        if status_param:
            qs = qs.filter(status__iexact=status_param)
        payload = GrievanceTicketSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        data = request.data.copy()
        if self._is_self_scoped(request):
            complainant_type = (
                "Parent"
                if request_has_role(request, UserType.PARENT)
                else "Student"
                if request_has_role(request, UserType.STUDENT)
                else "Faculty"
            )
            data.update(
                complainant_name=request.user.full_name,
                complainant_type=complainant_type,
                status="Open",
                assigned_officer="Administrative Desk",
                resolution_notes="",
            )
        serializer = GrievanceTicketSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        tkt = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = GrievanceTicketSerializer(tkt).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class GrievanceTicketDetailView(APIView):
    work_division = WorkDivision.COMPLAINTS_GRIEVANCES
    serializer_class = GrievanceTicketSerializer
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        tickets = GrievanceTicket.objects.for_school(request.school.id).for_branch(
            request.branch.id if request.branch else None
        )
        tkt = get_object_or_404(tickets, id=pk)
        serializer = GrievanceTicketSerializer(tkt, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        tkt = serializer.save(updated_by_id=membership.user_id)
        payload = GrievanceTicketSerializer(tkt).data
        return Response({"success": True, "data": payload})
