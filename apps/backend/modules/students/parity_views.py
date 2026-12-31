"""
Thin DRF APIViews for Students & Admissions parity features.
All endpoints live under /api/v1/students/ (modules/students/urls.py).
"""

from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError, VidyaFlowError
from common.permissions import (
    HasWorkDivisionAccess,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from modules.academics.models import AcademicSession, GradeClass, Section

from .models import (
    Student,
    StudentGatePass,
    StudentReferenceValue,
    StudentSuspensionRecord,
    StudentTypeMaster,
)
from .parity_serializers import (
    BulkStudentUpdateSerializer,
    IssueSuspensionLetterSerializer,
    LiftSuspensionLetterSerializer,
    RollNumberGenerateSerializer,
    StudentGatePassActionSerializer,
    StudentGatePassCreateSerializer,
    StudentGatePassSerializer,
    StudentReferenceValueSerializer,
    StudentSuspensionRecordSerializer,
    StudentTypeMasterSerializer,
)
from .parity_services import (
    _csv_response_rows,
    build_gate_pass_report,
    build_house_report,
    build_sibling_report,
    build_suspension_template_design,
    build_transfer_report,
    bulk_update_students,
    ensure_suspension_letter_template,
    generate_roll_numbers,
    issue_student_gate_pass,
    issue_suspension_letter,
    lift_suspension_letter,
    save_student_reference_value,
    save_student_type_master,
    transition_student_gate_pass,
)
from .views import _scope_students_for_membership


def _csv_http_response(filename: str, headers: list[str], rows: list[list]) -> HttpResponse:
    content = _csv_response_rows(headers, rows)
    resp = HttpResponse(content, content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="{filename}"'
    return resp


def _is_csv_export(request) -> bool:
    return str(request.query_params.get("export") or "").strip().lower() == "csv"


# ---------------------------------------------------------------------------
# 1. Masters: Type Master & Reference-Value Masters
# ---------------------------------------------------------------------------


class StudentTypeMasterListCreateView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentTypeMasterSerializer

    @extend_schema(operation_id="v1_students_type_master_list")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = StudentTypeMaster.objects.for_school(request.school.id)
        active_param = request.query_params.get("is_active")
        if active_param is not None and active_param != "":
            qs = qs.filter(is_active=str(active_param).lower() in ("1", "true", "yes"))
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        data = StudentTypeMasterSerializer(qs, many=True).data
        return Response({"success": True, "count": len(data), "data": data, "results": data})

    @extend_schema(operation_id="v1_students_type_master_create")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = StudentTypeMasterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        obj = save_student_type_master(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            data=serializer.validated_data,
        )
        payload = StudentTypeMasterSerializer(obj).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class StudentTypeMasterDetailView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentTypeMasterSerializer

    def _get_obj(self, request, pk):
        return get_object_or_404(StudentTypeMaster.objects.for_school(request.school.id), id=pk)

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        payload = StudentTypeMasterSerializer(self._get_obj(request, pk)).data
        return Response({"success": True, "data": payload})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = self._get_obj(request, pk)
        serializer = StudentTypeMasterSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_student_type_master(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            data=serializer.validated_data,
            instance=obj,
        )
        return Response({"success": True, "data": StudentTypeMasterSerializer(updated).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = self._get_obj(request, pk)
        if obj.students.exists():
            raise VidyaFlowError(
                message="Cannot delete a student type currently assigned to students. Deactivate it instead.",
                code="IN_USE",
                status_code=status.HTTP_409_CONFLICT,
            )
        obj.delete()
        return Response({"success": True, "deleted": True, "id": str(pk)})


class StudentReferenceValueListCreateView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentReferenceValueSerializer

    @extend_schema(operation_id="v1_students_reference_values_list")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = StudentReferenceValue.objects.for_school(request.school.id)
        category = (request.query_params.get("category") or "").strip()
        if category:
            if category not in StudentReferenceValue.Category.values:
                raise VidyaFlowError(
                    message="Invalid reference category.",
                    code="VALIDATION_ERROR",
                )
            qs = qs.filter(category=category)
        active_param = request.query_params.get("is_active")
        if active_param is not None and active_param != "":
            qs = qs.filter(is_active=str(active_param).lower() in ("1", "true", "yes"))
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(label__icontains=search) | Q(code__icontains=search))
        data = StudentReferenceValueSerializer(qs, many=True).data
        return Response({"success": True, "count": len(data), "data": data, "results": data})

    @extend_schema(operation_id="v1_students_reference_values_create")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = StudentReferenceValueSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        obj = save_student_reference_value(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            data=serializer.validated_data,
        )
        payload = StudentReferenceValueSerializer(obj).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class StudentReferenceValueDetailView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentReferenceValueSerializer

    def _get_obj(self, request, pk):
        return get_object_or_404(StudentReferenceValue.objects.for_school(request.school.id), id=pk)

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        return Response({"success": True, "data": StudentReferenceValueSerializer(self._get_obj(request, pk)).data})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = self._get_obj(request, pk)
        serializer = StudentReferenceValueSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_student_reference_value(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            data=serializer.validated_data,
            instance=obj,
        )
        return Response({"success": True, "data": StudentReferenceValueSerializer(updated).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = self._get_obj(request, pk)
        obj.delete()
        return Response({"success": True, "deleted": True, "id": str(pk)})


# ---------------------------------------------------------------------------
# 2. Bulk Student Update (beyond section assignment)
# ---------------------------------------------------------------------------


class StudentBulkUpdateView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = BulkStudentUpdateSerializer

    @extend_schema(operation_id="v1_students_bulk_update")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        serializer = BulkStudentUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        if d.get("rows"):
            rows_payload = list(d["rows"])
        else:
            updates = dict(d["updates"])
            rows_payload = [{"student_id": sid, **updates} for sid in d["student_ids"]]

        scoped_qs = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        result = bulk_update_students(
            school=request.school,
            scoped_students_qs=scoped_qs,
            actor_membership=membership,
            rows_payload=rows_payload,
            dry_run=bool(d.get("dry_run", True)),
            reason=d.get("reason", ""),
        )
        return Response({"success": True, "data": result}, status=status.HTTP_200_OK)


# ---------------------------------------------------------------------------
# 3. Canonical Roll Number Generation
# ---------------------------------------------------------------------------


class StudentRollNumberGenerateView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = RollNumberGenerateSerializer

    @extend_schema(operation_id="v1_students_roll_numbers_generate")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        serializer = RollNumberGenerateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        academic_session = None
        if d.get("academic_session_id"):
            academic_session = get_object_or_404(
                AcademicSession.objects.for_school(request.school.id).for_branch(branch_id),
                id=d["academic_session_id"],
            )
        grade_class = None
        if d.get("grade_class_id"):
            grade_class = get_object_or_404(
                GradeClass.objects.for_school(request.school.id).for_branch(branch_id),
                id=d["grade_class_id"],
            )
        section = None
        if d.get("section_id"):
            section = get_object_or_404(
                Section.objects.for_school(request.school.id).for_branch(branch_id),
                id=d["section_id"],
            )
            if grade_class and section.grade_class_id != grade_class.id:
                raise VidyaFlowError(
                    message="Selected section does not belong to the specified class.",
                    code="SECTION_CLASS_MISMATCH",
                )

        scoped_qs = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        result = generate_roll_numbers(
            school=request.school,
            branch=branch,
            scoped_students_qs=scoped_qs,
            actor_membership=membership,
            academic_session=academic_session,
            grade_class=grade_class,
            section=section,
            sort_by=d.get("sort_by", "name"),
            prefix=d.get("prefix", ""),
            start=int(d.get("start", 1)),
            padding=int(d.get("padding", 2)),
            per_section=bool(d.get("per_section", True)),
            dry_run=bool(d.get("dry_run", False)),
            include_inactive=bool(d.get("include_inactive", False)),
            assignments=d.get("assignments"),
        )
        return Response({"success": True, "data": result}, status=status.HTTP_200_OK)


# ---------------------------------------------------------------------------
# 4. Student Gate Pass Issue / Exit / Return / Cancel
# ---------------------------------------------------------------------------


class StudentGatePassListCreateView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentGatePassSerializer

    @extend_schema(operation_id="v1_students_gate_passes_list")
    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        report = build_gate_pass_report(request.school.id, branch_id, scoped_students, request.query_params)
        data = StudentGatePassSerializer(report["objects"], many=True).data
        return Response(
            {
                "success": True,
                "count": len(data),
                "summary": report["summary"],
                "data": data,
                "results": data,
            }
        )

    @extend_schema(operation_id="v1_students_gate_passes_create")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        serializer = StudentGatePassCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        student = scoped_students.filter(id=d["student_id"]).first()
        if not student:
            raise ForbiddenActionError(message="Student not found or outside your scope.")

        gp = issue_student_gate_pass(
            school=request.school,
            branch=branch,
            student=student,
            actor_membership=membership,
            data=d,
        )
        payload = StudentGatePassSerializer(gp).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class StudentGatePassDetailView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentGatePassSerializer

    def _get_gp(self, request, pk, membership):
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        return get_object_or_404(
            StudentGatePass.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(student__in=scoped_students)
            .select_related("student"),
            id=pk,
        )

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        gp = self._get_gp(request, pk, membership)
        return Response({"success": True, "data": StudentGatePassSerializer(gp).data})

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        gp = self._get_gp(request, pk, membership)
        serializer = StudentGatePassActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        updated = transition_student_gate_pass(
            gate_pass=gp,
            action=d["action"],
            actor_membership=membership,
            remarks=d.get("remarks", ""),
            timestamp=d.get("timestamp"),
        )
        return Response({"success": True, "data": StudentGatePassSerializer(updated).data})


# ---------------------------------------------------------------------------
# 5. Suspension Letter Preset & Disciplinary Issuance
# ---------------------------------------------------------------------------


class SuspensionLetterPresetView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]

    @extend_schema(operation_id="v1_students_suspension_preset")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        return Response(
            {
                "success": True,
                "data": {
                    "code": "TMPL-SUSPENSION-01",
                    "title": "Official Disciplinary Suspension Letter",
                    "certificate_type": "Suspension Letter",
                    "design_lab_template_id": "cbse_official",
                    "design": build_suspension_template_design(),
                },
            }
        )

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        tmpl = ensure_suspension_letter_template(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
        )
        return Response(
            {
                "success": True,
                "data": {
                    "id": str(tmpl.id),
                    "code": tmpl.code,
                    "title": tmpl.title,
                    "certificate_type": tmpl.certificate_type,
                    "design_lab_template_id": tmpl.design_lab_template_id,
                    "template_html": tmpl.template_html,
                },
            },
            status=status.HTTP_200_OK,
        )


class SuspensionLetterListCreateView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentSuspensionRecordSerializer

    @extend_schema(operation_id="v1_students_suspension_letters_list")
    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        qs = (
            StudentSuspensionRecord.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(student__in=scoped_students)
            .select_related("student", "certificate")
        )
        status_p = (request.query_params.get("status") or "").strip().lower()
        if status_p:
            qs = qs.filter(status=status_p)
        student_id = (request.query_params.get("student_id") or "").strip()
        if student_id:
            qs = qs.filter(student_id=student_id)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(serial_number__icontains=search)
                | Q(student__full_name__icontains=search)
                | Q(student__admission_number__icontains=search)
                | Q(reason__icontains=search)
            )
        data = StudentSuspensionRecordSerializer(qs[:200], many=True).data
        return Response({"success": True, "count": len(data), "data": data, "results": data})

    @extend_schema(operation_id="v1_students_suspension_letters_create")
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        serializer = IssueSuspensionLetterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        student = scoped_students.filter(id=d["student_id"]).first()
        if not student:
            raise ForbiddenActionError(message="Student not found or outside your scope.")

        rec = issue_suspension_letter(
            school=request.school,
            branch=branch,
            student=student,
            actor_membership=membership,
            data=d,
        )
        payload = StudentSuspensionRecordSerializer(rec).data
        return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)


class SuspensionLetterDetailView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StudentSuspensionRecordSerializer

    def _get_rec(self, request, pk, membership):
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        return get_object_or_404(
            StudentSuspensionRecord.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(student__in=scoped_students)
            .select_related("student", "certificate"),
            id=pk,
        )

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        rec = self._get_rec(request, pk, membership)
        return Response({"success": True, "data": StudentSuspensionRecordSerializer(rec).data})


class SuspensionLetterLiftView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = LiftSuspensionLetterSerializer

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        rec = get_object_or_404(
            StudentSuspensionRecord.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(student__in=scoped_students)
            .select_related("student", "certificate"),
            id=pk,
        )
        serializer = LiftSuspensionLetterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        updated = lift_suspension_letter(
            record=rec,
            actor_membership=membership,
            next_status=d["status"],
            remarks=d.get("remarks", ""),
            restore_student_status=bool(d.get("restore_student_status", True)),
        )
        return Response({"success": True, "data": StudentSuspensionRecordSerializer(updated).data})


# ---------------------------------------------------------------------------
# 6. Dedicated Reports: Sibling, Transfer, House, Gate-Pass History (+ CSV)
# ---------------------------------------------------------------------------


class StudentSiblingReportView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        report = build_sibling_report(scoped_students, request.query_params)
        if _is_csv_export(request):
            rows = []
            for grp in report["results"]:
                for st in grp["students"]:
                    rows.append([
                        grp["guardian_name"],
                        grp["guardian_phone"],
                        grp["match_basis"],
                        grp["sibling_count"],
                        st["admission_number"],
                        st["full_name"],
                        st["class_section_label"],
                        st["house_name"],
                        st["status"],
                    ])
            return _csv_http_response(
                "sibling-report.csv",
                ["Guardian Name", "Phone", "Match Basis", "Sibling Count", "Adm No", "Student Name", "Class-Sec", "House", "Status"],
                rows,
            )
        return Response({"success": True, **report, "data": report["results"]})


class StudentTransferReportView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        report = build_transfer_report(scoped_students, request.query_params)
        if _is_csv_export(request):
            rows = [
                [
                    r["event_date"],
                    r["event_type"],
                    r["admission_number"],
                    r["full_name"],
                    r["from_class_label"],
                    r["to_class_label"],
                    r["house_name"],
                    r["current_status"],
                    r["reason"],
                ]
                for r in report["results"]
            ]
            return _csv_http_response(
                "transfer-report.csv",
                ["Date", "Event Type", "Adm No", "Student Name", "From Class", "To Class", "House", "Current Status", "Reason"],
                rows,
            )
        return Response({"success": True, **report, "data": report["results"]})


class StudentHouseReportView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        report = build_house_report(request.school.id, branch_id, scoped_students, request.query_params)
        if _is_csv_export(request):
            rows = [
                [
                    r["house_name"],
                    r["code"],
                    r["total_students"],
                    r["active_students"],
                    r["male_count"],
                    r["female_count"],
                    r["other_count"],
                    "; ".join(f"{b['class_section_label']}:{b['count']}" for b in r["class_breakdown"]),
                ]
                for r in report["results"]
            ]
            return _csv_http_response(
                "house-report.csv",
                ["House", "Code", "Total", "Active", "Male", "Female", "Other", "Class Breakdown"],
                rows,
            )
        return Response({"success": True, **report, "data": report["results"]})


class StudentGatePassReportView(APIView):
    work_division = WorkDivision.STUDENTS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        scoped_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        )
        report = build_gate_pass_report(request.school.id, branch_id, scoped_students, request.query_params)
        data = StudentGatePassSerializer(report["objects"], many=True).data
        if _is_csv_export(request):
            rows = [
                [
                    r["pass_number"],
                    r["issue_date"],
                    r["admission_number"],
                    r["student_name"],
                    r["class_section_label"],
                    r["house_name"],
                    r["pass_type"],
                    r["pickup_person_name"],
                    r["pickup_phone"],
                    r["issued_by_name"],
                    r["actual_exit_at"] or "",
                    r["actual_return_at"] or "",
                    r["status"],
                    r["reason"],
                ]
                for r in data
            ]
            return _csv_http_response(
                "gate-pass-history-report.csv",
                [
                    "Pass No", "Issue Date", "Adm No", "Student Name", "Class-Sec", "House",
                    "Pass Type", "Pickup Person", "Pickup Phone", "Issued By",
                    "Actual Exit", "Actual Return", "Status", "Reason",
                ],
                rows,
            )
        return Response({"success": True, "summary": report["summary"], "results": data, "data": data})
