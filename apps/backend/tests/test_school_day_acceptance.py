"""
End-to-End Synthetic School-Day Role Acceptance Suite:
1. Full journey: Enquiry -> Application -> Approval -> Enrolment -> Daily Attendance ->
   Homework Authoring / Student Submission / Teacher Grading -> Exam Cycle / Marks / Lock & Publish ->
   Parent & Student Portal Overview verification.
2. Strict two-school and two-branch isolation across every school-day module and PortalOverviewView.
3. Role & WorkDivision authorization matrix across SCHOOL_ADMIN, SCHOOL_EXECUTIVE, TEACHER (unscoped vs scoped),
   STUDENT, PARENT, and unauthenticated requests.
"""

from datetime import date, timedelta
from decimal import Decimal
import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.admissions.models import AdmissionApplication
from modules.attendance.models import AttendanceCorrectionLog
from modules.communication.models import CircularBroadcast
from modules.events.models import SchoolCalendarEvent
from modules.examinations.models import ExaminationCycle
from modules.homework.models import HomeworkAssignment, HomeworkSubmission
from modules.students.models import Guardian, Student, StudentEnrollment, StudentGuardianLink
from platform_services.audit.models import AuditEvent


ENQUIRIES_URL = "/api/v1/admissions/enquiries/"
APPLICATIONS_URL = "/api/v1/admissions/applications/"
ATTENDANCE_RECORDS_URL = "/api/v1/attendance/records/"
ATTENDANCE_MARK_URL = "/api/v1/attendance/mark-bulk/"
HOMEWORK_URL = "/api/v1/homework/assignments/"
EXAM_CYCLES_URL = "/api/v1/examinations/cycles/"
EXAM_MARKS_URL = "/api/v1/examinations/marks/"
PORTAL_OVERVIEW_URL = "/api/v1/portal/overview/"


def _headers(school, branch=None):
    hdrs = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        hdrs["HTTP_X_BRANCH_ID"] = str(branch.id)
    return hdrs


def _create_user_with_membership(*, email, full_name, tenant, school, branch, user_type):
    user = User.objects.create_user(
        email=email,
        full_name=full_name,
        is_verified=True,
    )
    membership = Membership.objects.create(
        user=user,
        tenant=tenant,
        school=school,
        default_branch=branch,
        user_type=user_type,
    )
    return user, membership


def _setup_academic_structure(school, branch, code_prefix="SYN"):
    session = AcademicSession.objects.create(
        school=school,
        branch=branch,
        name="AY 2026-2027",
        code=f"{code_prefix}-2627",
        start_date=date(2026, 4, 1),
        end_date=date(2027, 3, 31),
        is_current=True,
    )
    cls_10 = GradeClass.objects.create(
        school=school,
        branch=branch,
        code=f"{code_prefix}-CLS-10",
        name="Class 10",
        numeric_grade=10,
        class_mentor_name="Synthetic Mentor",
    )
    sec_a = Section.objects.create(
        school=school,
        branch=branch,
        grade_class=cls_10,
        name="A",
        code=f"{code_prefix}-10A",
        capacity=40,
    )
    return session, cls_10, sec_a


@pytest.mark.django_db
def test_school_day_end_to_end_journey(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch = env["branch_a1"]
    tenant = env["tenant"]
    headers = _headers(school, branch)

    session, cls_10, sec_a = _setup_academic_structure(school, branch, "S1A")

    # Create synthetic STUDENT, PARENT, and UNLINKED_PARENT accounts
    student_user, _ = _create_user_with_membership(
        email="student.day1@synthetic.example",
        full_name="Aarav Synthetic",
        tenant=tenant,
        school=school,
        branch=branch,
        user_type=UserType.STUDENT,
    )
    parent_user, _ = _create_user_with_membership(
        email="parent.day1@synthetic.example",
        full_name="Meera Synthetic",
        tenant=tenant,
        school=school,
        branch=branch,
        user_type=UserType.PARENT,
    )
    unlinked_parent_user, _ = _create_user_with_membership(
        email="unlinked.parent@synthetic.example",
        full_name="Unlinked Guardian",
        tenant=tenant,
        school=school,
        branch=branch,
        user_type=UserType.PARENT,
    )

    # Grant scoped teacher (TEACHER) classroom divisions for daily school operations
    for division in (WorkDivision.ATTENDANCE, WorkDivision.HOMEWORK, WorkDivision.EXAMINATIONS):
        assign_staff_responsibility(
            school=school,
            actor_membership=env["m_admin_a"],
            target_membership=env["m_staff_a"],
            work_division=division,
            actions=["view", "create", "edit"],
            branch_ids=[str(branch.id)],
        )

    admin_client = APIClient()
    admin_client.force_authenticate(user=env["school_admin_a"])

    teacher_client = APIClient()
    teacher_client.force_authenticate(user=env["staff_a"])

    student_client = APIClient()
    student_client.force_authenticate(user=student_user)

    parent_client = APIClient()
    parent_client.force_authenticate(user=parent_user)

    # ── 1. Admissions: Enquiry -> Application -> Approval -> Enrolment ────────
    enq_res = admin_client.post(
        ENQUIRIES_URL,
        {
            "enquiry_number": "ENQ-SYN-001",
            "candidate_name": "Aarav Synthetic",
            "applied_grade_label": "Class 10",
            "guardian_name": "Meera Synthetic",
            "phone": "+919000000101",
            "email": "parent.day1@synthetic.example",
        },
        format="json",
        **headers,
    )
    assert enq_res.status_code == 201

    # Duplicate enquiry number cleanly rejected with 409
    dup_enq = admin_client.post(
        ENQUIRIES_URL,
        {
            "enquiry_number": "ENQ-SYN-001",
            "candidate_name": "Duplicate Enquiry",
            "applied_grade_label": "Class 10",
            "guardian_name": "Guardian Dup",
            "phone": "+919000000199",
        },
        format="json",
        **headers,
    )
    assert dup_enq.status_code == 409

    app_res = admin_client.post(
        APPLICATIONS_URL,
        {
            "application_number": "APP-SYN-001",
            "academic_session": str(session.id),
            "applied_class": str(cls_10.id),
            "applied_grade_label": "Class 10",
            "candidate_name": "Aarav Synthetic",
            "date_of_birth": "2011-05-15",
            "gender": "male",
            "primary_guardian_name": "Meera Synthetic",
            "primary_guardian_relation": "mother",
            "guardian_phone": "+919000000101",
            "guardian_email": "parent.day1@synthetic.example",
            "merit_score": "92.50",
        },
        format="json",
        **headers,
    )
    assert app_res.status_code == 201
    app_id = app_res.data["data"]["id"]
    assert app_res.data["data"]["stage"] == AdmissionApplication.Stage.PENDING

    # Premature enrolment before approval is rejected (400)
    premature = admin_client.post(
        f"{APPLICATIONS_URL}{app_id}/enroll/",
        {"admission_number": "ADM-SYN-1001", "section_id": str(sec_a.id)},
        format="json",
        **headers,
    )
    assert premature.status_code == 400
    assert premature.data["code"] == "APPLICATION_NOT_APPROVED"

    # Approve application
    approve_res = admin_client.post(
        f"{APPLICATIONS_URL}{app_id}/approve/",
        {"remarks": "Synthetic entrance screening cleared"},
        format="json",
        **headers,
    )
    assert approve_res.status_code == 200
    assert approve_res.data["data"]["stage"] == AdmissionApplication.Stage.APPROVED
    assert AuditEvent.objects.filter(
        school_id=school.id, action="ADMISSION_APPROVED", target_id=app_id
    ).exists()

    # Enroll approved applicant -> creates active Student + StudentEnrollment + Guardian in Branch A1
    enroll_res = admin_client.post(
        f"{APPLICATIONS_URL}{app_id}/enroll/",
        {
            "admission_number": "ADM-SYN-1001",
            "section_id": str(sec_a.id),
            "roll_number": "101",
            "house_name": "Ashoka",
        },
        format="json",
        **headers,
    )
    assert enroll_res.status_code == 201
    student_id = enroll_res.data["student_id"]
    assert enroll_res.data["data"]["stage"] == AdmissionApplication.Stage.ENROLLED

    student = Student.objects.get(id=student_id)
    assert student.school_id == school.id
    assert student.branch_id == branch.id
    assert student.status == Student.Status.ACTIVE
    assert student.class_section_label == "10-A"
    assert StudentEnrollment.objects.filter(
        student=student, academic_session=session, grade_class=cls_10, section=sec_a
    ).exists()
    assert AuditEvent.objects.filter(
        school_id=school.id, action="APPLICANT_CONVERTED_TO_STUDENT", target_id=student_id
    ).exists()

    # Re-enrolling already enrolled application returns 409
    reenroll = admin_client.post(
        f"{APPLICATIONS_URL}{app_id}/enroll/",
        {"admission_number": "ADM-SYN-1002", "section_id": str(sec_a.id)},
        format="json",
        **headers,
    )
    assert reenroll.status_code == 409

    # Link synthetic Student and Parent user accounts to the enrolled Student & Guardian
    student.user = student_user
    student.save(update_fields=["user", "updated_at"])
    guardian_link = student.guardian_links.select_related("guardian").first()
    assert guardian_link is not None
    guardian = guardian_link.guardian
    guardian.user = parent_user
    guardian.save(update_fields=["user", "updated_at"])

    # Seed a classmate in the same class to verify student/parent privacy scoping
    classmate = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="ADM-SYN-1002",
        full_name="Classmate Synthetic",
        current_academic_session=session,
        current_grade_class=cls_10,
        current_section=sec_a,
        class_section_label="10-A",
        current_roll_number="102",
    )

    # ── 2. Daily Attendance Marking, Correction Audit & Privacy Checks ────────
    today = timezone.localdate()
    yesterday = today - timedelta(days=1)

    # Validation failures: empty entries and invalid status
    assert (
        teacher_client.post(
            ATTENDANCE_MARK_URL,
            {"attendance_date": str(today), "class_section_label": "10-A", "entries": []},
            format="json",
            **headers,
        ).status_code
        == 400
    )
    assert (
        teacher_client.post(
            ATTENDANCE_MARK_URL,
            {
                "attendance_date": str(today),
                "class_section_label": "10-A",
                "entries": [{"admission_number": "ADM-SYN-1001", "status": "invalid_state"}],
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # STUDENT and PARENT are denied attendance write access (403)
    write_payload = {
        "attendance_date": str(today),
        "class_section_label": "10-A",
        "entries": [{"admission_number": "ADM-SYN-1001", "status": "present"}],
    }
    assert student_client.post(ATTENDANCE_MARK_URL, write_payload, format="json", **headers).status_code == 403
    assert parent_client.post(ATTENDANCE_MARK_URL, write_payload, format="json", **headers).status_code == 403

    # Teacher marks Day 1 (yesterday) absent for Aarav and present for classmate
    att_day1 = teacher_client.post(
        ATTENDANCE_MARK_URL,
        {
            "attendance_date": str(yesterday),
            "class_section_label": "10-A",
            "entries": [
                {"admission_number": student.admission_number, "status": "absent"},
                {"admission_number": classmate.admission_number, "status": "present"},
            ],
        },
        format="json",
        **headers,
    )
    assert att_day1.status_code == 200
    assert len(att_day1.data["records"]) == 2

    # Teacher corrects Day 1 from absent -> present (creates immutable AttendanceCorrectionLog)
    att_correct = teacher_client.post(
        ATTENDANCE_MARK_URL,
        {
            "attendance_date": str(yesterday),
            "class_section_label": "10-A",
            "correction_reason": "Late bus arrival verified",
            "entries": [{"admission_number": student.admission_number, "status": "present"}],
        },
        format="json",
        **headers,
    )
    assert att_correct.status_code == 200
    assert AttendanceCorrectionLog.objects.filter(
        school=school, previous_status="absent", new_status="present"
    ).exists()

    # Teacher marks Day 2 (today) present
    att_day2 = teacher_client.post(
        ATTENDANCE_MARK_URL,
        {
            "attendance_date": str(today),
            "class_section_label": "10-A",
            "entries": [
                {"admission_number": student.admission_number, "status": "present"},
                {"admission_number": classmate.admission_number, "status": "absent"},
            ],
        },
        format="json",
        **headers,
    )
    assert att_day2.status_code == 200
    assert AuditEvent.objects.filter(school_id=school.id, action="ATTENDANCE_BULK_MARKED").exists()

    student.refresh_from_db()
    assert student.attendance_pct == Decimal("100.00")

    # STUDENT and PARENT calling GET /attendance/records/ ONLY see Aarav (never classmate)
    stu_att_list = student_client.get(ATTENDANCE_RECORDS_URL, **headers)
    assert stu_att_list.status_code == 200
    assert {r["admission_number"] for r in stu_att_list.data["results"]} == {student.admission_number}

    par_att_list = parent_client.get(ATTENDANCE_RECORDS_URL, **headers)
    assert par_att_list.status_code == 200
    assert {r["admission_number"] for r in par_att_list.data["results"]} == {student.admission_number}

    # ── 3. Homework Authoring, Student Submission & Teacher Grading ───────────
    # Validation failure: due_date before assigned_date
    bad_hw = teacher_client.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-BAD-01",
            "title": "Invalid Dates",
            "class_section_label": "10-A",
            "subject_name": "Physics",
            "teacher_name": "Anita Verma",
            "assigned_date": str(today),
            "due_date": str(yesterday),
            "max_marks": 20,
        },
        format="json",
        **headers,
    )
    assert bad_hw.status_code == 400

    # Create active 10-A homework, a draft 10-A homework, and an active 10-B homework
    hw_res = teacher_client.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-SYN-10A-01",
            "title": "Ohm's Law Circuit Problems",
            "description": "Solve Q1 to Q5 from Chapter 12",
            "class_section_label": "10-A",
            "subject_name": "Physics",
            "teacher_name": "Anita Verma",
            "assigned_date": str(today),
            "due_date": str(today + timedelta(days=3)),
            "max_marks": 20,
            "status": HomeworkAssignment.Status.ACTIVE,
        },
        format="json",
        **headers,
    )
    assert hw_res.status_code == 201
    hw_id = hw_res.data["data"]["id"]

    draft_hw = teacher_client.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-SYN-10A-DRAFT",
            "title": "Unpublished Draft Quiz",
            "class_section_label": "10-A",
            "subject_name": "Physics",
            "teacher_name": "Anita Verma",
            "assigned_date": str(today),
            "due_date": str(today + timedelta(days=5)),
            "max_marks": 10,
            "status": HomeworkAssignment.Status.DRAFT,
        },
        format="json",
        **headers,
    )
    assert draft_hw.status_code == 201

    other_cls_hw = teacher_client.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-SYN-10B-01",
            "title": "Class 10-B Essay",
            "class_section_label": "10-B",
            "subject_name": "English",
            "teacher_name": "Anita Verma",
            "assigned_date": str(today),
            "due_date": str(today + timedelta(days=4)),
            "max_marks": 15,
            "status": HomeworkAssignment.Status.ACTIVE,
        },
        format="json",
        **headers,
    )
    assert other_cls_hw.status_code == 201
    other_cls_hw_id = other_cls_hw.data["data"]["id"]

    # Student only sees active 10-A assignment (Draft & 10-B hidden)
    stu_hw_list = student_client.get(HOMEWORK_URL, **headers)
    assert stu_hw_list.status_code == 200
    assert [row["id"] for row in stu_hw_list.data["results"]] == [hw_id]

    # PARENT cannot submit homework (403)
    assert (
        parent_client.post(
            f"{HOMEWORK_URL}{hw_id}/submissions/",
            {"attachment_url": "https://files.synthetic.example/parent-attempt.pdf"},
            format="json",
            **headers,
        ).status_code
        == 403
    )

    # STUDENT tampering attempts are blocked (wrong class, other student, self-grading)
    assert (
        student_client.post(
            f"{HOMEWORK_URL}{other_cls_hw_id}/submissions/",
            {"attachment_url": "https://files.synthetic.example/wrong-class.pdf"},
            format="json",
            **headers,
        ).status_code
        == 403
    )
    assert (
        student_client.post(
            f"{HOMEWORK_URL}{hw_id}/submissions/",
            {
                "admission_number": classmate.admission_number,
                "attachment_url": "https://files.synthetic.example/spoof.pdf",
            },
            format="json",
            **headers,
        ).status_code
        == 403
    )
    assert (
        student_client.post(
            f"{HOMEWORK_URL}{hw_id}/submissions/",
            {
                "marks_obtained": 20,
                "status": HomeworkSubmission.Status.GRADED,
                "attachment_url": "https://files.synthetic.example/self-grade.pdf",
            },
            format="json",
            **headers,
        ).status_code
        == 403
    )

    # STUDENT legitimately submits homework
    submit_res = student_client.post(
        f"{HOMEWORK_URL}{hw_id}/submissions/",
        {"attachment_url": "https://files.synthetic.example/aarav-ohms-law.pdf"},
        format="json",
        **headers,
    )
    assert submit_res.status_code == 201
    assert submit_res.data["submission"]["admission_number"] == student.admission_number
    assert submit_res.data["submission"]["status"] == HomeworkSubmission.Status.SUBMITTED
    assert submit_res.data["submission"]["marks_obtained"] is None

    # Teacher validation failure: marks exceed max_marks (20)
    over_marks = teacher_client.post(
        f"{HOMEWORK_URL}{hw_id}/submissions/",
        {
            "admission_number": student.admission_number,
            "student_name": student.full_name,
            "status": HomeworkSubmission.Status.GRADED,
            "marks_obtained": 25,
            "grade_label": "A+",
        },
        format="json",
        **headers,
    )
    assert over_marks.status_code == 400

    # Teacher grades submission cleanly
    grade_res = teacher_client.post(
        f"{HOMEWORK_URL}{hw_id}/submissions/",
        {
            "admission_number": student.admission_number,
            "student_name": student.full_name,
            "status": HomeworkSubmission.Status.GRADED,
            "marks_obtained": 19,
            "grade_label": "A+",
            "teacher_feedback": "Well-structured numerical steps",
            "attachment_url": "https://files.synthetic.example/aarav-ohms-law.pdf",
        },
        format="json",
        **headers,
    )
    assert grade_res.status_code == 201
    assert grade_res.data["submission"]["marks_obtained"] == 19
    assert grade_res.data["submission"]["status"] == HomeworkSubmission.Status.GRADED

    hw_obj = HomeworkAssignment.objects.get(id=hw_id)
    assert hw_obj.submitted_count == 1
    assert hw_obj.evaluated_count == 1

    # Student cannot overwrite already-graded submission (409)
    resubmit = student_client.post(
        f"{HOMEWORK_URL}{hw_id}/submissions/",
        {"attachment_url": "https://files.synthetic.example/overwrite.pdf"},
        format="json",
        **headers,
    )
    assert resubmit.status_code == 409
    assert resubmit.data["code"] == "SUBMISSION_ALREADY_GRADED"

    # Student & Parent can read only Aarav's submission
    stu_subs = student_client.get(f"{HOMEWORK_URL}{hw_id}/submissions/", **headers)
    assert stu_subs.status_code == 200
    assert len(stu_subs.data["results"]) == 1
    assert stu_subs.data["results"][0]["marks_obtained"] == 19

    par_subs = parent_client.get(f"{HOMEWORK_URL}{hw_id}/submissions/", **headers)
    assert par_subs.status_code == 200
    assert len(par_subs.data["results"]) == 1

    # ── 4. Examination Cycle, Marks Entry, Lock & Publication ─────────────────
    # Validation failure: end_date < start_date
    assert (
        teacher_client.post(
            EXAM_CYCLES_URL,
            {
                "code": "BAD-EX",
                "name": "Invalid Date Cycle",
                "start_date": "2026-09-20",
                "end_date": "2026-09-10",
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    cycle_res = teacher_client.post(
        EXAM_CYCLES_URL,
        {
            "academic_session": str(session.id),
            "code": "TERM1-SYN-2026",
            "name": "Term 1 Half-Yearly Assessment",
            "term_label": "Term 1",
            "start_date": "2026-09-10",
            "end_date": "2026-09-24",
            "weightage_pct": 50,
        },
        format="json",
        **headers,
    )
    assert cycle_res.status_code == 201
    cycle_id = cycle_res.data["cycle"]["id"]
    assert cycle_res.data["cycle"]["is_marks_locked"] is False
    assert cycle_res.data["cycle"]["is_published"] is False

    # Validation failure: theory_marks exceeds max_theory_marks
    assert (
        teacher_client.post(
            EXAM_MARKS_URL,
            {
                "examination": cycle_id,
                "student": student_id,
                "admission_number": student.admission_number,
                "student_name": student.full_name,
                "class_section_label": "10-A",
                "subject_code": "PHY-10",
                "subject_name": "Physics",
                "theory_marks": "95.00",
                "max_theory_marks": "80.00",
                "practical_marks": "18.00",
                "max_practical_marks": "20.00",
                "max_total_marks": "100.00",
                "grade": "A1",
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # Record valid marks before lock
    mark_res = teacher_client.post(
        EXAM_MARKS_URL,
        {
            "examination": cycle_id,
            "student": student_id,
            "admission_number": student.admission_number,
            "student_name": student.full_name,
            "class_section_label": "10-A",
            "subject_code": "PHY-10",
            "subject_name": "Physics",
            "theory_marks": "72.00",
            "max_theory_marks": "80.00",
            "practical_marks": "19.00",
            "max_practical_marks": "20.00",
            "max_total_marks": "100.00",
            "grade": "A1",
        },
        format="json",
        **headers,
    )
    assert mark_res.status_code == 201
    assert str(mark_res.data["mark"]["student"]) == student_id
    assert mark_res.data["mark"]["total_marks"] == "91.00"

    # Pre-publication privacy check: unpublished marks MUST NOT appear in PortalOverviewView
    pre_pub_parent = parent_client.get(PORTAL_OVERVIEW_URL, **headers)
    assert pre_pub_parent.status_code == 200
    assert pre_pub_parent.data["children"][0]["exam_marks"] == []

    pre_pub_student = student_client.get(PORTAL_OVERVIEW_URL, **headers)
    assert pre_pub_student.status_code == 200
    assert pre_pub_student.data["children"][0]["exam_marks"] == []

    # Validation failure: cannot publish without locking
    assert (
        admin_client.post(
            f"{EXAM_CYCLES_URL}{cycle_id}/lock/",
            {"locked": False, "publish": True},
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # School Admin locks and publishes the examination cycle
    pub_res = admin_client.post(
        f"{EXAM_CYCLES_URL}{cycle_id}/lock/",
        {"locked": True, "publish": True},
        format="json",
        **headers,
    )
    assert pub_res.status_code == 200
    assert pub_res.data["cycle"]["is_marks_locked"] is True
    assert pub_res.data["cycle"]["is_published"] is True
    assert pub_res.data["cycle"]["status"] == ExaminationCycle.Status.PUBLISHED
    assert AuditEvent.objects.filter(
        school_id=school.id, action="EXAM_RESULTS_PUBLISHED", target_id=cycle_id
    ).exists()

    # Editing marks after lock is rejected with 409 MARKS_LOCKED
    locked_edit = teacher_client.post(
        EXAM_MARKS_URL,
        {
            "examination": cycle_id,
            "admission_number": student.admission_number,
            "student_name": student.full_name,
            "class_section_label": "10-A",
            "subject_code": "PHY-10",
            "subject_name": "Physics",
            "theory_marks": "75.00",
            "max_theory_marks": "80.00",
            "practical_marks": "20.00",
            "max_practical_marks": "20.00",
            "max_total_marks": "100.00",
            "grade": "A1",
        },
        format="json",
        **headers,
    )
    assert locked_edit.status_code == 409
    assert locked_edit.data["code"] == "MARKS_LOCKED"

    # ── 5. Parent & Student Portal Overview Verification ──────────────────────
    for portal_client in (parent_client, student_client):
        overview = portal_client.get(PORTAL_OVERVIEW_URL, **headers)
        assert overview.status_code == 200
        assert overview.data["children_count"] == 1
        child = overview.data["children"][0]
        assert child["id"] == student_id
        assert child["admission_number"] == "ADM-SYN-1001"
        assert child["class_section"] == "10-A"
        assert child["attendance_pct"] == "100.00"
        assert len(child["recent_attendance"]) == 2
        assert all(row["status"] == "present" for row in child["recent_attendance"])
        assert len(child["exam_marks"]) == 1
        assert child["exam_marks"][0]["subject_name"] == "Physics"
        assert child["exam_marks"][0]["obtained_marks"] == "91.00"
        assert child["exam_marks"][0]["grade"] == "A1"
        assert child["exam_marks"][0]["examination_code"] == "TERM1-SYN-2026"
        assert [h["id"] for h in overview.data["homework"]] == [hw_id]

    # Unlinked parent sees zero children and zero homework
    unlinked_client = APIClient()
    unlinked_client.force_authenticate(user=unlinked_parent_user)
    unlinked_overview = unlinked_client.get(PORTAL_OVERVIEW_URL, **headers)
    assert unlinked_overview.status_code == 200
    assert unlinked_overview.data["children_count"] == 0
    assert unlinked_overview.data["children"] == []
    assert unlinked_overview.data["homework"] == []


@pytest.mark.django_db
def test_school_day_two_school_and_two_branch_isolation(saas_ecosystem):
    env = saas_ecosystem
    school_a = env["school_a"]
    branch_a1 = env["branch_a1"]
    school_b = env["school_b"]
    branch_b1 = env["branch_b1"]

    branch_a2 = Branch.objects.create(
        school=school_a,
        code="CMP-02",
        name="Springfield Annex Campus",
        city="New Delhi",
        is_primary=False,
    )

    headers_a1 = _headers(school_a, branch_a1)
    headers_a2 = _headers(school_a, branch_a2)
    headers_b1 = _headers(school_b, branch_b1)

    admin_a = APIClient()
    admin_a.force_authenticate(user=env["school_admin_a"])
    admin_b = APIClient()
    admin_b.force_authenticate(user=env["school_admin_b"])

    today = timezone.localdate()

    # Seed Admissions, Students, Attendance, Homework, Published Exams, Circulars & Events
    # across School A Branch A1, School A Branch A2, and School B Branch B1
    app_a1 = admin_a.post(
        APPLICATIONS_URL,
        {
            "application_number": "APP-ISO-A1",
            "candidate_name": "Branch A1 Candidate",
            "applied_grade_label": "Class 10",
            "primary_guardian_name": "Guardian A1",
            "guardian_phone": "+919111111101",
        },
        format="json",
        **headers_a1,
    )
    assert app_a1.status_code == 201
    app_a1_id = app_a1.data["data"]["id"]

    app_a2 = admin_a.post(
        APPLICATIONS_URL,
        {
            "application_number": "APP-ISO-A2",
            "candidate_name": "Branch A2 Candidate",
            "applied_grade_label": "Class 10",
            "primary_guardian_name": "Guardian A2",
            "guardian_phone": "+919111111102",
        },
        format="json",
        **headers_a2,
    )
    assert app_a2.status_code == 201
    app_a2_id = app_a2.data["data"]["id"]

    app_b1 = admin_b.post(
        APPLICATIONS_URL,
        {
            "application_number": "APP-ISO-B1",
            "candidate_name": "School B Candidate",
            "applied_grade_label": "Class 10",
            "primary_guardian_name": "Guardian B1",
            "guardian_phone": "+919111111103",
        },
        format="json",
        **headers_b1,
    )
    assert app_b1.status_code == 201

    # Admissions isolation: list and cross-branch/cross-school approve blocked (404)
    assert [a["id"] for a in admin_a.get(APPLICATIONS_URL, **headers_a1).data["results"]] == [app_a1_id]
    assert [a["id"] for a in admin_a.get(APPLICATIONS_URL, **headers_a2).data["results"]] == [app_a2_id]
    assert admin_a.post(f"{APPLICATIONS_URL}{app_a1_id}/approve/", {}, format="json", **headers_a2).status_code == 404
    assert admin_b.post(f"{APPLICATIONS_URL}{app_a1_id}/approve/", {}, format="json", **headers_b1).status_code == 404

    # Create linked students & parents in Branch A1 and Branch A2, plus student in School B
    stu_a1_user, _ = _create_user_with_membership(
        email="stu.a1@synthetic.example",
        full_name="Student A1",
        tenant=env["tenant"],
        school=school_a,
        branch=branch_a1,
        user_type=UserType.STUDENT,
    )
    par_a1_user, _ = _create_user_with_membership(
        email="par.a1@synthetic.example",
        full_name="Parent A1",
        tenant=env["tenant"],
        school=school_a,
        branch=branch_a1,
        user_type=UserType.PARENT,
    )
    stu_a2_user, _ = _create_user_with_membership(
        email="stu.a2@synthetic.example",
        full_name="Student A2",
        tenant=env["tenant"],
        school=school_a,
        branch=branch_a2,
        user_type=UserType.STUDENT,
    )

    stu_a1 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        user=stu_a1_user,
        admission_number="ISO-A1-01",
        full_name="Student A1",
        class_section_label="10-A",
    )
    guard_a1 = Guardian.objects.create(
        school=school_a, branch=branch_a1, user=par_a1_user, full_name="Parent A1", phone="+919000001001"
    )
    StudentGuardianLink.objects.create(
        school=school_a, branch=branch_a1, student=stu_a1, guardian=guard_a1
    )

    stu_a2 = Student.objects.create(
        school=school_a,
        branch=branch_a2,
        user=stu_a2_user,
        admission_number="ISO-A2-01",
        full_name="Student A2",
        class_section_label="10-A",
    )
    stu_b1 = Student.objects.create(
        school=school_b,
        branch=branch_b1,
        admission_number="ISO-B1-01",
        full_name="Student B1",
        class_section_label="10-A",
    )

    # Attendance isolation: mark in each scope; cross-branch mark on A1 student from A2 is rejected (409)
    assert (
        admin_a.post(
            ATTENDANCE_MARK_URL,
            {
                "attendance_date": str(today),
                "class_section_label": "10-A",
                "entries": [{"admission_number": stu_a1.admission_number, "status": "present"}],
            },
            format="json",
            **headers_a1,
        ).status_code
        == 200
    )
    assert (
        admin_a.post(
            ATTENDANCE_MARK_URL,
            {
                "attendance_date": str(today),
                "class_section_label": "10-A",
                "entries": [{"admission_number": stu_a2.admission_number, "status": "late"}],
            },
            format="json",
            **headers_a2,
        ).status_code
        == 200
    )
    assert (
        admin_b.post(
            ATTENDANCE_MARK_URL,
            {
                "attendance_date": str(today),
                "class_section_label": "10-A",
                "entries": [{"admission_number": stu_b1.admission_number, "status": "present"}],
            },
            format="json",
            **headers_b1,
        ).status_code
        == 200
    )

    cross_branch_att = admin_a.post(
        ATTENDANCE_MARK_URL,
        {
            "attendance_date": str(today),
            "class_section_label": "10-A",
            "entries": [{"admission_number": stu_a1.admission_number, "status": "absent"}],
        },
        format="json",
        **headers_a2,
    )
    assert cross_branch_att.status_code == 409
    assert cross_branch_att.data["code"] == "CROSS_BRANCH_FORBIDDEN"

    assert [r["admission_number"] for r in admin_a.get(ATTENDANCE_RECORDS_URL, **headers_a1).data["results"]] == [
        "ISO-A1-01"
    ]
    assert [r["admission_number"] for r in admin_a.get(ATTENDANCE_RECORDS_URL, **headers_a2).data["results"]] == [
        "ISO-A2-01"
    ]
    assert [r["admission_number"] for r in admin_b.get(ATTENDANCE_RECORDS_URL, **headers_b1).data["results"]] == [
        "ISO-B1-01"
    ]

    # Homework isolation across branches & schools
    hw_a1 = admin_a.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-ISO-A1",
            "title": "Branch A1 Physics Sheet",
            "class_section_label": "10-A",
            "subject_name": "Physics",
            "teacher_name": "Faculty A1",
            "due_date": str(today + timedelta(days=2)),
        },
        format="json",
        **headers_a1,
    ).data["data"]["id"]
    hw_a2 = admin_a.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-ISO-A2",
            "title": "Branch A2 Chemistry Sheet",
            "class_section_label": "10-A",
            "subject_name": "Chemistry",
            "teacher_name": "Faculty A2",
            "due_date": str(today + timedelta(days=2)),
        },
        format="json",
        **headers_a2,
    ).data["data"]["id"]
    hw_b1 = admin_b.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-ISO-B1",
            "title": "School B Biology Sheet",
            "class_section_label": "10-A",
            "subject_name": "Biology",
            "teacher_name": "Faculty B1",
            "due_date": str(today + timedelta(days=2)),
        },
        format="json",
        **headers_b1,
    ).data["data"]["id"]

    assert [h["id"] for h in admin_a.get(HOMEWORK_URL, **headers_a1).data["results"]] == [hw_a1]
    assert [h["id"] for h in admin_a.get(HOMEWORK_URL, **headers_a2).data["results"]] == [hw_a2]
    assert [h["id"] for h in admin_b.get(HOMEWORK_URL, **headers_b1).data["results"]] == [hw_b1]
    assert admin_a.patch(f"{HOMEWORK_URL}{hw_a1}/", {"title": "Tamper"}, format="json", **headers_a2).status_code == 404
    assert admin_b.delete(f"{HOMEWORK_URL}{hw_a1}/", **headers_b1).status_code == 404

    # Cross-branch student in Branch A2 cannot submit to Branch A1 homework
    stu_a2_client = APIClient()
    stu_a2_client.force_authenticate(user=stu_a2_user)
    assert (
        stu_a2_client.post(
            f"{HOMEWORK_URL}{hw_a1}/submissions/",
            {"attachment_url": "https://files.synthetic.example/cross-branch.pdf"},
            format="json",
            **headers_a2,
        ).status_code
        == 404
    )
    assert (
        stu_a2_client.post(
            f"{HOMEWORK_URL}{hw_a1}/submissions/",
            {"attachment_url": "https://files.synthetic.example/cross-branch-header.pdf"},
            format="json",
            **headers_a1,
        ).status_code
        == 403
    )

    # Examinations isolation across branches & schools
    cyc_a1 = admin_a.post(
        EXAM_CYCLES_URL,
        {
            "code": "EX-ISO-A1",
            "name": "Branch A1 Term Exam",
            "start_date": "2026-09-01",
            "end_date": "2026-09-10",
        },
        format="json",
        **headers_a1,
    ).data["cycle"]["id"]
    cyc_a2 = admin_a.post(
        EXAM_CYCLES_URL,
        {
            "code": "EX-ISO-A2",
            "name": "Branch A2 Term Exam",
            "start_date": "2026-09-01",
            "end_date": "2026-09-10",
        },
        format="json",
        **headers_a2,
    ).data["cycle"]["id"]
    cyc_b1 = admin_b.post(
        EXAM_CYCLES_URL,
        {
            "code": "EX-ISO-B1",
            "name": "School B Term Exam",
            "start_date": "2026-09-01",
            "end_date": "2026-09-10",
        },
        format="json",
        **headers_b1,
    ).data["cycle"]["id"]

    assert [c["id"] for c in admin_a.get(EXAM_CYCLES_URL, **headers_a1).data["results"]] == [cyc_a1]
    assert [c["id"] for c in admin_a.get(EXAM_CYCLES_URL, **headers_a2).data["results"]] == [cyc_a2]
    assert [c["id"] for c in admin_b.get(EXAM_CYCLES_URL, **headers_b1).data["results"]] == [cyc_b1]

    # Branch A2 cannot lock or write marks on Branch A1 exam cycle
    assert admin_a.post(f"{EXAM_CYCLES_URL}{cyc_a1}/lock/", {"locked": True}, format="json", **headers_a2).status_code == 404
    assert (
        admin_a.post(
            EXAM_MARKS_URL,
            {
                "examination": cyc_a1,
                "admission_number": stu_a2.admission_number,
                "student_name": stu_a2.full_name,
                "subject_code": "CHM-10",
                "subject_name": "Chemistry",
                "theory_marks": "60.00",
                "practical_marks": "18.00",
            },
            format="json",
            **headers_a2,
        ).status_code
        == 409
    )

    # Record & publish Branch A1 mark, plus branch-specific Circulars & Calendar Events
    assert (
        admin_a.post(
            EXAM_MARKS_URL,
            {
                "examination": cyc_a1,
                "student": str(stu_a1.id),
                "admission_number": stu_a1.admission_number,
                "student_name": stu_a1.full_name,
                "class_section_label": "10-A",
                "subject_code": "PHY-10",
                "subject_name": "Physics",
                "theory_marks": "70.00",
                "practical_marks": "18.00",
                "grade": "A2",
            },
            format="json",
            **headers_a1,
        ).status_code
        == 201
    )
    assert (
        admin_a.post(
            f"{EXAM_CYCLES_URL}{cyc_a1}/lock/",
            {"locked": True, "publish": True},
            format="json",
            **headers_a1,
        ).status_code
        == 200
    )

    CircularBroadcast.objects.create(
        school=school_a,
        branch=branch_a1,
        circular_number="CIR-A1-01",
        title="Branch A1 Notice",
        audience="Parents",
        message_body="A1 Campus PTM",
        status="Published",
    )
    CircularBroadcast.objects.create(
        school=school_a,
        branch=branch_a2,
        circular_number="CIR-A2-01",
        title="Branch A2 Notice",
        audience="Parents",
        message_body="A2 Annex PTM",
        status="Published",
    )
    SchoolCalendarEvent.objects.create(
        school=school_a,
        branch=branch_a1,
        title="Branch A1 Science Fair",
        start_date=today + timedelta(days=5),
        end_date=today + timedelta(days=5),
    )
    SchoolCalendarEvent.objects.create(
        school=school_a,
        branch=branch_a2,
        title="Branch A2 Sports Day",
        start_date=today + timedelta(days=6),
        end_date=today + timedelta(days=6),
    )

    # Parent A1 in Branch A1 sees ONLY Branch A1 child, homework, marks, circulars, and events
    par_a1_client = APIClient()
    par_a1_client.force_authenticate(user=par_a1_user)
    ov_a1 = par_a1_client.get(PORTAL_OVERVIEW_URL, **headers_a1)
    assert ov_a1.status_code == 200
    assert [c["id"] for c in ov_a1.data["children"]] == [str(stu_a1.id)]
    assert [h["id"] for h in ov_a1.data["homework"]] == [hw_a1]
    assert [c["title"] for c in ov_a1.data["circulars"]] == ["Branch A1 Notice"]
    assert [e["title"] for e in ov_a1.data["events"]] == ["Branch A1 Science Fair"]
    assert len(ov_a1.data["children"][0]["exam_marks"]) == 1

    # Same parent switching header to Branch A2 sees zero A1 children/homework/circulars/events
    ov_a2 = par_a1_client.get(PORTAL_OVERVIEW_URL, **headers_a2)
    assert ov_a2.status_code == 200
    assert ov_a2.data["children_count"] == 0
    assert ov_a2.data["homework"] == []
    assert [c["title"] for c in ov_a2.data["circulars"]] == ["Branch A2 Notice"]
    assert [e["title"] for e in ov_a2.data["events"]] == ["Branch A2 Sports Day"]

    # Cross-school header spoofing by School B admin targeting School A is blocked (403)
    assert admin_b.get(APPLICATIONS_URL, **headers_a1).status_code == 403
    assert admin_b.get(ATTENDANCE_RECORDS_URL, **headers_a1).status_code == 403
    assert admin_b.get(HOMEWORK_URL, **headers_a1).status_code == 403
    assert admin_b.get(EXAM_CYCLES_URL, **headers_a1).status_code == 403
    assert admin_b.get(PORTAL_OVERVIEW_URL, **headers_a1).status_code == 403


@pytest.mark.django_db
def test_school_day_role_access_matrix(saas_ecosystem):
    env = saas_ecosystem
    school = env["school_a"]
    branch = env["branch_a1"]
    tenant = env["tenant"]
    headers = _headers(school, branch)

    exec_user, _ = _create_user_with_membership(
        email="exec.matrix@synthetic.example",
        full_name="Synthetic Executive",
        tenant=tenant,
        school=school,
        branch=branch,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )
    student_user, _ = _create_user_with_membership(
        email="student.matrix@synthetic.example",
        full_name="Synthetic Student",
        tenant=tenant,
        school=school,
        branch=branch,
        user_type=UserType.STUDENT,
    )
    parent_user, _ = _create_user_with_membership(
        email="parent.matrix@synthetic.example",
        full_name="Synthetic Parent",
        tenant=tenant,
        school=school,
        branch=branch,
        user_type=UserType.PARENT,
    )

    # 1. Unauthenticated requests are denied (401) across all school-day endpoints
    anon = APIClient()
    for url in (
        ENQUIRIES_URL,
        APPLICATIONS_URL,
        ATTENDANCE_RECORDS_URL,
        HOMEWORK_URL,
        EXAM_CYCLES_URL,
        EXAM_MARKS_URL,
        PORTAL_OVERVIEW_URL,
    ):
        assert anon.get(url, **headers).status_code == 401

    # 2. SCHOOL_EXECUTIVE can operate school-day endpoints cleanly
    exec_client = APIClient()
    exec_client.force_authenticate(user=exec_user)
    assert exec_client.get(APPLICATIONS_URL, **headers).status_code == 200
    assert exec_client.get(ATTENDANCE_RECORDS_URL, **headers).status_code == 200
    assert exec_client.get(HOMEWORK_URL, **headers).status_code == 200
    assert exec_client.get(EXAM_CYCLES_URL, **headers).status_code == 200

    # Seed one application and one examination cycle via executive
    app_id = exec_client.post(
        APPLICATIONS_URL,
        {
            "application_number": "APP-MTX-01",
            "candidate_name": "Matrix Applicant",
            "applied_grade_label": "Class 10",
            "primary_guardian_name": "Matrix Guardian",
            "guardian_phone": "+919000002001",
        },
        format="json",
        **headers,
    ).data["data"]["id"]
    cyc_id = exec_client.post(
        EXAM_CYCLES_URL,
        {
            "code": "MTX-EX-01",
            "name": "Matrix Cycle",
            "start_date": "2026-10-01",
            "end_date": "2026-10-05",
        },
        format="json",
        **headers,
    ).data["cycle"]["id"]
    hw_id = exec_client.post(
        HOMEWORK_URL,
        {
            "assignment_code": "HW-MTX-01",
            "title": "Matrix Homework",
            "class_section_label": "10-A",
            "subject_name": "Mathematics",
            "teacher_name": "Matrix Teacher",
            "due_date": str(timezone.localdate() + timedelta(days=2)),
        },
        format="json",
        **headers,
    ).data["data"]["id"]

    # 3. Unscoped TEACHER is denied across division-gated endpoints and PortalOverviewView
    staff_client = APIClient()
    staff_client.force_authenticate(user=env["staff_a"])
    assert staff_client.get(APPLICATIONS_URL, **headers).status_code == 403
    assert staff_client.post(ATTENDANCE_MARK_URL, {"entries": []}, format="json", **headers).status_code == 403
    assert staff_client.post(HOMEWORK_URL, {}, format="json", **headers).status_code == 403
    assert staff_client.get(f"{HOMEWORK_URL}{hw_id}/submissions/", **headers).status_code == 403
    assert staff_client.get(EXAM_CYCLES_URL, **headers).status_code == 403
    assert staff_client.get(EXAM_MARKS_URL, **headers).status_code == 403
    assert staff_client.get(PORTAL_OVERVIEW_URL, **headers).status_code == 403

    # 4. Scoped TEACHER with view+create on ADMISSIONS & EXAMINATIONS (without approve)
    assign_staff_responsibility(
        school=school,
        actor_membership=env["m_admin_a"],
        target_membership=env["m_staff_a"],
        work_division=WorkDivision.ADMISSIONS,
        actions=["view", "create"],
    )
    assign_staff_responsibility(
        school=school,
        actor_membership=env["m_admin_a"],
        target_membership=env["m_staff_a"],
        work_division=WorkDivision.EXAMINATIONS,
        actions=["view", "create"],
    )
    assert staff_client.get(APPLICATIONS_URL, **headers).status_code == 200
    assert staff_client.post(f"{APPLICATIONS_URL}{app_id}/approve/", {}, format="json", **headers).status_code == 403
    assert staff_client.post(f"{APPLICATIONS_URL}{app_id}/enroll/", {"admission_number": "X"}, format="json", **headers).status_code == 403
    assert staff_client.get(EXAM_CYCLES_URL, **headers).status_code == 200
    assert staff_client.post(f"{EXAM_CYCLES_URL}{cyc_id}/lock/", {"locked": True}, format="json", **headers).status_code == 403

    # Grant approve on EXAMINATIONS -> lock & publish now succeeds
    assign_staff_responsibility(
        school=school,
        actor_membership=env["m_admin_a"],
        target_membership=env["m_staff_a"],
        work_division=WorkDivision.EXAMINATIONS,
        actions=["view", "create", "approve"],
    )
    assert (
        staff_client.post(
            f"{EXAM_CYCLES_URL}{cyc_id}/lock/",
            {"locked": True, "publish": True},
            format="json",
            **headers,
        ).status_code
        == 200
    )

    # 5. STUDENT & PARENT are denied admin/staff endpoints, allowed portal overview & scoped reads
    for end_user in (student_user, parent_user):
        client = APIClient()
        client.force_authenticate(user=end_user)
        assert client.get(ENQUIRIES_URL, **headers).status_code == 403
        assert client.get(APPLICATIONS_URL, **headers).status_code == 403
        assert client.post(ATTENDANCE_MARK_URL, {"entries": []}, format="json", **headers).status_code == 403
        assert client.post(HOMEWORK_URL, {}, format="json", **headers).status_code == 403
        assert client.get(EXAM_CYCLES_URL, **headers).status_code == 403
        assert client.get(EXAM_MARKS_URL, **headers).status_code == 403
        assert client.post(f"{EXAM_CYCLES_URL}{cyc_id}/lock/", {"locked": True}, format="json", **headers).status_code == 403
        assert client.get(ATTENDANCE_RECORDS_URL, **headers).status_code == 200
        assert client.get(HOMEWORK_URL, **headers).status_code == 200
        assert client.get(PORTAL_OVERVIEW_URL, **headers).status_code == 200
