"""Government & Statutory Compliance Report Packs (UDISE+, CBSE Appendix-IX & LOC, MPBSE, RTE 25%, TC).

Computes all matrices, counts, and readiness checks strictly from live school ORM records.
Formats dates as DD/MM/YYYY to match Indian government portal upload templates (udiseplus.gov.in,
CBSE SARAS/OASIS/LOC, and MPBSE MPOnline).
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


def _format_in_date(val) -> str:
    """Format date as DD/MM/YYYY per UDISE+, CBSE LOC, and MPBSE upload specs."""
    if val is None:
        return ""
    if isinstance(val, date):
        return val.strftime("%d/%m/%Y")
    return str(val)


def _is_senior_class(label: str | None, grade_name: str | None) -> bool:
    combined = f"{grade_name or ''} {label or ''}".lower()
    return any(tok in combined for tok in ("9", "10", "11", "12", "ix", "x", "xi", "xii"))


def _is_entry_board_class(label: str | None, grade_name: str | None) -> bool:
    combined = f"{grade_name or ''} {label or ''}".lower()
    return any(tok in combined for tok in ("9", "11")) and not any(tok in combined for tok in ("10", "12"))


def _classify_teacher_cadre(designation: str | None) -> str:
    d = (designation or "").lower()
    if any(k in d for k in ("pgt", "senior", "hod", "head", "lecturer")):
        return "PGT"
    if any(k in d for k in ("tgt", "middle", "high school")):
        return "TGT"
    if any(k in d for k in ("prt", "primary", "nursery", "kindergarten")):
        return "PRT"
    return "Other"


def _build_packs(school, branch_id, include_full_rows: bool = False):
    active_students_qs = (
        Student.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(status=Student.Status.ACTIVE)
        .select_related("current_grade_class", "current_section")
    )
    all_students_qs = Student.objects.for_school(school.id).for_branch(branch_id)
    staff_qs = StaffProfile.objects.for_school(school.id).for_branch(branch_id)
    active_staff_qs = staff_qs.exclude(
        employment_status__in=[StaffProfile.EmploymentStatus.RESIGNED, StaffProfile.EmploymentStatus.EXITED]
    )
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

    udise_code = (getattr(school, "udise_code", "") or "").strip()
    board_school_code = (getattr(school, "board_school_code", "") or "").strip()
    medium = (getattr(school, "medium_of_instruction", "") or "English").strip()
    affiliation_no = (school.affiliation_number or "").strip()
    board_label = school.board_affiliation or "CBSE"

    ptr = f"1:{round(total_students / total_staff)}" if total_staff > 0 else "—"
    qualified_count = sum(1 for st in active_staff if _is_qualified_teacher(st.qualification))
    qualified_pct = _pct(qualified_count, total_staff)

    cadres = {"PGT": 0, "TGT": 0, "PRT": 0, "Other": 0}
    for st in active_staff:
        cadres[_classify_teacher_cadre(st.designation_title)] += 1

    # Attendance aggregate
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

    # ── 1. UDISE+ Section 1: School Profile DCF ──────────────────────────────
    school_fields_check = [
        ("udise_code", "11-digit UDISE+ Code", udise_code),
        ("affiliation_number", "Board Affiliation / Recognition No.", affiliation_no),
        ("board_school_code", "Board School Code (CBSE / MPBSE)", board_school_code),
        ("principal_name", "Head of School / Principal", school.principal_name),
        ("city", "City / District", school.city),
        ("state", "State / UT", school.state),
        ("pincode", "PIN Code", school.pincode),
    ]
    school_missing = [label for _, label, val in school_fields_check if not str(val or "").strip()]
    school_ready_pct = _pct(len(school_fields_check) - len(school_missing), len(school_fields_check))

    udise_school_rows = [
        {"field": "11-Digit UDISE+ Code", "value": udise_code or "Not Set", "source": "School Profile", "status": "Verified" if udise_code else "Missing"},
        {"field": "School Name", "value": school.name, "source": "School Profile", "status": "Verified" if school.name else "Missing"},
        {"field": "Board Affiliation", "value": board_label, "source": "School Profile", "status": "Verified"},
        {"field": "Affiliation / Recognition No.", "value": affiliation_no or "Not Set", "source": "School Profile", "status": "Verified" if affiliation_no else "Missing"},
        {"field": "Board School Code / Sanstha Kramank", "value": board_school_code or "Not Set", "source": "School Profile", "status": "Verified" if board_school_code else "Missing"},
        {"field": "Medium of Instruction", "value": medium, "source": "School Profile", "status": "Verified"},
        {"field": "Academic Level / Category", "value": school.academic_level or "—", "source": "School Profile", "status": "Verified"},
        {"field": "Head of School (Principal)", "value": school.principal_name or "Not Set", "source": "School Profile", "status": "Verified" if school.principal_name else "Missing"},
        {"field": "Location (City, State, PIN)", "value": ", ".join(x for x in [school.city, school.state, school.pincode] if x) or "—", "source": "School Profile", "status": "Verified" if school.city and school.state and school.pincode else "Incomplete"},
        {"field": "Active Campuses / Branches", "value": str(branches_count), "source": "Branch Registry", "status": "Verified"},
        {"field": "Operational Classes / Sections", "value": f"{classes_count} Classes / {sections_count} Sections", "source": "Academics Module", "status": "Verified" if classes_count > 0 else "Empty"},
        {"field": "Active Students / Staff (PTR)", "value": f"{total_students} Students / {total_staff} Staff (PTR {ptr})", "source": "Computed (MoE Norm ≤ 30:1)", "status": "Verified" if total_staff > 0 else "Pending"},
    ]

    # ── 2. UDISE+ SDMS Student Profile Roster (PEN/APAAR upload template) ───
    missing_dob = 0
    missing_mother = 0
    missing_aadhaar = 0
    sdms_rows_all = []
    by_class: dict[str, dict[str, int]] = defaultdict(lambda: {
        "boys": 0, "girls": 0, "other": 0,
        "general": 0, "obc": 0, "sc": 0, "st": 0, "ews_rte": 0, "total": 0,
    })

    for s in active_students:
        custom = s.custom_fields_json if isinstance(s.custom_fields_json, dict) else {}
        pen_id = str(custom.get("pen") or custom.get("apaar_id") or "").strip()
        if not s.date_of_birth:
            missing_dob += 1
        if not (s.mother_name or "").strip():
            missing_mother += 1
        if not (s.aadhaar_masked or "").strip():
            missing_aadhaar += 1

        sdms_rows_all.append({
            "admission_number": s.admission_number,
            "pen_apaar": pen_id or "Pending",
            "full_name": s.full_name,
            "dob": _format_in_date(s.date_of_birth) or "Missing",
            "gender": s.gender.title() if s.gender else "—",
            "father_name": s.primary_guardian_name or "—",
            "mother_name": s.mother_name or "Missing",
            "category": _norm_category(s.category_quota),
            "aadhaar_masked": s.aadhaar_masked or "Missing",
            "class_section": s.class_section_label or "—",
            "joined_date": _format_in_date(s.joined_date),
        })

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

    matrix_rows = [
        {"grade": grade, **vals}
        for grade, vals in sorted(by_class.items(), key=lambda kv: kv[0])
    ]
    sdms_missing = []
    if not udise_code:
        sdms_missing.append("School 11-digit UDISE+ code not set in School Profile")
    if missing_dob:
        sdms_missing.append(f"{missing_dob} student(s) missing DOB (DD/MM/YYYY)")
    if missing_mother:
        sdms_missing.append(f"{missing_mother} student(s) missing Mother's Name")
    if missing_aadhaar:
        sdms_missing.append(f"{missing_aadhaar} student(s) missing masked Aadhaar")
    sdms_ready_pct = 100.0 if total_students == 0 else round(
        ((total_students * 3 - missing_dob - missing_mother - missing_aadhaar) / (total_students * 3)) * 100, 1
    )

    # ── 3. UDISE+ Section 3: Teacher DCF Roster ──────────────────────────────
    teacher_rows_all = []
    missing_qual = 0
    for st in active_staff:
        if not (st.qualification or "").strip():
            missing_qual += 1
        teacher_rows_all.append({
            "employee_code": st.employee_code,
            "full_name": st.full_name,
            "cadre": _classify_teacher_cadre(st.designation_title),
            "designation": st.designation_title,
            "department": st.department_name,
            "primary_subject": st.primary_subject or "—",
            "qualification": st.qualification or "—",
            "experience_years": st.experience_years,
            "joining_date": _format_in_date(st.joining_date),
            "weekly_periods": st.weekly_periods_load,
            "status": st.employment_status,
        })
    teacher_missing = [f"{missing_qual} staff missing qualification"] if missing_qual else []
    teacher_ready_pct = 100.0 if total_staff == 0 else _pct(total_staff - missing_qual, total_staff)

    # ── 4. CBSE Appendix-IX Mandatory Public Disclosure (Sections A–E) ───────
    filings_list = list(filings_qs)
    verified_filings = sum(
        1 for f in filings_list
        if any(tok in (f.submission_status or "").lower() for tok in ("verified", "compliant", "filed"))
    )

    def _has_filing(keyword: str) -> str:
        match = next(
            (f for f in filings_list if keyword in (f.title or "").lower() or keyword in (f.authority_name or "").lower()),
            None,
        )
        if not match:
            return "Missing"
        return match.submission_status or "Recorded"

    cbse_rows = [
        {"section": "A. General Info", "parameter": "Name of School", "value": school.name, "status": "Ready"},
        {"section": "A. General Info", "parameter": "CBSE Affiliation No.", "value": affiliation_no or "Not Set", "status": "Ready" if affiliation_no else "Action Required"},
        {"section": "A. General Info", "parameter": "CBSE School Code", "value": board_school_code or "Not Set", "status": "Ready" if board_school_code else "Action Required"},
        {"section": "A. General Info", "parameter": "Complete Address with PIN", "value": ", ".join(x for x in [school.city, school.state, school.pincode] if x) or "Not Set", "status": "Ready" if school.city and school.pincode else "Incomplete"},
        {"section": "A. General Info", "parameter": "Principal / Head of School", "value": school.principal_name or "Not Set", "status": "Ready" if school.principal_name else "Action Required"},
        {"section": "B. Documents", "parameter": "Society / Trust / NOC / RTE Recognition", "value": f"{verified_filings} verified / {len(filings_list)} total filings", "status": "Ready" if verified_filings > 0 else "Action Required"},
        {"section": "B. Documents", "parameter": "Building Safety Certificate (NBC)", "value": _has_filing("building"), "status": "Ready" if _has_filing("building") != "Missing" else "Action Required"},
        {"section": "B. Documents", "parameter": "Fire Safety Certificate", "value": _has_filing("fire"), "status": "Ready" if _has_filing("fire") != "Missing" else "Action Required"},
        {"section": "B. Documents", "parameter": "Water, Health & Sanitation Certificate", "value": _has_filing("health"), "status": "Ready" if _has_filing("health") != "Missing" else "Action Required"},
        {"section": "C. Academics", "parameter": "Active Students / Avg Attendance", "value": f"{total_students} Students · {avg_attendance_pct}%", "status": "Ready" if avg_attendance_pct >= 75 else "Below 75% Norm"},
        {"section": "C. Academics", "parameter": "Board / Term Result (Pass Rate)", "value": f"{exam_pass_rate_pct}% ({marks_total} marks logged)" if marks_total > 0 else "No Marks Logged", "status": "Ready" if marks_total > 0 else "Pending"},
        {"section": "D. Staff (Teaching)", "parameter": "Total Teachers (PGT / TGT / PRT)", "value": f"{total_staff} (PGT {cadres['PGT']} · TGT {cadres['TGT']} · PRT {cadres['PRT']})", "status": "Ready" if total_staff > 0 else "Empty"},
        {"section": "D. Staff (Teaching)", "parameter": "Qualified Faculty (B.Ed / PG / Ph.D)", "value": f"{qualified_count} / {total_staff} ({qualified_pct}%)", "status": "Ready" if qualified_pct >= 80 else "Review Needed"},
        {"section": "D. Staff (Teaching)", "parameter": "Teacher-Section / PTR Ratio", "value": f"PTR {ptr} · {sections_count} Sections", "status": "Ready" if total_staff > 0 else "Pending"},
        {"section": "E. Infrastructure", "parameter": "Operational Classes & Campuses", "value": f"{classes_count} Classes · {sections_count} Sections · {branches_count} Campus(es)", "status": "Ready" if classes_count > 0 else "Empty"},
    ]
    cbse_missing = []
    if not affiliation_no:
        cbse_missing.append("CBSE Affiliation Number not configured in School Profile")
    if not board_school_code:
        cbse_missing.append("CBSE School Code not configured in School Profile")
    if _has_filing("fire") == "Missing" or _has_filing("building") == "Missing":
        cbse_missing.append("Record Fire Safety & Building Safety certificates in Filing Log")
    cbse_ready_pct = _pct(sum(1 for r in cbse_rows if r["status"] == "Ready"), len(cbse_rows))

    # ── 5. CBSE List of Candidates (LOC) Draft (Classes 9–12) ────────────────
    loc_students = [
        s for s in active_students
        if _is_senior_class(s.class_section_label, s.current_grade_class.name if s.current_grade_class else "")
    ]
    loc_rows_all = [
        {
            "admission_number": s.admission_number,
            "full_name": s.full_name,
            "father_name": s.primary_guardian_name or "—",
            "mother_name": s.mother_name or "Missing",
            "dob": _format_in_date(s.date_of_birth) or "Missing",
            "gender": s.gender.title() if s.gender else "—",
            "category": _norm_category(s.category_quota),
            "class_section": s.class_section_label or "—",
            "aadhaar_masked": s.aadhaar_masked or "Missing",
        }
        for s in loc_students
    ]
    loc_incomplete = sum(1 for r in loc_rows_all if r["dob"] == "Missing" or r["mother_name"] == "Missing")
    loc_missing = [f"{loc_incomplete} candidate(s) missing DOB or Mother's Name for LOC"] if loc_incomplete else []
    loc_ready_pct = 100.0 if not loc_rows_all else _pct(len(loc_rows_all) - loc_incomplete, len(loc_rows_all))

    # ── 6. MP Board (MPBSE) Recognition & School Code Summary ────────────────
    mp_senior_count = len(loc_students)
    mp_entry_students = [
        s for s in active_students
        if _is_entry_board_class(s.class_section_label, s.current_grade_class.name if s.current_grade_class else "")
    ]
    mp_rec_rows = [
        {"field": "Institution Name (MPBSE)", "value": school.name, "status": "Ready"},
        {"field": "MPBSE School Code (Sanstha Kramank)", "value": board_school_code or "Not Set", "status": "Ready" if board_school_code else "Action Required"},
        {"field": "11-Digit UDISE+ Code", "value": udise_code or "Not Set", "status": "Ready" if udise_code else "Action Required"},
        {"field": "Recognition / Affiliation No.", "value": affiliation_no or "Not Set", "status": "Ready" if affiliation_no else "Action Required"},
        {"field": "Medium of Instruction", "value": medium, "status": "Ready"},
        {"field": "District / City & State", "value": ", ".join(x for x in [school.city, school.state, school.pincode] if x) or "Not Set", "status": "Ready" if school.city and school.state else "Incomplete"},
        {"field": "Principal / Forwarding Head", "value": school.principal_name or "Not Set", "status": "Ready" if school.principal_name else "Action Required"},
        {"field": "Class 9 & 11 Enrollment Cohort", "value": f"{len(mp_entry_students)} students (total Cls 9–12: {mp_senior_count})", "status": "Ready" if mp_senior_count > 0 else "Empty"},
    ]
    mp_rec_missing = []
    if not board_school_code:
        mp_rec_missing.append("MPBSE School Code (Sanstha Kramank) not set in School Profile")
    if not udise_code:
        mp_rec_missing.append("11-digit UDISE+ Code not set in School Profile")
    mp_rec_ready_pct = _pct(sum(1 for r in mp_rec_rows if r["status"] == "Ready"), len(mp_rec_rows))

    # ── 7. MPBSE Class 9/11 Enrollment & Dakhil Kharij Format ────────────────
    mp_missing_samagra = 0
    mp_enr_rows_all = []
    for s in active_students:
        custom = s.custom_fields_json if isinstance(s.custom_fields_json, dict) else {}
        samagra = str(custom.get("samagra_id") or custom.get("samagra") or "").strip()
        if not samagra:
            mp_missing_samagra += 1
        mp_enr_rows_all.append({
            "admission_number": s.admission_number,
            "full_name": s.full_name,
            "father_name": s.primary_guardian_name or "—",
            "mother_name": s.mother_name or "Missing",
            "dob": _format_in_date(s.date_of_birth) or "Missing",
            "gender": s.gender.title() if s.gender else "—",
            "category": _norm_category(s.category_quota),
            "samagra_id": samagra or "Missing",
            "aadhaar_masked": s.aadhaar_masked or "Missing",
            "class_section": s.class_section_label or "—",
            "medium": medium,
        })
    mp_enr_missing = []
    if mp_missing_samagra:
        mp_enr_missing.append(f"{mp_missing_samagra} student(s) missing MP Samagra ID (9-digit member ID)")
    if missing_dob:
        mp_enr_missing.append(f"{missing_dob} student(s) missing DOB (DD/MM/YYYY)")
    mp_enr_ready_pct = 100.0 if not mp_enr_rows_all else round(
        ((len(mp_enr_rows_all) * 2 - mp_missing_samagra - missing_dob) / (len(mp_enr_rows_all) * 2)) * 100, 1
    )

    # ── 8. RTE Act Section 12(1)(c) — 25% EWS / Disadvantaged Group Audit ────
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
        rte_missing.append(f"{rte_missing_aadhaar} RTE/reserved student(s) missing masked Aadhaar")
    rte_ready_pct = 100.0 if rte_count == 0 else _pct(rte_count - rte_missing_aadhaar, rte_count)

    # ── 9. TC / Dakhil Kharij Exit & APAAR Readiness Register ────────────────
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
            "dob": _format_in_date(s.date_of_birth) or "Missing",
            "aadhaar_masked": s.aadhaar_masked or "Missing",
            "fee_status": s.fee_status or "—",
        }
        for s in tc_qs
    ]
    tc_incomplete = sum(1 for r in tc_rows_all if r["dob"] == "Missing" or r["aadhaar_masked"] == "Missing")
    tc_missing = [f"{tc_incomplete} exit/TC record(s) missing DOB or masked Aadhaar"] if tc_incomplete else []
    tc_ready_pct = 100.0 if not tc_rows_all else _pct(len(tc_rows_all) - tc_incomplete, len(tc_rows_all))

    limit = MAX_EXPORT_ROWS if include_full_rows else PREVIEW_LIMIT

    packs = [
        {
            "id": "udise_school_profile",
            "code": "UDISE-DCF-01",
            "group": "udise",
            "authority": "MoE / UDISE+ DCF",
            "title": "Section 1: School Profile & PTR",
            "description": "11-digit UDISE+ code, board/affiliation, medium, location, and PTR.",
            "row_count": len(udise_school_rows),
            "readiness_pct": school_ready_pct,
            "missing_fields": school_missing,
            "columns": [
                {"key": "field", "label": "DCF Parameter"},
                {"key": "value", "label": "Live Value"},
                {"key": "source", "label": "Source"},
                {"key": "status", "label": "Status"},
            ],
            "rows": udise_school_rows,
        },
        {
            "id": "udise_student_sdms",
            "code": "UDISE-SDMS-02",
            "group": "udise",
            "authority": "MoE / UDISE+ SDMS",
            "title": "Student Profile (PEN / APAAR Upload)",
            "description": "Student-wise SDMS format with DD/MM/YYYY dates, parent names, social category & Aadhaar.",
            "row_count": len(sdms_rows_all),
            "readiness_pct": sdms_ready_pct,
            "missing_fields": sdms_missing,
            "columns": [
                {"key": "admission_number", "label": "Adm No"},
                {"key": "pen_apaar", "label": "PEN / APAAR"},
                {"key": "full_name", "label": "Student Name"},
                {"key": "dob", "label": "DOB (DD/MM/YYYY)"},
                {"key": "gender", "label": "Gender"},
                {"key": "father_name", "label": "Father Name"},
                {"key": "mother_name", "label": "Mother Name"},
                {"key": "category", "label": "Category"},
                {"key": "aadhaar_masked", "label": "Aadhaar"},
                {"key": "class_section", "label": "Class"},
                {"key": "joined_date", "label": "Adm Date"},
            ],
            "rows": sdms_rows_all[:limit],
        },
        {
            "id": "udise_enrollment_matrix",
            "code": "UDISE-ENR-03",
            "group": "udise",
            "authority": "MoE / UDISE+ Summary",
            "title": "Class × Gender × Category Matrix",
            "description": "Class-wise Boys/Girls/Other and General/OBC/SC/ST/EWS-RTE counts.",
            "row_count": len(matrix_rows),
            "readiness_pct": sdms_ready_pct,
            "missing_fields": [],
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
            "code": "UDISE-TCH-04",
            "group": "udise",
            "authority": "MoE / Teacher DCF",
            "title": "Section 3: Teacher Profile DCF",
            "description": "Teacher codes, PGT/TGT/PRT cadre, qualifications, experience & joining dates.",
            "row_count": len(teacher_rows_all),
            "readiness_pct": teacher_ready_pct,
            "missing_fields": teacher_missing,
            "columns": [
                {"key": "employee_code", "label": "Teacher ID"},
                {"key": "full_name", "label": "Name"},
                {"key": "cadre", "label": "Cadre"},
                {"key": "designation", "label": "Designation"},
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
            "id": "cbse_appendix_ix",
            "code": "CBSE-APP-IX",
            "group": "cbse",
            "authority": "CBSE / SARAS & OASIS",
            "title": "Appendix-IX Mandatory Public Disclosure",
            "description": "Official Sections A–E disclosure (general info, safety certificates, academics, PGT/TGT/PRT, infra).",
            "row_count": len(cbse_rows),
            "readiness_pct": cbse_ready_pct,
            "missing_fields": cbse_missing,
            "columns": [
                {"key": "section", "label": "Section"},
                {"key": "parameter", "label": "Parameter"},
                {"key": "value", "label": "Reported Value"},
                {"key": "status", "label": "Status"},
            ],
            "rows": cbse_rows,
        },
        {
            "id": "cbse_loc_draft",
            "code": "CBSE-LOC-06",
            "group": "cbse",
            "authority": "CBSE / LOC (Cls 9–12)",
            "title": "List of Candidates (LOC) Draft",
            "description": "Senior/Board cohort roster formatted for CBSE LOC verification.",
            "row_count": len(loc_rows_all),
            "readiness_pct": loc_ready_pct,
            "missing_fields": loc_missing,
            "columns": [
                {"key": "admission_number", "label": "Adm No"},
                {"key": "full_name", "label": "Candidate Name"},
                {"key": "father_name", "label": "Father Name"},
                {"key": "mother_name", "label": "Mother Name"},
                {"key": "dob", "label": "DOB (DD/MM/YYYY)"},
                {"key": "gender", "label": "Gender"},
                {"key": "category", "label": "Category"},
                {"key": "class_section", "label": "Class"},
                {"key": "aadhaar_masked", "label": "Aadhaar"},
            ],
            "rows": loc_rows_all[:limit],
        },
        {
            "id": "mpbse_school_code",
            "code": "MPBSE-REC-07",
            "group": "mpbse",
            "authority": "MPBSE / Recognition",
            "title": "MP Board School Code & Recognition",
            "description": "Sanstha Kramank, UDISE+ mapping, medium, district & Cls 9/11 enrollment counts.",
            "row_count": len(mp_rec_rows),
            "readiness_pct": mp_rec_ready_pct,
            "missing_fields": mp_rec_missing,
            "columns": [
                {"key": "field", "label": "MPBSE Parameter"},
                {"key": "value", "label": "Live Value"},
                {"key": "status", "label": "Status"},
            ],
            "rows": mp_rec_rows,
        },
        {
            "id": "mpbse_enrollment_dakhil",
            "code": "MPBSE-ENR-08",
            "group": "mpbse",
            "authority": "MPBSE / Dakhil Kharij",
            "title": "Enrollment & Dakhil Kharij Register",
            "description": "MPOnline-style roster with Samagra ID check, DOB, parents, caste category & medium.",
            "row_count": len(mp_enr_rows_all),
            "readiness_pct": mp_enr_ready_pct,
            "missing_fields": mp_enr_missing,
            "columns": [
                {"key": "admission_number", "label": "Scholar No"},
                {"key": "full_name", "label": "Student Name"},
                {"key": "father_name", "label": "Father Name"},
                {"key": "mother_name", "label": "Mother Name"},
                {"key": "dob", "label": "DOB (DD/MM/YYYY)"},
                {"key": "gender", "label": "Gender"},
                {"key": "category", "label": "Category"},
                {"key": "samagra_id", "label": "Samagra ID"},
                {"key": "aadhaar_masked", "label": "Aadhaar"},
                {"key": "class_section", "label": "Class"},
                {"key": "medium", "label": "Medium"},
            ],
            "rows": mp_enr_rows_all[:limit],
        },
        {
            "id": "rte_25_audit",
            "code": "RTE-EWS-09",
            "group": "rte",
            "authority": "RTE Sec 12(1)(c) / DEO",
            "title": "RTE 25% EWS & Reserved Category Audit",
            "description": "DEO reimbursement roster for EWS, RTE, BPL, SC, ST, and OBC students.",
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
                {"key": "aadhaar_masked", "label": "Aadhaar"},
                {"key": "status", "label": "Status"},
            ],
            "rows": rte_rows_all[:limit],
        },
        {
            "id": "tc_apaar_register",
            "code": "TC-DK-10",
            "group": "rte",
            "authority": "State DEO / Board",
            "title": "TC / Dakhil Kharij Exit Register",
            "description": "Transferred, withdrawn & graduated students with fee clearance and identity checks.",
            "row_count": len(tc_rows_all),
            "readiness_pct": tc_ready_pct,
            "missing_fields": tc_missing,
            "columns": [
                {"key": "admission_number", "label": "Adm No"},
                {"key": "full_name", "label": "Student Name"},
                {"key": "class_section", "label": "Last Class"},
                {"key": "status", "label": "Exit Status"},
                {"key": "guardian_name", "label": "Guardian"},
                {"key": "dob", "label": "DOB (DD/MM/YYYY)"},
                {"key": "aadhaar_masked", "label": "Aadhaar"},
                {"key": "fee_status", "label": "Fee Clearance"},
            ],
            "rows": tc_rows_all[:limit],
        },
    ]

    avg_readiness = round(sum(p["readiness_pct"] for p in packs) / len(packs), 1)
    summary = {
        "school_name": school.name,
        "school_code": school.short_code,
        "school_board": board_label,
        "affiliation_number": affiliation_no,
        "udise_code": udise_code,
        "board_school_code": board_school_code,
        "medium_of_instruction": medium,
        "city": school.city or "",
        "state": school.state or "",
        "pincode": school.pincode or "",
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
    """Live government & board statutory reporting endpoint (UDISE+, CBSE, MPBSE, RTE, TC)."""

    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        if not request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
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
