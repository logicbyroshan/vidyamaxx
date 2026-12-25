"""
Complete single-institution idempotent seed coverage for every VidyaFloww module, tab, and role.
Invoked by `seed_foundation` so local/QA environments have non-empty data across all modules.
Uses strictly synthetic placeholder fixtures (AGENTS.md Rule 6).
"""

import hashlib
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.utils import timezone


def seed_all_remaining_modules(
    *,
    school,
    primary_branch,
    session_2627,
    admin_user,
    staff_user,
    staff2_user,
    parent_user,
    student_user,
    alumni_user,
    m_school_admin,
    m_staff,
    m_staff2,
    m_parent,
    m_student,
):
    from integrations.payment.models import PaymentGatewayOrder, PaymentRefundRecord
    from modules.academics.models import (
        AcademicMilestone,
        AcademicSession,
        ClassSubjectMapping,
        ClassTeacherNote,
        GradeClass,
        House,
        Section,
        Stream,
        Subject,
        SyllabusProgress,
    )
    from modules.accounting.models import (
        AccountingPeriod,
        ChartOfAccount,
        JournalEntry,
        JournalLine,
    )
    from modules.admissions.models import (
        AdmissionApplication,
        AdmissionEnquiry,
        AdmissionInterview,
        ApplicantDocument,
    )
    from modules.analytics.models import SubsystemIntegrationStatus
    from modules.attendance.models import (
        AttendanceCorrectionLog,
        LeaveApplication,
        StudentAttendanceRecord,
    )
    from modules.certificates.models import CertificateTemplate, IssuedCertificate
    from modules.communication.models import (
        CircularBroadcast,
        FamilyThread,
        ThreadMessage,
    )
    from modules.discipline.models import GrievanceTicket
    from modules.documents.models import ComplianceDocumentRecord
    from modules.events.models import (
        FrontOfficeVisitorPass,
        PersonalTask,
        SchoolCalendarEvent,
        StudentActivityRecord,
    )
    from modules.examinations.models import (
        ExamAttempt,
        ExaminationCycle,
        ExamSeat,
        ExamSeatingPlan,
        OnlineExam,
        QuestionBankItem,
        StudentExamMark,
    )
    from modules.finance.models import (
        FeeReceipt,
        FeeStructure,
        FeeTransaction,
        StudentFeeInvoice,
    )
    from modules.homework.models import HomeworkAssignment, HomeworkSubmission
    from modules.hostel.models import HostelAllocationRecord, HostelBed, HostelStay
    from modules.hr.models import (
        PayrollRun,
        Payslip,
        PayslipLineItem,
        StaffAcademicAssignment,
        StaffDossierFieldConfig,
        StaffProfile,
    )
    from modules.inventory.models import (
        AssetMaintenanceLog,
        FixedAssetRecord,
        InventoryDisposalRecord,
        InventoryStockItem,
        PurchaseOrder,
        StockIssueRecord,
        StockReceipt,
    )
    from modules.library.models import BookHold, BookLoan, LibraryBookSummary, LibraryFine
    from modules.lms.models import (
        DiscussionEntry,
        LearningResource,
        LessonPlan,
        OnlineClassSession,
        TeachingDiaryEntry,
    )
    from modules.medical.models import InfirmaryVisitLog
    from modules.students.models import (
        AlumniJob,
        AlumniJobApplication,
        AlumniRecord,
        Guardian,
        Student,
        StudentDossierFieldConfig,
        StudentEnrollment,
        StudentGuardianLink,
        StudentLifecycleEvent,
    )
    from modules.timetable.models import PeriodSlotDefinition, ProxySubstitution, SchoolRoom, TimetableEntry
    from modules.transport.models import (
        TransportPass,
        TransportPickupEvent,
        TransportRouteRecord,
        TransportTrip,
        TransportTripLocation,
    )
    from modules.welfare.models import CounsellingRecord, StaffLeave
    from platform_services.audit.models import AuditEvent
    from platform_services.forms.models import FamilyForm, Submission, SurveyCampaign
    from platform_services.notifications.models import (
        InAppNotification,
        NotificationConsentPreference,
        NotificationDeliveryAttempt,
    )
    from platform_services.reports.models import GeneratedReportRecord, StatutoryComplianceFiling
    from platform_services.settings.models import SchoolSetting

    now = timezone.now()
    today = timezone.localdate()

    # ── 1. Academics: Houses, Streams, Primary/Middle Grades, Subjects, Syllabus ──
    for h_code, h_name, h_color in [
        ("TAGORE", "Tagore House", "#D97706"),
        ("RAMAN", "Raman House", "#059669"),
    ]:
        House.objects.get_or_create(school=school, code=h_code, defaults={"name": h_name, "color_hex": h_color})

    for st_code, st_name in [
        ("COMMERCE", "Commerce & Economics"),
        ("HUMANITIES", "Humanities & Social Sciences"),
    ]:
        Stream.objects.get_or_create(school=school, code=st_code, defaults={"name": st_name})

    prior_session, _ = AcademicSession.objects.get_or_create(
        school=school,
        code="2025-2026",
        defaults={
            "branch": primary_branch,
            "name": "Academic Session 2025-2026",
            "start_date": date(2025, 4, 1),
            "end_date": date(2026, 3, 31),
            "is_current": False,
        },
    )

    for c_code, c_name, c_hindi, num, stage, mentor in [
        ("CLS-03", "Class 3", "कक्षा 3", 3, GradeClass.Stage.PRIMARY, "Ms. Kavita Rao"),
        ("CLS-07", "Class 7", "कक्षा 7", 7, GradeClass.Stage.MIDDLE, "Mr. Alok Joshi"),
    ]:
        gc, _ = GradeClass.objects.get_or_create(
            school=school,
            code=c_code,
            defaults={
                "branch": primary_branch,
                "name": c_name,
                "hindi_name": c_hindi,
                "numeric_grade": num,
                "stage": stage,
                "class_mentor_name": mentor,
                "room_number": f"R-{num}01",
                "display_order": num,
            },
        )
        Section.objects.get_or_create(
            school=school,
            grade_class=gc,
            name="A",
            defaults={"branch": primary_branch, "code": f"{c_code}-A", "room_number": f"R-{num}01", "capacity": 40},
        )

    cls_9 = GradeClass.objects.get(school=school, code="CLS-09")
    sec_9a = Section.objects.get(school=school, grade_class=cls_9, name="A")
    cls_10 = GradeClass.objects.get(school=school, code="CLS-10")
    sec_10a = Section.objects.get(school=school, grade_class=cls_10, name="A")
    sec_10b = Section.objects.get(school=school, grade_class=cls_10, name="B")
    cls_3 = GradeClass.objects.get(school=school, code="CLS-03")
    sec_3a = Section.objects.get(school=school, grade_class=cls_3, name="A")
    cls_7 = GradeClass.objects.get(school=school, code="CLS-07")
    sec_7a = Section.objects.get(school=school, grade_class=cls_7, name="A")

    math_subj = Subject.objects.get(school=school, code="MATH-101")
    sci_subj = Subject.objects.get(school=school, code="SCI-102")
    eng_subj = Subject.objects.get(school=school, code="ENG-103")

    for gc_obj, s_obj, t_name in [
        (cls_9, math_subj, "Dr. Rajesh Kumar Verma"),
        (cls_9, sci_subj, "Ms. Anita Verma"),
        (cls_9, eng_subj, "Mr. Vikramaditya Singh"),
    ]:
        ClassSubjectMapping.objects.get_or_create(
            school=school,
            grade_class=gc_obj,
            subject=s_obj,
            defaults={
                "branch": primary_branch,
                "weekly_periods": 6,
                "theory_marks": 80,
                "internal_marks": 20,
                "teacher_in_charge": t_name,
            },
        )

    # Link Anita Verma's StaffAcademicAssignment & SyllabusProgress
    fac_anita = StaffProfile.objects.filter(school=school, employee_code="FAC-102").first()
    fac_vikram = StaffProfile.objects.filter(school=school, employee_code="FAC-103").first()
    for emp_code, name, desig, dept, subj, phone, email in [
        ("STF-201", "Mr. Suresh Deshmukh", "Senior Librarian", "Library", "Library Science", "+919811122021", "library@vidyafloww.edu.in"),
        ("STF-202", "Mr. Harish Rawat", "Chief Hostel Warden", "Hostel", "Boarding Ops", "+919811122022", "warden@vidyafloww.edu.in"),
        ("STF-203", "Mr. Manoj Tiwari", "Transport Coordinator", "Transport", "Fleet Operations", "+919811122023", "transport@vidyafloww.edu.in"),
    ]:
        StaffProfile.objects.get_or_create(
            school=school,
            employee_code=emp_code,
            defaults={
                "branch": primary_branch,
                "full_name": name,
                "designation_title": desig,
                "department_name": dept,
                "primary_subject": subj,
                "qualification": "Graduate, Certified Coordinator",
                "experience_years": 7,
                "joining_date": date(2021, 7, 1),
                "phone": phone,
                "email": email,
                "assigned_classes_json": [],
                "weekly_periods_load": 0,
                "employment_status": StaffProfile.EmploymentStatus.ACTIVE,
            },
        )

    if fac_anita:
        StaffAcademicAssignment.objects.get_or_create(
            school=school,
            staff=fac_anita,
            academic_session=session_2627,
            grade_class=cls_10,
            section=sec_10a,
            subject=sci_subj,
            defaults={"branch": primary_branch, "weekly_periods": 7, "is_class_mentor": True},
        )
    if fac_vikram:
        StaffAcademicAssignment.objects.get_or_create(
            school=school,
            staff=fac_vikram,
            academic_session=session_2627,
            grade_class=cls_10,
            section=sec_10b,
            subject=eng_subj,
            defaults={"branch": primary_branch, "weekly_periods": 5, "is_class_mentor": True},
        )

    for map_obj, chap_list in [
        (
            ClassSubjectMapping.objects.get(school=school, grade_class=cls_10, subject=sci_subj),
            [
                {"id": "ch-1", "title": "Chemical Reactions & Equations", "completed": True},
                {"id": "ch-2", "title": "Magnetic Effects of Electric Current", "completed": True},
                {"id": "ch-3", "title": "Light — Reflection and Refraction", "completed": False},
            ],
        ),
        (
            ClassSubjectMapping.objects.get(school=school, grade_class=cls_10, subject=math_subj),
            [
                {"id": "ch-1", "title": "Real Numbers & Polynomials", "completed": True},
                {"id": "ch-2", "title": "Quadratic Equations", "completed": True},
                {"id": "ch-3", "title": "Trigonometric Identities", "completed": False},
            ],
        ),
    ]:
        SyllabusProgress.objects.get_or_create(
            school=school,
            mapping=map_obj,
            defaults={"branch": primary_branch, "chapters": chap_list},
        )

    ClassTeacherNote.objects.get_or_create(
        school=school,
        grade_class=cls_10,
        defaults={
            "branch": primary_branch,
            "owner": m_staff,
            "content": {
                "monitors": "Aarav Sharma (Head Monitor) & Diya Patel (Lab Representative)",
                "roomNote": "Room R-1001 smartboard calibrated for Physics simulations.",
                "ptmNote": "Mid-term parent review scheduled next Saturday morning.",
                "remarks": "Board readiness batch showing strong diagnostic performance.",
            },
        },
    )

    AcademicMilestone.objects.get_or_create(
        school=school,
        grade_class=cls_9,
        academic_session=session_2627,
        title="Term 1 Foundation Assessment",
        defaults={
            "branch": primary_branch,
            "term": "Term 1",
            "start_date": date(2026, 8, 1),
            "end_date": date(2026, 9, 25),
            "target_syllabus_coverage": 55,
            "assessment_type": AcademicMilestone.AssessmentType.MID_TERM,
            "status": AcademicMilestone.Status.IN_PROGRESS,
        },
    )

    # ── 2. Students Across Wings + Dossier Configs + Lifecycle + Alumni ──
    extra_students = [
        ("ADM-2024-112", "Ananya Gupta", "Manish Gupta", "+919876543213", "Paid", "94.2", "Ashoka House", Student.Gender.FEMALE, cls_10, sec_10b, "10-B", Student.Status.ACTIVE, None),
        ("ADM-2025-201", "Kabir Malhotra", "Rohit Malhotra", "+919876543214", "Paid", "92.0", "Tagore House", Student.Gender.MALE, cls_9, sec_9a, "9-A", Student.Status.ACTIVE, None),
        ("ADM-2025-305", "Meera Krishnan", "Arjun Krishnan", "+919876543215", "Pending", "90.5", "Raman House", Student.Gender.FEMALE, cls_7, sec_7a, "7-A", Student.Status.ACTIVE, None),
        ("ADM-2025-401", "Ishaan Nair", "Sandeep Nair", "+919876543216", "Paid", "95.0", "Ashoka House", Student.Gender.MALE, cls_3, sec_3a, "3-A", Student.Status.ACTIVE, None),
        ("ADM-2023-011", "Riya Mehta", "Sanjay Mehta", "+919876500099", "Paid", "97.1", "Tagore House", Student.Gender.FEMALE, cls_10, sec_10a, "12-A", Student.Status.GRADUATED, alumni_user),
        ("ADM-2023-012", "Karan Joshi", "Pradeep Joshi", "+919876500098", "Paid", "91.8", "Raman House", Student.Gender.MALE, cls_10, sec_10b, "12-B", Student.Status.GRADUATED, None),
    ]
    for roll_i, (adm_no, f_name, g_name, g_phone, f_stat, att_pct, h_lbl, gen, gc_obj, sec_obj, cls_lbl, st_val, u_obj) in enumerate(extra_students, start=4):
        stu, _ = Student.objects.update_or_create(
            school=school,
            admission_number=adm_no,
            defaults={
                "branch": primary_branch,
                "user": u_obj,
                "full_name": f_name,
                "gender": gen,
                "date_of_birth": date(2011, 4, min(28, 5 + roll_i)),
                "blood_group": "B+",
                "joined_date": date(2023, 4, 1) if st_val == Student.Status.GRADUATED else date(2025, 4, 1),
                "current_academic_session": session_2627,
                "current_grade_class": gc_obj,
                "current_section": sec_obj,
                "current_roll_number": str(roll_i),
                "class_section_label": cls_lbl,
                "house_name": h_lbl,
                "primary_guardian_name": g_name,
                "guardian_phone": g_phone,
                "fee_status": f_stat,
                "attendance_pct": Decimal(att_pct),
                "status": st_val,
            },
        )
        StudentEnrollment.objects.get_or_create(
            school=school,
            student=stu,
            academic_session=session_2627,
            defaults={
                "branch": primary_branch,
                "grade_class": gc_obj,
                "section": sec_obj,
                "roll_number": str(roll_i),
                "house_name": h_lbl,
                "enrollment_status": StudentEnrollment.EnrollmentStatus.PROMOTED if st_val == Student.Status.GRADUATED else StudentEnrollment.EnrollmentStatus.ACTIVE,
            },
        )

    stu_aarav = Student.objects.get(school=school, admission_number="ADM-2024-089")
    stu_diya = Student.objects.get(school=school, admission_number="ADM-2024-092")
    stu_rohan = Student.objects.get(school=school, admission_number="ADM-2024-104")
    stu_riya = Student.objects.get(school=school, admission_number="ADM-2023-011")
    stu_karan = Student.objects.get(school=school, admission_number="ADM-2023-012")

    # Also ensure Aarav has a prior-year PROMOTED record & lifecycle event
    StudentEnrollment.objects.get_or_create(
        school=school,
        student=stu_aarav,
        academic_session=prior_session,
        defaults={
            "branch": primary_branch,
            "grade_class": cls_9,
            "section": sec_9a,
            "roll_number": "1",
            "house_name": "Ashoka House",
            "enrollment_status": StudentEnrollment.EnrollmentStatus.PROMOTED,
        },
    )
    StudentLifecycleEvent.objects.get_or_create(
        school=school,
        student=stu_aarav,
        event_type=StudentLifecycleEvent.EventType.PROMOTED,
        from_session_label="2025-2026",
        to_session_label="2026-2027",
        defaults={
            "branch": primary_branch,
            "from_class_label": "Class 9-A",
            "to_class_label": "Class 10-A",
            "reason": "Annual promotion upon clearing Class 9 summative assessments.",
        },
    )

    for f_key, label, cat, f_type in [
        ("blood_group", "Blood Group", "medical", "text"),
        ("bus_route", "Bus Route Preference", "transport", "text"),
    ]:
        StudentDossierFieldConfig.objects.get_or_create(
            school=school, field_key=f_key,
            defaults={"branch": primary_branch, "label": label, "category": cat, "field_type": f_type, "is_visible": True, "is_custom": True},
        )
    for f_key, label, cat, f_type in [
        ("tet_certified", "CTET / STET Certified", "credentials", "text"),
        ("emergency_contact", "Emergency Contact", "personal", "text"),
    ]:
        StaffDossierFieldConfig.objects.get_or_create(
            school=school, field_key=f_key,
            defaults={"branch": primary_branch, "label": label, "category": cat, "field_type": f_type, "is_visible": True, "is_custom": True},
        )

    alum_riya, _ = AlumniRecord.objects.update_or_create(
        school=school,
        student=stu_riya,
        defaults={
            "branch": primary_branch,
            "graduated_on": date(2025, 3, 31),
            "final_class": "Class 12-A",
            "outcome": AlumniRecord.Outcome.PLACED,
            "organization": "IIT Delhi Research Fellow",
            "position": "Undergraduate Researcher",
            "verified_user": alumni_user,
            "identity_verified_at": now,
            "identity_verified_by": admin_user,
        },
    )
    AlumniRecord.objects.get_or_create(
        school=school,
        student=stu_karan,
        defaults={
            "branch": primary_branch,
            "graduated_on": date(2025, 3, 31),
            "final_class": "Class 12-B",
            "outcome": AlumniRecord.Outcome.STUDYING,
            "organization": "SRCC, University of Delhi",
            "position": "B.Com (Hons.) Scholar",
        },
    )
    job_1, _ = AlumniJob.objects.get_or_create(
        school=school,
        title="Junior Data & STEM Lab Fellow",
        organization="VidyaFloww EdTech Labs",
        defaults={
            "branch": primary_branch,
            "location": "New Delhi / Hybrid",
            "description": "Paid summer fellowship mentoring high-school robotics teams.",
            "closes_on": today + timedelta(days=45),
        },
    )
    AlumniJob.objects.get_or_create(
        school=school,
        title="Campus Debate & MUN Coordinator",
        organization="Delhi Youth Civic Forum",
        defaults={
            "branch": primary_branch,
            "location": "Gurugram, Haryana",
            "description": "Part-time coaching opportunity for recent graduates.",
            "closes_on": today + timedelta(days=30),
        },
    )
    AlumniJobApplication.objects.get_or_create(
        school=school,
        job=job_1,
        alumnus=alum_riya,
        defaults={
            "branch": primary_branch,
            "status": AlumniJobApplication.Status.SHORTLISTED,
            "notes": "Led 2025 CBSE National Robotics Showcase team.",
        },
    )

    # ── 3. Admissions & Enquiries Funnel ──
    for eq_no, cand, grade, gname, ph, src, st_val, notes in [
        ("ENQ-2026-001", "Vihaan Kapoor", "Class 6", "Rajiv Kapoor", "+919810001001", "Website", AdmissionEnquiry.Status.OPEN, "Requested CBSE curriculum brochure."),
        ("ENQ-2026-002", "Saanvi Nair", "Class 9", "Deepa Nair", "+919810001002", "Walk-In", AdmissionEnquiry.Status.FOLLOW_UP, "Follow up after mid-term marks review."),
        ("ENQ-2026-003", "Arnav Singhania", "Class 11 (Science)", "Vikram Singhania", "+919810001003", "Referral", AdmissionEnquiry.Status.VISIT_SCHEDULED, "Campus tour booked for Friday 10:30 AM."),
        ("ENQ-2026-004", "Myra Bhatia", "Class 4", "Nitin Bhatia", "+919810001004", "Phone", AdmissionEnquiry.Status.CONVERTED, "Converted into formal application."),
    ]:
        AdmissionEnquiry.objects.get_or_create(
            school=school,
            enquiry_number=eq_no,
            defaults={
                "branch": primary_branch,
                "candidate_name": cand,
                "applied_grade_label": grade,
                "guardian_name": gname,
                "phone": ph,
                "source": src,
                "status": st_val,
                "follow_up_notes": notes,
                "next_follow_up_date": today + timedelta(days=3),
            },
        )

    app_pending, _ = AdmissionApplication.objects.get_or_create(
        school=school,
        application_number="APP-2026-002",
        defaults={
            "branch": primary_branch,
            "academic_session": session_2627,
            "applied_class": cls_9,
            "applied_grade_label": "Class 9",
            "candidate_name": "Saanvi Nair",
            "gender": "female",
            "date_of_birth": date(2012, 6, 12),
            "primary_guardian_name": "Deepa Nair",
            "guardian_phone": "+919810001002",
            "stage": AdmissionApplication.Stage.UNDER_REVIEW,
        },
    )
    AdmissionApplication.objects.get_or_create(
        school=school,
        application_number="APP-2026-003",
        defaults={
            "branch": primary_branch,
            "academic_session": session_2627,
            "applied_class": cls_7,
            "applied_grade_label": "Class 7",
            "candidate_name": "Reyansh Kulkarni",
            "gender": "male",
            "date_of_birth": date(2014, 11, 2),
            "primary_guardian_name": "Amit Kulkarni",
            "guardian_phone": "+919810001005",
            "stage": AdmissionApplication.Stage.PENDING,
        },
    )
    ApplicantDocument.objects.get_or_create(
        school=school,
        application=app_pending,
        document_type="Previous School Transfer Certificate",
        defaults={"branch": primary_branch, "verification_status": ApplicantDocument.VerificationStatus.VERIFIED, "verified_by_id": admin_user.id},
    )
    AdmissionInterview.objects.get_or_create(
        school=school,
        application=app_pending,
        interviewer_name="Ms. Anita Verma",
        scheduled_date=today + timedelta(days=2),
        defaults={"branch": primary_branch, "score": Decimal("88.00"), "recommendation": "Strong Candidate", "remarks": "Excellent aptitude in Physics & Math."},
    )

    # ── 4. Timetable: Period Slots, Rooms, Weekly Entries, Proxy Substitutions ──
    for p_num, lbl, st_t, en_t, s_type in [
        (1, "Period 1", "08:15", "09:00", PeriodSlotDefinition.SlotType.LECTURE),
        (2, "Period 2", "09:00", "09:45", PeriodSlotDefinition.SlotType.LECTURE),
        (3, "Period 3", "09:45", "10:30", PeriodSlotDefinition.SlotType.LECTURE),
        (4, "Lunch Break", "10:30", "11:00", PeriodSlotDefinition.SlotType.BREAK),
        (5, "Period 4", "11:00", "11:45", PeriodSlotDefinition.SlotType.LECTURE),
        (6, "Period 5", "11:45", "12:30", PeriodSlotDefinition.SlotType.LECTURE),
    ]:
        PeriodSlotDefinition.objects.get_or_create(
            school=school, period_number=p_num,
            defaults={"branch": primary_branch, "label": lbl, "start_time": st_t, "end_time": en_t, "slot_type": s_type},
        )
    for r_code, r_name, r_type, cap in [
        ("R-1001", "Room 1001 (Class 10-A)", "CLASSROOM", 40),
        ("R-1002", "Room 1002 (Class 10-B)", "CLASSROOM", 40),
        ("LAB-PHY", "Senior Physics Lab", "LAB", 35),
        ("LAB-CS", "AI & Computing Lab", "LAB", 35),
    ]:
        SchoolRoom.objects.get_or_create(
            school=school, room_code=r_code,
            defaults={"branch": primary_branch, "name": r_name, "room_type": r_type, "capacity": cap},
        )

    tt_slots = [
        (TimetableEntry.DayOfWeek.MONDAY, 2, "SCI-102", "Integrated Science (Phy/Chem/Bio)", "Ms. Anita Verma", "LAB-PHY"),
        (TimetableEntry.DayOfWeek.MONDAY, 3, "ENG-103", "English Language & Literature", "Mr. Vikramaditya Singh", "R-1001"),
        (TimetableEntry.DayOfWeek.TUESDAY, 1, "SCI-102", "Integrated Science (Phy/Chem/Bio)", "Ms. Anita Verma", "R-1001"),
        (TimetableEntry.DayOfWeek.TUESDAY, 2, "MATH-101", "Mathematics Standard", "Dr. Rajesh Kumar Verma", "R-1001"),
        (TimetableEntry.DayOfWeek.WEDNESDAY, 1, "ENG-103", "English Language & Literature", "Mr. Vikramaditya Singh", "R-1001"),
        (TimetableEntry.DayOfWeek.THURSDAY, 2, "SCI-102", "Integrated Science (Phy/Chem/Bio)", "Ms. Anita Verma", "LAB-PHY"),
        (TimetableEntry.DayOfWeek.FRIDAY, 1, "MATH-101", "Mathematics Standard", "Dr. Rajesh Kumar Verma", "R-1001"),
    ]
    first_tt = TimetableEntry.objects.filter(school=school, class_section_label="10-A", day_of_week=TimetableEntry.DayOfWeek.MONDAY, period_number=1).first()
    for day_w, p_no, s_code, s_name, t_name, rm in tt_slots:
        TimetableEntry.objects.get_or_create(
            school=school,
            class_section_label="10-A",
            day_of_week=day_w,
            period_number=p_no,
            defaults={
                "branch": primary_branch,
                "academic_session": session_2627,
                "grade_class": cls_10,
                "section": sec_10a,
                "subject_code": s_code,
                "subject_name": s_name,
                "teacher_name": t_name,
                "room_label": rm,
                "entry_type": TimetableEntry.EntryType.CORE,
            },
        )
    if first_tt:
        ProxySubstitution.objects.get_or_create(
            school=school,
            substitution_date=today,
            timetable_entry=first_tt,
            defaults={
                "branch": primary_branch,
                "class_section_label": "10-A",
                "period_number": 1,
                "subject_name": "Mathematics Standard",
                "absent_teacher_name": "Dr. Rajesh Kumar Verma",
                "substitute_staff": fac_anita,
                "substitute_teacher_name": "Ms. Anita Verma",
                "reason": "District Academic Inspection Meeting",
                "status": "Confirmed",
            },
        )

    # ── 5. Attendance & Leave ──
    att_rows = [
        (stu_aarav, today, StudentAttendanceRecord.Status.PRESENT),
        (stu_diya, today, StudentAttendanceRecord.Status.ABSENT),
        (stu_rohan, today, StudentAttendanceRecord.Status.MEDICAL_LEAVE),
        (stu_aarav, today - timedelta(days=1), StudentAttendanceRecord.Status.PRESENT),
        (stu_diya, today - timedelta(days=1), StudentAttendanceRecord.Status.PRESENT),
        (stu_rohan, today - timedelta(days=1), StudentAttendanceRecord.Status.HALF_DAY),
    ]
    diya_today_rec = None
    for st_obj, dt_val, st_code in att_rows:
        rec, _ = StudentAttendanceRecord.objects.get_or_create(
            school=school,
            admission_number=st_obj.admission_number,
            attendance_date=dt_val,
            defaults={
                "branch": primary_branch,
                "academic_session": session_2627,
                "student": st_obj,
                "student_name": st_obj.full_name,
                "roll_number": st_obj.current_roll_number or "1",
                "class_section_label": st_obj.class_section_label,
                "status": st_code,
            },
        )
        if st_obj == stu_diya and dt_val == today:
            diya_today_rec = rec
    if diya_today_rec:
        AttendanceCorrectionLog.objects.get_or_create(
            school=school,
            record=diya_today_rec,
            previous_status="present",
            new_status="absent",
            defaults={"branch": primary_branch, "reason": "Parent informed morning absence via portal."},
        )

    LeaveApplication.objects.get_or_create(
        school=school,
        applicant_code="ADM-2024-092",
        from_date=today + timedelta(days=2),
        defaults={
            "branch": primary_branch,
            "applicant_type": LeaveApplication.ApplicantType.STUDENT,
            "applicant_name": "Diya Patel",
            "class_or_dept": "10-A",
            "leave_type": "Family Event",
            "to_date": today + timedelta(days=3),
            "days_count": 2,
            "reason": "Attending sister's convocation ceremony.",
            "status": LeaveApplication.Status.PENDING,
        },
    )
    LeaveApplication.objects.get_or_create(
        school=school,
        applicant_code="ADM-2024-089",
        from_date=today - timedelta(days=10),
        defaults={
            "branch": primary_branch,
            "applicant_type": LeaveApplication.ApplicantType.STUDENT,
            "applicant_name": "Aarav Sharma",
            "class_or_dept": "10-A",
            "leave_type": "Medical Leave",
            "to_date": today - timedelta(days=9),
            "days_count": 2,
            "reason": "Seasonal fever recovery.",
            "status": LeaveApplication.Status.APPROVED,
            "decided_by_id": admin_user.id,
        },
    )
    StaffLeave.objects.get_or_create(
        school=school,
        employee=m_staff,
        start=today + timedelta(days=5),
        end=today + timedelta(days=6),
        defaults={
            "branch": primary_branch,
            "reason": "CBSE Physics Workshop at Regional Centre",
            "status": StaffLeave.Status.APPROVED,
            "remarks": "Classes covered via proxy.",
            "decided_at": now,
        },
    )

    # ── 6. LMS (Teaching) & Homework ──
    LessonPlan.objects.update_or_create(
        school=school,
        plan_code="LP-2026-101",
        defaults={
            "branch": primary_branch,
            "class_section_label": "10-A",
            "subject_name": "Integrated Science (Phy/Chem/Bio)",
            "teacher_name": "Ms. Anita Verma",
            "unit_title": "Unit III: Magnetic Effects of Current",
            "topic_title": "Electromagnetic Induction & Faraday's Laws",
            "completion_pct": 85,
            "status": LessonPlan.Status.IN_PROGRESS,
        },
    )
    LessonPlan.objects.get_or_create(
        school=school,
        plan_code="LP-2026-102",
        defaults={
            "branch": primary_branch,
            "class_section_label": "10-A",
            "subject_name": "Mathematics Standard",
            "teacher_name": "Dr. Rajesh Kumar Verma",
            "unit_title": "Unit II: Quadratic Equations",
            "topic_title": "Discriminant & Real Roots Analysis",
            "completion_pct": 100,
            "status": LessonPlan.Status.COMPLETED,
        },
    )
    TeachingDiaryEntry.objects.get_or_create(
        school=school,
        entry_date=today,
        period_label="Period 2 (09:00 AM)",
        defaults={
            "branch": primary_branch,
            "class_section_label": "10-A",
            "subject_name": "Integrated Science (Phy/Chem/Bio)",
            "teacher_name": "Ms. Anita Verma",
            "topic_covered": "Fleming's Right-Hand Rule & Domestic Circuits",
            "homework_assigned": "Complete NCERT Exercise 13.4 Q1-Q5",
            "notes": "Live galvanometer deflection experiment demonstrated in Physics Lab.",
        },
    )
    LearningResource.objects.get_or_create(
        school=school,
        resource_code="RES-2026-PHY-01",
        defaults={
            "branch": primary_branch,
            "title": "Class 10 Physics Formula & Ray Diagram Handbook",
            "subject_name": "Integrated Science (Phy/Chem/Bio)",
            "class_label": "10-A",
            "resource_type": "PDF Handbook",
            "uploaded_by_name": "Ms. Anita Verma",
            "note_body": "Concise board revision notes with solved circuit examples.",
            "pdf_name": "Class10_Physics_Handbook.pdf",
        },
    )
    OnlineClassSession.objects.get_or_create(
        school=school,
        session_code="LIVE-10A-PHY",
        defaults={
            "branch": primary_branch,
            "title": "Doubt-Clearing Clinic: Optics & Circuits",
            "class_section_label": "10-A",
            "subject_name": "Integrated Science (Phy/Chem/Bio)",
            "teacher_name": "Ms. Anita Verma",
            "scheduled_start": now + timedelta(days=1),
            "duration_minutes": 45,
            "meeting_url": "https://meet.vidyafloww.local/class-10a-physics",
            "status": "Scheduled",
        },
    )
    if not DiscussionEntry.objects.filter(school=school).exists():
        disc_root = DiscussionEntry.objects.create(
            school=school,
            branch=primary_branch,
            author=m_student,
            title="Doubt on Solenoid Magnetic Field Polarity",
            body="How do we quickly verify the North pole face when current flows clockwise?",
            state=DiscussionEntry.State.PUBLISHED,
            reviewed_at=now,
        )
        DiscussionEntry.objects.create(
            school=school,
            branch=primary_branch,
            thread=disc_root,
            author=m_staff,
            title="Re: Solenoid Magnetic Field Polarity",
            body="Use the Clock Face Rule: clockwise current looks like an S, anti-clockwise looks like an N.",
            state=DiscussionEntry.State.PUBLISHED,
            reviewed_at=now,
        )

    hw_1, _ = HomeworkAssignment.objects.update_or_create(
        school=school,
        assignment_code="HW-2026-01",
        defaults={
            "branch": primary_branch,
            "title": "Quadratic Equations — Problem Set",
            "description": "Solve all 10 quadratic factorization and discriminant problems cleanly.",
            "class_section_label": "10-A",
            "subject_name": "Mathematics Standard",
            "teacher_name": "Ms. Anita Verma",
            "assigned_date": today - timedelta(days=2),
            "due_date": today + timedelta(days=4),
            "max_marks": 20,
            "submitted_count": 2,
            "total_students": 3,
            "status": "Active",
        },
    )
    hw_2, _ = HomeworkAssignment.objects.get_or_create(
        school=school,
        assignment_code="HW-2026-02",
        defaults={
            "branch": primary_branch,
            "title": "Magnetic Induction Lab Worksheet",
            "description": "Plot field lines around a bar magnet and write 3 observations.",
            "class_section_label": "10-A",
            "subject_name": "Integrated Science (Phy/Chem/Bio)",
            "teacher_name": "Ms. Anita Verma",
            "assigned_date": today - timedelta(days=1),
            "due_date": today + timedelta(days=3),
            "max_marks": 20,
            "submitted_count": 1,
            "total_students": 3,
            "status": "Active",
        },
    )
    for hw_obj, st_obj, sub_st, mrks, grd, fb in [
        (hw_1, stu_aarav, HomeworkSubmission.Status.GRADED, 19, "A+", "Neat steps and verified roots."),
        (hw_1, stu_diya, HomeworkSubmission.Status.SUBMITTED, None, "", "Uploaded PDF on time."),
        (hw_2, stu_aarav, HomeworkSubmission.Status.SUBMITTED, None, "", "Ray diagrams attached."),
    ]:
        HomeworkSubmission.objects.get_or_create(
            school=school,
            assignment=hw_obj,
            student=st_obj,
            defaults={
                "branch": primary_branch,
                "admission_number": st_obj.admission_number,
                "student_name": st_obj.full_name,
                "status": sub_st,
                "marks_obtained": mrks,
                "grade_label": grd,
                "teacher_feedback": fb,
            },
        )

    # ── 7. Examinations, Marks, Online Exams, Question Bank & Seating ──
    cycle_pub, _ = ExaminationCycle.objects.update_or_create(
        school=school,
        code="MIDTERM-2026",
        defaults={
            "branch": primary_branch,
            "academic_session": session_2627,
            "name": "Term 1 Mid-Year Summative Evaluation",
            "term_label": "Term 1",
            "start_date": date(2026, 9, 15),
            "end_date": date(2026, 9, 30),
            "is_published": True,
            "published_at": now,
            "status": ExaminationCycle.Status.PUBLISHED,
        },
    )
    ExaminationCycle.objects.get_or_create(
        school=school,
        code="ANNUAL-2027",
        defaults={
            "branch": primary_branch,
            "academic_session": session_2627,
            "name": "Annual Pre-Board & Final Examination",
            "term_label": "Term 2",
            "start_date": date(2027, 2, 15),
            "end_date": date(2027, 3, 5),
            "is_published": False,
            "status": ExaminationCycle.Status.SCHEDULED,
        },
    )

    marks_seed = [
        (stu_aarav, "MATH-101", "Mathematics Standard", Decimal("76.00"), Decimal("19.00"), "A1"),
        (stu_aarav, "SCI-102", "Integrated Science (Phy/Chem/Bio)", Decimal("74.00"), Decimal("18.00"), "A1"),
        (stu_aarav, "ENG-103", "English Language & Literature", Decimal("71.00"), Decimal("18.00"), "A2"),
        (stu_diya, "MATH-101", "Mathematics Standard", Decimal("72.00"), Decimal("18.00"), "A1"),
        (stu_diya, "SCI-102", "Integrated Science (Phy/Chem/Bio)", Decimal("70.00"), Decimal("18.00"), "A2"),
        (stu_rohan, "MATH-101", "Mathematics Standard", Decimal("65.00"), Decimal("17.00"), "B1"),
    ]
    for st_obj, scode, sname, th, pr, grd in marks_seed:
        StudentExamMark.objects.get_or_create(
            school=school,
            examination=cycle_pub,
            admission_number=st_obj.admission_number,
            subject_code=scode,
            defaults={
                "branch": primary_branch,
                "student": st_obj,
                "student_name": st_obj.full_name,
                "class_section_label": st_obj.class_section_label,
                "subject_name": sname,
                "theory_marks": th,
                "max_theory_marks": Decimal("80.00"),
                "practical_marks": pr,
                "max_practical_marks": Decimal("20.00"),
                "total_marks": th + pr,
                "max_total_marks": Decimal("100.00"),
                "grade": grd,
                "is_locked": True,
            },
        )

    for subj_n, topic, lo, diff, bloom, prompt_t, chs, corr in [
        ("Mathematics Standard", "Quadratics", "Compute discriminant", "easy", "understand", "What is the discriminant of x^2 - 5x + 6 = 0?", ["1", "25", "-1", "5"], 0),
        ("Integrated Science", "Optics", "Mirror formula", "medium", "apply", "A concave mirror forms a real image of equal size when the object is at:", ["2F (Center of curvature)", "Focus F", "Infinity", "Between P and F"], 0),
        ("English", "Grammar", "Active-Passive voice", "easy", "remember", "Select the passive voice: 'The teacher praised Aarav.'", ["Aarav was praised by the teacher.", "Aarav is praised.", "Aarav had praised.", "The teacher was praised."], 0),
    ]:
        QuestionBankItem.objects.get_or_create(
            school=school,
            prompt=prompt_t,
            defaults={
                "branch": primary_branch,
                "subject": subj_n,
                "class_section": "10-A",
                "topic": topic,
                "learning_outcome": lo,
                "difficulty": diff,
                "bloom_level": bloom,
                "choices": chs,
                "correct": corr,
                "marks": 2,
                "is_active": True,
            },
        )

    o_exam, _ = OnlineExam.objects.get_or_create(
        school=school,
        title="Physics & Math Diagnostic Quiz (10-A)",
        defaults={
            "branch": primary_branch,
            "class_section": "10-A",
            "duration_minutes": 20,
            "status": "published",
            "questions": [
                {"prompt": "SI unit of magnetic flux density is?", "choices": ["Tesla", "Ohm", "Watt", "Joule"], "correct": 0},
                {"prompt": "Sum of roots of 2x^2 - 8x + 6 = 0 is?", "choices": ["4", "3", "-4", "2"], "correct": 0},
            ],
        },
    )
    ExamAttempt.objects.get_or_create(
        school=school,
        exam=o_exam,
        student=stu_diya,
        defaults={
            "branch": primary_branch,
            "deadline": now + timedelta(days=5),
            "submitted_at": now - timedelta(hours=2),
            "answers": [0, 0],
            "score": 2,
        },
    )

    seating_pub, _ = ExamSeatingPlan.objects.get_or_create(
        school=school,
        examination=cycle_pub,
        exam_date=date(2026, 9, 15),
        sitting=ExamSeatingPlan.Sitting.MORNING,
        room="Examination Hall A",
        defaults={
            "branch": primary_branch,
            "capacity": 30,
            "is_published": True,
            "published_at": now,
            "published_by": admin_user,
        },
    )
    for seat_no, st_obj in [(1, stu_aarav), (2, stu_diya), (3, stu_rohan)]:
        ExamSeat.objects.get_or_create(
            school=school,
            plan=seating_pub,
            student=st_obj,
            defaults={"branch": primary_branch, "number": seat_no},
        )

    # ── 8. Finance, Fee Receipts & Payment Gateway Sandbox ──
    FeeStructure.objects.get_or_create(
        school=school,
        academic_session=session_2627,
        grade_class_label="Class 10",
        defaults={
            "branch": primary_branch,
            "base_tuition_inr": Decimal("44000.00"),
            "lab_tech_fee_inr": Decimal("6000.00"),
            "transport_fee_inr": Decimal("12000.00"),
            "library_fee_inr": Decimal("2500.00"),
            "annual_total_inr": Decimal("64500.00"),
        },
    )
    inv_aarav = StudentFeeInvoice.objects.get(school=school, invoice_number="INV-STU-2026-089")
    inv_diya, _ = StudentFeeInvoice.objects.get_or_create(
        school=school,
        invoice_number="INV-STU-2026-092",
        defaults={
            "branch": primary_branch,
            "admission_number": "ADM-2024-092",
            "student_name": "Diya Patel",
            "class_section_label": "10-A",
            "gross_fee_inr": Decimal("54000.00"),
            "scholarship_relief_inr": Decimal("0.00"),
            "net_assessed_fee_inr": Decimal("54000.00"),
            "paid_amount_inr": Decimal("27000.00"),
            "due_amount_inr": Decimal("27000.00"),
            "status": StudentFeeInvoice.Status.PENDING,
        },
    )
    inv_rohan, _ = StudentFeeInvoice.objects.get_or_create(
        school=school,
        invoice_number="INV-STU-2026-104",
        defaults={
            "branch": primary_branch,
            "admission_number": "ADM-2024-104",
            "student_name": "Rohan Verma",
            "class_section_label": "10-A",
            "gross_fee_inr": Decimal("54000.00"),
            "scholarship_relief_inr": Decimal("0.00"),
            "net_assessed_fee_inr": Decimal("54000.00"),
            "paid_amount_inr": Decimal("0.00"),
            "due_amount_inr": Decimal("54000.00"),
            "status": StudentFeeInvoice.Status.OVERDUE,
        },
    )
    rcp_aarav, _ = FeeReceipt.objects.get_or_create(
        school=school,
        receipt_number="RCP-2026-0891",
        defaults={
            "branch": primary_branch,
            "invoice": inv_aarav,
            "admission_number": "ADM-2024-089",
            "student_name": "Aarav Sharma",
            "amount_inr": Decimal("33000.00"),
            "payment_mode": "Razorpay UPI",
            "period_label": "Annual AY 2026-27",
            "cashier_name": "Dr. Rajesh Sharma",
            "status": FeeReceipt.Status.ISSUED,
        },
    )
    FeeTransaction.objects.get_or_create(
        school=school,
        invoice=inv_aarav,
        receipt=rcp_aarav,
        defaults={
            "branch": primary_branch,
            "transaction_type": FeeTransaction.TransactionType.CREDIT_COLLECTION,
            "amount_inr": Decimal("33000.00"),
            "narration": "Annual tuition settlement (net of NSP scholarship)",
        },
    )

    pg_paid, _ = PaymentGatewayOrder.objects.get_or_create(
        school=school,
        provider_order_id="order_sandbox_paid_089",
        defaults={
            "branch": primary_branch,
            "invoice": inv_aarav,
            "provider": PaymentGatewayOrder.Provider.RAZORPAY,
            "provider_payment_id": "pay_sandbox_089",
            "amount_inr": Decimal("33000.00"),
            "is_sandbox": True,
            "status": PaymentGatewayOrder.Status.PAID,
            "reconciliation_status": PaymentGatewayOrder.ReconciliationStatus.MATCHED,
            "attempt_count": 1,
            "receipt": rcp_aarav,
            "settled_at": now - timedelta(days=2),
            "reconciled_at": now - timedelta(days=2),
            "reconciliation_notes": "Auto-reconciled against ledger receipt RCP-2026-0891.",
        },
    )
    PaymentGatewayOrder.objects.get_or_create(
        school=school,
        provider_order_id="order_sandbox_pending_092",
        defaults={
            "branch": primary_branch,
            "invoice": inv_diya,
            "provider": PaymentGatewayOrder.Provider.RAZORPAY,
            "amount_inr": Decimal("27000.00"),
            "is_sandbox": True,
            "status": PaymentGatewayOrder.Status.CREATED,
            "reconciliation_status": PaymentGatewayOrder.ReconciliationStatus.PENDING,
        },
    )
    PaymentRefundRecord.objects.get_or_create(
        school=school,
        refund_reference="RFND-SBX-2026-01",
        defaults={
            "branch": primary_branch,
            "order": pg_paid,
            "receipt": rcp_aarav,
            "amount_inr": Decimal("500.00"),
            "reason": "Lab caution adjustment",
            "status": PaymentRefundRecord.Status.PROCESSED,
            "is_sandbox": True,
            "processed_at": now - timedelta(days=1),
        },
    )

    # ── 9. Accounting: Full COA, Periods & Balanced Journal Entries ──
    coa_specs = [
        ("AST-1001", "HDFC Institutional Current Account", ChartOfAccount.AccountType.ASSET, Decimal("2450000.00")),
        ("AST-1002", "Campus Cash Chest", ChartOfAccount.AccountType.ASSET, Decimal("85000.00")),
        ("LIA-2001", "Student Caution Deposit Payable", ChartOfAccount.AccountType.LIABILITY, Decimal("420000.00")),
        ("EQT-3001", "Institutional General Reserve", ChartOfAccount.AccountType.EQUITY, Decimal("1500000.00")),
        ("INC-1002", "Transport & Hostel Ancillary Revenue", ChartOfAccount.AccountType.INCOME, Decimal("640000.00")),
        ("EXP-5001", "Faculty & Staff Payroll Expense", ChartOfAccount.AccountType.EXPENSE, Decimal("980000.00")),
        ("EXP-5002", "Science Lab & Library Consumables", ChartOfAccount.AccountType.EXPENSE, Decimal("145000.00")),
    ]
    for code, name, atype, bal in coa_specs:
        ChartOfAccount.objects.get_or_create(
            school=school,
            account_code=code,
            defaults={"branch": primary_branch, "account_name": name, "account_type": atype, "balance_inr": bal},
        )
    bank_acc = ChartOfAccount.objects.get(school=school, account_code="AST-1001")
    inc_acc = ChartOfAccount.objects.get(school=school, account_code="INC-1001")
    exp_sal = ChartOfAccount.objects.get(school=school, account_code="EXP-5001")

    AccountingPeriod.objects.get_or_create(
        school=school,
        name="FY 2025-26 Q4",
        defaults={
            "branch": primary_branch,
            "start_date": date(2026, 1, 1),
            "end_date": date(2026, 3, 31),
            "status": AccountingPeriod.Status.CLOSED,
            "closed_at": now - timedelta(days=20),
            "closed_by": admin_user,
            "closing_notes": "Audited and reconciled before AY 2026-27 rollover.",
            "closing_total_debit_inr": Decimal("1850000.00"),
            "closing_total_credit_inr": Decimal("1850000.00"),
            "closing_net_surplus_inr": Decimal("725000.00"),
        },
    )
    AccountingPeriod.objects.get_or_create(
        school=school,
        name="FY 2026-27 Current",
        defaults={
            "branch": primary_branch,
            "start_date": date(2026, 4, 1),
            "end_date": date(2027, 3, 31),
            "status": AccountingPeriod.Status.OPEN,
        },
    )
    if not JournalEntry.objects.filter(school=school, entry_number="JE-2026-0001").exists():
        je1 = JournalEntry.objects.create(
            school=school,
            branch=primary_branch,
            entry_number="JE-2026-0001",
            entry_date=today - timedelta(days=5),
            description="Term 1 Student Tuition Collections Settled to HDFC Bank",
            reference="RCP-2026-0891",
            total_debit_inr=Decimal("33000.00"),
            total_credit_inr=Decimal("33000.00"),
        )
        JournalLine.objects.create(school=school, branch=primary_branch, entry=je1, account=bank_acc, line_number=1, description="Fee deposit", debit_inr=Decimal("33000.00"), credit_inr=Decimal("0.00"))
        JournalLine.objects.create(school=school, branch=primary_branch, entry=je1, account=inc_acc, line_number=2, description="Tuition revenue", debit_inr=Decimal("0.00"), credit_inr=Decimal("33000.00"))
    if not JournalEntry.objects.filter(school=school, entry_number="JE-2026-0002").exists():
        je2 = JournalEntry.objects.create(
            school=school,
            branch=primary_branch,
            entry_number="JE-2026-0002",
            entry_date=today - timedelta(days=2),
            description="Monthly Faculty & Staff Salary Disbursement",
            reference="PAY-2026-01",
            total_debit_inr=Decimal("180000.00"),
            total_credit_inr=Decimal("180000.00"),
        )
        JournalLine.objects.create(school=school, branch=primary_branch, entry=je2, account=exp_sal, line_number=1, description="Gross salary expense", debit_inr=Decimal("180000.00"), credit_inr=Decimal("0.00"))
        JournalLine.objects.create(school=school, branch=primary_branch, entry=je2, account=bank_acc, line_number=2, description="NEFT salary payout", debit_inr=Decimal("0.00"), credit_inr=Decimal("180000.00"))

    # ── 10. Payroll Runs, Payslips & Line Items ──
    pr_fin, _ = PayrollRun.objects.get_or_create(
        school=school,
        period_year=today.year,
        period_month=max(1, today.month - 1),
        defaults={
            "branch": primary_branch,
            "period_label": f"Previous Month {today.year}",
            "status": PayrollRun.Status.FINALIZED,
            "total_staff_count": 3,
            "total_gross_inr": Decimal("215000.00"),
            "total_deductions_inr": Decimal("21500.00"),
            "total_net_pay_inr": Decimal("193500.00"),
            "finalized_at": now - timedelta(days=15),
            "finalized_by_id": admin_user.id,
            "finalized_by_name": admin_user.full_name,
        },
    )
    PayrollRun.objects.get_or_create(
        school=school,
        period_year=today.year,
        period_month=today.month,
        defaults={
            "branch": primary_branch,
            "period_label": today.strftime("%B %Y"),
            "status": PayrollRun.Status.DRAFT,
            "total_staff_count": 3,
            "total_gross_inr": Decimal("215000.00"),
            "total_deductions_inr": Decimal("21500.00"),
            "total_net_pay_inr": Decimal("193500.00"),
        },
    )
    for idx_p, stf in enumerate(StaffProfile.objects.filter(school=school)[:3], start=1):
        ps, created_ps = Payslip.objects.get_or_create(
            school=school,
            payroll_run=pr_fin,
            staff=stf,
            defaults={
                "branch": primary_branch,
                "payslip_number": f"PAY-{today.year}-0{idx_p}",
                "employee_code": stf.employee_code,
                "staff_name": stf.full_name,
                "designation_title": stf.designation_title,
                "department_name": stf.department_name,
                "bank_account_masked": f"HDFC ****{4100 + idx_p}",
                "base_salary_inr": Decimal("60000.00"),
                "total_earnings_inr": Decimal("72000.00"),
                "total_deductions_inr": Decimal("7200.00"),
                "net_pay_inr": Decimal("64800.00"),
                "status": Payslip.Status.FINALIZED,
                "finalized_at": now - timedelta(days=15),
            },
        )
        if created_ps:
            PayslipLineItem.objects.create(school=school, branch=primary_branch, payslip=ps, item_type=PayslipLineItem.ItemType.EARNING, label="Basic Pay", amount_inr=Decimal("60000.00"))
            PayslipLineItem.objects.create(school=school, branch=primary_branch, payslip=ps, item_type=PayslipLineItem.ItemType.EARNING, label="DA & Academic Allowance", amount_inr=Decimal("12000.00"))
            PayslipLineItem.objects.create(school=school, branch=primary_branch, payslip=ps, item_type=PayslipLineItem.ItemType.DEDUCTION, label="PF & TDS", amount_inr=Decimal("7200.00"))

    # ── 11. Library Catalog, Loans, Holds & Fines ──
    for isbn, b_title, author, cat in [
        ("NCERT-1081", "Science – Class X Physics & Chemistry", "NCERT", "Textbook"),
        ("REF-9921", "Concepts of Physics (Vol I)", "H.C. Verma", "Reference"),
        ("LIT-4410", "First Flight & Footprints Without Feet", "NCERT", "Literature"),
        ("CS-3102", "Python & AI Problem Solving for Class X", "Sumita Arora", "Computer Science"),
    ]:
        LibraryBookSummary.objects.get_or_create(
            school=school,
            isbn_or_code=isbn,
            defaults={"branch": primary_branch, "title": b_title, "author": author, "category": cat, "total_copies": 25, "available_copies": 22},
        )
    book_1 = LibraryBookSummary.objects.get(school=school, isbn_or_code="NCERT-1062")
    book_2 = LibraryBookSummary.objects.get(school=school, isbn_or_code="REF-9921")
    BookLoan.objects.get_or_create(
        school=school,
        book=book_1,
        student=stu_aarav,
        returned_at=None,
        defaults={"branch": primary_branch, "issued_on": today - timedelta(days=5), "due_date": today + timedelta(days=9)},
    )
    overdue_loan, _ = BookLoan.objects.get_or_create(
        school=school,
        book=book_2,
        student=stu_diya,
        returned_at=None,
        defaults={"branch": primary_branch, "issued_on": today - timedelta(days=20), "due_date": today - timedelta(days=4)},
    )
    LibraryFine.objects.get_or_create(
        school=school,
        loan=overdue_loan,
        defaults={
            "branch": primary_branch,
            "student": stu_diya,
            "overdue_days": 4,
            "daily_rate_inr": Decimal("5.00"),
            "amount_inr": Decimal("20.00"),
            "status": LibraryFine.Status.UNPAID,
        },
    )
    BookHold.objects.get_or_create(
        school=school,
        book=book_2,
        student=stu_aarav,
        defaults={"branch": primary_branch, "status": BookHold.Status.READY, "ready_at": now - timedelta(hours=6)},
    )

    # ── 12. Hostel & Transport (Routes, Passes, Live Trip & Alerts) ──
    for blk, rm, lbl, st_obj in [
        ("Boys Block A", "B-101", "B-101-A", stu_aarav),
        ("Boys Block A", "B-102", "B-102-A", stu_rohan),
        ("Girls Block B", "G-201", "G-201-A", None),
        ("Girls Block B", "G-202", "G-202-A", None),
    ]:
        bed, _ = HostelBed.objects.get_or_create(
            school=school, block=blk, room=rm, label=lbl, defaults={"branch": primary_branch}
        )
        if st_obj:
            HostelStay.objects.get_or_create(
                school=school, bed=bed, student=st_obj, released_at=None, defaults={"branch": primary_branch}
            )
            HostelAllocationRecord.objects.get_or_create(
                school=school,
                hostel_block=blk,
                room_number=rm,
                admission_number=st_obj.admission_number,
                defaults={
                    "branch": primary_branch,
                    "student_name": st_obj.full_name,
                    "warden_name": "Mr. Harish Rawat",
                    "status": "Allocated",
                },
            )

    rt_01 = TransportRouteRecord.objects.get(school=school, route_code="RT-01")
    rt_01.driver_name = "Ramesh Kumar"
    rt_01.driver_phone = "+919811002211"
    rt_01.assigned_students_count = 2
    rt_01.route_details = {
        "morningDeparture": "07:15",
        "afternoonDeparture": "14:10",
        "status": "Active",
        "notes": "GPS tracking active on morning & afternoon runs.",
        "stops": [
            {"id": "st-1", "name": "Connaught Place Gate 4", "morningTime": "07:20", "afternoonTime": "14:35", "lat": 28.6315, "lng": 77.2167},
            {"id": "st-2", "name": "Mandi House Metro", "morningTime": "07:32", "afternoonTime": "14:22", "lat": 28.6258, "lng": 77.2342},
        ],
    }
    rt_01.save()

    TransportRouteRecord.objects.get_or_create(
        school=school,
        route_code="RT-02",
        defaults={
            "branch": primary_branch,
            "route_name": "Preet Vihar – Mayur Vihar Corridor",
            "vehicle_number": "DL-01-PC-4099",
            "driver_name": "Mahesh Yadav",
            "driver_phone": "+919811002299",
            "capacity": 40,
            "assigned_students_count": 1,
            "route_details": {
                "morningDeparture": "07:10",
                "afternoonDeparture": "14:15",
                "status": "Active",
                "notes": "East Delhi Express Loop.",
                "stops": [
                    {"id": "st-3", "name": "Preet Vihar Block B", "morningTime": "07:18", "afternoonTime": "14:40", "lat": 28.6416, "lng": 77.2950},
                ],
            },
        },
    )
    TransportPass.objects.get_or_create(school=school, student=stu_aarav, defaults={"branch": primary_branch, "route": rt_01, "stop": "Connaught Place Gate 4"})
    TransportPass.objects.get_or_create(school=school, student=stu_diya, defaults={"branch": primary_branch, "route": rt_01, "stop": "Mandi House Metro"})

    active_trip, _ = TransportTrip.objects.get_or_create(
        school=school,
        route=rt_01,
        ended_at=None,
        defaults={
            "branch": primary_branch,
            "direction": TransportTrip.Direction.PICKUP,
            "vehicle_number": rt_01.vehicle_number,
            "driver_name": rt_01.driver_name,
            "live_tracking_enabled": True,
        },
    )
    if not active_trip.locations.exists():
        TransportTripLocation.objects.create(
            school=school, branch=primary_branch, trip=active_trip,
            latitude=Decimal("28.628500"), longitude=Decimal("77.224900"), source=TransportTripLocation.Source.BROWSER_GPS,
        )
    TransportPickupEvent.objects.get_or_create(
        school=school,
        trip=active_trip,
        student=stu_diya,
        event_type=TransportPickupEvent.EventType.BOARDED,
        defaults={
            "branch": primary_branch,
            "stop": "Mandi House Metro",
            "triggered_by": admin_user,
            "notified_count": 1,
        },
    )

    # ── 13. Inventory, Purchasing & Assets ──
    item_opt = InventoryStockItem.objects.get(school=school, sku_code="LAB-OPT-01")
    for sku, iname, qty in [
        ("STAT-A4-02", "A4 Examination Answer Booklets (Bundles)", 120),
        ("CHEM-REAG-03", "Chemistry Titration Reagent Kits", 24),
    ]:
        InventoryStockItem.objects.get_or_create(
            school=school, sku_code=sku, defaults={"branch": primary_branch, "item_name": iname, "quantity_on_hand": qty}
        )
    ast_1, _ = FixedAssetRecord.objects.get_or_create(
        school=school,
        asset_tag="AST-IFP-01",
        defaults={"branch": primary_branch, "asset_name": "75-inch Interactive Smart Board (R-1001)", "location_room": "R-1001", "purchase_value_inr": Decimal("145000.00"), "condition_status": "Good"},
    )
    ast_2, _ = FixedAssetRecord.objects.get_or_create(
        school=school,
        asset_tag="AST-LAB-09",
        defaults={"branch": primary_branch, "asset_name": "Optical Microscope Pro Set", "location_room": "Senior Physics Lab", "purchase_value_inr": Decimal("68000.00"), "condition_status": "Maintenance Due"},
    )
    po_1, _ = PurchaseOrder.objects.get_or_create(
        school=school,
        reference="PO-2026-101",
        defaults={"branch": primary_branch, "supplier": "National Scientific Supplies", "item": item_opt, "quantity": 20, "unit_price": Decimal("1850.00"), "received": 10},
    )
    StockReceipt.objects.get_or_create(school=school, order=po_1, defaults={"branch": primary_branch, "quantity": 10})
    StockIssueRecord.objects.get_or_create(
        school=school, item=item_opt, issued_to="Ms. Anita Verma (Physics Lab)",
        defaults={"branch": primary_branch, "purpose": "Class 10 Optics Practicals", "quantity_issued": 5, "quantity_returned": 0, "status": StockIssueRecord.Status.ISSUED, "issued_on": today},
    )
    AssetMaintenanceLog.objects.get_or_create(
        school=school, asset=ast_2, scheduled_date=today + timedelta(days=3),
        defaults={"branch": primary_branch, "maintenance_type": AssetMaintenanceLog.MaintenanceType.CALIBRATION, "vendor_or_technician": "Zeiss Campus Service", "reported_issue": "Fine adjustment lens recalibration.", "cost_inr": Decimal("3500.00"), "status": AssetMaintenanceLog.Status.SCHEDULED},
    )
    InventoryDisposalRecord.objects.get_or_create(
        school=school, reference_code="DISP-2026-01",
        defaults={"branch": primary_branch, "asset": ast_1, "quantity": 1, "disposal_method": InventoryDisposalRecord.DisposalMethod.RECYCLE, "disposal_date": today - timedelta(days=12), "salvage_value_inr": Decimal("4500.00"), "reason": "Replaced legacy projector unit.", "approved_by_name": "Dr. Rajesh Sharma"},
    )

    # ── 14. Calendar, Tasks, Operations, Complaints, Certificates ──
    for title, cat, sd, ed, is_hol, venue in [
        ("Republic Day Celebration & Holiday", "Holiday", date(2027, 1, 26), date(2027, 1, 26), True, "Campus Closed"),
        ("Diwali Autumn Vacation", "Vacation", date(2026, 11, 6), date(2026, 11, 10), True, "Campus Closed"),
        ("Annual Sports & Athletics Meet", "Sports", date(2026, 12, 12), date(2026, 12, 13), False, "Central Sports Ground"),
        ("Term 1 Parent-Teacher Conference", "Academic", date(2026, 10, 10), date(2026, 10, 10), False, "Classrooms"),
        ("Winter Break", "Vacation", date(2026, 12, 26), date(2027, 1, 3), True, "Campus Closed"),
    ]:
        SchoolCalendarEvent.objects.get_or_create(
            school=school, title=title, start_date=sd,
            defaults={"branch": primary_branch, "category": cat, "end_date": ed, "is_holiday": is_hol, "venue": venue, "audience": "All Classes"},
        )

    for owner_mem, t_title, t_status, t_done in [
        (m_school_admin, "Approve Mid-Term Exam Seating Chart", PersonalTask.Status.TODO, False),
        (m_school_admin, "Review Transport GPS Alert Consent Coverage", PersonalTask.Status.IN_PROGRESS, False),
        (m_staff, "Upload Class 10-A Physics Ray Diagrams PDF", PersonalTask.Status.TODO, False),
        (m_staff, "Verify Graded Homework Marks for Quadratic Set", PersonalTask.Status.IN_PROGRESS, False),
    ]:
        PersonalTask.objects.get_or_create(
            school=school, owner=owner_mem, title=t_title,
            defaults={"branch": primary_branch, "due_date": today + timedelta(days=2), "status": t_status, "done": t_done},
        )

    StudentActivityRecord.objects.get_or_create(
        school=school, activity_name="CBSE Regional Science & Robotics Olympiad",
        defaults={"branch": primary_branch, "club_or_house": "Ashoka House", "coordinator_name": "Ms. Anita Verma", "participant_count": 18, "achievement_notes": "Qualified 2 teams for National Finals."},
    )
    FrontOfficeVisitorPass.objects.get_or_create(
        school=school, pass_number="VIS-2026-101",
        defaults={"branch": primary_branch, "visitor_name": "Amit Kulkarni", "visitor_phone": "+919810001005", "purpose": "Admissions Assessment & Campus Visit", "person_to_meet": "Admissions Office", "visit_date": today, "check_in_time": "10:15 AM", "status": "Checked In"},
    )
    InfirmaryVisitLog.objects.get_or_create(
        school=school, admission_number="ADM-2024-104", visit_date=today - timedelta(days=1),
        defaults={"branch": primary_branch, "student_name": "Rohan Verma", "class_section_label": "10-A", "symptoms": "Minor playground knee scrape", "treatment_given": "Antiseptic dressing & ice pack", "nurse_or_doctor_name": "Nurse Meenakshi", "parent_notified": True},
    )
    CounsellingRecord.objects.get_or_create(
        school=school, admission_number="ADM-2024-092", session_date=today - timedelta(days=4),
        defaults={"branch": primary_branch, "student_name": "Diya Patel", "counsellor_name": "Dr. Shalini Sen", "category": "Academic Guidance", "confidential_notes": "Stream selection aptitude mentoring for Class 11 Science/Research track.", "follow_up_date": today + timedelta(days=20), "is_strictly_confidential": True},
    )

    GrievanceTicket.objects.get_or_create(
        school=school, ticket_number="TKT-2026-091",
        defaults={"branch": primary_branch, "complainant_type": "Parent", "complainant_name": "Vikram Patel", "category": "Transport", "subject": "Request confirmation on Mandi House drop alert", "priority": "Medium", "status": "Open", "created_by_id": parent_user.id},
    )
    GrievanceTicket.objects.get_or_create(
        school=school, ticket_number="TKT-2026-092",
        defaults={"branch": primary_branch, "complainant_type": "Student", "complainant_name": "Aarav Sharma", "category": "Library", "subject": "Request extra Physics reference copies", "priority": "Low", "status": "Resolved", "created_by_id": student_user.id},
    )

    for t_code, t_title, t_type in [
        ("TMPL-TC", "Official School Transfer Certificate (TC)", "Transfer"),
        ("TMPL-CHAR", "Student Character & Conduct Certificate", "Character"),
    ]:
        CertificateTemplate.objects.get_or_create(
            school=school, code=t_code, defaults={"branch": primary_branch, "title": t_title, "certificate_type": t_type}
        )
    for ser, ctype, rcode, rname, cls_l, rsn in [
        ("CERT-2026-001", "Bonafide", "ADM-2024-089", "Aarav Sharma", "10-A", "Passport Application Verification"),
        ("CERT-2026-002", "Character", "ADM-2023-011", "Riya Mehta", "12-A", "University Admission Dossier"),
    ]:
        IssuedCertificate.objects.get_or_create(
            school=school, serial_number=ser,
            defaults={"branch": primary_branch, "certificate_type": ctype, "recipient_code": rcode, "recipient_name": rname, "class_or_dept": cls_l, "issue_date": today - timedelta(days=3), "reason": rsn, "verification_hash": hashlib.sha256(ser.encode()).hexdigest()[:16], "status": "Issued"},
        )
    ComplianceDocumentRecord.objects.get_or_create(
        school=school, owner_code="ADM-2024-089", document_name="Birth Certificate & CBSE Registration KYC",
        defaults={"branch": primary_branch, "owner_name": "Aarav Sharma", "document_category": "Identity & Eligibility", "verification_status": "Verified"},
    )

    # ── 15. Communication, Messages, Forms, Consents, Settings & Subsystems ──
    for c_no, c_title, c_body, aud in [
        ("CIR-2026-02", "Physics Lab Safety & Practical Schedule", "All Class 10 students must carry lab manuals on Thursday.", "Students"),
        ("CIR-2026-03", "Mid-Term Evaluation Invigilation Duty Roster", "Teachers to check Exam Seating and Online Quiz schedules.", "Teachers"),
    ]:
        CircularBroadcast.objects.get_or_create(
            school=school, circular_number=c_no,
            defaults={"branch": primary_branch, "title": c_title, "message_body": c_body, "audience": aud},
        )

    thread_parent, created_tp = FamilyThread.objects.get_or_create(
        school=school, family=m_parent, subject="Class 10 Science Lab & Mid-Term Timetable Query",
        defaults={"branch": primary_branch},
    )
    if created_tp or not thread_parent.messages.exists():
        ThreadMessage.objects.create(school=school, branch=primary_branch, thread=thread_parent, author=m_parent, body="Good morning ma'am, could you confirm whether Diya needs the new practical record for Thursday?")
        ThreadMessage.objects.create(school=school, branch=primary_branch, thread=thread_parent, author=m_staff, body="Hello Mr. Patel, yes — she can collect it from the campus store or bring her existing bound copy.")

    form_ptm, _ = FamilyForm.objects.get_or_create(
        school=school,
        title="Annual Science Fair & PTM Slot Consent Form",
        defaults={
            "branch": primary_branch,
            "audience": "PARENT",
            "questions": [
                {"label": "Preferred PTM Time Slot", "options": ["09:00 AM - 10:30 AM", "10:30 AM - 12:00 PM", "12:00 PM - 01:30 PM"], "required": True},
                {"label": "Any dietary or transport note?", "options": [], "required": False},
            ],
            "closed": False,
        },
    )
    Submission.objects.get_or_create(
        school=school, form=form_ptm, respondent=m_parent,
        defaults={"branch": primary_branch, "answers": ["09:00 AM - 10:30 AM", "Pickup via Route RT-01 confirmed."]},
    )

    for s_code, s_title, aud, r_cnt, t_cnt, sat in [
        ("SURV-102", "Bus Transport Safety & Punctuality Feedback 2026", "Parents", 218, 260, "94.1%"),
        ("SURV-103", "Digital Classroom & AI Lab Student Feedback", "Students", 390, 420, "96.0%"),
    ]:
        SurveyCampaign.objects.get_or_create(
            school=school, survey_code=s_code,
            defaults={"branch": primary_branch, "title": s_title, "target_audience": aud, "responses_count": r_cnt, "total_target": t_cnt, "satisfaction_score": sat},
        )

    for usr_obj in (parent_user, student_user, staff_user, admin_user):
        NotificationConsentPreference.objects.get_or_create(
            school=school, user=usr_obj,
            defaults={"branch": primary_branch, "in_app_enabled": True, "email_enabled": True, "sms_enabled": True, "whatsapp_enabled": True, "reminders_enabled": True},
        )
    NotificationDeliveryAttempt.objects.get_or_create(
        school=school, recipient_user=parent_user, channel=NotificationDeliveryAttempt.Channel.WHATSAPP, category="circular", subject="Mid-Term PTM Reminder",
        defaults={"branch": primary_branch, "message_body": "Simulated delivery: Term 1 PTM this Saturday 9 AM.", "status": NotificationDeliveryAttempt.Status.DELIVERED, "is_simulated": True, "simulated_provider_ref": "SIM-WA-2026-001", "attempt_count": 1, "delivered_at": now},
    )
    for rec_u, n_title, n_desc in [
        (staff_user, "Proxy Duty Confirmed", "You are assigned Period 1 for Class 10-A today."),
        (student_user, "Mid-Term Exam Seating Published", "Hall A Seat #1 assigned for Sep 15."),
        (parent_user, "Transport Alert: Bus RT-01", "Diya boarded at Mandi House Metro."),
    ]:
        InAppNotification.objects.get_or_create(
            school=school, recipient_user_id=rec_u.id, title=n_title,
            defaults={"branch": primary_branch, "description": n_desc, "notification_type": InAppNotification.Type.INFO},
        )

    SchoolSetting.objects.get_or_create(
        school=school, key="attendance_policy",
        defaults={"branch": primary_branch, "value_json": {"minimum_pct": 75, "sms_on_absence": True}, "description": "CBSE 75% attendance compliance policy."},
    )
    SubsystemIntegrationStatus.objects.get_or_create(
        school=school, subsystem_key="payments",
        defaults={"branch": primary_branch, "display_name": "Payments & Fee Engine", "base_url": "http://localhost:3000/finance", "sso_mode": "JWT_BEARER_SHARED_TENANT", "sync_status": "Connected"},
    )
    SubsystemIntegrationStatus.objects.get_or_create(
        school=school, subsystem_key="examinations",
        defaults={"branch": primary_branch, "display_name": "Examination & CBT Engine", "base_url": "http://localhost:3000/examinations", "sso_mode": "JWT_BEARER_SHARED_TENANT", "sync_status": "Connected"},
    )
    GeneratedReportRecord.objects.get_or_create(
        school=school, report_code="REP-FIN-02",
        defaults={"branch": primary_branch, "domain": "finance", "title": "Monthly Fee Collection & Dues Register", "export_format": "csv", "row_count": 3},
    )
    StatutoryComplianceFiling.objects.get_or_create(
        school=school, filing_code="CBSE-SAFE-2026",
        defaults={"branch": primary_branch, "authority_name": "CBSE Safety & Transport", "title": "Annual School Bus GPS & Fire Safety Certificate", "submission_status": "Compliant & Verified"},
    )
    if not AuditEvent.objects.filter(school_id=school.id, action="UNIFIED_SYSTEM_SEEDED").exists():
        AuditEvent.objects.create(
            tenant_id=school.tenant_id,
            school_id=school.id,
            actor_user_id=admin_user.id,
            actor_name=admin_user.full_name,
            actor_role_label="SCHOOL_ADMIN",
            category=AuditEvent.Category.SETTINGS,
            action="UNIFIED_SYSTEM_SEEDED",
            target_type="School",
            target_id=str(school.id),
            ip_address="127.0.0.1",
            status=AuditEvent.Status.SUCCESS,
        )
