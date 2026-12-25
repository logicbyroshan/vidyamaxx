from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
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
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.students.models import Student
from .models import AttendanceCorrectionLog, LeaveApplication, StudentAttendanceRecord
from .selectors import attendance_students, records_for_students
from .services import decide_leave_application, mark_bulk_student_attendance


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
    check_in_time = serializers.CharField(max_length=25, required=False, default="07:50 AM")
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class BulkAttendanceMarkSerializer(serializers.Serializer):
    attendance_date = serializers.DateField(default=timezone.localdate)
    class_section_label = serializers.CharField(max_length=40, default="10-A")
    correction_reason = serializers.CharField(max_length=255, required=False, default="Register update")
    entries = BulkAttendanceEntrySerializer(many=True, allow_empty=False)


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


class LeaveDecisionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[("Approved", "Approved"), ("Rejected", "Rejected")])
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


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
        roster = attendance_students(request, "view").filter(status=Student.Status.ACTIVE)
        classes = list(roster.exclude(class_section_label="").order_by("class_section_label")
                       .values_list("class_section_label", flat=True).distinct())
        requested_class = params.validated_data.get("class_section")
        selected_class = requested_class if requested_class in classes else next(iter(classes), None)
        students = roster.filter(class_section_label=selected_class).order_by("current_roll_number", "full_name", "id")
        attendance = StudentAttendanceRecord.objects.for_school(request.school.id).for_branch(
            getattr(request.branch, "id", None),
        ).filter(attendance_date=day)
        recorded = {
            record.admission_number: record
            for record in records_for_students(attendance, students)
        }
        writable = set(attendance_students(request, "create").filter(
            class_section_label=selected_class,
        ).values_list("id", flat=True))
        rows = []
        for student in students:
            record = recorded.get(student.admission_number)
            rows.append({
                "id": student.id,
                "admission_number": student.admission_number,
                "student_name": student.full_name,
                "roll_number": student.current_roll_number,
                "class_section_label": student.class_section_label,
                "status": record.status if record else None,
                "check_in_time": record.check_in_time if record else "",
                "can_mark": student.pk in writable and not (record and record.is_locked),
            })
        return Response({"classes": classes, "class_section": selected_class, "results": rows})


class AttendanceDossierView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = StudentAttendanceRecordSerializer

    def get(self, request, pk):
        students = attendance_students(request, "view").filter(pk=pk)
        student = get_object_or_404(students)
        branch_id = getattr(request.branch, "id", None)
        records = StudentAttendanceRecord.objects.for_school(request.school.id).for_branch(branch_id)
        leaves = []
        if not (
            UserType.TEACHER in effective_roles(request)
            and not request_has_role(
                request,
                UserType.SCHOOL_ADMIN,
                UserType.SCHOOL_EXECUTIVE,
                UserType.PLATFORM_ADMIN,
                UserType.PLATFORM_EXECUTIVE,
            )
        ):
            leaves = list(LeaveApplication.objects.for_school(request.school.id).for_branch(branch_id).filter(
                applicant_type=LeaveApplication.ApplicantType.STUDENT, applicant_code=student.admission_number,
            )[:100])
        return Response({
            "records": StudentAttendanceRecordSerializer(records_for_students(records, students)[:150], many=True).data,
            "leaves": LeaveApplicationSerializer(leaves, many=True).data,
        })


class AttendanceRecordListView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = StudentAttendanceRecordSerializer
    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = StudentAttendanceRecord.objects.for_school(request.school.id).for_branch(branch_id)

        if request_has_role(request, UserType.STUDENT):
            linked_students = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(user=request.user)
                .values_list("id", "admission_number")
            )
            if not linked_students:
                qs = qs.none()
            else:
                stu_ids = [row[0] for row in linked_students]
                adm_nos = [row[1] for row in linked_students if row[1]]
                qs = qs.filter(Q(student_id__in=stu_ids) | Q(admission_number__in=adm_nos))
        elif request_has_role(request, UserType.PARENT):
            linked_students = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(
                    guardian_links__school=request.school,
                    guardian_links__guardian__school=request.school,
                    guardian_links__guardian__user=request.user,
                )
                .distinct()
                .values_list("id", "admission_number")
            )
            if not linked_students:
                qs = qs.none()
            else:
                stu_ids = [row[0] for row in linked_students]
                adm_nos = [row[1] for row in linked_students if row[1]]
                qs = qs.filter(Q(student_id__in=stu_ids) | Q(admission_number__in=adm_nos))
        elif not request_has_role(
            request,
            UserType.SCHOOL_ADMIN,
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
        payload = StudentAttendanceRecordSerializer(qs[:300], many=True).data
        return Response({"success": True, "data": payload, "results": payload})


class AttendanceBulkMarkView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = BulkAttendanceMarkSerializer
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        scoped = not request_has_role(
            request,
            UserType.SCHOOL_ADMIN,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE)
        writable = attendance_students(request, "create") if scoped else None
        if writable is not None and not writable.exists():
            raise PermissionDenied("Attendance can only be marked for students in your assigned scope.")
        serializer = BulkAttendanceMarkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if writable is not None:
            requested = {entry["admission_number"] for entry in d["entries"]}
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
            requested_class = d["class_section_label"].strip().casefold().removeprefix("class ")
            if any(requested_class not in options for options in labels.values()):
                raise serializers.ValidationError({"class_section_label": "Select the students' assigned class."})
        records = mark_bulk_student_attendance(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            attendance_date=d["attendance_date"],
            class_section_label=d["class_section_label"],
            entries=d["entries"],
            correction_reason=d.get("correction_reason", "Register update"),
        )
        payload = StudentAttendanceRecordSerializer(records, many=True).data
        return Response(
            {"success": True, "data": payload, "records": payload},
            status=status.HTTP_200_OK,
        )


class LeaveApplicationListCreateView(APIView):
    work_division = WorkDivision.ATTENDANCE
    serializer_class = LeaveApplicationSerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = LeaveApplication.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ) and request_has_role(request, UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
            qs = qs.filter(
                applicant_type=LeaveApplication.ApplicantType.STUDENT,
                applicant_code__in=attendance_students(request, "view").values("admission_number"),
            )
        payload = LeaveApplicationSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = LeaveApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN,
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
            UserType.SCHOOL_ADMIN,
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
