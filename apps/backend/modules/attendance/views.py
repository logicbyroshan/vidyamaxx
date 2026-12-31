import csv
import io
import uuid

from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.renderers import BaseRenderer, JSONRenderer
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
from core.accounts.models import User
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.hr.models import StaffProfile
from modules.students.models import Student
from .models import (
    AttendanceCorrectionLog,
    AttendanceSubmission,
    LeaveApplication,
    StudentAttendanceRecord,
)
from .selectors import (
    attendance_students,
    build_staff_absence_report,
    records_for_students,
)
from .services import (
    decide_leave_application,
    mark_bulk_student_attendance,
    notify_parents_for_attendance,
    submit_class_attendance,
)


class StudentAttendanceRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentAttendanceRecord
        fields = [
            "id",
            "student",
            "admission_number",
            "student_name",
            "roll_number",
            "class_section_label",
            "attendance_date",
            "status",
            "check_in_time",
            "remarks",
            "is_locked",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class BulkAttendanceEntrySerializer(serializers.Serializer):
    admission_number = serializers.CharField(max_length=50)
    student_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    roll_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    status = serializers.ChoiceField(choices=StudentAttendanceRecord.Status.choices)
    check_in_time = serializers.CharField(max_length=25, required=False, allow_blank=True, default="07:50 AM")
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class BulkAttendanceMarkSerializer(serializers.Serializer):
    attendance_date = serializers.DateField(default=timezone.localdate)
    class_section_label = serializers.CharField(max_length=40, default="10-A")
    correction_reason = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default="Register update"
    )
    entries = BulkAttendanceEntrySerializer(many=True, allow_empty=False)


class AttendanceSubmissionSerializer(serializers.ModelSerializer):
    is_submitted = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceSubmission
        fields = [
            "id",
            "is_submitted",
            "status",
            "academic_session",
            "class_section_label",
            "attendance_date",
            "submitted_at",
            "submitted_by_id",
            "submitted_by_name",
            "total_students",
            "present_count",
            "absent_count",
            "late_count",
            "half_day_count",
            "leave_count",
            "in_app_sent_count",
            "whatsapp_sent_count",
            "blocked_count",
            "notifications_dispatched_at",
        ]
        read_only_fields = fields

    def get_is_submitted(self, obj) -> bool:
        return True


class AttendanceSubmitSerializer(serializers.Serializer):
    attendance_date = serializers.DateField(default=timezone.localdate)
    class_section_label = serializers.CharField(max_length=40, default="10-A")
    academic_session = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    correction_reason = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default="Register submitted"
    )
    notify_channels = serializers.ListField(
        child=serializers.ChoiceField(choices=["in_app", "whatsapp"]),
        required=False,
        allow_null=True,
    )
    notify_statuses = serializers.ListField(
        child=serializers.ChoiceField(choices=StudentAttendanceRecord.Status.choices),
        required=False,
        allow_null=True,
    )
    entries = BulkAttendanceEntrySerializer(many=True, allow_empty=False)


class AttendanceNotifyParentsSerializer(serializers.Serializer):
    attendance_date = serializers.DateField(required=False, allow_null=True)
    class_section_label = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    channel = serializers.ChoiceField(choices=["in_app", "whatsapp", "both"])
    student_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        allow_empty=True,
    )
    admission_numbers = serializers.ListField(
        child=serializers.CharField(max_length=50),
        required=False,
        allow_empty=True,
    )
    title = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    message_body = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        student_ids = attrs.get("student_ids") or []
        admission_numbers = [
            str(num).strip() for num in (attrs.get("admission_numbers") or []) if str(num).strip()
        ]
        attrs["admission_numbers"] = admission_numbers
        if not student_ids and not admission_numbers:
            raise serializers.ValidationError(
                "Provide at least one student_id or admission_number."
            )
        return attrs


class AttendanceCorrectionLogSerializer(serializers.ModelSerializer):
    student_id = serializers.UUIDField(source="record.student_id", read_only=True)
    admission_number = serializers.CharField(source="record.admission_number", read_only=True)
    student_name = serializers.CharField(source="record.student_name", read_only=True)
    class_section_label = serializers.CharField(source="record.class_section_label", read_only=True)
    attendance_date = serializers.DateField(source="record.attendance_date", read_only=True)
    corrected_by_name = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceCorrectionLog
        fields = [
            "id",
            "record_id",
            "student_id",
            "admission_number",
            "student_name",
            "class_section_label",
            "attendance_date",
            "previous_status",
            "new_status",
            "reason",
            "created_by_id",
            "corrected_by_name",
            "created_at",
        ]
        read_only_fields = fields

    def get_corrected_by_name(self, obj) -> str:
        actor_names = self.context.get("actor_names") or {}
        if obj.created_by_id and obj.created_by_id in actor_names:
            return actor_names[obj.created_by_id]
        return ""


class LeaveApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveApplication
        fields = [
            "id",
            "applicant_type",
            "applicant_code",
            "applicant_name",
            "class_or_dept",
            "leave_type",
            "from_date",
            "to_date",
            "days_count",
            "reason",
            "status",
            "decision_remarks",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        from_date = attrs.get("from_date")
        to_date = attrs.get("to_date")
        if from_date and to_date and to_date < from_date:
            raise serializers.ValidationError({"to_date": "End date cannot precede start date."})
        if from_date and to_date and not attrs.get("days_count"):
            attrs["days_count"] = (to_date - from_date).days + 1
        return attrs


class LeaveDecisionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[("Approved", "Approved"), ("Rejected", "Rejected")])
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


def _actor_name_map(logs) -> dict:
    actor_ids = {log.created_by_id for log in logs if log.created_by_id}
    if not actor_ids:
        return {}
    return dict(User.objects.filter(id__in=actor_ids).values_list("id", "full_name"))


def _safe_csv_cell(value) -> str:
    text = "" if value is None else str(value)
    if text.startswith(("=", "+", "-", "@", "\t", "\r")):
        return f"'{text}"
    return text


class AttendanceRosterParams(serializers.Serializer):
    date = serializers.DateField(default=timezone.localdate)
    class_section = serializers.CharField(max_length=40, required=False)


class AttendanceRosterView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = AttendanceRosterParams

    def get(self, request):
        params = AttendanceRosterParams(data=request.query_params)
        params.is_valid(raise_exception=True)
        day = params.validated_data["date"]
        branch_id = getattr(request.branch, "id", None)
        roster = attendance_students(request, "view").filter(status=Student.Status.ACTIVE)
        classes = list(roster.exclude(class_section_label="").order_by("class_section_label")
                       .values_list("class_section_label", flat=True).distinct())
        requested_class = params.validated_data.get("class_section")
        selected_class = requested_class if requested_class in classes else next(iter(classes), None)
        students = list(
            roster.filter(class_section_label=selected_class).order_by("current_roll_number", "full_name", "id")
        )
        attendance = StudentAttendanceRecord.objects.for_school(request.school.id).for_branch(
            branch_id,
        ).filter(attendance_date=day)
        recorded = {
            record.admission_number: record
            for record in records_for_students(attendance, roster.filter(class_section_label=selected_class))
        }
        adm_list = [student.admission_number for student in students]
        active_leaves_qs = (
            LeaveApplication.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(
                applicant_type=LeaveApplication.ApplicantType.STUDENT,
                status=LeaveApplication.Status.APPROVED,
                from_date__lte=day,
                to_date__gte=day,
                applicant_code__in=adm_list,
            )
            .order_by("-created_at")
        )
        active_leaves_by_adm = {}
        for leave_row in active_leaves_qs:
            active_leaves_by_adm.setdefault(leave_row.applicant_code, leave_row)

        all_leaves_qs = (
            LeaveApplication.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(applicant_type=LeaveApplication.ApplicantType.STUDENT)
        )
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            scoped_adm_nos = list(roster.values_list("admission_number", flat=True))
            all_leaves_qs = all_leaves_qs.filter(applicant_code__in=scoped_adm_nos)
        all_leaves_qs = all_leaves_qs.order_by("-created_at")[:200]

        rec_ids = [rec.id for rec in recorded.values()]
        correction_meta: dict = {}
        if rec_ids:
            for log in AttendanceCorrectionLog.objects.filter(record_id__in=rec_ids).order_by("-created_at"):
                info = correction_meta.get(log.record_id)
                if info is None:
                    correction_meta[log.record_id] = {"count": 1, "latest_reason": log.reason}
                else:
                    info["count"] += 1

        writable = set(attendance_students(request, "create").filter(
            class_section_label=selected_class,
        ).values_list("id", flat=True))
        rows = []
        for student in students:
            record = recorded.get(student.admission_number)
            approved_leave = active_leaves_by_adm.get(student.admission_number)
            on_leave = bool(approved_leave) or (
                record is not None and record.status == StudentAttendanceRecord.Status.MEDICAL_LEAVE
            )
            effective_status = (
                record.status
                if record
                else (StudentAttendanceRecord.Status.MEDICAL_LEAVE if approved_leave else None)
            )
            c_meta = correction_meta.get(record.id) if record else None
            rows.append({
                "id": student.id,
                "admission_number": student.admission_number,
                "student_name": student.full_name,
                "roll_number": student.current_roll_number,
                "class_section_label": student.class_section_label,
                "status": effective_status,
                "check_in_time": record.check_in_time if record else "",
                "remarks": record.remarks if record else "",
                "can_mark": student.pk in writable and not (record and record.is_locked),
                "on_leave": on_leave,
                "leave_status": approved_leave.status if approved_leave else None,
                "leave_type": approved_leave.leave_type if approved_leave else None,
                "correction_count": c_meta["count"] if c_meta else 0,
                "latest_correction_reason": c_meta["latest_reason"] if c_meta else "",
            })
        submission_obj = None
        if selected_class:
            submission_obj = (
                AttendanceSubmission.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(class_section_label__iexact=selected_class, attendance_date=day)
                .order_by("-submitted_at")
                .first()
            )
        return Response({
            "classes": classes,
            "class_section": selected_class,
            "active_leaves": LeaveApplicationSerializer(active_leaves_qs, many=True).data,
            "all_leaves": LeaveApplicationSerializer(all_leaves_qs, many=True).data,
            "submission": (
                AttendanceSubmissionSerializer(submission_obj).data if submission_obj else None
            ),
            "results": rows,
        })


class AttendanceDossierView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = StudentAttendanceRecordSerializer

    def get(self, request, pk):
        students = attendance_students(request, "view").filter(pk=pk)
        student = get_object_or_404(students)
        branch_id = getattr(request.branch, "id", None)
        records = StudentAttendanceRecord.objects.for_school(request.school.id).for_branch(branch_id)
        scoped_records = records_for_students(records, students)
        corrections = list(
            AttendanceCorrectionLog.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("record")
            .filter(record__in=scoped_records)[:100]
        )
        leaves = []
        if not (
            UserType.TEACHER in effective_roles(request)
            and not request_has_role(
                request,
                UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
                UserType.SCHOOL_EXECUTIVE,
                UserType.PLATFORM_ADMIN,
                UserType.PLATFORM_EXECUTIVE,
            )
        ):
            leaves = list(LeaveApplication.objects.for_school(request.school.id).for_branch(branch_id).filter(
                applicant_type=LeaveApplication.ApplicantType.STUDENT, applicant_code=student.admission_number,
            )[:100])
        return Response({
            "records": StudentAttendanceRecordSerializer(scoped_records[:150], many=True).data,
            "leaves": LeaveApplicationSerializer(leaves, many=True).data,
            "corrections": AttendanceCorrectionLogSerializer(
                corrections, many=True, context={"actor_names": _actor_name_map(corrections)}
            ).data,
        })


class AttendanceRecordListView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = StudentAttendanceRecordSerializer
    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = StudentAttendanceRecord.objects.for_school(request.school.id).for_branch(branch_id)
        family_students = []
        family_leaves = []

        is_institutional = request_has_role(
            request,
            UserType.TEACHER,
            UserType.SCHOOL_EXECUTIVE,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        )

        if not is_institutional and request_has_role(request, UserType.STUDENT, UserType.PARENT):
            has_student_role = request_has_role(request, UserType.STUDENT)
            has_parent_role = request_has_role(request, UserType.PARENT)
            linked_q = Q()
            if has_student_role:
                linked_q |= Q(user=request.user)
            if has_parent_role:
                linked_q |= Q(
                    guardian_links__school=request.school,
                    guardian_links__guardian__school=request.school,
                    guardian_links__guardian__user=request.user,
                )
            linked_students = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(linked_q)
                .distinct()
                .values("id", "admission_number", "full_name", "class_section_label", "attendance_pct")
            )
            family_students = linked_students
            requested_student_id = (request.query_params.get("student_id") or "").strip()
            requested_adm = (request.query_params.get("admission_number") or "").strip()

            scoped_linked = linked_students
            if requested_student_id:
                try:
                    req_uuid = uuid.UUID(requested_student_id)
                except ValueError as exc:
                    raise ValidationError({"student_id": "Invalid student_id format."}) from exc
                scoped_linked = [row for row in scoped_linked if row["id"] == req_uuid]
                if not scoped_linked:
                    raise PermissionDenied("You do not have access to this student's attendance.")
            if requested_adm:
                scoped_linked = [
                    row for row in scoped_linked
                    if (row["admission_number"] or "").casefold() == requested_adm.casefold()
                ]
                if not scoped_linked:
                    raise PermissionDenied("You do not have access to this student's attendance.")

            if not scoped_linked:
                qs = qs.none()
            else:
                stu_ids = [row["id"] for row in scoped_linked]
                adm_nos = [row["admission_number"] for row in scoped_linked if row["admission_number"]]
                qs = qs.filter(Q(student_id__in=stu_ids) | Q(admission_number__in=adm_nos))
                if adm_nos:
                    family_leaves = list(
                        LeaveApplication.objects.for_school(request.school.id)
                        .for_branch(branch_id)
                        .filter(
                            applicant_type=LeaveApplication.ApplicantType.STUDENT,
                            applicant_code__in=adm_nos,
                        )
                        .order_by("-created_at")[:100]
                    )
        elif not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
            qs = records_for_students(qs, attendance_students(request, "view"))

        dt = request.query_params.get("date")
        if dt:
            qs = qs.filter(attendance_date=dt)
        class_sec = request.query_params.get("class_section")
        if class_sec:
            qs = qs.filter(class_section_label__iexact=class_sec)
        adm_filter = request.query_params.get("admission_number")
        if adm_filter:
            qs = qs.filter(admission_number__iexact=adm_filter.strip())
        payload = StudentAttendanceRecordSerializer(
            qs.order_by("-attendance_date", "-created_at")[:300], many=True
        ).data
        response_data = {"success": True, "data": payload, "results": payload}
        if request_has_role(request, UserType.STUDENT, UserType.PARENT) and not request_has_role(
            request,
            UserType.TEACHER,
            UserType.SCHOOL_EXECUTIVE,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            response_data["students"] = [
                {
                    "id": str(row["id"]),
                    "admission_number": row["admission_number"],
                    "full_name": row["full_name"],
                    "class_section_label": row["class_section_label"],
                    "attendance_pct": str(row["attendance_pct"]),
                }
                for row in family_students
            ]
            response_data["leaves"] = LeaveApplicationSerializer(family_leaves, many=True).data
        return Response(response_data)


class AttendanceCorrectionListView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = AttendanceCorrectionLogSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            AttendanceCorrectionLog.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("record")
        )
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
            scoped_students = attendance_students(request, "view")
            qs = qs.filter(
                Q(record__student_id__in=scoped_students.values("id"))
                | Q(
                    record__student__isnull=True,
                    record__admission_number__in=scoped_students.values("admission_number"),
                )
            )

        student_param = (request.query_params.get("student") or "").strip()
        if student_param:
            try:
                student_uuid = uuid.UUID(student_param)
                qs = qs.filter(Q(record__student_id=student_uuid) | Q(record__admission_number=student_param))
            except ValueError:
                qs = qs.filter(record__admission_number__iexact=student_param)

        adm_param = (request.query_params.get("admission_number") or "").strip()
        if adm_param:
            qs = qs.filter(record__admission_number__iexact=adm_param)

        dt = (request.query_params.get("date") or "").strip()
        if dt:
            qs = qs.filter(record__attendance_date=dt)

        start = (request.query_params.get("start") or "").strip()
        if start:
            qs = qs.filter(record__attendance_date__gte=start)

        end = (request.query_params.get("end") or "").strip()
        if end:
            qs = qs.filter(record__attendance_date__lte=end)

        class_sec = (request.query_params.get("class_section") or "").strip()
        if class_sec:
            qs = qs.filter(record__class_section_label__iexact=class_sec)

        logs = list(qs[:300])
        payload = AttendanceCorrectionLogSerializer(
            logs, many=True, context={"actor_names": _actor_name_map(logs)}
        ).data
        return Response({"success": True, "data": payload, "results": payload})


class StaffAbsenceReportParams(serializers.Serializer):
    start = serializers.DateField(required=False)
    end = serializers.DateField(required=False)
    department = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    status = serializers.ChoiceField(
        choices=[("pending", "Pending"), ("approved", "Approved"), ("rejected", "Rejected")],
        required=False,
        allow_blank=True,
        default="",
    )
    format = serializers.ChoiceField(
        choices=[("json", "JSON"), ("csv", "CSV")],
        required=False,
        default="json",
    )
    staff_id = serializers.UUIDField(required=False)
    employee_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")


class CSVRenderer(BaseRenderer):
    media_type = "text/csv"
    format = "csv"

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


class StaffAbsenceReportView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = StaffAbsenceReportParams
    permission_classes = [IsInstitutionalStaffOrAdmin]
    renderer_classes = [JSONRenderer, CSVRenderer]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        raw_params = request.query_params.copy()
        if "status" in raw_params and raw_params["status"]:
            raw_params["status"] = raw_params["status"].lower()
        if "format" in raw_params and raw_params["format"]:
            raw_params["format"] = raw_params["format"].lower()

        params = StaffAbsenceReportParams(data=raw_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data
        start_date = d.get("start")
        end_date = d.get("end")
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError({"end": "End date cannot precede start date."})

        branch_id = getattr(getattr(request, "branch", None), "id", None)
        is_broad_viewer = request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        )

        self_only_user = None
        self_only_membership = None
        if not is_broad_viewer:
            own_profile = (
                StaffProfile.objects.for_school(request.school.id)
                .filter(Q(membership=membership) | Q(user=request.user))
                .only("id", "employee_code")
                .first()
            )
            req_staff_id = d.get("staff_id")
            req_emp_code = (d.get("employee_code") or "").strip()
            if req_staff_id and (own_profile is None or own_profile.id != req_staff_id):
                raise PermissionDenied("Teachers can only view their own absence summary.")
            if req_emp_code and (
                own_profile is None or own_profile.employee_code.casefold() != req_emp_code.casefold()
            ):
                raise PermissionDenied("Teachers can only view their own absence summary.")
            self_only_user = request.user
            self_only_membership = membership

        report = build_staff_absence_report(
            school=request.school,
            branch_id=branch_id,
            start_date=start_date,
            end_date=end_date,
            department=d.get("department", ""),
            status_filter=d.get("status", ""),
            self_only_user=self_only_user,
            self_only_membership=self_only_membership,
        )

        if d.get("format") == "csv":
            buffer = io.StringIO()
            writer = csv.writer(buffer)
            writer.writerow([
                "Employee Code",
                "Staff Name",
                "Department",
                "Designation",
                "Employment Status",
                "Total Leave Days",
                "Approved Count",
                "Pending Count",
                "Rejected Count",
                "Leave Periods",
            ])
            for row in report["staff_summary"]:
                periods = "; ".join(
                    f"{lv['from_date']}..{lv['to_date']} ({lv['status']}, {lv['days_count']}d)"
                    for lv in row["leaves"]
                )
                writer.writerow([
                    _safe_csv_cell(row["employee_code"]),
                    _safe_csv_cell(row["staff_name"]),
                    _safe_csv_cell(row["department_name"]),
                    _safe_csv_cell(row["designation_title"]),
                    _safe_csv_cell(row["employment_status"]),
                    row["total_leave_days"],
                    row["approved_count"],
                    row["pending_count"],
                    row["rejected_count"],
                    _safe_csv_cell(periods),
                ])
            response = HttpResponse(buffer.getvalue(), content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = 'attachment; filename="staff-absences.csv"'
            return response

        return Response({"success": True, "data": report, **report})


def _enforce_attendance_write_scope(request, class_section_label: str, entries: list[dict]) -> None:
    scoped = not request_has_role(
        request,
        UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE)
    writable = attendance_students(request, "create") if scoped else None
    if writable is not None and not writable.exists():
        raise PermissionDenied("Attendance can only be marked for students in your assigned scope.")
    if writable is not None:
        requested = {entry["admission_number"] for entry in entries}
        candidates = writable.filter(admission_number__in=requested)
        labels = {
            number: (label.strip().casefold().removeprefix("class "), f"{grade}-{section}".casefold())
            for number, label, grade, section in candidates.values_list(
                "admission_number", "class_section_label", "current_grade_class__numeric_grade",
                "current_section__name",
            )
        }
        if set(labels) != requested:
            raise PermissionDenied("Attendance can only be marked for students in your assigned scope.")
        requested_class = class_section_label.strip().casefold().removeprefix("class ")
        if any(requested_class not in options for options in labels.values()):
            raise serializers.ValidationError({"class_section_label": "Select the students' assigned class."})


class AttendanceBulkMarkView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = BulkAttendanceMarkSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        scoped = not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE)
        if scoped and not attendance_students(request, "create").exists():
            raise PermissionDenied("Attendance can only be marked for students in your assigned scope.")
        serializer = BulkAttendanceMarkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        _enforce_attendance_write_scope(request, d["class_section_label"], d["entries"])
        records = mark_bulk_student_attendance(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            attendance_date=d["attendance_date"],
            class_section_label=d["class_section_label"],
            entries=d["entries"],
            correction_reason=(d.get("correction_reason") or "").strip() or "Register update",
        )
        payload = StudentAttendanceRecordSerializer(records, many=True).data
        return Response(
            {"success": True, "data": payload, "records": payload},
            status=status.HTTP_200_OK,
        )


class AttendanceSubmitView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = AttendanceSubmitSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = AttendanceSubmitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        _enforce_attendance_write_scope(request, d["class_section_label"], d["entries"])
        submission, records, notification_summary = submit_class_attendance(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            attendance_date=d["attendance_date"],
            class_section_label=d["class_section_label"],
            academic_session=d.get("academic_session", ""),
            entries=d["entries"],
            correction_reason=(d.get("correction_reason") or "").strip() or "Register submitted",
            notify_channels=d["notify_channels"] if "notify_channels" in d else None,
            notify_statuses=d["notify_statuses"] if "notify_statuses" in d else None,
        )
        payload = StudentAttendanceRecordSerializer(records, many=True).data
        return Response(
            {
                "success": True,
                "submission": AttendanceSubmissionSerializer(submission).data,
                "records": payload,
                "data": payload,
                "notification_summary": notification_summary,
            },
            status=status.HTTP_200_OK,
        )


class AttendanceNotifyParentsView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = AttendanceNotifyParentsSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        scoped = not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE)
        writable = attendance_students(request, "create") if scoped else None
        if writable is not None and not writable.exists():
            raise PermissionDenied("Parents can only be notified for students in your assigned scope.")

        serializer = AttendanceNotifyParentsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        branch_id = getattr(getattr(request, "branch", None), "id", None)
        base_qs = Student.objects.for_school(request.school.id).for_branch(branch_id)
        requested_ids = list(dict.fromkeys(d.get("student_ids") or []))
        requested_adms = list(dict.fromkeys(d.get("admission_numbers") or []))

        filter_q = Q()
        if requested_ids:
            filter_q |= Q(id__in=requested_ids)
        if requested_adms:
            filter_q |= Q(admission_number__in=requested_adms)
        students = list(base_qs.filter(filter_q).distinct())

        if writable is not None:
            writable_ids = set(writable.values_list("id", flat=True))
            if not students or any(s.id not in writable_ids for s in students):
                raise PermissionDenied(
                    "Parents can only be notified for students in your assigned scope."
                )
            if requested_ids:
                found_ids = {s.id for s in students}
                if any(rid not in found_ids for rid in requested_ids):
                    raise PermissionDenied(
                        "Parents can only be notified for students in your assigned scope."
                    )
            if requested_adms:
                found_adms = {s.admission_number for s in students}
                if any(adm not in found_adms for adm in requested_adms):
                    raise PermissionDenied(
                        "Parents can only be notified for students in your assigned scope."
                    )

        summary = notify_parents_for_attendance(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            channel=d["channel"],
            students=students,
            attendance_date=d.get("attendance_date"),
            class_section_label=d.get("class_section_label", ""),
            title=d.get("title", ""),
            message_body=d.get("message_body", ""),
        )
        return Response({"success": True, "summary": summary}, status=status.HTTP_200_OK)


class LeaveApplicationListCreateView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = LeaveApplicationSerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = LeaveApplication.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
            qs = qs.filter(
                applicant_type=LeaveApplication.ApplicantType.STUDENT,
                applicant_code__in=attendance_students(request, "view").values("admission_number"),
            )
        payload = LeaveApplicationSerializer(qs.order_by("-created_at")[:200], many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = LeaveApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
            if (
                serializer.validated_data["applicant_type"] != LeaveApplication.ApplicantType.STUDENT
                or not attendance_students(request, "create").filter(
                    admission_number=serializer.validated_data["applicant_code"],
                ).exists()
            ):
                raise PermissionDenied("Leave can only be recorded for students in your assigned scope.")
        leave_app = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = LeaveApplicationSerializer(leave_app).data
        return Response(
            {"success": True, "data": payload, "leave": payload},
            status=status.HTTP_201_CREATED,
        )


class LeaveApplicationDecideView(APIView):
    work_division = WorkDivision.ATTENDANCE
    required_action = "approve"
    serializer_class = LeaveDecisionSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        leaves = LeaveApplication.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
            leaves = leaves.filter(
                applicant_type=LeaveApplication.ApplicantType.STUDENT,
                applicant_code__in=attendance_students(request, "approve").values("admission_number"),
            )
        leave_app = get_object_or_404(
            leaves,
            id=pk,
        )
        serializer = LeaveDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = decide_leave_application(
            leave_app=leave_app,
            actor_membership=membership,
            decision=serializer.validated_data["status"],
            remarks=serializer.validated_data.get("remarks", ""),
        )
        payload = LeaveApplicationSerializer(updated).data
        return Response({"success": True, "data": payload, "leave": payload})


class FamilyLeaveCreateView(APIView):
    """Allow linked students or parents to submit a Pending leave application for themselves."""

    permission_classes = [IsAuthenticatedTenantMember]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(request.branch, "id", None)
        is_student = request_has_role(request, UserType.STUDENT)
        is_parent = request_has_role(request, UserType.PARENT)
        if not (is_student or is_parent):
            raise PermissionDenied("Only linked students or parents can use this endpoint.")

        qs = Student.objects.for_school(request.school.id).for_branch(branch_id)
        if is_student and not is_parent:
            qs = qs.filter(user=request.user)
        elif is_parent and not is_student:
            qs = qs.filter(
                guardian_links__school=request.school,
                guardian_links__guardian__school=request.school,
                guardian_links__guardian__user=request.user,
            ).distinct()
        else:
            qs = qs.filter(
                Q(user=request.user)
                | Q(
                    guardian_links__school=request.school,
                    guardian_links__guardian__school=request.school,
                    guardian_links__guardian__user=request.user,
                )
            ).distinct()

        raw_student_id = request.data.get("student_id")
        requested_student_id = str(raw_student_id).strip() if raw_student_id is not None else ""
        raw_adm = request.data.get("admission_number")
        requested_adm = str(raw_adm).strip() if raw_adm is not None else ""

        if requested_student_id:
            try:
                req_uuid = uuid.UUID(requested_student_id)
            except ValueError as exc:
                raise ValidationError({"student_id": "Invalid student_id format."}) from exc
            student = qs.filter(id=req_uuid).first()
            if not student:
                raise PermissionDenied("You do not have access to submit leave for this student.")
            if requested_adm and (student.admission_number or "").casefold() != requested_adm.casefold():
                raise PermissionDenied("student_id does not match the provided admission_number.")
        elif requested_adm:
            student = qs.filter(admission_number__iexact=requested_adm).first()
            if not student:
                raise PermissionDenied("You do not have access to submit leave for this student.")
        else:
            linked_list = list(qs[:2])
            if not linked_list:
                raise PermissionDenied("No linked student record found for this account.")
            if len(linked_list) > 1:
                raise ValidationError({"student_id": "Please select which child this leave request is for."})
            student = linked_list[0]

        from_date = request.data.get("from_date")
        to_date = request.data.get("to_date") or from_date
        raw_leave_type = request.data.get("leave_type")
        leave_type = (str(raw_leave_type) if raw_leave_type is not None else "Medical Leave").strip()[:60] or "Medical Leave"
        raw_reason = request.data.get("reason")
        reason = (str(raw_reason) if raw_reason is not None else "").strip()
        if not from_date or not reason:
            raise ValidationError({"detail": "From date and reason are required."})

        data = {
            "applicant_type": LeaveApplication.ApplicantType.STUDENT,
            "applicant_code": student.admission_number or str(student.id),
            "applicant_name": student.full_name,
            "class_or_dept": student.class_section_label or "General",
            "leave_type": leave_type,
            "from_date": from_date,
            "to_date": to_date,
            "reason": reason,
            "status": LeaveApplication.Status.PENDING,
        }
        serializer = LeaveApplicationSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        leave_app = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None) or getattr(student, "branch", None),
            created_by_id=membership.user_id,
            status=LeaveApplication.Status.PENDING,
        )
        payload = LeaveApplicationSerializer(leave_app).data
        return Response(
            {"success": True, "data": payload, "leave": payload},
            status=status.HTTP_201_CREATED,
        )
