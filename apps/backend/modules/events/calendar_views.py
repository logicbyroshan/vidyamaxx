import re
from datetime import date, timedelta

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    scope_operational_branch,
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    effective_roles,
    evaluate_staff_responsibility,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.academics.models import AcademicSession
from modules.attendance.models import LeaveApplication
from modules.examinations.models import ExaminationCycle
from modules.students.models import Student
from modules.welfare.models import StaffLeave
from platform_services.audit.services import record_audit_event

from .models import SchoolCalendarEvent
from .views import SchoolCalendarEventSerializer

HOLIDAY_CATEGORIES = {"holiday", "vacation", "break"}


def _branch_filter(request):
    branch = getattr(request, "branch", None)
    if branch is None:
        return Q(branch__isnull=True)
    return Q(branch=branch) | Q(branch__isnull=True)


def _resolve_current_session(school):
    """Resolve the school's active academic session (read-only current session window)."""
    sess = (
        AcademicSession.objects.filter(school=school, is_current=True)
        .order_by("-start_date")
        .first()
    )
    if sess:
        return sess.code, sess.name, sess.start_date, sess.end_date

    label = (getattr(school, "active_academic_session_label", "") or "").strip()
    match = re.match(r"^(\d{4})\s*[-/]\s*(\d{4})$", label)
    if match:
        y1, y2 = int(match.group(1)), int(match.group(2))
        if y2 >= y1:
            return f"{y1}-{y2}", f"Academic Session {y1}-{y2}", date(y1, 4, 1), date(y2, 3, 31)

    today = timezone.localdate()
    start_year = today.year if today.month >= 4 else today.year - 1
    code = f"{start_year}-{start_year + 1}"
    return code, f"Academic Session {code}", date(start_year, 4, 1), date(start_year + 1, 3, 31)


def _can_manage_calendar(request, membership, branch_id):
    if request_has_role(
        request,
        UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
        UserType.SCHOOL_EXECUTIVE,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    ):
        return True
    if UserType.TEACHER in effective_roles(request):
        return evaluate_staff_responsibility(
            membership,
            work_division=WorkDivision.EVENTS_CALENDAR,
            action="create",
            branch_id=branch_id,
            effective_user_types=effective_roles(request),
        )
    return False


def _audit_event(action, record, membership):
    record_audit_event(
        school_id=record.school_id,
        tenant_id=membership.tenant_id,
        actor_user_id=membership.user_id,
        actor_name=membership.user.full_name,
        actor_role_label=membership.user_type,
        category="Operations",
        action=action,
        target_type="SchoolCalendarEvent",
        target_id=str(record.id),
        metadata={"title": record.title, "category": record.category, "is_holiday": record.is_holiday},
    )


class YearlyCalendarView(APIView):
    """Returns full-year institutional calendar: holidays, events, exam cycles, and role-scoped leaves."""

    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        session_code, session_name, session_start, session_end = _resolve_current_session(request.school)
        raw_year = request.query_params.get("year")
        if raw_year:
            try:
                year = int(raw_year)
            except (TypeError, ValueError):
                raise ValidationError({"year": "Enter a valid calendar year."})
            if not 2000 <= year <= 2100:
                raise ValidationError({"year": "Year must be between 2000 and 2100."})
            window_start = date(year, 1, 1)
            window_end = date(year, 12, 31)
        else:
            year = session_start.year
            window_start = session_start
            window_end = session_end

        branch = getattr(request, "branch", None)
        branch_id = str(branch.id) if branch else None
        branch_q = _branch_filter(request)

        # 1. School calendar events & holidays
        events_qs = (
            SchoolCalendarEvent.objects.filter(
                Q(school=request.school) & branch_q & Q(start_date__lte=window_end) & Q(end_date__gte=window_start)
            )
            .order_by("start_date", "title")
        )
        events_data = SchoolCalendarEventSerializer(events_qs, many=True).data

        # Count unique holiday days inside this calendar window
        holiday_dates = set()
        for ev in events_qs:
            if ev.is_holiday or (ev.category or "").strip().lower() in HOLIDAY_CATEGORIES:
                cur = max(ev.start_date, window_start)
                stop = min(ev.end_date, window_end)
                while cur <= stop:
                    holiday_dates.add(cur)
                    cur += timedelta(days=1)

        # 2. Examination cycles overlapping the window
        exam_qs = ExaminationCycle.objects.filter(
            Q(school=request.school) & branch_q & Q(start_date__lte=window_end) & Q(end_date__gte=window_start)
        ).order_by("start_date", "name")
        if request_has_role(request, UserType.STUDENT, UserType.PARENT):
            exam_qs = exam_qs.filter(Q(is_published=True) | Q(status=ExaminationCycle.Status.PUBLISHED))
        exam_cycles = [
            {
                "id": str(c.id),
                "name": c.name,
                "code": c.code,
                "term_label": c.term_label,
                "start_date": c.start_date.isoformat(),
                "end_date": c.end_date.isoformat(),
                "status": c.status,
            }
            for c in exam_qs
        ]

        # 3. Role-scoped leaves overlapping the window (strict privacy)
        leaves = []
        if request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            staff_leaves = (
                StaffLeave.objects.filter(
                    Q(school=request.school)
                    & branch_q
                    & Q(status=StaffLeave.Status.APPROVED)
                    & Q(start__lte=window_end)
                    & Q(end__gte=window_start)
                )
                .select_related("employee__user")
                .order_by("start")
            )
            for sl in staff_leaves:
                leaves.append(
                    {
                        "id": f"staff-{sl.id}",
                        "kind": "staff_leave",
                        "person_name": sl.employee.user.full_name,
                        "role_label": "Staff",
                        "leave_type": "Staff Leave",
                        "status": sl.status,
                        "start_date": sl.start.isoformat(),
                        "end_date": sl.end.isoformat(),
                    }
                )
            student_leaves = LeaveApplication.objects.filter(
                Q(school=request.school)
                & branch_q
                & Q(status=LeaveApplication.Status.APPROVED)
                & Q(from_date__lte=window_end)
                & Q(to_date__gte=window_start)
            ).order_by("from_date")
            for al in student_leaves:
                leaves.append(
                    {
                        "id": f"app-{al.id}",
                        "kind": "student_leave" if al.applicant_type == LeaveApplication.ApplicantType.STUDENT else "staff_leave",
                        "person_name": al.applicant_name,
                        "role_label": al.class_or_dept or al.applicant_type,
                        "leave_type": al.leave_type,
                        "status": al.status,
                        "start_date": al.from_date.isoformat(),
                        "end_date": al.to_date.isoformat(),
                    }
                )
        elif UserType.TEACHER in effective_roles(request) and not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            own_leaves = (
                StaffLeave.objects.filter(
                    Q(school=request.school)
                    & Q(employee=membership)
                    & Q(start__lte=window_end)
                    & Q(end__gte=window_start)
                )
                .select_related("employee__user")
                .order_by("start")
            )
            for sl in own_leaves:
                leaves.append(
                    {
                        "id": f"staff-{sl.id}",
                        "kind": "staff_leave",
                        "person_name": sl.employee.user.full_name,
                        "role_label": "My Leave",
                        "leave_type": "Staff Leave",
                        "status": sl.status,
                        "start_date": sl.start.isoformat(),
                        "end_date": sl.end.isoformat(),
                    }
                )
        elif request_has_role(request, UserType.STUDENT, UserType.PARENT):
            students_qs = Student.objects.for_school(request.school.id).for_branch(branch.id if branch else None)
            if request_has_role(request, UserType.STUDENT):
                students_qs = students_qs.filter(user=request.user)
            else:
                students_qs = students_qs.filter(guardian_links__guardian__user=request.user).distinct()
            adm_numbers = list(students_qs.values_list("admission_number", flat=True))
            if adm_numbers:
                scoped_leaves = LeaveApplication.objects.filter(
                    Q(school=request.school)
                    & branch_q
                    & Q(applicant_type=LeaveApplication.ApplicantType.STUDENT)
                    & Q(applicant_code__in=adm_numbers)
                    & Q(from_date__lte=window_end)
                    & Q(to_date__gte=window_start)
                ).order_by("from_date")
                for al in scoped_leaves:
                    leaves.append(
                        {
                            "id": f"app-{al.id}",
                            "kind": "student_leave",
                            "person_name": al.applicant_name,
                            "role_label": al.class_or_dept or "Student",
                            "leave_type": al.leave_type,
                            "status": al.status,
                            "start_date": al.from_date.isoformat(),
                            "end_date": al.to_date.isoformat(),
                        }
                    )

        return Response(
            {
                "year": year,
                "session": {
                    "code": session_code,
                    "name": session_name,
                    "start_date": session_start.isoformat(),
                    "end_date": session_end.isoformat(),
                },
                "can_manage": _can_manage_calendar(request, membership, branch_id),
                "summary": {
                    "total_events": len(events_data),
                    "holiday_days": len(holiday_dates),
                    "approved_leaves": len(leaves),
                    "exam_windows": len(exam_cycles),
                },
                "events": events_data,
                "exam_cycles": exam_cycles,
                "leaves": leaves,
            }
        )


class CalendarEventCreateView(APIView):
    work_division = WorkDivision.EVENTS_CALENDAR
    work_submodule = "academics.calendar"
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = SchoolCalendarEventSerializer

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = SchoolCalendarEventSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        _audit_event("CALENDAR_EVENT_CREATED", event, membership)
        return Response({"data": SchoolCalendarEventSerializer(event).data}, status=status.HTTP_201_CREATED)


class CalendarEventDetailView(APIView):
    work_division = WorkDivision.EVENTS_CALENDAR
    work_submodule = "academics.calendar"
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = SchoolCalendarEventSerializer

    def _get_event(self, request, pk):
        return get_object_or_404(
            scope_operational_branch(
                SchoolCalendarEvent.objects.for_school(request.school.id), request
            ),
            pk=pk,
        )

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        event = self._get_event(request, pk)
        serializer = SchoolCalendarEventSerializer(event, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=membership.user_id)
        _audit_event("CALENDAR_EVENT_UPDATED", updated, membership)
        return Response({"data": SchoolCalendarEventSerializer(updated).data})

    @transaction.atomic
    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        event = self._get_event(request, pk)
        _audit_event("CALENDAR_EVENT_DELETED", event, membership)
        event.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
