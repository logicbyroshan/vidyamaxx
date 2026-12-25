"""Explicit field allowlists for live school report exports."""

import csv

from django.http import HttpResponse
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.organizations.entitlements import require_school_module
from core.users.models import UserType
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
        rows = list(
            model.objects.for_school(request.school.id)
            .for_branch(branch_id).order_by("pk").values_list(*fields)[:MAX_EXPORT_ROWS + 1]
        )
        if len(rows) > MAX_EXPORT_ROWS:
            raise ValidationError("This export exceeds 10,000 records. Select a smaller branch.")
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="school-{domain}.csv"'
        response["Cache-Control"] = "private, no-store"
        writer = csv.writer(response)
        writer.writerow(fields)
        writer.writerows(tuple(csv_cell(value) for value in row) for row in rows)
        return response
