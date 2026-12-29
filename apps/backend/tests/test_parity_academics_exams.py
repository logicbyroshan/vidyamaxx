"""
Parity verification suite for Academics, Examinations, and Teaching / LMS:
- Subject Groups, Optional Subjects (single, bulk, report)
- Grade Remarks Master, Result Divisions, Result Types, Configurable Formulas
- Exam Paper Scheme & Copy Prior Exam Setup (dry-run + atomic clone)
- Result-Wise Attendance (present <= total) & Exam Health Entry (auto BMI)
- Per-Student Result Remarks
- Editable Document Templates (hall_ticket, date_sheet, consolidated_results)
- Consolidated Result Runs, Dynamic Consolidation & Batch Admit Cards
- Daily Class-Work Register (+ CSV export) & Lesson Plan Field Master
- School/Branch isolation & RBAC enforcement
"""

from datetime import date
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from modules.academics.models import AcademicSession, GradeClass, Section, Stream, Subject
from modules.examinations.models import ExamDateSheetEntry, ExaminationCycle, StudentExamMark
from modules.students.models import Student


def _headers(school, branch=None):
    hdrs = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        hdrs["HTTP_X_BRANCH_ID"] = str(branch.id)
    return hdrs


@pytest.fixture
def acad_exam_env(saas_ecosystem):
    env = saas_ecosystem
    school_a = env["school_a"]
    branch_a1 = env["branch_a1"]
    school_b = env["school_b"]
    branch_b1 = env["branch_b1"]

    session_a = AcademicSession.objects.create(
        school=school_a,
        branch=branch_a1,
        code="2026-27",
        name="2026-2027",
        start_date=date(2026, 4, 1),
        end_date=date(2027, 3, 31),
        is_current=True,
    )
    cls_10 = GradeClass.objects.create(
        school=school_a,
        branch=branch_a1,
        code="CLS-10",
        name="Class 10",
        numeric_grade=10,
    )
    sec_10a = Section.objects.create(
        school=school_a,
        branch=branch_a1,
        grade_class=cls_10,
        name="A",
        code="10-A",
        capacity=40,
    )
    stream_sci = Stream.objects.create(
        school=school_a,
        branch=branch_a1,
        code="SCI",
        name="Science",
    )
    subj_cs = Subject.objects.create(
        school=school_a,
        branch=branch_a1,
        code="CS-OPT",
        name="Computer Science",
        is_elective=True,
    )
    subj_pe = Subject.objects.create(
        school=school_a,
        branch=branch_a1,
        code="PE-OPT",
        name="Physical Education",
        is_elective=True,
    )
    stu1 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="ADM-P101",
        full_name="Aarav Sharma",
        current_grade_class=cls_10,
        current_section=sec_10a,
        class_section_label="Class 10-A",
        current_roll_number="01",
    )
    stu2 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="ADM-P102",
        full_name="Diya Verma",
        current_grade_class=cls_10,
        current_section=sec_10a,
        class_section_label="Class 10-A",
        current_roll_number="02",
    )
    cycle_t1 = ExaminationCycle.objects.create(
        school=school_a,
        branch=branch_a1,
        code="TERM-1-2026",
        name="Term 1 Examination",
        term_label="Term 1",
        start_date=date(2026, 9, 10),
        end_date=date(2026, 9, 25),
    )
    cycle_t2 = ExaminationCycle.objects.create(
        school=school_a,
        branch=branch_a1,
        code="TERM-2-2026",
        name="Term 2 Examination",
        term_label="Term 2",
        start_date=date(2027, 2, 10),
        end_date=date(2027, 2, 25),
    )

    return {
        **env,
        "session_a": session_a,
        "cls_10": cls_10,
        "sec_10a": sec_10a,
        "stream_sci": stream_sci,
        "subj_cs": subj_cs,
        "subj_pe": subj_pe,
        "stu1": stu1,
        "stu2": stu2,
        "cycle_t1": cycle_t1,
        "cycle_t2": cycle_t2,
        "school_b": school_b,
        "branch_b1": branch_b1,
    }


@pytest.mark.django_db
def test_subject_groups_and_optional_subjects_bulk_and_report(acad_exam_env):
    env = acad_exam_env
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    h = _headers(env["school_a"], env["branch_a1"])

    # Create Subject Group
    grp_res = client.post(
        "/api/v1/academics/subject-groups/",
        {
            "code": "GRP-ELECTIVE",
            "name": "Skill Electives",
            "stream": str(env["stream_sci"].id),
            "sort_order": 1,
        },
        format="json",
        **h,
    )
    assert grp_res.status_code == 201
    grp_id = grp_res.data["data"]["id"]

    # Bulk assign optional subjects
    bulk_res = client.post(
        "/api/v1/academics/optional-subjects/bulk/",
        {
            "action": "assign",
            "student_ids": [str(env["stu1"].id), str(env["stu2"].id)],
            "subject_ids": [str(env["subj_cs"].id)],
            "academic_session": str(env["session_a"].id),
            "subject_group": grp_id,
            "notes": "Batch allotted",
        },
        format="json",
        **h,
    )
    assert bulk_res.status_code == 200
    assert bulk_res.data["assigned_count"] == 2

    # Report endpoint
    rep_res = client.get(
        f"/api/v1/academics/optional-subjects/report/?grade_class={env['cls_10'].id}",
        **h,
    )
    assert rep_res.status_code == 200
    assert rep_res.data["total_allotments"] == 2
    assert rep_res.data["summary"][0]["subject__code"] == "CS-OPT"
    assert rep_res.data["summary"][0]["student_count"] == 2

    # Tenant isolation for School B
    client.force_authenticate(user=env["school_admin_b"])
    hb = _headers(env["school_b"], env["branch_b1"])
    rep_b = client.get("/api/v1/academics/optional-subjects/report/", **hb)
    assert rep_b.status_code == 200
    assert rep_b.data["total_allotments"] == 0


@pytest.mark.django_db
def test_masters_and_copy_prior_exam_setup(acad_exam_env):
    env = acad_exam_env
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    h = _headers(env["school_a"], env["branch_a1"])

    # Grade Remarks Master
    gr_res = client.post(
        "/api/v1/examinations/grade-remarks/",
        {"code": "EXC", "grade_label": "A1", "remark_text": "Outstanding performance!"},
        format="json",
        **h,
    )
    assert gr_res.status_code == 201

    # Result Divisions Master (invalid range -> 400, valid -> 201)
    bad_div = client.post(
        "/api/v1/examinations/result-divisions/",
        {"code": "BAD", "name": "Bad", "min_pct": "80.00", "max_pct": "60.00"},
        format="json",
        **h,
    )
    assert bad_div.status_code == 400

    div_res = client.post(
        "/api/v1/examinations/result-divisions/",
        {"code": "DIST", "name": "Distinction", "min_pct": "75.00", "max_pct": "100.00"},
        format="json",
        **h,
    )
    assert div_res.status_code == 201

    # Seed DateSheet + PaperScheme on Term 1
    ExamDateSheetEntry.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        examination=env["cycle_t1"],
        class_section_label="Class 10-A",
        subject_name="Mathematics",
        exam_date=date(2026, 9, 11),
        start_time="09:00",
        end_time="12:00",
        room="Hall A",
    )
    ps_res = client.post(
        f"/api/v1/examinations/cycles/{env['cycle_t1'].id}/paper-scheme/",
        {
            "class_section_label": "Class 10-A",
            "subject_code": "MATH",
            "subject_name": "Mathematics",
            "max_theory_marks": "80.00",
            "max_practical_marks": "20.00",
            "pass_marks": "33.00",
        },
        format="json",
        **h,
    )
    assert ps_res.status_code == 201

    # Dry-run copy from Term 1 to Term 2
    dry_res = client.post(
        "/api/v1/examinations/cycles/copy-setup/",
        {
            "source_cycle_id": str(env["cycle_t1"].id),
            "target_cycle_id": str(env["cycle_t2"].id),
            "dry_run": True,
        },
        format="json",
        **h,
    )
    assert dry_res.status_code == 200
    assert dry_res.data["dry_run"] is True
    assert dry_res.data["date_sheet_to_copy"] == 1
    assert dry_res.data["paper_schemes_to_copy"] == 1
    assert len(dry_res.data["diff_items"]) == 2
    assert {item["action"] for item in dry_res.data["diff_items"]} == {"create"}
    assert ExamDateSheetEntry.objects.filter(examination=env["cycle_t2"]).count() == 0

    # Actual copy
    copy_res = client.post(
        "/api/v1/examinations/cycles/copy-setup/",
        {
            "source_cycle_id": str(env["cycle_t1"].id),
            "target_cycle_id": str(env["cycle_t2"].id),
            "dry_run": False,
        },
        format="json",
        **h,
    )
    assert copy_res.status_code == 200
    assert copy_res.data["date_sheet_copied"] == 1
    assert copy_res.data["paper_schemes_copied"] == 1
    assert ExamDateSheetEntry.objects.filter(examination=env["cycle_t2"]).count() == 1


@pytest.mark.django_db
def test_result_attendance_health_and_remarks(acad_exam_env):
    env = acad_exam_env
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    h = _headers(env["school_a"], env["branch_a1"])

    # Invalid attendance: present > total -> 400
    bad_att = client.post(
        "/api/v1/examinations/result-attendance/",
        {
            "examination": str(env["cycle_t1"].id),
            "entries": [
                {"student": str(env["stu1"].id), "present_days": 110, "total_working_days": 100}
            ],
        },
        format="json",
        **h,
    )
    assert bad_att.status_code == 400

    # Valid attendance
    ok_att = client.post(
        "/api/v1/examinations/result-attendance/",
        {
            "examination": str(env["cycle_t1"].id),
            "entries": [
                {"student": str(env["stu1"].id), "present_days": 92, "total_working_days": 100}
            ],
        },
        format="json",
        **h,
    )
    assert ok_att.status_code == 200
    assert ok_att.data["results"][0]["attendance_pct"] == "92.00"

    # Exam Health Entry with auto BMI
    hlth = client.post(
        "/api/v1/examinations/health-entries/",
        {
            "examination": str(env["cycle_t1"].id),
            "entries": [
                {
                    "student": str(env["stu1"].id),
                    "height_cm": "160.00",
                    "weight_kg": "51.20",
                    "vision_left": "6/6",
                    "vision_right": "6/6",
                    "dental_status": "Healthy",
                }
            ],
        },
        format="json",
        **h,
    )
    assert hlth.status_code == 200
    assert hlth.data["results"][0]["bmi"] == "20.00"

    # Per-student Result Remark
    rem = client.post(
        "/api/v1/examinations/result-remarks/",
        {
            "examination": str(env["cycle_t1"].id),
            "entries": [
                {
                    "student": str(env["stu1"].id),
                    "custom_remark": "Consistent effort",
                    "conduct_label": "Exemplary",
                    "promoted_to": "Class 11",
                }
            ],
        },
        format="json",
        **h,
    )
    assert rem.status_code == 200
    assert rem.data["results"][0]["conduct_label"] == "Exemplary"


@pytest.mark.django_db
def test_formulas_consolidation_templates_and_batch_admit_cards(acad_exam_env):
    env = acad_exam_env
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    h = _headers(env["school_a"], env["branch_a1"])

    # Create ResultType & ResultFormula
    rt_res = client.post(
        "/api/v1/examinations/result-types/",
        {"code": "ANNUAL", "name": "Annual Consolidated"},
        format="json",
        **h,
    )
    assert rt_res.status_code == 201
    rt_id = rt_res.data["data"]["id"]

    # Invalid weights (sum != 100) -> 400
    bad_f = client.post(
        "/api/v1/examinations/result-formulas/",
        {
            "code": "BAD_W",
            "name": "Bad Formula",
            "result_type": rt_id,
            "aggregation_mode": "weighted_avg",
            "components_json": [
                {"examination_id": str(env["cycle_t1"].id), "weight_pct": 40},
                {"examination_id": str(env["cycle_t2"].id), "weight_pct": 40},
            ],
        },
        format="json",
        **h,
    )
    assert bad_f.status_code == 400

    # Valid formula 40/60
    f_res = client.post(
        "/api/v1/examinations/result-formulas/",
        {
            "code": "ANN_40_60",
            "name": "Annual 40-60",
            "result_type": rt_id,
            "aggregation_mode": "weighted_avg",
            "passing_pct": "33.00",
            "components_json": [
                {"examination_id": str(env["cycle_t1"].id), "weight_pct": 40},
                {"examination_id": str(env["cycle_t2"].id), "weight_pct": 60},
            ],
        },
        format="json",
        **h,
    )
    assert f_res.status_code == 201
    formula_id = f_res.data["data"]["id"]

    # Seed marks for stu1 across Term 1 (80/100) and Term 2 (90/100) => 0.4*80 + 0.6*90 = 86.0
    StudentExamMark.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        examination=env["cycle_t1"],
        student=env["stu1"],
        admission_number=env["stu1"].admission_number,
        student_name=env["stu1"].full_name,
        class_section_label="Class 10-A",
        subject_code="MATH",
        subject_name="Mathematics",
        theory_marks=Decimal("80"),
        max_theory_marks=Decimal("100"),
        practical_marks=Decimal("0"),
        max_practical_marks=Decimal("0"),
        total_marks=Decimal("80"),
        max_total_marks=Decimal("100"),
    )
    StudentExamMark.objects.create(
        school=env["school_a"],
        branch=env["branch_a1"],
        examination=env["cycle_t2"],
        student=env["stu1"],
        admission_number=env["stu1"].admission_number,
        student_name=env["stu1"].full_name,
        class_section_label="Class 10-A",
        subject_code="MATH",
        subject_name="Mathematics",
        theory_marks=Decimal("90"),
        max_theory_marks=Decimal("100"),
        practical_marks=Decimal("0"),
        max_practical_marks=Decimal("0"),
        total_marks=Decimal("90"),
        max_total_marks=Decimal("100"),
    )

    # Consolidated Result Run (dry-run preview first, then commit)
    dry_run_res = client.post(
        "/api/v1/examinations/consolidated-results/",
        {
            "code": "RUN-2026-10A",
            "name": "Class 10-A Annual",
            "result_type": rt_id,
            "formula": formula_id,
            "class_section_label": "Class 10-A",
            "dry_run": True,
        },
        format="json",
        **h,
    )
    assert dry_run_res.status_code == 200
    assert dry_run_res.data["dry_run"] is True
    assert dry_run_res.data["data"]["results_json"][0]["overall_pct"] == 86.0

    # Consolidated Result Run (commit)
    run_res = client.post(
        "/api/v1/examinations/consolidated-results/",
        {
            "code": "RUN-2026-10A",
            "name": "Class 10-A Annual",
            "result_type": rt_id,
            "formula": formula_id,
            "class_section_label": "Class 10-A",
        },
        format="json",
        **h,
    )
    assert run_res.status_code == 201
    assert run_res.data["data"]["results_json"][0]["overall_pct"] == 86.0
    assert run_res.data["data"]["results_json"][0]["status"] == "Pass"

    # Dynamic Consolidation
    dyn_res = client.post(
        "/api/v1/examinations/consolidated-results/dynamic/",
        {
            "aggregation_mode": "sum",
            "class_section_label": "Class 10-A",
            "components": [
                {"examination_id": str(env["cycle_t1"].id), "weight_pct": 50},
                {"examination_id": str(env["cycle_t2"].id), "weight_pct": 50},
            ],
        },
        format="json",
        **h,
    )
    assert dyn_res.status_code == 200
    assert dyn_res.data["results"][0]["overall_obtained"] == 170.0

    # Editable Hall Ticket Template + Batch Admit Cards
    tpl_res = client.post(
        "/api/v1/examinations/document-templates/",
        {
            "template_type": "hall_ticket",
            "name": "CBSE Standard Hall Ticket",
            "header_text": "Springfield Academy",
            "footer_text": "Principal & COE",
            "is_default": True,
        },
        format="json",
        **h,
    )
    assert tpl_res.status_code == 201

    admit_res = client.post(
        "/api/v1/examinations/admit-cards/batch/",
        {"examination": str(env["cycle_t1"].id), "class_section_label": "Class 10-A"},
        format="json",
        **h,
    )
    assert admit_res.status_code == 200
    assert admit_res.data["count"] == 2
    assert admit_res.data["template"]["name"] == "CBSE Standard Hall Ticket"


@pytest.mark.django_db
def test_daily_classwork_csv_and_lesson_plan_field_master(acad_exam_env):
    env = acad_exam_env
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    h = _headers(env["school_a"], env["branch_a1"])

    # Lesson Plan Field Master
    lp_field = client.post(
        "/api/v1/teaching/lesson-plan-fields/",
        {
            "code": "learning_outcome",
            "label": "Learning Outcome",
            "field_type": "textarea",
            "is_required": True,
            "sort_order": 1,
        },
        format="json",
        **h,
    )
    assert lp_field.status_code == 201

    # Daily Class-Work Entry
    cw_res = client.post(
        "/api/v1/teaching/class-work/",
        {
            "entry_date": "2026-09-12",
            "period_label": "Period 2",
            "grade_class": str(env["cls_10"].id),
            "section": str(env["sec_10a"].id),
            "class_section_label": "Class 10-A",
            "subject_name": "Mathematics",
            "teacher_name": "Anita Verma",
            "topic_covered": "Quadratic Equations",
            "classwork_summary": "Solved Ex 4.1 Q1-Q5",
            "homework_note": "Complete Ex 4.1 Q6-Q10",
            "completion_status": "Completed",
        },
        format="json",
        **h,
    )
    assert cw_res.status_code == 201

    # CSV Export
    csv_res = client.get("/api/v1/teaching/class-work/export/", **h)
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res["Content-Type"]
    assert "Quadratic Equations" in csv_res.content.decode("utf-8")
