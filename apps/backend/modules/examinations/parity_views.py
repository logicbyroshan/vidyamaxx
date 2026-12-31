"""
Parity API views for Examinations:
- Grade Remarks Master
- Result Divisions Master
- Result Types Master
- Configurable Result Formulas
- Exam Paper Scheme & Copy Prior Exam Setup (atomic + dry-run)
- Result-Wise Attendance Entry (single + bulk upsert)
- Exam Health Entry (single + bulk upsert with auto BMI)
- Per-Student Result Remarks (single + bulk upsert)
- Editable Document Templates (hall_ticket, date_sheet, consolidated_results)
- Consolidated Result Processing / Runs & Dynamic Consolidation
- Admin Batch Admit Cards generator/preview
"""

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import HasWorkDivisionAccess, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from modules.students.models import Student
from .models import (
    ConsolidatedResultRun,
    ExamDateSheetEntry,
    ExamDocumentTemplate,
    ExamHealthEntry,
    ExaminationCycle,
    ExamPaperScheme,
    ExamSeat,
    GradeRemark,
    ResultDivision,
    ResultFormula,
    ResultType,
    ResultWiseAttendance,
    StudentResultRemark,
)
from .parity_services import (
    calculate_consolidation,
    copy_prior_exam_setup,
    validate_formula_components,
)


def _calc_bmi(height_cm, weight_kg):
    if height_cm in (None, "") or weight_kg in (None, ""):
        return None
    h = Decimal(str(height_cm))
    w = Decimal(str(weight_kg))
    if h <= 0 or w <= 0:
        return None
    h_m = h / Decimal("100")
    return (w / (h_m * h_m)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# ─── Serializers ──────────────────────────────────────────────────────────────

class GradeRemarkSerializer(serializers.ModelSerializer):
    class Meta:
        model = GradeRemark
        fields = ["id", "code", "grade_label", "remark_text", "description", "sort_order", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]


class ResultDivisionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ResultDivision
        fields = ["id", "code", "name", "min_pct", "max_pct", "sort_order", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        lo = attrs.get("min_pct", getattr(self.instance, "min_pct", Decimal("0")))
        hi = attrs.get("max_pct", getattr(self.instance, "max_pct", Decimal("100")))
        if lo < 0 or hi > 100 or lo > hi:
            raise ValidationError({"min_pct": "Must satisfy 0 <= min_pct <= max_pct <= 100."})
        return attrs


class ResultTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ResultType
        fields = ["id", "code", "name", "description", "sort_order", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]


class ResultFormulaSerializer(serializers.ModelSerializer):
    result_type_name = serializers.CharField(source="result_type.name", read_only=True, default="")

    class Meta:
        model = ResultFormula
        fields = [
            "id",
            "code",
            "name",
            "result_type",
            "result_type_name",
            "components_json",
            "aggregation_mode",
            "best_of_count",
            "passing_pct",
            "rounding_mode",
            "description",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class ExamPaperSchemeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamPaperScheme
        fields = [
            "id",
            "examination",
            "class_section_label",
            "subject_code",
            "subject_name",
            "max_theory_marks",
            "max_practical_marks",
            "pass_marks",
            "sort_order",
        ]
        read_only_fields = ["id", "examination"]


class ResultWiseAttendanceSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section_label = serializers.CharField(source="student.class_section_label", read_only=True)

    class Meta:
        model = ResultWiseAttendance
        fields = [
            "id",
            "examination",
            "student",
            "student_name",
            "admission_number",
            "class_section_label",
            "present_days",
            "total_working_days",
            "attendance_pct",
            "remarks",
        ]
        read_only_fields = ["id", "attendance_pct"]
        validators = []


class ExamHealthEntrySerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section_label = serializers.CharField(source="student.class_section_label", read_only=True)

    class Meta:
        model = ExamHealthEntry
        fields = [
            "id",
            "examination",
            "student",
            "student_name",
            "admission_number",
            "class_section_label",
            "height_cm",
            "weight_kg",
            "bmi",
            "vision_left",
            "vision_right",
            "dental_status",
            "blood_group",
            "remarks",
        ]
        read_only_fields = ["id", "bmi"]
        validators = []


class StudentResultRemarkSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section_label = serializers.CharField(source="student.class_section_label", read_only=True)
    grade_remark_text = serializers.CharField(source="grade_remark.remark_text", read_only=True, default="")
    grade_remark_code = serializers.CharField(source="grade_remark.code", read_only=True, default="")

    class Meta:
        model = StudentResultRemark
        fields = [
            "id",
            "examination",
            "student",
            "student_name",
            "admission_number",
            "class_section_label",
            "grade_remark",
            "grade_remark_code",
            "grade_remark_text",
            "custom_remark",
            "conduct_label",
            "promoted_to",
        ]
        read_only_fields = ["id"]
        validators = []


class ExamDocumentTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamDocumentTemplate
        fields = [
            "id",
            "template_type",
            "name",
            "header_text",
            "footer_text",
            "instructions_text",
            "show_logo",
            "show_photo",
            "show_instructions",
            "show_signatures",
            "fields_json",
            "layout_json",
            "is_default",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_at"]


class ConsolidatedResultRunSerializer(serializers.ModelSerializer):
    result_type_name = serializers.CharField(source="result_type.name", read_only=True, default="")
    formula_name = serializers.CharField(source="formula.name", read_only=True, default="")

    class Meta:
        model = ConsolidatedResultRun
        fields = [
            "id",
            "code",
            "name",
            "result_type",
            "result_type_name",
            "formula",
            "formula_name",
            "class_section_label",
            "components_json",
            "passing_pct",
            "results_json",
            "summary_json",
            "is_published",
            "computed_at",
        ]
        read_only_fields = ["id", "results_json", "summary_json", "computed_at"]


# ─── Generic helpers for simple school-scoped masters ────────────────────────

def _list_create_master(view, request, model, serializer_cls, code_err):
    if request.method == "GET":
        resolve_user_tenant_context(request, require_school=True)
        qs = model.objects.for_school(request.school.id)
        if request.query_params.get("active_only") in ("true", "1"):
            qs = qs.filter(is_active=True)
        data = serializer_cls(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    membership = resolve_user_tenant_context(request, require_school=True)
    ser = serializer_cls(data=request.data)
    ser.is_valid(raise_exception=True)
    code = ser.validated_data["code"].strip().upper()
    if model.objects.filter(school=request.school, code=code).exists():
        raise ConflictError(message=f"Code '{code}' already exists.", code=code_err)
    obj = ser.save(
        school=request.school,
        branch=getattr(request, "branch", None),
        code=code,
        created_by_id=membership.user_id,
    )
    return Response({"success": True, "data": serializer_cls(obj).data}, status=status.HTTP_201_CREATED)


def _detail_master(request, pk, model, serializer_cls, code_err):
    if request.method == "DELETE":
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(model.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})

    membership = resolve_user_tenant_context(request, require_school=True)
    obj = get_object_or_404(model.objects.for_school(request.school.id), id=pk)
    ser = serializer_cls(obj, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    if "code" in ser.validated_data:
        code = ser.validated_data["code"].strip().upper()
        if model.objects.filter(school=request.school, code=code).exclude(id=obj.id).exists():
            raise ConflictError(message=f"Code '{code}' already exists.", code=code_err)
        ser.validated_data["code"] = code
    obj = ser.save(updated_by_id=membership.user_id)
    return Response({"success": True, "data": serializer_cls(obj).data})


# ─── Masters Views ────────────────────────────────────────────────────────────

class GradeRemarkListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        return _list_create_master(self, request, GradeRemark, GradeRemarkSerializer, "DUPLICATE_GRADE_REMARK")

    def post(self, request):
        return _list_create_master(self, request, GradeRemark, GradeRemarkSerializer, "DUPLICATE_GRADE_REMARK")


class GradeRemarkDetailView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        return _detail_master(request, pk, GradeRemark, GradeRemarkSerializer, "DUPLICATE_GRADE_REMARK")

    def delete(self, request, pk):
        return _detail_master(request, pk, GradeRemark, GradeRemarkSerializer, "DUPLICATE_GRADE_REMARK")


class ResultDivisionListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        return _list_create_master(self, request, ResultDivision, ResultDivisionSerializer, "DUPLICATE_RESULT_DIVISION")

    def post(self, request):
        return _list_create_master(self, request, ResultDivision, ResultDivisionSerializer, "DUPLICATE_RESULT_DIVISION")


class ResultDivisionDetailView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        return _detail_master(request, pk, ResultDivision, ResultDivisionSerializer, "DUPLICATE_RESULT_DIVISION")

    def delete(self, request, pk):
        return _detail_master(request, pk, ResultDivision, ResultDivisionSerializer, "DUPLICATE_RESULT_DIVISION")


class ResultTypeListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        return _list_create_master(self, request, ResultType, ResultTypeSerializer, "DUPLICATE_RESULT_TYPE")

    def post(self, request):
        return _list_create_master(self, request, ResultType, ResultTypeSerializer, "DUPLICATE_RESULT_TYPE")


class ResultTypeDetailView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        return _detail_master(request, pk, ResultType, ResultTypeSerializer, "DUPLICATE_RESULT_TYPE")

    def delete(self, request, pk):
        return _detail_master(request, pk, ResultType, ResultTypeSerializer, "DUPLICATE_RESULT_TYPE")


# ─── Result Formulas ──────────────────────────────────────────────────────────

class ResultFormulaListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = ResultFormula.objects.for_school(request.school.id).select_related("result_type")[:200]
        data = ResultFormulaSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = ResultFormulaSerializer(data=request.data)
        ser.fields["result_type"].queryset = ResultType.objects.for_school(request.school.id)
        ser.is_valid(raise_exception=True)
        code = ser.validated_data["code"].strip().upper()
        if ResultFormula.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(message=f"Formula code '{code}' already exists.", code="DUPLICATE_FORMULA")
        validated_components = validate_formula_components(
            school=request.school,
            components=ser.validated_data.get("components_json"),
            aggregation_mode=ser.validated_data.get("aggregation_mode", ResultFormula.AggregationMode.WEIGHTED_AVG),
            best_of_count=ser.validated_data.get("best_of_count", 1),
        )
        obj = ser.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            code=code,
            components_json=validated_components,
            created_by_id=membership.user_id,
        )
        return Response({"success": True, "data": ResultFormulaSerializer(obj).data}, status=status.HTTP_201_CREATED)


class ResultFormulaDetailView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ResultFormula.objects.for_school(request.school.id), id=pk)
        ser = ResultFormulaSerializer(obj, data=request.data, partial=True)
        ser.fields["result_type"].queryset = ResultType.objects.for_school(request.school.id)
        ser.is_valid(raise_exception=True)
        if "code" in ser.validated_data:
            code = ser.validated_data["code"].strip().upper()
            if ResultFormula.objects.filter(school=request.school, code=code).exclude(id=obj.id).exists():
                raise ConflictError(message=f"Formula code '{code}' already exists.", code="DUPLICATE_FORMULA")
            ser.validated_data["code"] = code
        comps = ser.validated_data.get("components_json", obj.components_json)
        mode = ser.validated_data.get("aggregation_mode", obj.aggregation_mode)
        best_n = ser.validated_data.get("best_of_count", obj.best_of_count)
        validated_components = validate_formula_components(
            school=request.school, components=comps, aggregation_mode=mode, best_of_count=best_n
        )
        obj = ser.save(components_json=validated_components, updated_by_id=membership.user_id)
        return Response({"success": True, "data": ResultFormulaSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ResultFormula.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


# ─── Paper Scheme & Copy Prior Exam Setup ─────────────────────────────────────

class ExamPaperSchemeListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id), id=pk
        )
        qs = ExamPaperScheme.objects.for_school(request.school.id).filter(examination=cycle)[:200]
        return Response({"success": True, "results": ExamPaperSchemeSerializer(qs, many=True).data})

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(getattr(branch, "id", None)), id=pk
        )
        ser = ExamPaperSchemeSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        obj, _ = ExamPaperScheme.objects.update_or_create(
            examination=cycle,
            class_section_label=d["class_section_label"].strip(),
            subject_code=d["subject_code"].strip().upper(),
            defaults={
                "school": request.school,
                "branch": cycle.branch or branch,
                "subject_name": d["subject_name"].strip(),
                "max_theory_marks": d.get("max_theory_marks", Decimal("80.00")),
                "max_practical_marks": d.get("max_practical_marks", Decimal("20.00")),
                "pass_marks": d.get("pass_marks", Decimal("33.00")),
                "sort_order": d.get("sort_order", 1),
                "created_by_id": membership.user_id,
                "updated_by_id": membership.user_id,
            },
        )
        return Response({"success": True, "data": ExamPaperSchemeSerializer(obj).data}, status=status.HTTP_201_CREATED)


class CopyExamSetupView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        src_id = request.data.get("source_cycle_id")
        tgt_id = request.data.get("target_cycle_id")
        if not src_id or not tgt_id:
            raise ValidationError("Provide both source_cycle_id and target_cycle_id.")
        src = get_object_or_404(ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id), id=src_id)
        tgt = get_object_or_404(ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id), id=tgt_id)
        summary = copy_prior_exam_setup(
            school=request.school,
            branch=branch,
            actor_user_id=membership.user_id,
            source_cycle=src,
            target_cycle=tgt,
            copy_date_sheet=bool(request.data.get("copy_date_sheet", True)),
            copy_paper_scheme=bool(request.data.get("copy_paper_scheme", True)),
            overwrite_existing=bool(request.data.get("overwrite_existing", False)),
            dry_run=bool(request.data.get("dry_run", False)),
        )
        return Response({"success": True, **summary})


# ─── Result-Wise Attendance ───────────────────────────────────────────────────

class ResultWiseAttendanceView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = ResultWiseAttendance.objects.for_school(request.school.id).for_branch(branch_id).select_related("student")
        exam_id = request.query_params.get("examination")
        if exam_id:
            qs = qs.filter(examination_id=exam_id)
        cls_label = request.query_params.get("class_section")
        if cls_label:
            qs = qs.filter(student__class_section_label__iexact=cls_label)
        data = ResultWiseAttendanceSerializer(qs[:500], many=True).data
        return Response({"success": True, "data": data, "results": data})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        exam_id = request.data.get("examination")
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id), id=exam_id
        )
        entries = request.data.get("entries")
        if not isinstance(entries, list):
            entries = [request.data]
        if len(entries) > 500:
            raise ValidationError("A maximum of 500 attendance entries can be submitted per batch.")
        saved = []
        for item in entries:
            stu = get_object_or_404(
                Student.objects.for_school(request.school.id).for_branch(branch_id), id=item.get("student")
            )
            try:
                present = Decimal(str(item.get("present_days", "0")))
                total = Decimal(str(item.get("total_working_days", "0")))
            except (InvalidOperation, ValueError):
                raise ValidationError(f"Invalid attendance days for {stu.admission_number}.")
            if present < 0 or total < 0:
                raise ValidationError(f"Attendance days cannot be negative for {stu.admission_number}.")
            if present > total:
                raise ValidationError(
                    f"Present days ({present}) cannot exceed total working days ({total}) for {stu.admission_number}."
                )
            pct = (
                (present / total * Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                if total > 0
                else Decimal("0.00")
            )
            obj, _ = ResultWiseAttendance.objects.update_or_create(
                examination=cycle,
                student=stu,
                defaults={
                    "school": request.school,
                    "branch": stu.branch or branch,
                    "present_days": present,
                    "total_working_days": total,
                    "attendance_pct": pct,
                    "remarks": str(item.get("remarks") or "")[:255],
                    "created_by_id": membership.user_id,
                    "updated_by_id": membership.user_id,
                },
            )
            saved.append(obj)
        return Response(
            {"success": True, "saved_count": len(saved), "results": ResultWiseAttendanceSerializer(saved, many=True).data},
            status=status.HTTP_200_OK,
        )


# ─── Exam Health Entry ────────────────────────────────────────────────────────

class ExamHealthEntryView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = ExamHealthEntry.objects.for_school(request.school.id).for_branch(branch_id).select_related("student")
        exam_id = request.query_params.get("examination")
        if exam_id:
            qs = qs.filter(examination_id=exam_id)
        cls_label = request.query_params.get("class_section")
        if cls_label:
            qs = qs.filter(student__class_section_label__iexact=cls_label)
        data = ExamHealthEntrySerializer(qs[:500], many=True).data
        return Response({"success": True, "data": data, "results": data})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        exam_id = request.data.get("examination")
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id), id=exam_id
        )
        entries = request.data.get("entries")
        if not isinstance(entries, list):
            entries = [request.data]
        if len(entries) > 500:
            raise ValidationError("A maximum of 500 health entries can be submitted per batch.")
        saved = []
        for item in entries:
            stu = get_object_or_404(
                Student.objects.for_school(request.school.id).for_branch(branch_id), id=item.get("student")
            )
            h_raw = item.get("height_cm")
            w_raw = item.get("weight_kg")
            try:
                height = Decimal(str(h_raw)) if h_raw not in (None, "") else None
                weight = Decimal(str(w_raw)) if w_raw not in (None, "") else None
            except (InvalidOperation, ValueError):
                raise ValidationError(f"Invalid height/weight for {stu.admission_number}.")
            if height is not None and (height <= 0 or height > 300):
                raise ValidationError(f"Height must be between 0 and 300 cm for {stu.admission_number}.")
            if weight is not None and (weight <= 0 or weight > 300):
                raise ValidationError(f"Weight must be between 0 and 300 kg for {stu.admission_number}.")
            bmi = _calc_bmi(height, weight)
            obj, _ = ExamHealthEntry.objects.update_or_create(
                examination=cycle,
                student=stu,
                defaults={
                    "school": request.school,
                    "branch": stu.branch or branch,
                    "height_cm": height,
                    "weight_kg": weight,
                    "bmi": bmi,
                    "vision_left": str(item.get("vision_left") or "")[:20],
                    "vision_right": str(item.get("vision_right") or "")[:20],
                    "dental_status": str(item.get("dental_status") or "")[:80],
                    "blood_group": str(item.get("blood_group") or "")[:10],
                    "remarks": str(item.get("remarks") or "")[:255],
                    "created_by_id": membership.user_id,
                    "updated_by_id": membership.user_id,
                },
            )
            saved.append(obj)
        return Response(
            {"success": True, "saved_count": len(saved), "results": ExamHealthEntrySerializer(saved, many=True).data},
            status=status.HTTP_200_OK,
        )


# ─── Per-Student Result Remarks ───────────────────────────────────────────────

class StudentResultRemarkView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            StudentResultRemark.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("student", "grade_remark")
        )
        exam_id = request.query_params.get("examination")
        if exam_id:
            qs = qs.filter(examination_id=exam_id)
        cls_label = request.query_params.get("class_section")
        if cls_label:
            qs = qs.filter(student__class_section_label__iexact=cls_label)
        data = StudentResultRemarkSerializer(qs[:500], many=True).data
        return Response({"success": True, "data": data, "results": data})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        exam_id = request.data.get("examination")
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id), id=exam_id
        )
        entries = request.data.get("entries")
        if not isinstance(entries, list):
            entries = [request.data]
        if len(entries) > 500:
            raise ValidationError("A maximum of 500 remark entries can be submitted per batch.")
        saved = []
        for item in entries:
            stu = get_object_or_404(
                Student.objects.for_school(request.school.id).for_branch(branch_id), id=item.get("student")
            )
            gr_id = item.get("grade_remark") or None
            gr = None
            if gr_id:
                gr = get_object_or_404(GradeRemark.objects.for_school(request.school.id), id=gr_id)
            obj, _ = StudentResultRemark.objects.update_or_create(
                examination=cycle,
                student=stu,
                defaults={
                    "school": request.school,
                    "branch": stu.branch or branch,
                    "grade_remark": gr,
                    "custom_remark": str(item.get("custom_remark") or "")[:500],
                    "conduct_label": str(item.get("conduct_label") or "")[:60],
                    "promoted_to": str(item.get("promoted_to") or "")[:60],
                    "created_by_id": membership.user_id,
                    "updated_by_id": membership.user_id,
                },
            )
            saved.append(obj)
        return Response(
            {"success": True, "saved_count": len(saved), "results": StudentResultRemarkSerializer(saved, many=True).data},
            status=status.HTTP_200_OK,
        )


# ─── Editable Document Templates ──────────────────────────────────────────────

class ExamDocumentTemplateListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = ExamDocumentTemplate.objects.for_school(request.school.id)
        t_type = request.query_params.get("template_type")
        if t_type:
            qs = qs.filter(template_type=t_type)
        data = ExamDocumentTemplateSerializer(qs[:100], many=True).data
        return Response({"success": True, "data": data, "results": data})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = ExamDocumentTemplateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        t_type = ser.validated_data["template_type"]
        name = ser.validated_data["name"].strip()
        if ser.validated_data.get("is_default"):
            ExamDocumentTemplate.objects.for_school(request.school.id).filter(
                template_type=t_type, is_default=True
            ).update(is_default=False)
        obj, _ = ExamDocumentTemplate.objects.update_or_create(
            school=request.school,
            template_type=t_type,
            name=name,
            defaults={
                **{k: v for k, v in ser.validated_data.items() if k not in ("template_type", "name")},
                "branch": getattr(request, "branch", None),
                "created_by_id": membership.user_id,
                "updated_by_id": membership.user_id,
            },
        )
        return Response({"success": True, "data": ExamDocumentTemplateSerializer(obj).data}, status=status.HTTP_201_CREATED)


class ExamDocumentTemplateDetailView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ExamDocumentTemplate.objects.for_school(request.school.id), id=pk)
        ser = ExamDocumentTemplateSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        if ser.validated_data.get("is_default"):
            ExamDocumentTemplate.objects.for_school(request.school.id).filter(
                template_type=ser.validated_data.get("template_type", obj.template_type),
                is_default=True,
            ).exclude(id=obj.id).update(is_default=False)
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": ExamDocumentTemplateSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ExamDocumentTemplate.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


# ─── Consolidated Results Processing & Dynamic Consolidation ──────────────────

class ConsolidatedResultRunListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            ConsolidatedResultRun.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("result_type", "formula")[:100]
        )
        data = ConsolidatedResultRunSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        ser = ConsolidatedResultRunSerializer(data=request.data)
        ser.fields["result_type"].queryset = ResultType.objects.for_school(request.school.id)
        ser.fields["formula"].queryset = ResultFormula.objects.for_school(request.school.id)
        ser.is_valid(raise_exception=True)

        code = ser.validated_data["code"].strip().upper()
        if ConsolidatedResultRun.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(message=f"Consolidated run code '{code}' already exists.", code="DUPLICATE_CONSOL_RUN")

        formula = ser.validated_data.get("formula")
        raw_components = ser.validated_data.get("components_json") or (formula.components_json if formula else [])
        agg_mode = formula.aggregation_mode if formula else str(request.data.get("aggregation_mode") or "weighted_avg")
        best_n = formula.best_of_count if formula else int(request.data.get("best_of_count") or 1)
        passing_pct = ser.validated_data.get("passing_pct") if "passing_pct" in request.data else (
            formula.passing_pct if formula else Decimal("33.00")
        )
        rounding_mode = formula.rounding_mode if formula else "two_decimal"

        components = validate_formula_components(
            school=request.school,
            components=raw_components,
            aggregation_mode=agg_mode,
            best_of_count=best_n,
        )
        calc = calculate_consolidation(
            school=request.school,
            branch_id=branch_id,
            components=components,
            aggregation_mode=agg_mode,
            best_of_count=best_n,
            passing_pct=passing_pct,
            rounding_mode=rounding_mode,
            class_section_label=ser.validated_data.get("class_section_label", ""),
        )
        if bool(request.data.get("dry_run", False)):
            result_type = ser.validated_data.get("result_type")
            return Response(
                {
                    "success": True,
                    "dry_run": True,
                    "data": {
                        "code": code,
                        "name": ser.validated_data.get("name", ""),
                        "class_section_label": ser.validated_data.get("class_section_label", ""),
                        "result_type_name": result_type.name if result_type else "",
                        "formula_name": formula.name if formula else "",
                        "components_json": components,
                        "passing_pct": str(passing_pct),
                        "results_json": calc["results"],
                        "summary_json": calc["summary"],
                    },
                },
                status=status.HTTP_200_OK,
            )
        run = ser.save(
            school=request.school,
            branch=branch,
            code=code,
            components_json=components,
            passing_pct=passing_pct,
            results_json=calc["results"],
            summary_json=calc["summary"],
            created_by_id=membership.user_id,
        )
        return Response({"success": True, "data": ConsolidatedResultRunSerializer(run).data}, status=status.HTTP_201_CREATED)


class ConsolidatedResultRunDetailView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        run = get_object_or_404(
            ConsolidatedResultRun.objects.for_school(request.school.id).for_branch(branch_id), id=pk
        )
        return Response({"success": True, "data": ConsolidatedResultRunSerializer(run).data})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        run = get_object_or_404(
            ConsolidatedResultRun.objects.for_school(request.school.id).for_branch(branch_id), id=pk
        )
        if "is_published" in request.data:
            run.is_published = bool(request.data["is_published"])
        if "name" in request.data:
            run.name = str(request.data["name"]).strip()[:160]
        run.updated_by_id = membership.user_id
        run.save(update_fields=["is_published", "name", "updated_by_id", "updated_at"])
        return Response({"success": True, "data": ConsolidatedResultRunSerializer(run).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        run = get_object_or_404(
            ConsolidatedResultRun.objects.for_school(request.school.id).for_branch(branch_id), id=pk
        )
        run.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class DynamicConsolidationView(APIView):
    """On-the-fly dynamic consolidation preview with selectable cycles, subjects, and weights."""

    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        components = request.data.get("components")
        agg_mode = str(request.data.get("aggregation_mode") or ResultFormula.AggregationMode.WEIGHTED_AVG)
        best_n = int(request.data.get("best_of_count") or 1)
        passing_pct = Decimal(str(request.data.get("passing_pct") or "33.00"))
        class_section = str(request.data.get("class_section_label") or "").strip()
        subject_codes = request.data.get("subject_codes")
        if subject_codes is not None and not isinstance(subject_codes, list):
            raise ValidationError({"subject_codes": "Must be a list of subject codes."})
        validated = validate_formula_components(
            school=request.school,
            components=components,
            aggregation_mode=agg_mode,
            best_of_count=best_n,
        )
        calc = calculate_consolidation(
            school=request.school,
            branch_id=branch_id,
            components=validated,
            aggregation_mode=agg_mode,
            best_of_count=best_n,
            passing_pct=passing_pct,
            class_section_label=class_section,
            subject_codes=[str(s) for s in subject_codes] if subject_codes else None,
        )
        return Response({"success": True, **calc})


# ─── Admin Batch Admit Cards ──────────────────────────────────────────────────

class BatchAdmitCardsView(APIView):
    """Generates batch admit card payloads for a class/section and examination cycle."""

    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        exam_id = request.data.get("examination")
        if not exam_id:
            raise ValidationError({"examination": "Examination cycle ID is required."})
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id), id=exam_id
        )
        stu_qs = Student.objects.for_school(request.school.id).for_branch(branch_id).filter(status=Student.Status.ACTIVE)
        class_section = str(request.data.get("class_section_label") or "").strip()
        if class_section:
            stu_qs = stu_qs.filter(class_section_label__iexact=class_section)
        student_ids = request.data.get("student_ids")
        if isinstance(student_ids, list) and student_ids:
            stu_qs = stu_qs.filter(id__in=student_ids)
        students = list(stu_qs.order_by("class_section_label", "current_roll_number", "admission_number")[:250])

        ds_entries = list(
            ExamDateSheetEntry.objects.for_school(request.school.id)
            .filter(examination=cycle)
            .order_by("exam_date", "start_time")
        )
        seats_by_student: dict[str, list[dict]] = {}
        for seat in (
            ExamSeat.objects.for_school(request.school.id)
            .filter(plan__examination=cycle, student_id__in=[s.id for s in students])
            .select_related("plan")
        ):
            seats_by_student.setdefault(str(seat.student_id), []).append(
                {
                    "exam_date": seat.plan.exam_date.isoformat(),
                    "sitting": seat.plan.sitting,
                    "room": seat.plan.room,
                    "seat_number": seat.number,
                    "is_published": seat.plan.is_published,
                }
            )

        tpl = (
            ExamDocumentTemplate.objects.for_school(request.school.id)
            .filter(template_type=ExamDocumentTemplate.TemplateType.HALL_TICKET)
            .order_by("-is_default", "-updated_at")
            .first()
        )
        template_data = ExamDocumentTemplateSerializer(tpl).data if tpl else {
            "name": "Default Hall Ticket",
            "header_text": request.school.name,
            "footer_text": "Controller of Examinations",
            "instructions_text": "Bring this admit card to every examination session.",
            "show_logo": True,
            "show_photo": True,
            "show_instructions": True,
            "show_signatures": True,
            "fields_json": {},
            "layout_json": {},
        }

        cards = []
        for s in students:
            s_cls = (s.class_section_label or "").strip().lower()
            matching_ds = [
                {
                    "subject_name": e.subject_name,
                    "exam_date": e.exam_date.isoformat(),
                    "start_time": e.start_time,
                    "end_time": e.end_time,
                    "room": e.room,
                }
                for e in ds_entries
                if not class_section
                or e.class_section_label.strip().lower() == s_cls
                or s_cls.startswith(e.class_section_label.strip().lower().replace("class ", ""))
            ]
            cards.append(
                {
                    "student_id": str(s.id),
                    "admission_number": s.admission_number,
                    "full_name": s.full_name,
                    "roll_number": s.current_roll_number,
                    "class_section_label": s.class_section_label,
                    "primary_guardian_name": s.primary_guardian_name,
                    "avatar_url": s.avatar_url,
                    "date_sheet": matching_ds,
                    "seats": seats_by_student.get(str(s.id), []),
                }
            )

        return Response(
            {
                "success": True,
                "examination": {
                    "id": str(cycle.id),
                    "code": cycle.code,
                    "name": cycle.name,
                    "term_label": cycle.term_label,
                    "start_date": cycle.start_date.isoformat(),
                    "end_date": cycle.end_date.isoformat(),
                },
                "template": template_data,
                "count": len(cards),
                "cards": cards,
            }
        )
