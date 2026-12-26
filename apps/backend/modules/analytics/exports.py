"""Explicit field allowlists for live school report exports."""

import csv

from django.db.models import Q
from django.http import HttpResponse
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, effective_roles, request_has_role
from core.organizations.entitlements import require_school_module
from core.permissions.services import get_active_class_scope
from core.users.models import Membership, UserType
from modules.academics.models import GradeClass, Section
from modules.attendance.models import StudentAttendanceRecord
from modules.examinations.models import StudentExamMark
from modules.finance.models import StudentFeeInvoice
from modules.hr.models import StaffProfile
from modules.students.models import Student
from platform_services.reports.models import StatutoryComplianceFiling


REPORTS = {
    "students": (Student, ("admission_number", "full_name", "class_section_label", "status")),
    "fees": (StudentFeeInvoice, ("invoice_number", "admission_number", "student_name", "net_assessed_fee_inr", "paid_amount_inr", "due_amount_inr")),
    "attendance": (StudentAttendanceRecord, ("attendance_date", "admission_number", "student_name", "class_section_label", "status")),
    "examinations": (StudentExamMark, ("admission_number", "student_name", "class_section_label", "subject_name", "total_marks", "max_total_marks")),
    "faculty": (StaffProfile, ("employee_code", "full_name", "employment_status")),
    "compliance": (StatutoryComplianceFiling, ("filing_code", "authority_name", "title", "academic_session_label", "submission_status", "valid_until")),
}
MAX_EXPORT_ROWS = 10000
REPORT_SOURCE_MODULES = {
    "students": "students",
    "fees": "finance",
    "attendance": "attendance",
    "examinations": "examinations",
    "faculty": "teachers",
}


def csv_cell(value):
    # Text from school records must not be interpreted as a spreadsheet formula.
    if isinstance(value, str) and (
        value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return "'" + value
    return value


def _scope_export_queryset(qs, request, domain: str, branch_id):
    if domain not in ("students", "fees", "attendance", "examinations"):
        return qs
    if request_has_role(
        request,
        UserType.SCHOOL_ADMIN,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    ):
        return qs
    roles = effective_roles(request)
    if UserType.SCHOOL_EXECUTIVE not in roles:
        return qs

    membership = request.membership
    exec_membership = membership
    if exec_membership.user_type != UserType.SCHOOL_EXECUTIVE:
        exec_membership = (
            Membership.objects.filter(
                user_id=membership.user_id,
                school_id=request.school.id,
                user_type=UserType.SCHOOL_EXECUTIVE,
                is_active=True,
            ).first()
            or membership
        )
    scope = get_active_class_scope(request.school.id, exec_membership)
    if scope is None:
        return qs

    grade_ids = scope["grade_class_ids"]
    section_ids = scope["section_ids"]
    if not grade_ids and not section_ids:
        return qs.none()

    stu_scope_q = Q()
    if grade_ids:
        stu_scope_q |= Q(current_grade_class_id__in=grade_ids)
    if section_ids:
        stu_scope_q |= Q(current_section_id__in=section_ids)
    scoped_students = Student.objects.for_school(request.school.id).for_branch(branch_id).filter(stu_scope_q)
    if domain == "students":
        return qs.filter(stu_scope_q)

    label_variants = set()
    for gc_name in GradeClass.objects.filter(school=request.school, id__in=grade_ids).values_list("name", flat=True):
        clean = gc_name.strip()
        if clean.lower().startswith("class "):
            clean = clean[6:].strip()
        if clean:
            label_variants.add(clean)
            label_variants.add(f"Class {clean}")
    sec_qs = Section.objects.filter(school=request.school).filter(
        Q(id__in=section_ids) | Q(grade_class_id__in=grade_ids)
    ).select_related("grade_class")
    for sec in sec_qs:
        clean_g = sec.grade_class.name.strip()
        if clean_g.lower().startswith("class "):
            clean_g = clean_g[6:].strip()
        label_variants.add(f"{clean_g}-{sec.name.strip()}")
        label_variants.add(f"Class {clean_g}-{sec.name.strip()}")

    rec_q = (
        Q(student_id__in=scoped_students.values("id"))
        | Q(student__isnull=True, admission_number__in=scoped_students.values("admission_number"))
    )
    if label_variants:
        lbl_q = Q()
        for lbl in label_variants:
            lbl_q |= Q(class_section_label__iexact=lbl)
        rec_q |= Q(student__isnull=True) & lbl_q
    return qs.filter(rec_q)


class SchoolReportExport(APIView):
    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            raise PermissionDenied("Live exports require a school administrative membership.")
        domain = request.query_params.get("domain")
        if domain not in REPORTS:
            raise ValidationError({"domain": "Select a supported export domain."})
        if domain in REPORT_SOURCE_MODULES:
            require_school_module(request.school, REPORT_SOURCE_MODULES[domain])
        model, fields = REPORTS[domain]
        branch_id = getattr(request.branch, "id", None)
        qs = _scope_export_queryset(
            model.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            domain,
            branch_id,
        )
        rows = list(qs.order_by("pk").values_list(*fields)[:MAX_EXPORT_ROWS + 1])
        if len(rows) > MAX_EXPORT_ROWS:
            raise ValidationError("This export exceeds 10,000 records. Select a smaller branch.")
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="school-{domain}.csv"'
        response["Cache-Control"] = "private, no-store"
        writer = csv.writer(response)
        writer.writerow(fields)
        writer.writerows(tuple(csv_cell(value) for value in row) for row in rows)
        return response
