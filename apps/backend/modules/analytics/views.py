import uuid
from datetime import date
from decimal import Decimal
from django.db.models import Avg, Count, DecimalField, ExpressionWrapper, F, Prefetch, Q, Sum, Value
from django.db.models.functions import TruncMonth
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    request_has_role,
    resolve_user_tenant_context,
)
from core.organizations.entitlements import enabled_school_modules, require_school_module
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.analytics.models import SubsystemIntegrationStatus
from modules.admissions.models import AdmissionApplication
from modules.accounting.models import ChartOfAccount, JournalEntry, JournalLine
from modules.attendance.models import LeaveApplication, StudentAttendanceRecord
from modules.communication.models import CircularBroadcast
from modules.discipline.models import GrievanceTicket
from modules.events.models import SchoolCalendarEvent
from modules.examinations.models import ExaminationCycle, StudentExamMark
from modules.finance.models import FeeReceipt, StudentFeeInvoice
from modules.homework.models import HomeworkAssignment
from modules.hr.models import StaffAttendanceRegister, StaffProfile
from modules.lms.models import LessonPlan
from modules.students.models import Student
from modules.timetable.models import TimetableEntry
from platform_services.reports.models import GeneratedReportRecord, StatutoryComplianceFiling


REPORT_DOMAINS = {
    "students": "students",
    "staff": "teachers",
    "faculty": "teachers",
    "attendance": "attendance",
    "finance": "finance",
    "fees": "finance",
    "academics": "academics",
    "examinations": "examinations",
}


def licensed_metrics(payload, school, module_fields):
    enabled = enabled_school_modules(school)
    return {
        key: value for key, value in payload.items()
        if all(module in enabled for module in module_fields.get(key, ()))
    }


DECOUPLED_SUBSYSTEMS_REGISTRY = [
    {"key": "design_lab", "name": "Design Lab & ID Studio", "port": 8010, "contract": "REST + JWT SSO"},
    {"key": "hostel", "name": "Hostel & Boarding Management", "port": 8011, "contract": "REST + JWT SSO"},
    {"key": "transport", "name": "Transport Fleet & GPS", "port": 8012, "contract": "REST + JWT SSO"},
    {"key": "hrm", "name": "HRM & Biometric Payroll", "port": 8013, "contract": "REST + JWT SSO"},
    {"key": "elibrary", "name": "E-Library & Digital Repository", "port": 8014, "contract": "REST + JWT SSO"},
    {"key": "eclass", "name": "E-Class Virtual Classroom", "port": 8016, "contract": "REST + JWT SSO"},
    {"key": "portal", "name": "Parent & Student Portal", "port": 8017, "contract": "REST + JWT SSO"},
    {"key": "admissions", "name": "Admissions Public Portal", "port": 8018, "contract": "REST + Public Intake API"},
    {"key": "lms", "name": "LMS / Learning Cloud", "port": 8019, "contract": "REST + JWT SSO"},
    {"key": "payments", "name": "Payments & Fee Engine", "port": 8020, "contract": "REST + Webhook Idempotency"},
    {"key": "examinations", "name": "Examination & CBT Engine", "port": 8021, "contract": "REST + Lockable Marks Ledger"},
    {"key": "communication", "name": "Communication Hub", "port": 8022, "contract": "REST + Async Queue"},
]


class GeneratedReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = GeneratedReportRecord
        fields = [
            "id",
            "report_code",
            "domain",
            "title",
            "export_format",
            "row_count",
            "generated_by_name",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class StatutoryComplianceSerializer(serializers.ModelSerializer):
    class Meta:
        model = StatutoryComplianceFiling
        fields = [
            "id",
            "filing_code",
            "authority_name",
            "title",
            "academic_session_label",
            "submission_status",
            "reference_number",
            "valid_until",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class AIAssistRequestSerializer(serializers.Serializer):
    capability = serializers.CharField(max_length=60, default="general")
    prompt = serializers.CharField()


def _compute_daily_attendance_stats(school_id, branch_id=None):
    """Compute real attendance counts and percentage from latest recorded attendance date."""
    latest_rec = (
        StudentAttendanceRecord.objects.for_school(school_id).for_branch(branch_id)
        .order_by("-attendance_date")
        .first()
    )
    if latest_rec:
        day_qs = StudentAttendanceRecord.objects.for_school(school_id).for_branch(branch_id).filter(
            attendance_date=latest_rec.attendance_date
        )
        total = day_qs.count()
        present = day_qs.filter(
            status__in=[
                StudentAttendanceRecord.Status.PRESENT,
                StudentAttendanceRecord.Status.LATE,
                StudentAttendanceRecord.Status.HALF_DAY,
            ]
        ).count()
        if total > 0:
            return round((present / total) * 100.0, 1), latest_rec.attendance_date, present, total
    avg_att = Student.objects.for_school(school_id).for_branch(branch_id).aggregate(avg=Avg("attendance_pct"))["avg"]
    if avg_att is not None:
        return round(float(avg_att), 1), None, 0, 0
    return 0.0, None, 0, 0


def _compute_daily_attendance_pct(school_id, branch_id=None):
    pct, latest_dt, _, _ = _compute_daily_attendance_stats(school_id, branch_id)
    return pct, latest_dt


class DashboardCommandSummaryView(APIView):
    """Backs the Executive Command Center (`/` -> `apps/web/src/routes/index.tsx`) with live DB queries."""

    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = GeneratedReportSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            raise PermissionDenied("The school summary requires an administrative membership.")
        school = request.school
        branch_id = getattr(request.branch, "id", None)
        students_qs = Student.objects.for_school(school.id).for_branch(branch_id)
        staff_qs = StaffProfile.objects.for_school(school.id).for_branch(branch_id)
        classes_count = GradeClass.objects.for_school(school.id).for_branch(branch_id).count()
        sections_count = Section.objects.for_school(school.id).for_branch(branch_id).count()

        students_count = students_qs.count()
        active_students = students_qs.filter(status=Student.Status.ACTIVE).count()
        staff_count = staff_qs.count()
        active_staff = staff_qs.filter(employment_status=StaffProfile.EmploymentStatus.ACTIVE).count()
        open_grievances = GrievanceTicket.objects.for_school(school.id).for_branch(branch_id).filter(status="Open").count()
        pending_admissions = AdmissionApplication.objects.for_school(school.id).for_branch(branch_id).filter(
            stage__in=["pending", "review", "under_review", "interview", "interview_scheduled", "approved"]
        ).count()

        att_pct, latest_att_date, student_present_count, student_total_count = _compute_daily_attendance_stats(school.id, branch_id)

        # Staff daily attendance & leave summary
        today = timezone.localdate()
        latest_staff_att_date = (
            StaffAttendanceRegister.objects.for_school(school.id)
            .for_branch(branch_id)
            .order_by("-attendance_date")
            .values_list("attendance_date", flat=True)
            .first()
        )
        staff_present_count = 0
        staff_total_att_count = 0
        staff_on_leave_today = 0
        if latest_staff_att_date:
            s_day_qs = StaffAttendanceRegister.objects.for_school(school.id).for_branch(branch_id).filter(
                attendance_date=latest_staff_att_date
            )
            staff_total_att_count = s_day_qs.count()
            staff_present_count = s_day_qs.filter(
                status__in=[
                    StaffAttendanceRegister.Status.PRESENT,
                    StaffAttendanceRegister.Status.LATE,
                    StaffAttendanceRegister.Status.HALF_DAY,
                ]
            ).count()
            staff_on_leave_today = s_day_qs.filter(status=StaffAttendanceRegister.Status.LEAVE).count()

        leave_qs = LeaveApplication.objects.for_school(school.id).for_branch(branch_id)
        approved_staff_leaves_today = leave_qs.filter(
            applicant_type=LeaveApplication.ApplicantType.STAFF,
            status=LeaveApplication.Status.APPROVED,
            from_date__lte=today,
            to_date__gte=today,
        ).count()
        teachers_on_leave_count = max(staff_on_leave_today, approved_staff_leaves_today)
        pending_staff_leaves_count = leave_qs.filter(
            applicant_type=LeaveApplication.ApplicantType.STAFF,
            status=LeaveApplication.Status.PENDING,
        ).count()
        pending_student_leaves_count = leave_qs.filter(
            applicant_type=LeaveApplication.ApplicantType.STUDENT,
            status=LeaveApplication.Status.PENDING,
        ).count()

        # Fee realization summary
        fee_agg = StudentFeeInvoice.objects.for_school(school.id).for_branch(branch_id).aggregate(
            total_net=Sum("net_assessed_fee_inr"),
            total_paid=Sum("paid_amount_inr"),
            total_due=Sum("due_amount_inr"),
        )
        total_net = fee_agg["total_net"] or Decimal("0.00")
        total_paid = fee_agg["total_paid"] or Decimal("0.00")
        total_due = fee_agg["total_due"] or Decimal("0.00")
        fee_pct = round(float(total_paid / total_net) * 100.0, 1) if total_net > 0 else None
        fee_status = None if fee_pct is None else ("On Track" if fee_pct >= 80 else "Attention Needed")

        # Recent expenses from posted double-entry journal lines against EXPENSE accounts
        exp_lines_qs = (
            JournalLine.objects.for_school(school.id)
            .for_branch(branch_id)
            .filter(
                entry__status=JournalEntry.Status.POSTED,
                account__account_type=ChartOfAccount.AccountType.EXPENSE,
                debit_inr__gt=Decimal("0.00"),
            )
            .select_related("entry", "account")
            .order_by("-entry__entry_date", "-created_at")
        )
        total_expenses_inr = exp_lines_qs.aggregate(total=Sum("debit_inr"))["total"] or Decimal("0.00")
        recent_expenses = [
            {
                "id": str(line.id),
                "entry_number": line.entry.entry_number,
                "entry_date": line.entry.entry_date.isoformat(),
                "account_name": line.account.account_name,
                "description": line.description or line.entry.description,
                "amount_inr": str(line.debit_inr),
            }
            for line in exp_lines_qs[:6]
        ]

        # Real attendance exceptions from StudentAttendanceRecord (Absent / Late / Half Day / Medical Leave)
        exc_qs = StudentAttendanceRecord.objects.for_school(school.id).for_branch(branch_id).filter(
            status__in=[
                StudentAttendanceRecord.Status.ABSENT,
                StudentAttendanceRecord.Status.LATE,
                StudentAttendanceRecord.Status.HALF_DAY,
                StudentAttendanceRecord.Status.MEDICAL_LEAVE,
            ]
        )
        if latest_att_date:
            exc_qs = exc_qs.filter(attendance_date=latest_att_date)
        exceptions = [
            {
                "id": str(rec.id),
                "admission_number": rec.admission_number,
                "student": rec.student_name,
                "class_section": rec.class_section_label,
                "roll_number": rec.roll_number,
                "status": rec.status,
                "remarks": rec.remarks or f"Marked {rec.status} on {rec.attendance_date.isoformat()}",
                "attendance_date": rec.attendance_date.isoformat(),
                "severity": "danger" if rec.status == StudentAttendanceRecord.Status.ABSENT else "warning",
            }
            for rec in exc_qs.order_by("-attendance_date", "student_name")[:20]
        ]

        payload = {
            "school_name": school.name,
            "active_session": school.active_academic_session_label,
            "total_students": students_count,
            "active_students": active_students,
            "total_staff": staff_count,
            "active_staff": active_staff,
            "total_classes": classes_count,
            "total_sections": sections_count,
            "open_grievances": open_grievances,
            "pending_admissions": pending_admissions,
            "daily_attendance_pct": f"{att_pct:.1f}%",
            "attendance_date": latest_att_date.isoformat() if latest_att_date else None,
            "student_present_count": student_present_count,
            "student_total_count": student_total_count,
            "staff_present_count": staff_present_count,
            "staff_total_count": staff_total_att_count,
            "staff_attendance_date": latest_staff_att_date.isoformat() if latest_staff_att_date else None,
            "teachers_on_leave_count": teachers_on_leave_count,
            "pending_staff_leaves_count": pending_staff_leaves_count,
            "pending_student_leaves_count": pending_student_leaves_count,
            "fee_collection_status": fee_status,
            "fee_collection_pct": fee_pct,
            "fee_total_assessed_inr": str(total_net),
            "fee_total_paid_inr": str(total_paid),
            "fee_total_due_inr": str(total_due),
            "total_expenses_inr": str(total_expenses_inr),
            "recent_expenses": recent_expenses,
            "attendance_exceptions": exceptions,
            "work_divisions_count": len(WorkDivision.values),
        }
        payload = licensed_metrics(payload, school, {
            "total_students": ("students",), "active_students": ("students",),
            "total_staff": ("teachers",), "active_staff": ("teachers",),
            "total_classes": ("academics",), "total_sections": ("academics",),
            "open_grievances": ("complaints",), "pending_admissions": ("admissions",),
            "daily_attendance_pct": ("attendance",), "attendance_date": ("attendance",),
            "student_present_count": ("attendance",), "student_total_count": ("attendance",),
            "staff_present_count": ("teachers",), "staff_total_count": ("teachers",),
            "staff_attendance_date": ("teachers",),
            "teachers_on_leave_count": ("teachers",),
            "pending_staff_leaves_count": ("teachers",),
            "pending_student_leaves_count": ("attendance",),
            "attendance_exceptions": ("attendance",),
            "fee_collection_status": ("finance",), "fee_collection_pct": ("finance",),
            "fee_total_assessed_inr": ("finance",),
            "fee_total_paid_inr": ("finance",), "fee_total_due_inr": ("finance",),
            "total_expenses_inr": ("accounting",),
            "recent_expenses": ("accounting",),
        })
        return Response({"success": True, "data": payload, **payload})


class TeacherDashboardSummaryView(APIView):
    """Backs the Teacher Dashboard stat cards: students on leave in my class, chapters completed, tasks, classes/periods."""

    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        from modules.academics.models import ClassSubjectMapping, SyllabusProgress
        from modules.events.models import PersonalTask

        membership = resolve_user_tenant_context(request, require_school=True)
        school = request.school
        branch_id = getattr(request.branch, "id", None)
        today = timezone.localdate()

        staff = (
            StaffProfile.objects.for_school(school.id)
            .filter(Q(user_id=membership.user_id) | Q(membership_id=membership.id))
            .first()
        )

        # Class-teacher sections assigned to this teacher
        class_labels: list[str] = []
        class_total_students = 0
        class_attendance = {
            "date": None,
            "total": 0,
            "present": 0,
            "absent": 0,
            "late": 0,
            "leave": 0,
            "half_day": 0,
        }
        if staff:
            ct_sections = list(
                Section.objects.for_school(school.id)
                .filter(class_teacher_id=staff.id)
                .select_related("grade_class")
            )
            for sec in ct_sections:
                class_labels.append(f"{sec.grade_class.name}-{sec.name}")
            if not class_labels and staff.class_mentor_label:
                class_labels.append(staff.class_mentor_label)

            if ct_sections:
                class_total_students = Student.objects.for_school(school.id).filter(
                    current_section_id__in=[s.id for s in ct_sections],
                    status=Student.Status.ACTIVE,
                ).count()
            elif class_labels:
                class_total_students = Student.objects.for_school(school.id).filter(
                    class_section_label__in=class_labels,
                    status=Student.Status.ACTIVE,
                ).count()

            if class_labels:
                latest_cls_date = (
                    StudentAttendanceRecord.objects.for_school(school.id)
                    .filter(class_section_label__in=class_labels)
                    .order_by("-attendance_date")
                    .values_list("attendance_date", flat=True)
                    .first()
                )
                if latest_cls_date:
                    c_qs = StudentAttendanceRecord.objects.for_school(school.id).filter(
                        class_section_label__in=class_labels,
                        attendance_date=latest_cls_date,
                    )
                    counts = {
                        row["status"]: row["cnt"]
                        for row in c_qs.values("status").annotate(cnt=Count("id"))
                    }
                    class_attendance = {
                        "date": latest_cls_date.isoformat(),
                        "total": sum(counts.values()),
                        "present": counts.get("present", 0) + counts.get("late", 0) + counts.get("half_day", 0),
                        "absent": counts.get("absent", 0),
                        "late": counts.get("late", 0),
                        "leave": counts.get("medical_leave", 0),
                        "half_day": counts.get("half_day", 0),
                    }

        # Students of my class on leave today (from LeaveApplication + StudentAttendanceRecord medical_leave)
        students_on_leave_count = 0
        students_on_leave_list: list[dict] = []
        if class_labels:
            leave_qs = LeaveApplication.objects.for_school(school.id).filter(
                applicant_type=LeaveApplication.ApplicantType.STUDENT,
                class_or_dept__in=class_labels,
                from_date__lte=today,
                to_date__gte=today,
            ).exclude(status=LeaveApplication.Status.REJECTED)
            seen_codes = set()
            for lv in leave_qs[:50]:
                seen_codes.add(lv.applicant_code)
                students_on_leave_list.append({
                    "id": str(lv.id),
                    "name": lv.applicant_name,
                    "class_section": lv.class_or_dept,
                    "status": lv.status,
                    "leave_type": lv.leave_type,
                })
            att_leave_qs = StudentAttendanceRecord.objects.for_school(school.id).filter(
                class_section_label__in=class_labels,
                attendance_date=today,
                status=StudentAttendanceRecord.Status.MEDICAL_LEAVE,
            )
            for rec in att_leave_qs[:50]:
                if rec.admission_number not in seen_codes:
                    seen_codes.add(rec.admission_number)
                    students_on_leave_list.append({
                        "id": str(rec.id),
                        "name": rec.student_name,
                        "class_section": rec.class_section_label,
                        "status": "Medical Leave",
                        "leave_type": "Medical Leave",
                    })
            students_on_leave_count = len(seen_codes)

        # Chapters completed across subjects assigned to this teacher
        completed_chapters = 0
        total_chapters = 0
        assigned_subjects: list[dict] = []
        if staff:
            mappings = list(
                ClassSubjectMapping.objects.for_school(school.id)
                .filter(teacher_in_charge__iexact=staff.full_name)
                .select_related("grade_class", "subject")
            )
            prog_map = {
                str(p.mapping_id): p.chapters or []
                for p in SyllabusProgress.objects.for_school(school.id).filter(
                    mapping_id__in=[m.id for m in mappings]
                )
            }
            for m in mappings:
                chapters = prog_map.get(str(m.id), [])
                ch_tot = len(chapters) if chapters else int(m.syllabus_chapters or 0)
                ch_done = sum(
                    1
                    for c in chapters
                    if c.get("completed") is True or str(c.get("status", "")).lower() == "completed"
                )
                total_chapters += ch_tot
                completed_chapters += ch_done
                assigned_subjects.append({
                    "id": str(m.id),
                    "class_name": m.grade_class.name,
                    "subject_name": m.subject.name,
                    "subject_code": m.subject.code,
                    "completed_chapters": ch_done,
                    "total_chapters": ch_tot,
                    "weekly_periods": m.weekly_periods,
                })

        # Pending tasks for this teacher
        pending_tasks_count = PersonalTask.objects.for_school(school.id).filter(
            owner=membership,
            done=False,
        ).count()

        # Assigned class-sections from timetable + class mentor
        assigned_classes = list(staff.assigned_classes_json or []) if staff else []
        for lbl in class_labels:
            if lbl not in assigned_classes:
                assigned_classes.append(lbl)

        payload = {
            "class_teacher_of": class_labels,
            "class_total_students": class_total_students,
            "class_attendance": class_attendance,
            "assigned_classes": assigned_classes,
            "assigned_subjects": assigned_subjects,
            "students_on_leave_count": students_on_leave_count,
            "students_on_leave": students_on_leave_list[:10],
            "chapters_completed": completed_chapters,
            "chapters_total": total_chapters,
            "pending_tasks_count": pending_tasks_count,
            "staff_linked": bool(staff),
        }
        return Response({"success": True, "data": payload, **payload})


class InstitutionalStatisticsView(APIView):
    """Backs `/statistics` (`apps/web/src/routes/statistics.tsx`) with live DB aggregations."""

    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = GeneratedReportSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        school = request.school
        branch_id = getattr(request.branch, "id", None)
        session_label = (request.query_params.get("session") or "").strip()

        students_qs = Student.objects.for_school(school.id).for_branch(branch_id)
        marks_qs = StudentExamMark.objects.for_school(school.id).for_branch(branch_id)
        att_qs = StudentAttendanceRecord.objects.for_school(school.id).for_branch(branch_id)
        inv_qs = StudentFeeInvoice.objects.for_school(school.id).for_branch(branch_id)
        adm_qs_base = AdmissionApplication.objects.for_school(school.id).for_branch(branch_id)
        if session_label:
            session_obj = (
                AcademicSession.objects.for_school(school.id)
                .filter(Q(code__iexact=session_label) | Q(name__iexact=session_label))
                .first()
            )
            if session_obj:
                marks_qs = marks_qs.filter(examination__academic_session=session_obj)
                att_qs = att_qs.filter(academic_session=session_obj)
                inv_qs = inv_qs.filter(academic_session=session_obj)
                adm_qs_base = adm_qs_base.filter(academic_session=session_obj)

        total_students = students_qs.count()
        total_staff = StaffProfile.objects.for_school(school.id).for_branch(branch_id).count()
        ratio_val = round(total_students / total_staff, 1) if total_staff > 0 else 0
        teacher_student_ratio = f"{ratio_val} : 1" if total_staff > 0 else "N/A"

        att_pct, _ = _compute_daily_attendance_pct(school.id, branch_id)

        # Single-query DB aggregation over StudentExamMark (avoids unbounded Python list load)
        mark_threshold = lambda pct: ExpressionWrapper(
            F("max_total_marks") * Value(Decimal(pct)),
            output_field=DecimalField(max_digits=10, decimal_places=4),
        )
        marks_agg = marks_qs.aggregate(
            total=Count("id"),
            passed=Count("id", filter=Q(max_total_marks__gt=0, total_marks__gte=mark_threshold("0.33"))),
            distinction=Count("id", filter=Q(max_total_marks__gt=0, total_marks__gte=mark_threshold("0.75"))),
            topper=Count("id", filter=Q(max_total_marks__gt=0, total_marks__gte=mark_threshold("0.90"))),
        )
        total_marks = marks_agg["total"] or 0
        passed = marks_agg["passed"] or 0
        distinction_cnt = marks_agg["distinction"] or 0
        topper_cnt = marks_agg["topper"] or 0
        pass_rate_pct = round((passed / total_marks) * 100.0, 1) if total_marks > 0 else 0.0
        distinction_pct = round((distinction_cnt / total_marks) * 100.0, 1) if total_marks > 0 else 0.0

        # Real wing breakdown grouped by GradeClass.stage
        stage_meta = [
            (GradeClass.Stage.PRIMARY, "Primary Wing", "Grades 1–5"),
            (GradeClass.Stage.MIDDLE, "Middle School", "Grades 6–8"),
            (GradeClass.Stage.SECONDARY, "High School", "Grades 9–10"),
            (GradeClass.Stage.SENIOR, "Senior Secondary", "Grades 11–12"),
        ]
        stage_counts = {
            row["current_grade_class__stage"]: row["cnt"]
            for row in students_qs.values("current_grade_class__stage").annotate(cnt=Count("id"))
        }
        wing_breakdown = []
        for stage_val, title, grade_lbl in stage_meta:
            cnt = stage_counts.get(stage_val, 0)
            pct = round((cnt / total_students) * 100.0, 1) if total_students > 0 else 0.0
            wing_breakdown.append({"title": title, "grade": grade_lbl, "count": cnt, "pct": pct})

        # Real monthly trends across full 12-month academic year (Apr–Mar)
        adm_by_month = {
            row["m"].strftime("%b"): row["cnt"]
            for row in adm_qs_base
            .annotate(m=TruncMonth("created_at"))
            .values("m")
            .annotate(cnt=Count("id"))
            if row["m"]
        }
        att_by_month = {}
        for row in (
            att_qs
            .annotate(m=TruncMonth("attendance_date"))
            .values("m")
            .annotate(
                total=Count("id"),
                present=Count(
                    "id",
                    filter=Q(
                        status__in=[
                            StudentAttendanceRecord.Status.PRESENT,
                            StudentAttendanceRecord.Status.LATE,
                        ]
                    ),
                ),
            )
        ):
            if row["m"] and row["total"]:
                att_by_month[row["m"].strftime("%b")] = round((row["present"] / row["total"]) * 100.0, 1)

        months = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"]
        monthly_trends = [
            {
                "month": m,
                "intake": adm_by_month.get(m, 0),
                "attendance": att_by_month.get(m, 0.0),
            }
            for m in months
        ]

        # Fee realization stats
        fee_agg = inv_qs.aggregate(
            gross=Sum("gross_fee_inr"),
            paid=Sum("paid_amount_inr"),
            due=Sum("due_amount_inr"),
            count=Count("id"),
        )
        gross_val = fee_agg["gross"] or Decimal("0.00")
        paid_val = fee_agg["paid"] or Decimal("0.00")
        due_val = fee_agg["due"] or Decimal("0.00")
        realization_pct = round(float(paid_val / gross_val) * 100.0, 1) if gross_val > 0 else 0.0

        # Live attendance breakdown on latest recorded date
        latest_att_date = att_qs.order_by("-attendance_date").values_list("attendance_date", flat=True).first()
        if latest_att_date:
            day_qs = att_qs.filter(attendance_date=latest_att_date)
            present_cnt = day_qs.filter(status=StudentAttendanceRecord.Status.PRESENT).count()
            late_cnt = day_qs.filter(status=StudentAttendanceRecord.Status.LATE).count()
            absent_cnt = day_qs.filter(
                status__in=[
                    StudentAttendanceRecord.Status.ABSENT,
                    StudentAttendanceRecord.Status.HALF_DAY,
                    StudentAttendanceRecord.Status.MEDICAL_LEAVE,
                ]
            ).count()
        else:
            present_cnt = late_cnt = absent_cnt = 0

        # Admissions funnel counts
        adm_qs = adm_qs_base
        adm_total = adm_qs.count()
        adm_screened = adm_qs.filter(stage__in=["screened", "under_review", "interview", "interview_scheduled"]).count()
        adm_approved = adm_qs.filter(stage="approved").count()
        adm_enrolled = adm_qs.filter(stage="enrolled").count()
        adm_conv_pct = round(((adm_approved + adm_enrolled) / adm_total) * 100.0, 1) if adm_total > 0 else 0.0

        # Students gender & sections breakdown
        sections_cnt = Section.objects.for_school(school.id).for_branch(branch_id).count()
        classes_cnt = GradeClass.objects.for_school(school.id).for_branch(branch_id).count()
        avg_per_section = round(total_students / sections_cnt, 1) if sections_cnt > 0 else float(total_students)
        male_cnt = students_qs.filter(gender__iexact="Male").count()
        female_cnt = students_qs.filter(gender__iexact="Female").count()
        male_pct = round((male_cnt / total_students) * 100.0, 0) if total_students > 0 else 0
        female_pct = round((female_cnt / total_students) * 100.0, 0) if total_students > 0 else 0

        # Academics syllabus average
        avg_syllabus = LessonPlan.objects.for_school(school.id).for_branch(branch_id).aggregate(avg=Avg("completion_pct"))["avg"] or 0.0

        payload = {
            "total_students": total_students,
            "total_staff": total_staff,
            "teacher_student_ratio": teacher_student_ratio,
            "daily_attendance_avg": f"{att_pct:.1f}%",
            "board_pass_rate": f"{pass_rate_pct:.1f}%" if total_marks > 0 else "No Marks Logged",
            "monthly_trends": monthly_trends,
            "wing_breakdown": wing_breakdown,
            "attendance_summary": {
                "present_count": present_cnt,
                "late_count": late_cnt,
                "absent_count": absent_cnt,
                "latest_date": latest_att_date.isoformat() if latest_att_date else None,
            },
            "students_summary": {
                "active_count": total_students,
                "wings_count": sum(1 for w in wing_breakdown if w["count"] > 0) or len(wing_breakdown),
                "sections_count": sections_cnt,
                "avg_per_section": avg_per_section,
                "male_pct": int(male_pct),
                "female_pct": int(female_pct),
            },
            "finance_summary": {
                "invoices_count": fee_agg["count"] or 0,
                "total_gross_inr": str(gross_val),
                "total_paid_inr": str(paid_val),
                "total_due_inr": str(due_val),
                "realization_pct": realization_pct,
            },
            "admissions_summary": {
                "total_applications": adm_total,
                "screened": adm_screened,
                "approved": adm_approved,
                "enrolled": adm_enrolled,
                "conversion_rate_pct": adm_conv_pct,
            },
            "exam_summary": {
                "total_marks_logged": total_marks,
                "pass_rate_pct": pass_rate_pct,
                "distinction_count": distinction_cnt,
                "distinction_pct": distinction_pct,
                "topper_count": topper_cnt,
            },
            "academics_summary": {
                "classes_count": classes_cnt,
                "sections_count": sections_cnt,
                "syllabus_avg_pct": round(float(avg_syllabus), 1),
            },
        }
        payload = licensed_metrics(payload, school, {
            "total_students": ("students",), "total_staff": ("teachers",),
            "teacher_student_ratio": ("teachers", "students"),
            "daily_attendance_avg": ("attendance",), "attendance_summary": ("attendance",),
            "board_pass_rate": ("examinations",), "exam_summary": ("examinations",),
            "monthly_trends": ("attendance", "admissions"),
            "wing_breakdown": ("students",), "students_summary": ("students", "academics"),
            "finance_summary": ("finance",), "admissions_summary": ("admissions",),
            "academics_summary": ("academics", "teaching"),
        })
        return Response({"success": True, "data": payload, **payload})


class ReportsListCreateView(APIView):
    """Backs `/reports` (`apps/web/src/routes/reports.tsx`) — Work Division #27."""

    work_division = WorkDivision.REPORTS_ANALYTICS
    serializer_class = GeneratedReportSerializer

    def get_permissions(self):
        return [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = GeneratedReportRecord.objects.for_school(request.school.id).for_branch(request.branch.id if request.branch else None)
        enabled = enabled_school_modules(request.school)
        for domain, module in REPORT_DOMAINS.items():
            if module not in enabled:
                qs = qs.exclude(domain__iexact=domain)
        payload = GeneratedReportSerializer(qs.order_by("-created_at")[:100], many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        data = dict(request.data)
        domain = str(data.get("domain", "students")).lower()
        if domain in REPORT_DOMAINS:
            require_school_module(request.school, REPORT_DOMAINS[domain])

        # Compute real row_count only when omitted by caller
        if not data.get("row_count"):
            domain_querysets = {
                "students": Student.objects.for_school(request.school.id),
                "staff": StaffProfile.objects.for_school(request.school.id),
                "faculty": StaffProfile.objects.for_school(request.school.id),
                "attendance": StudentAttendanceRecord.objects.for_school(request.school.id),
                "finance": StudentFeeInvoice.objects.for_school(request.school.id),
                "fees": StudentFeeInvoice.objects.for_school(request.school.id),
                "academics": GradeClass.objects.for_school(request.school.id),
                "examinations": StudentExamMark.objects.for_school(request.school.id),
                "compliance": StatutoryComplianceFiling.objects.for_school(request.school.id),
            }
            qs = domain_querysets.get(domain)
            data["row_count"] = (
                qs.for_branch(request.branch.id if request.branch else None).count()
                if qs is not None else 0
            )

        serializer = GeneratedReportSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        rep = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
            generated_by_name=membership.user.full_name,
        )
        payload = GeneratedReportSerializer(rep).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class ComplianceFilingListCreateView(APIView):
    """Backs Work Division #29 Compliance & Records."""

    work_division = WorkDivision.COMPLIANCE_RECORDS
    serializer_class = StatutoryComplianceSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = StatutoryComplianceFiling.objects.for_school(request.school.id)
        payload = StatutoryComplianceSerializer(qs.order_by("-created_at")[:100], many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = StatutoryComplianceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        filing = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = StatutoryComplianceSerializer(filing).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class CrossPlatformAIAssistView(APIView):
    """
    Cross-Platform AI Capability (Master Prompt Part 7.5):
    Queries real tenant telemetry from PostgreSQL/SQLite to synthesize grounded operational answers.
    """

    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = AIAssistRequestSerializer

    def post(self, request):
        resolve_user_tenant_context(request, require_school=True)
        if UserType.TEACHER in effective_roles(request) and not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            raise PermissionDenied("School analytics assistance requires an administrative membership.")
        serializer = AIAssistRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prompt = serializer.validated_data["prompt"].strip()
        capability = serializer.validated_data["capability"].lower()
        lower = prompt.lower()
        school = request.school
        branch_id = getattr(request.branch, "id", None)

        if capability == "fee" or any(k in lower for k in ("fee", "defaulter", "dues", "invoice", "payment")):
            require_school_module(school, "finance")
            invoices = StudentFeeInvoice.objects.for_school(school.id).for_branch(branch_id)
            agg = invoices.aggregate(
                net=Sum("net_assessed_fee_inr"),
                paid=Sum("paid_amount_inr"),
                due=Sum("due_amount_inr"),
            )
            overdue_rows = list(
                invoices.filter(due_amount_inr__gt=0)
                .order_by("-due_amount_inr")[:5]
                .values("admission_number", "student_name", "class_section_label", "due_amount_inr")
            )
            lines = [
                f"**Live Fee Realization Telemetry — {school.name}**",
                f"- Total Assessed: ₹{agg['net'] or 0:,.2f}",
                f"- Total Collected: ₹{agg['paid'] or 0:,.2f}",
                f"- Outstanding Dues: ₹{agg['due'] or 0:,.2f} across {invoices.filter(due_amount_inr__gt=0).count()} accounts",
            ]
            if overdue_rows:
                lines.append("\n**Top Outstanding Accounts:**")
                for idx, r in enumerate(overdue_rows, start=1):
                    lines.append(
                        f"{idx}. **{r['student_name']}** ({r['admission_number']} · {r['class_section_label']}) — Due: ₹{r['due_amount_inr']:,.2f}"
                    )
            else:
                lines.append("\nAll recorded student fee invoices are currently cleared.")
            suggestion = "\n".join(lines)
        elif capability == "attendance" or any(k in lower for k in ("attendance", "absent", "radar", "biometric")):
            require_school_module(school, "attendance")
            require_school_module(school, "students")
            att_pct, latest_date = _compute_daily_attendance_pct(school.id, branch_id)
            low_students = list(
                Student.objects.for_school(school.id).for_branch(branch_id)
                .filter(attendance_pct__lt=75)
                .order_by("attendance_pct")[:5]
                .values("admission_number", "full_name", "class_section_label", "attendance_pct")
            )
            lines = [
                f"**Live Attendance Compliance Radar — {school.name}**",
                f"- Latest Attendance Rate: **{att_pct:.1f}%**" + (f" (as of {latest_date.isoformat()})" if latest_date else ""),
                f"- Active Students Monitored: **{Student.objects.for_school(school.id).for_branch(branch_id).count()}**",
            ]
            if low_students:
                lines.append("\n**Students Below 75% CBSE Minimum Threshold:**")
                for idx, s in enumerate(low_students, start=1):
                    lines.append(
                        f"{idx}. **{s['full_name']}** ({s['admission_number']} · {s['class_section_label']}) — **{s['attendance_pct']}%**"
                    )
            else:
                lines.append("\nNo enrolled students are currently below the 75% attendance threshold.")
            suggestion = "\n".join(lines)
        elif capability == "proxy" or any(k in lower for k in ("proxy", "substitute", "timetable", "leave")):
            require_school_module(school, "timetable")
            require_school_module(school, "teachers")
            busy_teachers_count = (
                TimetableEntry.objects.for_school(school.id)
                .for_branch(branch_id)
                .values("teacher_name")
                .distinct()
                .count()
            )
            candidates = list(
                StaffProfile.objects.for_school(school.id).for_branch(branch_id)
                .filter(employment_status=StaffProfile.EmploymentStatus.ACTIVE)
                .order_by("weekly_periods_load")[:5]
            )
            lines = [f"**Live Faculty Substitution Candidates — {school.name}**"]
            if candidates:
                for idx, st in enumerate(candidates, start=1):
                    load_note = f"{st.weekly_periods_load} periods/wk"
                    lines.append(
                        f"{idx}. **{st.full_name}** ({st.designation_title} · {st.primary_subject}) — Workload: {load_note}"
                    )
            else:
                lines.append("No active staff profiles found. Add faculty under `/teachers` to enable proxy matching.")
            lines.append(f"\nCurrently scheduled faculty in timetable: {busy_teachers_count}.")
            suggestion = "\n".join(lines)
        elif capability == "lesson_plan" or any(k in lower for k in ("lesson", "plan", "syllabus", "topic")):
            require_school_module(school, "teaching")
            suggestion = (
                f"**Structured 45-Minute Lesson Plan — {school.name}**\n"
                f"**Topic Prompt**: {prompt}\n\n"
                "### 1. Learning Objectives (Bloom's Taxonomy)\n"
                "- **Understand**: Articulate core concepts and real-world applications.\n"
                "- **Apply**: Solve guided numerical/analytical problems independently.\n"
                "- **Evaluate**: Peer-review worked solutions and identify edge cases.\n\n"
                "### 2. Classroom Time Breakdown\n"
                "- **00:00 – 00:08**: Concept hook & diagnostic prior-knowledge check.\n"
                "- **00:08 – 00:24**: Direct instruction with 2 structured whiteboard derivations.\n"
                "- **00:24 – 00:37**: Pair-work problem set & lab/visual demonstration.\n"
                "- **00:37 – 00:45**: 3-question exit ticket & NCERT homework assignment."
            )
        else:
            enabled = enabled_school_modules(school)
            lines = [f"**{school.name} — Live Institutional Telemetry**"]
            if "students" in enabled:
                lines.append(f"- Enrolled Students: **{Student.objects.for_school(school.id).for_branch(branch_id).count()}**")
            if "teachers" in enabled:
                lines.append(f"- Active Staff Profiles: **{StaffProfile.objects.for_school(school.id).for_branch(branch_id).count()}**")
            if "attendance" in enabled:
                att_pct, _ = _compute_daily_attendance_pct(school.id, branch_id)
                lines.append(f"- Latest Attendance Rate: **{att_pct:.1f}%**")
            if "complaints" in enabled:
                open_tkt = GrievanceTicket.objects.for_school(school.id).for_branch(branch_id).filter(status="Open").count()
                lines.append(f"- Open Grievances: **{open_tkt}**")
            lines.append(
                f"Query processed: *\"{prompt}\"*. Ask specifically about **fee defaulters**, **attendance radar**, **proxy teacher substitutions**, or **lesson plans** for targeted live analysis."
            )
            suggestion = "\n".join(lines)

        payload = {
            "capability": capability,
            "school_id": str(school.id),
            "generated_at": date.today().isoformat(),
            "suggestion": suggestion,
            "reply": suggestion,
        }
        return Response({"success": True, "data": payload, "suggestion": suggestion, "reply": suggestion})


class DecoupledSubsystemsContractView(APIView):
    """
    Exposes the integration contract & live synchronization status for all 12 decoupled
    VidyaFloww subsystems (Master Prompt Part 2.2 & Phase 8).
    """

    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = GeneratedReportSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        db_subsystems = list(
            SubsystemIntegrationStatus.objects.for_school(request.school.id).values(
                "subsystem_key", "display_name", "base_url", "sso_mode", "sync_status"
            )
        )
        subsystems = (
            [
                {
                    "key": item["subsystem_key"],
                    "name": item["display_name"],
                    "base_url": item["base_url"],
                    "contract": item["sso_mode"],
                    "sync_status": item["sync_status"],
                }
                for item in db_subsystems
            ]
            if db_subsystems
            else DECOUPLED_SUBSYSTEMS_REGISTRY
        )
        payload = {
            "school_id": str(request.school.id),
            "subsystems_count": len(subsystems),
            "subsystems": subsystems,
        }
        return Response({"success": True, "data": payload, **payload})


class PortalOverviewView(APIView):
    """
    Read-optimized Parent & Student Portal endpoint (`/api/v1/portal/overview/`).
    Strictly scoped to linked children (PARENT) or self (STUDENT).
    Admin users receive school-wide preview scoped to their active tenant.
    """

    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = GeneratedReportSerializer

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        school = request.school
        modules = enabled_school_modules(school)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        user = request.user

        students_qs = Student.objects.for_school(school.id).for_branch(branch_id)
        if "students" not in modules:
            students_qs = students_qs.none()
        is_parent = request_has_role(request, UserType.PARENT)
        is_student = request_has_role(request, UserType.STUDENT)
        is_family = is_parent or is_student
        if is_parent:
            students_qs = students_qs.filter(
                guardian_links__school=school,
                guardian_links__guardian__school=school,
                guardian_links__guardian__user=user,
            ).distinct()
        elif is_student:
            students_qs = students_qs.filter(user=user)
        elif UserType.TEACHER in effective_roles(request) and not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            raise PermissionDenied("Teachers cannot preview family records.")

        # Strict rejection of cross-student ?student_id= / ?admission_number= lookups
        requested_student_id = (request.query_params.get("student_id") or "").strip()
        if requested_student_id:
            try:
                parsed_student_id = uuid.UUID(requested_student_id)
            except (ValueError, AttributeError):
                raise ValidationError({"student_id": "Invalid student_id format."})
            if not students_qs.filter(id=parsed_student_id).exists():
                if is_student and not is_parent:
                    raise PermissionDenied("Students may only access their own records.")
                if is_parent:
                    raise PermissionDenied("You do not have access to this student's records.")
                return Response(
                    {"success": True, "data": {
                        "school_name": school.name,
                        "user_type": membership.user_type,
                        "children_count": 0,
                        "admission_numbers": [],
                        "children": [],
                        "homework": [],
                        "circulars": [],
                        "events": [],
                        "library_catalog": [],
                        "e_content": [],
                        "class_birthdays": [],
                        "grading_scale": [],
                    }},
                )
            students_qs = students_qs.filter(id=parsed_student_id)

        requested_adm = (request.query_params.get("admission_number") or "").strip()
        if requested_adm:
            if not students_qs.filter(admission_number=requested_adm).exists():
                if is_student and not is_parent:
                    raise PermissionDenied("Students may only access their own records.")
                if is_parent:
                    raise PermissionDenied("You do not have access to this student's records.")
                students_qs = students_qs.none()
            else:
                students_qs = students_qs.filter(admission_number=requested_adm)

        students_list = list(students_qs.order_by("full_name", "id")[:20])
        student_ids = [s.id for s in students_list]
        student_id_set = set(student_ids)
        adm_numbers = [s.admission_number for s in students_list if s.admission_number]
        adm_to_student_id = {s.admission_number: s.id for s in students_list if s.admission_number}
        class_labels = list({s.class_section_label for s in students_list if s.class_section_label})

        def _record_owner_filter():
            q = Q(student_id__in=student_ids)
            if adm_numbers:
                q |= Q(student__isnull=True) & Q(admission_number__in=adm_numbers)
            return q

        def _record_key(rec):
            return rec.student_id if rec.student_id in student_id_set else adm_to_student_id.get(rec.admission_number)

        # Prefetch related attendance, invoices, and published marks in 3 bounded bulk queries
        att_by_sid: dict = {sid: [] for sid in student_ids}
        inv_by_sid: dict = {sid: [] for sid in student_ids}
        marks_by_sid: dict = {sid: [] for sid in student_ids}
        if student_ids:
            owner_q = _record_owner_filter()
            n_stu = len(student_ids)
            att_limit = 15 if n_stu == 1 else min(n_stu * 30, 300)
            inv_limit = 50 if n_stu == 1 else min(n_stu * 50, 400)
            marks_limit = 30 if n_stu == 1 else min(n_stu * 60, 400)

            attendance_qs = (
                StudentAttendanceRecord.objects.for_school(school.id)
                .for_branch(branch_id)
                .filter(owner_q)
                .order_by("-attendance_date", "-created_at")[:att_limit]
            )
            for a in (attendance_qs if "attendance" in modules else []):
                key = _record_key(a)
                if key is not None and len(att_by_sid[key]) < 15:
                    att_by_sid[key].append(a)
            invoices_qs = (
                StudentFeeInvoice.objects.for_school(school.id)
                .for_branch(branch_id)
                .select_related("fee_structure")
                .prefetch_related(
                    Prefetch(
                        "receipts",
                        queryset=FeeReceipt.objects.filter(
                            school=school, status=FeeReceipt.Status.ISSUED
                        ).order_by("-paid_at", "-created_at"),
                        to_attr="issued_receipts_prefetched",
                    )
                )
                .filter(owner_q)
                .order_by("-due_date", "-created_at")[:inv_limit]
            )
            for inv in (invoices_qs if "finance" in modules else []):
                key = _record_key(inv)
                if key is not None and len(inv_by_sid[key]) < 50:
                    inv_by_sid[key].append(inv)
            marks_qs = (
                StudentExamMark.objects.for_school(school.id)
                .for_branch(branch_id)
                .select_related("examination")
                .filter(owner_q)
                .order_by("-examination__start_date", "subject_name")
            )
            if is_family:
                marks_qs = marks_qs.filter(
                    Q(examination__is_published=True)
                    | Q(examination__status=ExaminationCycle.Status.PUBLISHED)
                )
            for m in (marks_qs[:marks_limit] if "examinations" in modules else []):
                key = _record_key(m)
                if key is not None and len(marks_by_sid[key]) < 30:
                    marks_by_sid[key].append(m)

        from .campus import family_campus_records, family_portal_extras

        campus = family_campus_records(school, students_list) if is_family else {}
        extras = family_portal_extras(school, branch_id, students_list, modules) if is_family else {
            "library_catalog": [],
            "e_content": [],
            "class_birthdays": [],
            "grading_scale": [],
        }
        children_payload = []
        for s in students_list:
            att_qs = att_by_sid.get(s.id, [])
            inv_qs = inv_by_sid.get(s.id, [])
            marks_qs = marks_by_sid.get(s.id, [])
            children_payload.append(
                {
                    **{
                        key: value for key, value in campus.get(s.pk, {}).items()
                        if ("library" if key == "library_loans" else key) in modules
                    },
                    "id": str(s.id),
                    "admission_number": s.admission_number,
                    "full_name": s.full_name,
                    "avatar_url": s.avatar_url or "",
                    "class_section": s.class_section_label,
                    "roll_number": s.current_roll_number,
                    "house_name": s.house_name,
                    "attendance_pct": str(s.attendance_pct) if "attendance" in modules else None,
                    "gpa": str(s.gpa) if "examinations" in modules else None,
                    "fee_status": s.fee_status if "finance" in modules else None,
                    "recent_attendance": [
                        {
                            "date": a.attendance_date.isoformat(),
                            "status": a.status,
                            "check_in_time": a.check_in_time,
                            "remarks": a.remarks,
                        }
                        for a in att_qs
                    ],
                    "invoices": [
                        (lambda issued_receipts: {
                            "id": str(inv.id),
                            "invoice_number": inv.invoice_number,
                            "period_label": inv.period_label or "",
                            "payment_plan": inv.payment_plan or "",
                            "fee_name": (inv.fee_structure.name if inv.fee_structure else "") or "",
                            "fee_category": (inv.fee_structure.charge_category if inv.fee_structure else "") or "",
                            "billing_frequency": (inv.fee_structure.billing_frequency if inv.fee_structure else "") or "",
                            "due_date": inv.due_date.isoformat() if inv.due_date else None,
                            "created_at": inv.created_at.isoformat() if inv.created_at else None,
                            "net_assessed_fee_inr": str(inv.net_assessed_fee_inr),
                            "late_fine_inr": str(inv.late_fine_inr or "0.00"),
                            "paid_amount_inr": str(inv.paid_amount_inr),
                            "due_amount_inr": str(inv.due_amount_inr),
                            "status": inv.status,
                            "latest_receipt_number": issued_receipts[0].receipt_number if issued_receipts else "",
                            "latest_payment_mode": issued_receipts[0].payment_mode if issued_receipts else "",
                            "latest_paid_at": issued_receipts[0].paid_at.isoformat() if issued_receipts and issued_receipts[0].paid_at else None,
                            "receipts": [
                                {
                                    "id": str(rec.id),
                                    "receipt_number": rec.receipt_number,
                                    "amount_inr": str(rec.amount_inr),
                                    "payment_mode": rec.payment_mode or "",
                                    "period_label": rec.period_label or inv.period_label or "",
                                    "cashier_name": rec.cashier_name or "",
                                    "paid_at": rec.paid_at.isoformat() if rec.paid_at else None,
                                    "status": rec.status,
                                }
                                for rec in issued_receipts[:25]
                            ],
                        })(getattr(inv, "issued_receipts_prefetched", []))
                        for inv in inv_qs
                    ],
                    "exam_marks": [
                        {
                            "examination_code": m.examination.code,
                            "examination_name": m.examination.name,
                            "subject_name": m.subject_name,
                            "obtained_marks": str(m.total_marks),
                            "max_marks": str(m.max_total_marks),
                            "grade": m.grade,
                        }
                        for m in marks_qs
                    ],
                }
            )

        hw_qs = HomeworkAssignment.objects.for_school(school.id).for_branch(branch_id)
        circular_qs = CircularBroadcast.objects.for_school(school.id).for_branch(branch_id)
        if is_family:
            if not class_labels:
                hw_qs = hw_qs.none()
            else:
                class_variants: set[str] = set()
                for lbl in class_labels:
                    cleaned = lbl.strip()
                    if not cleaned:
                        continue
                    class_variants.add(cleaned)
                    if cleaned.lower().startswith("class "):
                        stripped = cleaned[6:].strip()
                        if stripped:
                            class_variants.add(stripped)
                    else:
                        class_variants.add(f"Class {cleaned}")
                cls_q = Q()
                for variant in class_variants:
                    cls_q |= Q(class_section_label__iexact=variant)
                hw_qs = hw_qs.filter(cls_q).exclude(status=HomeworkAssignment.Status.DRAFT)
            audiences = ["All", "Everyone", "All Parents & Students"]
            if is_parent:
                audiences.extend(["Parents", "All Parents", "All Parents & Faculty"])
            else:
                audiences.extend(["Students", "All Students"])
            circular_qs = circular_qs.filter(status="Published", audience__in=audiences)
        homework_payload = [
            {
                "id": str(h.id),
                "code": h.assignment_code,
                "title": h.title,
                "subject": h.subject_name,
                "class_section": h.class_section_label,
                "due_date": h.due_date.isoformat() if h.due_date else None,
                "status": h.status,
            }
            for h in (hw_qs.order_by("-due_date", "-created_at")[:20] if "homework" in modules else [])
        ]

        circulars = [
            {
                "id": str(c.id),
                "circular_number": c.circular_number,
                "title": c.title,
                "audience": c.audience,
                "message_body": c.message_body,
                "created_at": c.created_at.isoformat(),
            }
            for c in (circular_qs.order_by("-created_at")[:15] if "communication" in modules else [])
        ]
        events = [
            {
                "id": str(ev.id),
                "title": ev.title,
                "category": ev.category,
                "start_date": ev.start_date.isoformat() if ev.start_date else None,
                "end_date": ev.end_date.isoformat() if ev.end_date else None,
                "venue": ev.venue,
            }
            for ev in (
                SchoolCalendarEvent.objects.for_school(school.id)
                .for_branch(branch_id)
                .order_by("start_date", "title")[:15]
                if "operations" in modules else []
            )
        ]

        payload = {
            "school_name": school.name,
            "user_type": membership.user_type,
            "children_count": len(children_payload),
            "admission_numbers": adm_numbers,
            "children": children_payload,
            "homework": homework_payload,
            "circulars": circulars,
            "events": events,
            **extras,
        }
        return Response({"success": True, "data": payload, **payload})
