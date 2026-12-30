"""Thin DRF API views for Campus Life modules."""

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.pagination import paginate_api_queryset
from common.permissions import IsInstitutionalStaffOrAdmin, request_has_role, resolve_user_tenant_context
from core.users.models import UserType
from .models import (
    CanteenMenuItem,
    CelebrationWishLog,
    CelebrationWishTemplate,
    LostFoundItem,
    PTMAppointment,
    PTMSession,
    SchoolAchievement,
    generate_google_meet_link,
)
from .serializers import (
    CanteenMenuItemSerializer,
    CelebrationWishLogSerializer,
    CelebrationWishTemplateSerializer,
    LostFoundItemSerializer,
    PTMAppointmentSerializer,
    PTMSessionSerializer,
    SchoolAchievementSerializer,
    SendWishesRequestSerializer,
)
from .services import compute_upcoming_celebrations


def _require_school(request):
    ctx = resolve_user_tenant_context(request)
    if not ctx or not ctx.school:
        raise PermissionDenied("Active school context is required.")
    return ctx.school


def _can_manage(request):
    return request_has_role(
        request,
        UserType.PLATFORM_ADMIN,
        UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
        UserType.SCHOOL_EXECUTIVE,
        UserType.TEACHER,
        UserType.DEMO,
    )


def _require_manager(request):
    if not _can_manage(request):
        raise PermissionDenied("You do not have permission to modify this record.")


# ─── 1. Celebrations & Birthday Wishes ───────────────────────────────────────

class UpcomingCelebrationsView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        try:
            days = int(request.query_params.get("days", 30))
        except (TypeError, ValueError):
            days = 30
        occasion = request.query_params.get("occasion") or None
        data = compute_upcoming_celebrations(school, days=days, occasion_filter=occasion)
        return Response({"success": True, **data})


class SendCelebrationWishView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def post(self, request):
        _require_manager(request)
        school = _require_school(request)
        ser = SendWishesRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        sender_name = getattr(request.user, "full_name", "") or getattr(request.user, "email", "") or "Admin"
        today = timezone.localdate()

        created = []
        for item in ser.validated_data["wishes"]:
            log = CelebrationWishLog.objects.create(
                school=school,
                occasion=item["occasion"],
                recipient_type=item["recipient_type"],
                recipient_id=item["recipient_id"],
                recipient_name=item["recipient_name"],
                recipient_code=item.get("recipient_code", ""),
                class_or_dept=item.get("class_or_dept", ""),
                event_date=item.get("event_date") or today,
                channel=item.get("channel", "in_app"),
                message_text=item["message_text"],
                status=CelebrationWishLog.DeliveryStatus.SENT,
                sent_by_name=sender_name,
            )
            created.append(log)

        return Response(
            {
                "success": True,
                "sent_count": len(created),
                "results": CelebrationWishLogSerializer(created, many=True).data,
            },
            status=status.HTTP_201_CREATED,
        )


class CelebrationWishHistoryView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        qs = CelebrationWishLog.objects.filter(school=school)
        occasion = request.query_params.get("occasion")
        channel = request.query_params.get("channel")
        q = (request.query_params.get("q") or "").strip()
        if occasion:
            qs = qs.filter(occasion=occasion)
        if channel:
            qs = qs.filter(channel=channel)
        if q:
            qs = qs.filter(
                Q(recipient_name__icontains=q)
                | Q(recipient_code__icontains=q)
                | Q(class_or_dept__icontains=q)
            )
        return paginate_api_queryset(request, qs, CelebrationWishLogSerializer, default_page_size=20)


class CelebrationTemplateListCreateView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        qs = CelebrationWishTemplate.objects.filter(school=school)
        return Response({"success": True, "results": CelebrationWishTemplateSerializer(qs, many=True).data})

    def post(self, request):
        _require_manager(request)
        school = _require_school(request)
        ser = CelebrationWishTemplateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=school)
        return Response(CelebrationWishTemplateSerializer(obj).data, status=status.HTTP_201_CREATED)


class CelebrationTemplateDetailView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def patch(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(CelebrationWishTemplate, pk=pk, school=school)
        ser = CelebrationWishTemplateSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(CelebrationWishTemplate, pk=pk, school=school)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ─── 2. PTM Scheduler ────────────────────────────────────────────────────────

class PTMSessionListCreateView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        qs = PTMSession.objects.filter(school=school)
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        return paginate_api_queryset(request, qs, PTMSessionSerializer, default_page_size=20)

    def post(self, request):
        _require_manager(request)
        school = _require_school(request)
        ser = PTMSessionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=school)
        return Response(PTMSessionSerializer(obj).data, status=status.HTTP_201_CREATED)


class PTMSessionDetailView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def patch(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(PTMSession, pk=pk, school=school)
        ser = PTMSessionSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(PTMSession, pk=pk, school=school)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PTMAppointmentListCreateView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        qs = PTMAppointment.objects.select_related("session").filter(school=school)
        session_id = request.query_params.get("session_id")
        status_filter = request.query_params.get("status")
        q = (request.query_params.get("q") or "").strip()
        if session_id:
            qs = qs.filter(session_id=session_id)
        if status_filter:
            qs = qs.filter(status=status_filter)
        if q:
            qs = qs.filter(
                Q(student_name__icontains=q)
                | Q(parent_name__icontains=q)
                | Q(teacher_name__icontains=q)
                | Q(admission_number__icontains=q)
            )
        return paginate_api_queryset(request, qs, PTMAppointmentSerializer, default_page_size=20)

    def post(self, request):
        _require_manager(request)
        school = _require_school(request)
        session_id = request.data.get("session")
        get_object_or_404(PTMSession, pk=session_id, school=school)
        ser = PTMAppointmentSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=school)
        return Response(PTMAppointmentSerializer(obj).data, status=status.HTTP_201_CREATED)


class PTMAppointmentDetailView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def patch(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(PTMAppointment, pk=pk, school=school)
        ser = PTMAppointmentSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(PTMAppointment, pk=pk, school=school)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PTMSessionLiveView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def post(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(PTMSession, pk=pk, school=school)
        action = (request.data.get("action") or "start").strip().lower()
        if action not in ("start", "end"):
            return Response(
                {"success": False, "detail": "Invalid action. Expected 'start' or 'end'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if action == "start":
            obj.live_status = PTMSession.LiveStatus.LIVE
            if obj.status == PTMSession.Status.UPCOMING:
                obj.status = PTMSession.Status.ACTIVE
            if not obj.meeting_link.strip():
                obj.meeting_link = generate_google_meet_link()
        else:
            obj.live_status = PTMSession.LiveStatus.ENDED
        obj.save()
        return Response({"success": True, **PTMSessionSerializer(obj).data})


class PTMAppointmentLiveView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def post(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(PTMAppointment.objects.select_related("session"), pk=pk, school=school)
        action = (request.data.get("action") or "start").strip().lower()
        if action not in ("start", "end"):
            return Response(
                {"success": False, "detail": "Invalid action. Expected 'start' or 'end'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if action == "start":
            obj.live_status = PTMSession.LiveStatus.LIVE
            if not obj.meeting_link.strip():
                session_link = obj.session.meeting_link.strip() if obj.session_id and obj.session.meeting_link else ""
                obj.meeting_link = session_link or generate_google_meet_link()
        else:
            obj.live_status = PTMSession.LiveStatus.ENDED
        obj.save()
        return Response({"success": True, **PTMAppointmentSerializer(obj).data})


# ─── 3. Lost & Found Desk ────────────────────────────────────────────────────

class LostFoundListCreateView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        qs = LostFoundItem.objects.filter(school=school)
        report_type = request.query_params.get("report_type")
        status_filter = request.query_params.get("status")
        q = (request.query_params.get("q") or "").strip()
        if report_type:
            qs = qs.filter(report_type=report_type)
        if status_filter:
            qs = qs.filter(status=status_filter)
        if q:
            qs = qs.filter(
                Q(item_code__icontains=q)
                | Q(item_name__icontains=q)
                | Q(location__icontains=q)
                | Q(reported_by__icontains=q)
            )
        return paginate_api_queryset(request, qs, LostFoundItemSerializer, default_page_size=20)

    def post(self, request):
        _require_manager(request)
        school = _require_school(request)
        data = request.data.copy()
        if not (data.get("item_code") or "").strip():
            count = LostFoundItem.objects.filter(school=school).count() + 1
            data["item_code"] = f"LF-{timezone.localdate().year}-{count:03d}"
        ser = LostFoundItemSerializer(data=data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=school)
        return Response(LostFoundItemSerializer(obj).data, status=status.HTTP_201_CREATED)


class LostFoundDetailView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def patch(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(LostFoundItem, pk=pk, school=school)
        ser = LostFoundItemSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(LostFoundItem, pk=pk, school=school)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ─── 4. Achievements & Awards ────────────────────────────────────────────────

class AchievementListCreateView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        qs = SchoolAchievement.objects.filter(school=school)
        category = request.query_params.get("category")
        level = request.query_params.get("level")
        recipient_type = request.query_params.get("recipient_type")
        q = (request.query_params.get("q") or "").strip()
        if category:
            qs = qs.filter(category=category)
        if level:
            qs = qs.filter(level=level)
        if recipient_type:
            qs = qs.filter(recipient_type=recipient_type)
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(recipient_name__icontains=q)
                | Q(event_name__icontains=q)
                | Q(class_or_dept__icontains=q)
            )
        return paginate_api_queryset(request, qs, SchoolAchievementSerializer, default_page_size=20)

    def post(self, request):
        _require_manager(request)
        school = _require_school(request)
        ser = SchoolAchievementSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=school)
        return Response(SchoolAchievementSerializer(obj).data, status=status.HTTP_201_CREATED)


class AchievementDetailView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def patch(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(SchoolAchievement, pk=pk, school=school)
        ser = SchoolAchievementSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(SchoolAchievement, pk=pk, school=school)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ─── 5. Canteen & Meal Menu ──────────────────────────────────────────────────

class CanteenMenuListCreateView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        school = _require_school(request)
        qs = CanteenMenuItem.objects.filter(school=school)
        day = request.query_params.get("day_of_week")
        meal_type = request.query_params.get("meal_type")
        q = (request.query_params.get("q") or "").strip()
        if day:
            qs = qs.filter(day_of_week__iexact=day)
        if meal_type:
            qs = qs.filter(meal_type=meal_type)
        if q:
            qs = qs.filter(Q(item_name__icontains=q) | Q(description__icontains=q))
        return paginate_api_queryset(request, qs, CanteenMenuItemSerializer, default_page_size=20)

    def post(self, request):
        _require_manager(request)
        school = _require_school(request)
        ser = CanteenMenuItemSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=school)
        return Response(CanteenMenuItemSerializer(obj).data, status=status.HTTP_201_CREATED)


class CanteenMenuDetailView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def patch(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(CanteenMenuItem, pk=pk, school=school)
        ser = CanteenMenuItemSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        _require_manager(request)
        school = _require_school(request)
        obj = get_object_or_404(CanteenMenuItem, pk=pk, school=school)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
