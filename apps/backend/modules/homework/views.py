from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    effective_roles,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.students.models import Student
from .models import HomeworkAssignment, HomeworkSubmission


def _class_section_variants(labels) -> set[str]:
    variants: set[str] = set()
    for raw in labels:
        cleaned = (raw or "").strip()
        if not cleaned:
            continue
        variants.add(cleaned)
        if cleaned.lower().startswith("class "):
            stripped = cleaned[6:].strip()
            if stripped:
                variants.add(stripped)
        else:
            variants.add(f"Class {cleaned}")
    return variants


def _class_section_q(labels) -> Q:
    variants = _class_section_variants(labels)
    q = Q()
    for v in variants:
        q |= Q(class_section_label__iexact=v)
    return q


def _class_matches(hw_label: str, student_labels) -> bool:
    target = (hw_label or "").strip().lower()
    if not target:
        return False
    return target in {v.lower() for v in _class_section_variants(student_labels)}


def _sync_assignment_counts(hw: HomeworkAssignment) -> None:
    submitted_cnt = hw.submissions.exclude(status=HomeworkSubmission.Status.PENDING).count()
    evaluated_cnt = hw.submissions.filter(status=HomeworkSubmission.Status.GRADED).count()
    hw.submitted_count = submitted_cnt
    hw.evaluated_count = evaluated_cnt
    hw.save(update_fields=["submitted_count", "evaluated_count", "updated_at"])


class HomeworkAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = HomeworkAssignment
        fields = [
            "id",
            "assignment_code",
            "title",
            "description",
            "class_section_label",
            "subject_name",
            "teacher_name",
            "assigned_date",
            "due_date",
            "max_marks",
            "submission_type",
            "total_students",
            "submitted_count",
            "evaluated_count",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        assigned = attrs.get("assigned_date", getattr(self.instance, "assigned_date", None))
        due = attrs.get("due_date", getattr(self.instance, "due_date", None))
        if assigned and due and due < assigned:
            raise ValidationError({"due_date": "Due date cannot be earlier than assigned date."})
        max_marks = attrs.get("max_marks", getattr(self.instance, "max_marks", 20))
        if max_marks is not None and max_marks < 1:
            raise ValidationError({"max_marks": "Maximum marks must be at least 1."})
        return attrs


class HomeworkSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = HomeworkSubmission
        fields = [
            "id",
            "assignment",
            "student",
            "admission_number",
            "student_name",
            "status",
            "marks_obtained",
            "grade_label",
            "teacher_feedback",
            "attachment_url",
            "created_at",
        ]
        read_only_fields = ["id", "assignment", "created_at"]


class StudentHomeworkSubmitSerializer(serializers.Serializer):
    admission_number = serializers.CharField(max_length=50, required=False, allow_blank=True)
    student_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    attachment_url = serializers.URLField(required=False, allow_blank=True, default="")


class HomeworkAssignmentListCreateView(APIView):
    work_division = WorkDivision.HOMEWORK
    serializer_class = HomeworkAssignmentSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = HomeworkAssignment.objects.for_school(request.school.id).for_branch(branch_id)

        if request_has_role(request, UserType.STUDENT):
            labels = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(user=request.user, status=Student.Status.ACTIVE)
                .values_list("class_section_label", flat=True)
            )
            labels = [lbl for lbl in labels if lbl]
            if not labels:
                qs = qs.none()
            else:
                qs = qs.filter(_class_section_q(labels)).exclude(status=HomeworkAssignment.Status.DRAFT)
        elif request_has_role(request, UserType.PARENT):
            labels = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(
                    guardian_links__school=request.school,
                    guardian_links__guardian__school=request.school,
                    guardian_links__guardian__user=request.user,
                )
                .distinct()
                .values_list("class_section_label", flat=True)
            )
            labels = [lbl for lbl in labels if lbl]
            if not labels:
                qs = qs.none()
            else:
                qs = qs.filter(_class_section_q(labels)).exclude(status=HomeworkAssignment.Status.DRAFT)

        elif UserType.TEACHER in effective_roles(request) and not request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
        ):
            teacher_name = (getattr(request.user, "full_name", "") or "").strip()
            staff_q = Q(created_by_id=membership.user_id)
            if teacher_name:
                staff_q |= Q(teacher_name__iexact=teacher_name)
            qs = qs.filter(staff_q)

        class_sec = request.query_params.get("class_section")
        if class_sec:
            qs = qs.filter(class_section_label__iexact=class_sec)
        payload = HomeworkAssignmentSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = HomeworkAssignmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hw = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = HomeworkAssignmentSerializer(hw).data
        return Response({"success": True, "data": payload, "assignment": payload}, status=status.HTTP_201_CREATED)


class HomeworkAssignmentDetailView(APIView):
    work_division = WorkDivision.HOMEWORK
    serializer_class = HomeworkAssignmentSerializer
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        hw = get_object_or_404(
            HomeworkAssignment.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        serializer = HomeworkAssignmentSerializer(hw, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        hw = serializer.save(updated_by_id=membership.user_id)
        payload = HomeworkAssignmentSerializer(hw).data
        return Response({"success": True, "data": payload, "assignment": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        hw = get_object_or_404(
            HomeworkAssignment.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        hw.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class HomeworkSubmissionListCreateView(APIView):
    work_division = WorkDivision.HOMEWORK
    serializer_class = HomeworkSubmissionSerializer
    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        hw = get_object_or_404(
            HomeworkAssignment.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )

        if request_has_role(request, UserType.STUDENT):
            linked = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(user=request.user, status=Student.Status.ACTIVE)
            )
            if not linked or hw.status == HomeworkAssignment.Status.DRAFT or not _class_matches(
                hw.class_section_label, [s.class_section_label for s in linked]
            ):
                raise PermissionDenied("You do not have permission to view submissions for this assignment.")
            stu_ids = [s.id for s in linked]
            adm_nos = [s.admission_number for s in linked]
            qs = hw.submissions.filter(Q(student_id__in=stu_ids) | Q(admission_number__in=adm_nos))
        elif request_has_role(request, UserType.PARENT):
            linked = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(
                    guardian_links__school=request.school,
                    guardian_links__guardian__school=request.school,
                    guardian_links__guardian__user=request.user,
                )
                .distinct()
            )
            if not linked or hw.status == HomeworkAssignment.Status.DRAFT or not _class_matches(
                hw.class_section_label, [s.class_section_label for s in linked]
            ):
                raise PermissionDenied("You do not have permission to view submissions for this assignment.")
            stu_ids = [s.id for s in linked]
            adm_nos = [s.admission_number for s in linked]
            qs = hw.submissions.filter(Q(student_id__in=stu_ids) | Q(admission_number__in=adm_nos))
        else:
            if not HasWorkDivisionAccess().has_permission(request, self):
                raise PermissionDenied("Homework work-division access is required.")
            qs = hw.submissions.all()

        payload = HomeworkSubmissionSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        hw = get_object_or_404(
            HomeworkAssignment.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_for_update(),
            id=pk,
        )

        if request_has_role(request, UserType.PARENT):
            raise PermissionDenied("Parents cannot submit or grade homework assignments.")

        if request_has_role(request, UserType.STUDENT):
            linked_students = list(
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(user=request.user, status=Student.Status.ACTIVE)[:2]
            )
            if len(linked_students) != 1:
                raise PermissionDenied("No active student profile is linked to this account in the active branch.")
            student_obj = linked_students[0]

            if hw.status == HomeworkAssignment.Status.DRAFT:
                raise PermissionDenied("Draft assignments are not open for submission.")
            if hw.status == HomeworkAssignment.Status.CLOSED:
                raise ValidationError({"status": "This homework assignment is closed for submissions."})
            if not _class_matches(hw.class_section_label, [student_obj.class_section_label]):
                raise PermissionDenied("You can only submit homework assigned to your class.")

            # Prevent students from tampering with grading fields or other students' submissions
            req_data = request.data if isinstance(request.data, dict) else {}
            supplied_adm = str(req_data.get("admission_number") or "").strip()
            if supplied_adm and supplied_adm != student_obj.admission_number:
                raise PermissionDenied("Students can only submit their own homework.")
            if (
                req_data.get("marks_obtained") not in (None, "")
                or req_data.get("grade_label") not in (None, "")
                or req_data.get("teacher_feedback") not in (None, "")
                or str(req_data.get("status") or "").strip().lower() == HomeworkSubmission.Status.GRADED.lower()
            ):
                raise PermissionDenied("Students cannot grade homework submissions.")

            submit_ser = StudentHomeworkSubmitSerializer(data=req_data)
            submit_ser.is_valid(raise_exception=True)

            existing = HomeworkSubmission.objects.select_for_update().filter(
                school=request.school,
                assignment=hw,
                admission_number=student_obj.admission_number,
            ).first()
            if existing and existing.status == HomeworkSubmission.Status.GRADED:
                raise ConflictError(
                    message="This homework submission has already been graded and cannot be modified.",
                    code="SUBMISSION_ALREADY_GRADED",
                )

            sub_status = (
                HomeworkSubmission.Status.LATE
                if hw.due_date and timezone.localdate() > hw.due_date
                else HomeworkSubmission.Status.SUBMITTED
            )
            sub, _ = HomeworkSubmission.objects.update_or_create(
                school=request.school,
                assignment=hw,
                admission_number=student_obj.admission_number,
                defaults={
                    "branch": branch,
                    "created_by_id": membership.user_id,
                    "updated_by_id": membership.user_id,
                    "student": student_obj,
                    "student_name": student_obj.full_name,
                    "status": sub_status,
                    "marks_obtained": None,
                    "grade_label": "",
                    "teacher_feedback": "",
                    "attachment_url": submit_ser.validated_data.get("attachment_url", ""),
                },
            )
            _sync_assignment_counts(hw)
            payload = HomeworkSubmissionSerializer(sub).data
            return Response({"success": True, "data": payload, "submission": payload}, status=status.HTTP_201_CREATED)

        # Institutional staff/admin grading or recording submissions
        if not HasWorkDivisionAccess().has_permission(request, self):
            raise PermissionDenied("Homework work-division access is required.")

        serializer = HomeworkSubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        marks_obtained = d.get("marks_obtained")
        if marks_obtained is not None and marks_obtained > hw.max_marks:
            raise ValidationError(
                {"marks_obtained": f"Marks obtained cannot exceed maximum marks ({hw.max_marks})."}
            )

        adm_no = d["admission_number"].strip()
        student_obj = d.get("student")
        if student_obj is not None:
            if student_obj.school_id != request.school.id:
                raise ConflictError(
                    message="Student belongs to another school.",
                    code="CROSS_SCHOOL_FORBIDDEN",
                )
            if branch_id is not None and student_obj.branch_id is not None and student_obj.branch_id != branch_id:
                raise ConflictError(
                    message="Student belongs to another branch.",
                    code="CROSS_BRANCH_FORBIDDEN",
                )
        else:
            student_obj = (
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(admission_number=adm_no)
                .first()
            )

        sub, _ = HomeworkSubmission.objects.update_or_create(
            school=request.school,
            assignment=hw,
            admission_number=adm_no,
            defaults={
                "branch": branch,
                "created_by_id": membership.user_id,
                "updated_by_id": membership.user_id,
                "student": student_obj,
                "student_name": d.get("student_name") or (student_obj.full_name if student_obj else adm_no),
                "status": d.get("status", HomeworkSubmission.Status.GRADED),
                "marks_obtained": marks_obtained,
                "grade_label": d.get("grade_label", "A"),
                "teacher_feedback": d.get("teacher_feedback", ""),
                "attachment_url": d.get("attachment_url", ""),
            },
        )
        _sync_assignment_counts(hw)
        payload = HomeworkSubmissionSerializer(sub).data
        return Response({"success": True, "data": payload, "submission": payload}, status=status.HTTP_201_CREATED)
