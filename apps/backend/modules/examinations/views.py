from decimal import Decimal
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import HasWorkDivisionAccess, IsInstitutionalStaffOrAdmin, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from modules.students.models import Student
from platform_services.audit.services import record_audit_event
from .models import ExaminationCycle, StudentExamMark
from .teacher_scope import (
    filter_marks_for_teacher,
    get_teacher_subject_scope,
    is_teacher_only,
    teacher_can_edit_mark,
)


class ExaminationCycleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExaminationCycle
        fields = [
            "id",
            "academic_session",
            "code",
            "name",
            "term_label",
            "start_date",
            "end_date",
            "weightage_pct",
            "is_marks_locked",
            "is_published",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise ValidationError({"end_date": "End date cannot be earlier than start date."})
        weightage = attrs.get("weightage_pct", getattr(self.instance, "weightage_pct", 50))
        if weightage is not None and (weightage < 0 or weightage > 100):
            raise ValidationError({"weightage_pct": "Weightage must be between 0 and 100."})
        return attrs


class StudentExamMarkSerializer(serializers.ModelSerializer):
    examination_name = serializers.CharField(source="examination.name", read_only=True, default="")
    examination_term = serializers.CharField(source="examination.term_label", read_only=True, default="")
    examination_status = serializers.CharField(source="examination.status", read_only=True, default="")
    examination_start_date = serializers.DateField(source="examination.start_date", read_only=True, allow_null=True)

    class Meta:
        model = StudentExamMark
        fields = [
            "id",
            "examination",
            "examination_name",
            "examination_term",
            "examination_status",
            "examination_start_date",
            "student",
            "admission_number",
            "student_name",
            "class_section_label",
            "subject_code",
            "subject_name",
            "theory_marks",
            "max_theory_marks",
            "practical_marks",
            "max_practical_marks",
            "total_marks",
            "max_total_marks",
            "grade",
            "is_absent",
            "is_locked",
            "remarks",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "examination_name",
            "examination_term",
            "examination_status",
            "examination_start_date",
            "total_marks",
            "created_at",
        ]
        validators = []

    def validate(self, attrs):
        is_absent = attrs.get("is_absent", False)
        th = Decimal(str(attrs.get("theory_marks", Decimal("0.00"))))
        max_th = Decimal(str(attrs.get("max_theory_marks", Decimal("80.00"))))
        pr = Decimal(str(attrs.get("practical_marks", Decimal("0.00"))))
        max_pr = Decimal(str(attrs.get("max_practical_marks", Decimal("20.00"))))
        max_tot = Decimal(str(attrs.get("max_total_marks", max_th + max_pr)))

        if max_th < 0 or max_pr < 0 or max_tot <= 0:
            raise ValidationError({"max_total_marks": "Maximum marks must be positive."})
        if th < 0 or pr < 0:
            raise ValidationError({"theory_marks": "Obtained marks cannot be negative."})
        if not is_absent:
            if th > max_th:
                raise ValidationError({"theory_marks": f"Theory marks cannot exceed {max_th}."})
            if pr > max_pr:
                raise ValidationError({"practical_marks": f"Practical marks cannot exceed {max_pr}."})
            if th + pr > max_tot:
                raise ValidationError({"total_marks": f"Total marks cannot exceed {max_tot}."})
        return attrs


class LockCycleSerializer(serializers.Serializer):
    locked = serializers.BooleanField(default=True)
    publish = serializers.BooleanField(required=False, allow_null=True, default=None)

    def validate(self, attrs):
        if attrs.get("publish") is True and not attrs.get("locked", True):
            raise ValidationError(
                {"publish": "Examination marks must be locked before publishing results."}
            )
        return attrs


class ExaminationCycleListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    serializer_class = ExaminationCycleSerializer

    permission_classes = [HasWorkDivisionAccess]

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id).order_by("-start_date")[:100]
        payload = ExaminationCycleSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        serializer = ExaminationCycleSerializer(data=request.data)
        serializer.fields["academic_session"].queryset = (
            serializer.fields["academic_session"].queryset.for_school(request.school.id).for_branch(branch_id)
        )
        serializer.is_valid(raise_exception=True)
        code = serializer.validated_data["code"].strip()
        if ExaminationCycle.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(
                message=f"Examination cycle with code '{code}' already exists in this school.",
                code="DUPLICATE_EXAM_CODE",
                errors={"code": ["This examination code already exists."]},
            )
        cycle = serializer.save(
            school=request.school,
            branch=branch,
            created_by_id=membership.user_id,
        )
        payload = ExaminationCycleSerializer(cycle).data
        return Response({"success": True, "data": payload, "cycle": payload}, status=status.HTTP_201_CREATED)


class ExaminationCycleLockView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    required_action = "approve"
    serializer_class = LockCycleSerializer
    permission_classes = [HasWorkDivisionAccess]

    @transaction.atomic
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_for_update(),
            id=pk,
        )
        serializer = LockCycleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        locked = serializer.validated_data["locked"]
        publish = serializer.validated_data.get("publish")

        cycle.is_marks_locked = locked
        if publish is True:
            cycle.is_published = True
            cycle.status = ExaminationCycle.Status.PUBLISHED
            cycle.marks.update(is_locked=True)
        elif publish is False or (not locked and cycle.is_published):
            cycle.is_published = False
            if cycle.status == ExaminationCycle.Status.PUBLISHED:
                cycle.status = ExaminationCycle.Status.EVALUATION
            if not locked:
                cycle.marks.update(is_locked=False)
        elif locked:
            cycle.marks.update(is_locked=True)
        else:
            cycle.marks.update(is_locked=False)

        cycle.updated_by_id = membership.user_id
        cycle.save(update_fields=["is_marks_locked", "is_published", "status", "updated_by_id", "updated_at"])

        action_name = (
            "EXAM_RESULTS_PUBLISHED"
            if publish is True
            else ("EXAM_MARKS_LOCKED" if locked else "EXAM_MARKS_UNLOCKED")
        )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Exams",
            action=action_name,
            target_type="ExaminationCycle",
            target_id=str(cycle.id),
            metadata={"code": cycle.code, "locked": locked, "is_published": cycle.is_published},
        )
        payload = ExaminationCycleSerializer(cycle).data
        return Response({"success": True, "data": payload, "cycle": payload})


class StudentExamMarkListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    serializer_class = StudentExamMarkSerializer

    permission_classes = [HasWorkDivisionAccess]

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [IsInstitutionalStaffOrAdmin()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            StudentExamMark.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("examination", "student")
        )
        if is_teacher_only(request):
            scope = get_teacher_subject_scope(request.school, branch_id, membership, request.user)
            include_ct = request.query_params.get("scope") == "analytics"
            qs = filter_marks_for_teacher(qs, scope, include_class_teacher=include_ct)
        exam_id = request.query_params.get("examination")
        if exam_id:
            qs = qs.filter(examination_id=exam_id)
        adm_no = request.query_params.get("admission_number")
        if adm_no:
            qs = qs.filter(admission_number=adm_no)
        qs = qs.order_by("-examination__start_date", "class_section_label", "student_name", "subject_name")[:500]
        payload = StudentExamMarkSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        serializer = StudentExamMarkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if is_teacher_only(request):
            scope = get_teacher_subject_scope(request.school, branch_id, membership, request.user)
            if not teacher_can_edit_mark(
                scope,
                d.get("class_section_label", ""),
                d.get("subject_name", ""),
                d.get("subject_code", ""),
            ):
                raise PermissionDenied(
                    "Teachers can only enter marks for their assigned classes and subjects."
                )
        exam = ExaminationCycle.objects.select_for_update().get(pk=d["examination"].pk)
        if exam.school_id != request.school.id:
            raise ConflictError(message="Examination cycle belongs to another school.", code="CROSS_SCHOOL_FORBIDDEN")
        if branch_id is not None and exam.branch_id is not None and exam.branch_id != branch_id:
            raise ConflictError(message="Examination cycle belongs to another branch.", code="CROSS_BRANCH_FORBIDDEN")
        if exam.is_marks_locked:
            raise ConflictError(
                message=f"Marks entry for examination '{exam.name}' is locked.",
                code="MARKS_LOCKED",
            )

        adm_no = d["admission_number"].strip()
        existing = StudentExamMark.objects.select_for_update().filter(
            examination=exam,
            admission_number=adm_no,
            subject_code=d["subject_code"],
        ).first()
        if existing and existing.is_locked:
            raise ConflictError(
                message="Individual student mark entry is locked.",
                code="MARKS_LOCKED",
            )

        student_obj = d.get("student")
        if student_obj is not None:
            if student_obj.school_id != request.school.id:
                raise ConflictError(message="Student belongs to another school.", code="CROSS_SCHOOL_FORBIDDEN")
            if branch_id is not None and student_obj.branch_id is not None and student_obj.branch_id != branch_id:
                raise ConflictError(message="Student belongs to another branch.", code="CROSS_BRANCH_FORBIDDEN")
        else:
            student_obj = (
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(admission_number=adm_no)
                .first()
            )

        is_absent = d.get("is_absent", False)
        th = Decimal("0.00") if is_absent else Decimal(str(d.get("theory_marks", 0)))
        pr = Decimal("0.00") if is_absent else Decimal(str(d.get("practical_marks", 0)))
        total = th + pr

        mark_obj, _ = StudentExamMark.objects.update_or_create(
            school=request.school,
            examination=exam,
            admission_number=adm_no,
            subject_code=d["subject_code"],
            defaults={
                "branch": branch,
                "created_by_id": membership.user_id,
                "updated_by_id": membership.user_id,
                "student": student_obj,
                "student_name": d["student_name"],
                "class_section_label": d.get("class_section_label", "10-A"),
                "subject_name": d["subject_name"],
                "theory_marks": th,
                "max_theory_marks": d.get("max_theory_marks", Decimal("80.00")),
                "practical_marks": pr,
                "max_practical_marks": d.get("max_practical_marks", Decimal("20.00")),
                "total_marks": total,
                "max_total_marks": d.get("max_total_marks", Decimal("100.00")),
                "grade": d.get("grade", "A1"),
                "is_absent": is_absent,
                "remarks": d.get("remarks", ""),
            },
        )
        payload = StudentExamMarkSerializer(mark_obj).data
        return Response({"success": True, "data": payload, "mark": payload}, status=status.HTTP_201_CREATED)
