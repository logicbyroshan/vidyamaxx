"""Government & Statutory Compliance Report Packs (UDISE+, CBSE/SARAS, RTE 25%, TC/APAAR).

Computes all matrices, counts, and readiness checks strictly from live school ORM records.
Never returns fabricated or placeholder institutional data.
"""

from __future__ import annotations

import csv
from collections import defaultdict
from datetime import date

from django.db.models import Q
from django.http import HttpResponse
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.users.models import UserType
from modules.academics.models import GradeClass, Section
from modules.analytics.exports import MAX_EXPORT_ROWS, csv_cell
from modules.attendance.models import StudentAttendanceRecord
from modules.examinations.models import StudentExamMark
from modules.hr.models import StaffProfile
from modules.students.models import Student
from platform_services.reports.models import StatutoryComplianceFiling


PREVIEW_LIMIT = 500
RTE_TOKENS = ("ews", "rte", "bpl", "dg", "disadvantaged", "sc", "st", "obc")


def _pct(part: int, total: int) -> float:
    if total <= 0:
        return 0.0
    return round((part / total) * 100, 1)


def _norm_category(raw: str | None) -> str:
    text = (raw or "").strip().lower()
    if not text:
        return "General"
    if "ews" in text or "rte" in text or "bpl" in text:
        return "EWS / RTE"
    if text in ("sc", "scheduled caste") or "scheduled caste" in text:
        return "SC"
    if text in ("st", "scheduled tribe") or "scheduled tribe" in text:
        return "ST"
    if "obc" in text:
        return "OBC"
    return "General"


def _is_rte_or_reserved(raw: str | None) -> bool:
    text = (raw or "").strip().lower()
    if not text:
        return False
    return any(tok in text for tok in RTE_TOKENS)


def _is_qualified_teacher(qual: str | None) -> bool:
    text = (qual or "").strip().lower()
    if not text:
        return False
    return any(k in text for k in ("b.ed", "bed", "m.ed", "med", "d.el.ed", "m.sc", "m.a", "m.com", "m.tech", "ph.d", "phd"))


def _format_date(val) -> str:
    if val is None:
        return ""
    if isinstance(val, date):
        return val.isoformat()
    return str(val)


def _build_packs(school, branch_id, include_full_rows: bool = False):
    active_students_qs = (
        Student.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(status=Student.Status.ACTIVE)
        .select_related("current_grade_class", "current_section")
    )
    all_students_qs = Student.objects.for_school(school.id).for_branch(branch_id)
    staff_qs = StaffProfile.objects.for_school(school.id).for_branch(branch_id)
    active_staff_qs = staff_qs.exclude(employment_status__in=[StaffProfile.EmploymentStatus.RESIGNED, StaffProfile.EmploymentStatus.EXITED])
    classes_qs = GradeClass.objects.for_school(school.id)
    sections_qs = Section.objects.for_school(school.id)
    filings_qs = StatutoryComplianceFiling.objects.for_school(school.id)

    active_students = list(active_students_qs)
    active_staff = list(active_staff_qs)
    total_students = len(active_students)
    total_staff = len(active_staff)
    classes_count = classes_qs.count()
    sections_count = sections_qs.count()
    branches_count = school.branches.count() if hasattr(school, "branches") else 0

    ptr = f"1:{round(total_students / total_staff)}" if total_staff > 0 else "—"
    qualified_count = sum(1 for st in active_staff if _is_qualified_teacher(st.qualification))
    qualified_pct = _pct(qualified_count, total_staff)

    # Attendance aggregate (from latest recorded date or student average)
    att_qs = StudentAttendanceRecord.objects.for_school(school.id).for_branch(branch_id)
    att_total = att_qs.count()
    if att_total > 0:
        att_present = att_qs.filter(status__in=["Present", "Late", "present", "late"]).count()
        avg_attendance_pct = _pct(att_present, att_total)
    elif total_students > 0:
        avg_attendance_pct = round(
            sum(float(s.attendance_pct or 0) for s in active_students) / total_students, 1
        )
    else:
        avg_attendance_pct = 0.0

    # Exam pass rate (from logged marks)
    marks_qs = StudentExamMark.objects.for_school(school.id).for_branch(branch_id)
    marks_total = marks_qs.count()
    if marks_total > 0:
        marks_passed = 0
        for mk in marks_qs.only("total_marks", "max_total_marks"):
            max_m = float(mk.max_total_marks or 0)
            got_m = float(mk.total_marks or 0)
            if max_m > 0 and (got_m / max_m) >= 0.33:
                marks_passed += 1
        exam_pass_rate_pct = _pct(marks_passed, marks_total)
    else:
        exam_pass_rate_pct = 0.0

    # ── 1. UDISE+ School Profile DCF ─────────────────────────────────────────
    school_fields_check = [
        ("affiliation_number", "Affiliation / UDISE Code", school.affiliation_number),
        ("principal_name", "Head of School / Principal", school.principal_name),
        ("city", "City / Block", school.city),
        ("state", "State / UT", school.state),
        ("pincode", "PIN Code", school.pincode),
        ("established_year", "Year of Establishment", school.established_year),
    ]
    school_missing = [label for _, label, val in school_fields_check if not str(val or "").strip()]
    school_ready_pct = _pct(len(school_fields_check) - len(school_missing), len(school_fields_check))

    udise_school_rows = [
        {"field": "School Name", "value": school.name, "source": "Institution Master", "status": "Verified" if school.name else "Missing"},
        {"field": "School Short Code", "value": school.short_code or "—", "source": "Institution Master", "status": "Verified" if school.short_code else "Missing"},
        {"field": "Board Affiliation", "value": school.board_affiliation or "—", "source": "Institution Master", "status": "Verified" if school.board_affiliation else "Missing"},
        {"field": "Affiliation / UDISE Code", "value": school.affiliation_number or "—", "source": "School Profile", "status": "Verified" if school.affiliation_number else "Missing"},
        {"field": "Academic Level", "value": school.academic_level or "—", "source": "School Profile", "status": "Verified"},
        {"field": "Head of School (Principal)", "value": school.principal_name or "—", "source": "School Profile", "status": "Verified" if school.principal_name else "Missing"},
        {"field": "Location (City, State, PIN)", "value": ", ".join(x for x in [school.city, school.state, school.pincode] if x) or "—", "source": "School Profile", "status": "Verified" if school.city and school.state and school.pincode else "Incomplete"},
        {"field": "Active Campuses / Branches", "value": str(branches_count), "source": "Branch Registry", "status": "Verified"},
        {"field": "Operational Classes / Sections", "value": f"{classes_count} Classes / {sections_count} Sections", "source": "Academics Module", "status": "Verified" if classes_count > 0 else "Empty"},
        {"field": "Total Enrolled Students (Active)", "value": str(total_students), "source": "Student Master", "status": "Verified" if total_students > 0 else "Empty"},
        {"field": "Total Teaching & Active Staff", "value": str(total_staff), "source": "Staff Directory", "status": "Verified" if total_staff > 0 else "Empty"},
        {"field": "Pupil-Teacher Ratio (PTR)", "value": ptr, "source": "Computed (MoE Norm ≤ 30:1)", "status": "Verified" if total_staff > 0 else "Pending"},
    ]

    # ── 2. UDISE+ Student SDMS / Enrollment Matrix ───────────────────────────
    by_class: dict[str, dict[str, int]] = defaultdict(lambda: {
        "boys": 0, "girls": 0, "other": 0,
        "general": 0, "obc": 0, "sc": 0, "st": 0, "ews_rte": 0, "total": 0,
    })
    missing_dob = 0
    missing_mother = 0
    missing_aadhaar = 0
    for s in active_students:
        cls_name = (
            s.current_grade_class.name
            if s.current_grade_class_id and s.current_grade_class
            else (s.class_section_label.split("-")[0].strip() if s.class_section_label else "Unassigned")
        )
        bucket = by_class[cls_name]
        bucket["total"] += 1
        g = (s.gender or "").lower()
        if g == "female":
            bucket["girls"] += 1
        elif g == "male":
            bucket["boys"] += 1
        else:
            bucket["other"] += 1

        cat = _norm_category(s.category_quota)
        if cat == "EWS / RTE":
            bucket["ews_rte"] += 1
        elif cat == "SC":
            bucket["sc"] += 1
        elif cat == "ST":
            bucket["st"] += 1
        elif cat == "OBC":
            bucket["obc"] += 1
        else:
            bucket["general"] += 1

        if not s.date_of_birth:
            missing_dob += 1
        if not (s.mother_name or "").strip():
            missing_mother += 1
        if not (s.aadhaar_masked or "").strip():
            missing_aadhaar += 1

    matrix_rows = [
        {"grade": grade, **vals}
        for grade, vals in sorted(by_class.items(), key=lambda kv: kv[0])
    ]
    sdms_missing = []
    if missing_dob:
        sdms_missing.append(f"{missing_dob} student(s) missing Date of Birth")
    if missing_mother:
        sdms_missing.append(f"{missing_mother} student(s) missing Mother's Name")
    if missing_aadhaar:
        sdms_missing.append(f"{missing_aadhaar} student(s) missing masked Aadhaar / PEN")
    sdms_ready_pct = 100.0 if total_students == 0 else round(
        ((total_students * 3 - missing_dob - missing_mother - missing_aadhaar) / (total_students * 3)) * 100, 1
    )

    # ── 3. UDISE+ Teacher DCF Roster ─────────────────────────────────────────
    teacher_rows_all = []
    missing_qual = 0
    for st in active_staff:
        if not (st.qualification or "").strip():
            missing_qual += 1
        teacher_rows_all.append({
            "employee_code": st.employee_code,
            "full_name": st.full_name,
            "designation": st.designation_title,
            "department": st.department_name,
            "primary_subject": st.primary_subject or "—",
            "qualification": st.qualification or "—",
            "experience_years": st.experience_years,
            "joining_date": _format_date(st.joining_date),
            "weekly_periods": st.weekly_periods_load,
            "status": st.employment_status,
        })
    teacher_missing = [f"{missing_qual} staff missing qualification"] if missing_qual else []
    teacher_ready_pct = 100.0 if total_staff == 0 else _pct(total_staff - missing_qual, total_staff)

    # ── 4. CBSE / SARAS & OASIS Mandatory Public Disclosure ──────────────────
    filings_list = list(filings_qs)
    verified_filings = sum(
        1 for f in filings_list if "verified" in (f.submission_status or "").lower() or "compliant" in (f.submission_status or "").lower() or "filed" in (f.submission_status or "").lower()
    )
    cbse_rows = [
        {"section": "A. General Info", "parameter": "Name of School", "value": school.name, "status": "Ready"},
        {"section": "A. General Info", "parameter": "Board / Affiliation No.", "value": f"{school.board_affiliation} / {school.affiliation_number or 'Not Set'}", "status": "Ready" if school.affiliation_number else "Action Required"},
        {"section": "A. General Info", "parameter": "Principal / Head of Institution", "value": school.principal_name or "Not Set", "status": "Ready" if school.principal_name else "Action Required"},
        {"section": "B. Documents", "parameter": "Statutory Compliance Filings Recorded", "value": f"{verified_filings} verified / {len(filings_list)} total", "status": "Ready" if len(filings_list) > 0 else "Action Required"},
        {"section": "C. Academics", "parameter": "Enrolled Students (Active)", "value": str(total_students), "status": "Ready" if total_students > 0 else "Empty"},
        {"section": "C. Academics", "parameter": "Average Attendance %", "value": f"{avg_attendance_pct}%", "status": "Ready" if avg_attendance_pct >= 75 else "Below 75% Norm"},
        {"section": "C. Academics", "parameter": "Exam Pass Rate (Logged Marks)", "value": f"{exam_pass_rate_pct}% ({marks_total} entries)" if marks_total > 0 else "No Marks Logged", "status": "Ready" if marks_total > 0 else "Pending"},
        {"section": "D. Staff (Teaching)", "parameter": "Total Active Teaching / Staff", "value": str(total_staff), "status": "Ready" if total_staff > 0 else "Empty"},
        {"section": "D. Staff (Teaching)", "parameter": "Qualified Faculty (B.Ed / PG / Ph.D)", "value": f"{qualified_count} / {total_staff} ({qualified_pct}%)", "status": "Ready" if qualified_pct >= 80 else "Review Needed"},
        {"section": "D. Staff (Teaching)", "parameter": "Pupil-Teacher Ratio (PTR)", "value": ptr, "status": "Ready" if total_staff > 0 else "Pending"},
        {"section": "E. Infrastructure", "parameter": "Classes & Sections Running", "value": f"{classes_count} Classes · {sections_count} Sections · {branches_count} Campus(es)", "status": "Ready" if classes_count > 0 else "Empty"},
    ]
    cbse_missing = []
    if not school.affiliation_number:
        cbse_missing.append("CBSE Affiliation Number not configured")
    if len(filings_list) == 0:
        cbse_missing.append("No statutory compliance filings recorded (Fire NOC, Building Safety, Affiliation)")
    if total_staff > 0 and qualified_pct < 80:
        cbse_missing.append(f"Only {qualified_pct}% of staff list B.Ed/PG/Ph.D qualifications")
    cbse_ready_pct = _pct(sum(1 for r in cbse_rows if r["status"] == "Ready"), len(cbse_rows))

    # ── 5. RTE Act Section 12(1)(c) — 25% EWS / Disadvantaged Group Audit ────
    rte_students = [s for s in active_students if _is_rte_or_reserved(s.category_quota)]
    rte_count = len(rte_students)
    rte_pct = _pct(rte_count, total_students)
    rte_rows_all = [
        {
            "admission_number": s.admission_number,
            "full_name": s.full_name,
            "class_section": s.class_section_label or "—",
            "gender": s.gender.title() if s.gender else "—",
            "category_quota": s.category_quota or "—",
            "guardian_name": s.primary_guardian_name or "—",
            "guardian_phone": s.guardian_phone or "—",
            "aadhaar_masked": s.aadhaar_masked or "Missing",
            "status": s.status.title(),
        }
        for s in rte_students
    ]
    rte_missing = []
    if total_students > 0 and rte_pct < 25:
        rte_missing.append(f"Reserved / EWS share is {rte_pct}% (RTE norm: 25% for entry-level seats)")
    rte_missing_aadhaar = sum(1 for s in rte_students if not (s.aadhaar_masked or "").strip())
    if rte_missing_aadhaar:
        rte_missing.append(f"{rte_missing_aadhaar} RTE/reserved student(s) missing Aadhaar / PEN")
    rte_ready_pct = 100.0 if rte_count == 0 else _pct(rte_count - rte_missing_aadhaar, rte_count)

    # ── 6. TC / Exit & APAAR Readiness Register ──────────────────────────────
    tc_qs = all_students_qs.filter(
        Q(status__in=[Student.Status.TRANSFERRED, Student.Status.WITHDRAWN, Student.Status.GRADUATED])
    ).order_by("-updated_at")
    tc_rows_all = [
        {
            "admission_number": s.admission_number,
            "full_name": s.full_name,
            "class_section": s.class_section_label or "—",
            "status": s.status.title(),
            "guardian_name": s.primary_guardian_name or "—",
            "date_of_birth": _format_date(s.date_of_birth) or "Missing",
            "aadhaar_masked": s.aadhaar_masked or "Missing",
            "fee_status": s.fee_status or "—",
        }
        for s in tc_qs
    ]
    tc_missing = []
    tc_incomplete = sum(1 for r in tc_rows_all if r["date_of_birth"] == "Missing" or r["aadhaar_masked"] == "Missing")
    if tc_incomplete:
        tc_missing.append(f"{tc_incomplete} exit/TC record(s) missing DOB or masked Aadhaar")
    tc_ready_pct = 100.0 if len(tc_rows_all) == 0 else _pct(len(tc_rows_all) - tc_incomplete, len(tc_rows_all))

    limit = MAX_EXPORT_ROWS if include_full_rows else PREVIEW_LIMIT

    packs = [
        {
            "id": "udise_school_profile",
            "code": "UDISE-DCF-01",
            "group": "udise",
            "authority": "MoE / UDISE+ DCF",
            "title": "UDISE+ School Profile & PTR",
            "description": "Basic school profile, affiliation, branch count, class/section totals, and Pupil-Teacher Ratio.",
            "row_count": len(udise_school_rows),
            "readiness_pct": school_ready_pct,
            "missing_fields": school_missing,
            "columns": [
                {"key": "field", "label": "DCF Parameter"},
                {"key": "value", "label": "Live Value"},
                {"key": "source", "label": "Source Module"},
                {"key": "status", "label": "Audit Status"},
            ],
            "rows": udise_school_rows,
        },
        {
            "id": "udise_student_matrix",
            "code": "UDISE-SDMS-02",
            "group": "udise",
            "authority": "MoE / UDISE+ SDMS",
            "title": "Student Enrollment Matrix (Class × Gender × Category)",
            "description": "Class-wise Boys/Girls/Other and General/OBC/SC/ST/EWS-RTE distribution for SDMS filing.",
            "row_count": len(matrix_rows),
            "readiness_pct": sdms_ready_pct,
            "missing_fields": sdms_missing,
            "columns": [
                {"key": "grade", "label": "Class"},
                {"key": "boys", "label": "Boys"},
                {"key": "girls", "label": "Girls"},
                {"key": "other", "label": "Other"},
                {"key": "general", "label": "General"},
                {"key": "obc", "label": "OBC"},
                {"key": "sc", "label": "SC"},
                {"key": "st", "label": "ST"},
                {"key": "ews_rte", "label": "EWS / RTE"},
                {"key": "total", "label": "Total"},
            ],
            "rows": matrix_rows[:limit],
        },
        {
            "id": "udise_teacher_dcf",
            "code": "UDISE-TCH-03",
            "group": "udise",
            "authority": "MoE / UDISE+ Teacher DCF",
            "title": "Teacher Profile & Qualifications DCF",
            "description": "Active teaching & staff qualifications, subjects, tenure, and weekly period load.",
            "row_count": len(teacher_rows_all),
            "readiness_pct": teacher_ready_pct,
            "missing_fields": teacher_missing,
            "columns": [
                {"key": "employee_code", "label": "Emp Code"},
                {"key": "full_name", "label": "Name"},
                {"key": "designation", "label": "Designation"},
                {"key": "department", "label": "Department"},
                {"key": "primary_subject", "label": "Subject"},
                {"key": "qualification", "label": "Qualification"},
                {"key": "experience_years", "label": "Exp (Yrs)"},
                {"key": "joining_date", "label": "Joined"},
                {"key": "weekly_periods", "label": "Periods/Wk"},
                {"key": "status", "label": "Status"},
            ],
            "rows": teacher_rows_all[:limit],
        },
        {
            "id": "cbse_saras_oasis",
            "code": "CBSE-SARAS-04",
            "group": "cbse",
            "authority": "CBSE / SARAS & OASIS",
            "title": "CBSE Mandatory Public Disclosure",
            "description": "Appendix-IX public disclosure pack covering affiliation, academics, qualified faculty, and infrastructure.",
            "row_count": len(cbse_rows),
            "readiness_pct": cbse_ready_pct,
            "missing_fields": cbse_missing,
            "columns": [
                {"key": "section", "label": "Disclosure Section"},
                {"key": "parameter", "label": "Parameter"},
                {"key": "value", "label": "Reported Value"},
                {"key": "status", "label": "Status"},
            ],
            "rows": cbse_rows,
        },
        {
            "id": "rte_25_audit",
            "code": "RTE-EWS-05",
            "group": "rte",
            "authority": "RTE Sec 12(1)(c) / DEO",
            "title": "RTE 25% EWS & Reserved Category Audit",
            "description": "Reimbursement-ready roster of EWS, RTE, BPL, SC, ST, and OBC enrolled students.",
            "row_count": len(rte_rows_all),
            "readiness_pct": rte_ready_pct,
            "missing_fields": rte_missing,
            "columns": [
                {"key": "admission_number", "label": "Adm No"},
                {"key": "full_name", "label": "Student Name"},
                {"key": "class_section", "label": "Class"},
                {"key": "gender", "label": "Gender"},
                {"key": "category_quota", "label": "Category / Quota"},
                {"key": "guardian_name", "label": "Guardian"},
                {"key": "guardian_phone", "label": "Phone"},
                {"key": "aadhaar_masked", "label": "Aadhaar / PEN"},
                {"key": "status", "label": "Status"},
            ],
            "rows": rte_rows_all[:limit],
        },
        {
            "id": "tc_apaar_register",
            "code": "TC-STAT-06",
            "group": "rte",
            "authority": "State DEO / Board",
            "title": "TC / Exit & APAAR Readiness Register",
            "description": "Transferred, withdrawn, and graduated student records with fee clearance and identity checks.",
            "row_count": len(tc_rows_all),
            "readiness_pct": tc_ready_pct,
            "missing_fields": tc_missing,
            "columns": [
                {"key": "admission_number", "label": "Adm No"},
                {"key": "full_name", "label": "Student Name"},
                {"key": "class_section", "label": "Last Class"},
                {"key": "status", "label": "Exit Status"},
                {"key": "guardian_name", "label": "Guardian"},
                {"key": "date_of_birth", "label": "DOB"},
                {"key": "aadhaar_masked", "label": "Aadhaar / PEN"},
                {"key": "fee_status", "label": "Fee Clearance"},
            ],
            "rows": tc_rows_all[:limit],
        },
    ]

    avg_readiness = round(sum(p["readiness_pct"] for p in packs) / len(packs), 1)
    summary = {
        "school_name": school.name,
        "school_code": school.short_code,
        "school_board": school.board_affiliation,
        "affiliation_number": school.affiliation_number or "",
        "city": school.city or "",
        "state": school.state or "",
        "principal_name": school.principal_name or "",
        "total_active_students": total_students,
        "total_staff": total_staff,
        "ptr_ratio": ptr,
        "rte_count": rte_count,
        "rte_pct": rte_pct,
        "verified_filings_count": verified_filings,
        "total_filings_count": len(filings_list),
        "avg_readiness_pct": avg_readiness,
    }
    return summary, packs


class StatutoryReportsView(APIView):
    """Live government & board statutory reporting endpoint (UDISE+, CBSE/SARAS, RTE 25%, TC)."""

    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ):
            raise PermissionDenied("Government & statutory reports require administrative access.")

        pack_id = request.query_params.get("pack", "").strip()
        export_fmt = request.query_params.get("format", "").strip().lower()
        branch_id = getattr(request.branch, "id", None)

        summary, packs = _build_packs(
            request.school,
            branch_id,
            include_full_rows=(export_fmt == "csv"),
        )

        if export_fmt == "csv":
            target = next((p for p in packs if p["id"] == pack_id), None)
            if not target:
                raise ValidationError({"pack": "Select a valid statutory report pack for CSV export."})
            response = HttpResponse(content_type="text/csv; charset=utf-8")
            filename = f"{target['code'].lower()}.csv"
            response["Content-Disposition"] = f'attachment; filename="{filename}"'
            response["Cache-Control"] = "private, no-store"
            writer = csv.writer(response)
            writer.writerow([col["label"] for col in target["columns"]])
            keys = [col["key"] for col in target["columns"]]
            for row in target["rows"]:
                writer.writerow([csv_cell(row.get(k, "")) for k in keys])
            return response

        if pack_id:
            target = next((p for p in packs if p["id"] == pack_id), None)
            if not target:
                raise ValidationError({"pack": "Unknown statutory report pack."})
            return Response({"success": True, "summary": summary, "pack": target})

        return Response({"success": True, "summary": summary, "packs": packs})
