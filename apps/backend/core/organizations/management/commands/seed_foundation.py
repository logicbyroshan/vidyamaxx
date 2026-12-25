"""
Idempotent development seed command for Phase 1 Foundation
(Tenant, Subscription, Invoices, School, Branches, SecurityPolicy, AuditEvents).
Uses strictly non-sensitive placeholder values (AGENTS.md Rule 6).
"""

from datetime import date, timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import (
    CustomerSubscription,
    CustomerTenant,
    PlatformInvoice,
    School,
    SubscriptionPlan,
)
from core.permissions.models import SecurityPolicy, WorkDivision
from core.permissions.services import assign_staff_responsibility, set_delegated_teacher_modules
from core.users.models import Membership, UserType
from modules.academics.models import (
    AcademicMilestone,
    AcademicSession,
    ClassSubjectMapping,
    Department,
    GradeClass,
    House,
    Section,
    Stream,
    Subject,
)
from modules.admissions.models import AdmissionApplication
from modules.accounting.models import ChartOfAccount
from modules.attendance.models import StudentAttendanceRecord
from modules.certificates.models import CertificateTemplate
from modules.communication.models import CircularBroadcast
from modules.discipline.models import GrievanceTicket
from modules.events.models import SchoolCalendarEvent
from modules.examinations.models import ExaminationCycle
from modules.finance.models import ScholarshipGrant, StudentFeeInvoice
from modules.homework.models import HomeworkAssignment
from modules.hr.models import StaffProfile
from modules.inventory.models import InventoryStockItem
from modules.library.models import LibraryBookSummary
from modules.lms.models import LessonPlan
from modules.students.models import Guardian, Student, StudentEnrollment, StudentGuardianLink
from modules.timetable.models import TimetableEntry
from modules.transport.models import TransportRouteRecord
from platform_services.audit.models import AuditEvent
from platform_services.forms.models import SurveyCampaign
from platform_services.notifications.models import InAppNotification
from platform_services.reports.models import GeneratedReportRecord, StatutoryComplianceFiling


class Command(BaseCommand):
    help = "Seeds non-sensitive Phase 1 institutional foundation records for local development."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dev-password",
            type=str,
            default=None,
            help="Optional local development password applied to seeded accounts (never hardcoded).",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        dev_password = options.get("dev_password")
        def upsert_user(email, phone, full_name, hindi_name="", dob=date(1990, 1, 15), is_staff=False):
            user_obj, was_created = User.objects.get_or_create(
                email=email,
                defaults={
                    "phone": phone,
                    "full_name": full_name,
                    "hindi_name": hindi_name,
                    "date_of_birth": dob,
                    "is_verified": True,
                    "is_active": True,
                    "is_staff": is_staff,
                },
            )
            update_fields = []
            if user_obj.full_name != full_name:
                user_obj.full_name = full_name
                update_fields.append("full_name")
            if hindi_name and user_obj.hindi_name != hindi_name:
                user_obj.hindi_name = hindi_name
                update_fields.append("hindi_name")
            if dev_password:
                user_obj.set_password(dev_password)
                update_fields.append("password")
            elif was_created:
                user_obj.set_unusable_password()
                update_fields.append("password")
            if not user_obj.is_verified:
                user_obj.is_verified = True
                update_fields.append("is_verified")
            if not user_obj.is_active:
                user_obj.is_active = True
                update_fields.append("is_active")
            if update_fields:
                user_obj.save(update_fields=update_fields)
            return user_obj

        admin_user = upsert_user(
            "principal@vidyafloww.edu.in", "+919876543210", "Dr. Rajesh Sharma", "डॉ. राजेश शर्मा", date(1980, 5, 14), is_staff=True
        )
        superadmin_user = upsert_user(
            "superadmin@vidyafloww.edu.in", "+919876500010", "Arvind Mehta", "अरविंद मेहता", date(1978, 8, 22), is_staff=True
        )
        superexec_user = upsert_user(
            "superexec@vidyafloww.edu.in", "+919876500011", "Neha Kapoor", "नेहा कपूर", date(1985, 3, 19)
        )
        school_exec_user = upsert_user(
            "executive@vidyafloww.edu.in", "+919876500012", "Priya Nair", "प्रिया नायर", date(1986, 7, 9)
        )
        staff_user = upsert_user(
            "faculty@vidyafloww.edu.in", "+919876500001", "Ms. Anita Verma", "सुश्री अनीता वर्मा", date(1989, 11, 12)
        )
        staff2_user = upsert_user(
            "staff@vidyafloww.edu.in", "+919876500002", "Mr. Vikramaditya Singh", "श्री विक्रमादित्य सिंह", date(1991, 2, 18)
        )
        parent_user = upsert_user(
            "parent@vidyafloww.edu.in", "+919876543211", "Vikram Patel", "विक्रम पटेल", date(1982, 4, 3)
        )
        student_user = upsert_user(
            "student@vidyafloww.edu.in", "+919876543212", "Aarav Sharma", "आरव शर्मा", date(2011, 5, 11)
        )
        alumni_user = upsert_user(
            "alumni@vidyafloww.edu.in", "+919876500099", "Riya Mehta", "रिया मेहता", date(2007, 9, 14)
        )

        tenant, _ = CustomerTenant.objects.get_or_create(
            slug="vidyafloww-academy-trust",
            defaults={
                "name": "VidyaFloww Education Trust",
                "owner_user": admin_user,
                "contact_email": "office@vidyafloww.edu.in",
                "contact_phone": "+919876543210",
                "gstin": "07AAACV1234F1Z5",
            },
        )

        plan, _ = SubscriptionPlan.objects.get_or_create(
            code="ENTERPRISE_PLUS",
            defaults={
                "name": "VidyaFloww Enterprise Multi-Campus Tier",
                "max_schools": 10,
                "max_students": 15000,
                "price_monthly_inr": Decimal("24999.00"),
                "price_annual_inr": Decimal("240000.00"),
            },
        )

        sub, _ = CustomerSubscription.objects.get_or_create(
            tenant=tenant,
            plan=plan,
            defaults={
                "license_key_prefix": "VF-ENT-2026",
                "license_key_hash": "seeded-non-secret-hash",
                "status": CustomerSubscription.Status.ACTIVE,
                "current_period_start": date(2026, 4, 1),
                "current_period_end": date(2027, 3, 31),
                "payment_method_brand": "VISA",
                "payment_method_last4": "4242",
            },
        )

        PlatformInvoice.objects.get_or_create(
            invoice_number="INV-2026-0891",
            defaults={
                "subscription": sub,
                "billing_date": date(2026, 4, 1),
                "amount_inr": Decimal("240000.00"),
                "description": "Annual Enterprise License (AY 2026-27)",
                "payment_method_label": "Corporate NEFT / RTGS",
                "status": PlatformInvoice.Status.PAID,
                "paid_at": timezone.now() - timedelta(days=30),
            },
        )

        school, _ = School.objects.get_or_create(
            tenant=tenant,
            short_code="CBSE-DEL-401",
            defaults={
                "name": "VidyaFloww International Academy",
                "tagline": "Excellence in Academic & Holistic Leadership",
                "city": "New Delhi, India",
                "state": "Delhi",
                "pincode": "110001",
                "board_affiliation": School.BoardAffiliation.CBSE,
                "affiliation_number": "1630982",
                "established_year": "1994",
                "academic_level": "K-12 Senior Secondary",
                "principal_name": "Dr. Rajesh Sharma, Ph.D.",
                "active_academic_session_label": "2026-2027",
            },
        )

        branches_seed = [
            ("CMP-01", "VidyaFloww International Academy (Main Campus)", "New Delhi, India", "CBSE Affiliation #1630982", "Dr. Rajesh Sharma", True),
            ("CMP-02", "VidyaFloww International Academy (North Branch)", "Gurugram, Haryana", "CBSE / IB World", "Ms. Pooja Rao", False),
            ("CMP-03", "VidyaFloww International Academy (South Campus)", "Noida, Uttar Pradesh", "CBSE Affiliation #1630990", "Mr. Deepak Mishra", False),
        ]
        primary_branch = None
        for code, bname, city, board, principal, is_prim in branches_seed:
            b, _ = Branch.objects.get_or_create(
                school=school,
                code=code,
                defaults={
                    "name": bname,
                    "city": city,
                    "board": board,
                    "principal_name": principal,
                    "is_primary": is_prim,
                    "status": Branch.Status.ACTIVE,
                },
            )
            if is_prim:
                primary_branch = b

        SecurityPolicy.objects.get_or_create(
            school=school,
            defaults={
                "two_factor_enforced": True,
                "session_timeout_minutes": 30,
                "ip_whitelist_cidrs": ["103.21.244.0/24"],
            },
        )

        Membership.objects.get_or_create(
            user=admin_user,
            tenant=tenant,
            school=None,
            user_type=UserType.SUPER_ADMIN,
        )
        Membership.objects.get_or_create(
            user=superadmin_user,
            tenant=tenant,
            school=None,
            user_type=UserType.SUPER_ADMIN,
        )
        Membership.objects.get_or_create(
            user=superexec_user,
            tenant=tenant,
            school=None,
            user_type=UserType.SUPER_EXECUTIVE,
        )
        m_school_admin, _ = Membership.objects.get_or_create(
            user=admin_user,
            tenant=tenant,
            school=school,
            user_type=UserType.SCHOOL_ADMIN,
            defaults={"default_branch": primary_branch},
        )
        Membership.objects.get_or_create(
            user=school_exec_user,
            tenant=tenant,
            school=school,
            user_type=UserType.SCHOOL_EXECUTIVE,
            defaults={"default_branch": primary_branch},
        )
        m_staff, _ = Membership.objects.get_or_create(
            user=staff_user,
            tenant=tenant,
            school=school,
            user_type=UserType.STAFF,
            defaults={"default_branch": primary_branch},
        )
        m_staff2, _ = Membership.objects.get_or_create(
            user=staff2_user,
            tenant=tenant,
            school=school,
            user_type=UserType.STAFF,
            defaults={"default_branch": primary_branch},
        )
        m_parent, _ = Membership.objects.get_or_create(
            user=parent_user,
            tenant=tenant,
            school=school,
            user_type=UserType.PARENT,
            defaults={"default_branch": primary_branch},
        )
        m_student, _ = Membership.objects.get_or_create(
            user=student_user,
            tenant=tenant,
            school=school,
            user_type=UserType.STUDENT,
            defaults={"default_branch": primary_branch},
        )
        m_alumni, _ = Membership.objects.get_or_create(
            user=alumni_user,
            tenant=tenant,
            school=school,
            user_type=UserType.STUDENT,
            defaults={"default_branch": primary_branch},
        )

        # Grant full teaching responsibilities + teacher_modules to scoped faculty (`faculty@vidyafloww.edu.in`)
        set_delegated_teacher_modules(
            school=school,
            actor_membership=m_school_admin,
            target_membership=m_staff,
            allowed_modules=[
                "dashboard", "students", "attendance", "timetable", "calendar",
                "academics", "teaching", "homework", "examinations", "online-exams",
                "library", "communication", "leave", "tasks", "surveys", "reports",
            ],
        )

        for div, acts, note in [
            (WorkDivision.ATTENDANCE, ["view", "create", "edit"], "Class 10-A & 9-A Daily Attendance"),
            (WorkDivision.HOMEWORK, ["view", "create", "edit"], "Class 10-A & 9-A Homework"),
            (WorkDivision.TEACHING, ["view", "create", "edit"], "LMS Lesson Plans & Teaching Diary"),
            (WorkDivision.LEARNING_RESOURCES, ["view", "create", "edit"], "Notes & Study Handouts"),
            (WorkDivision.ONLINE_CLASSES, ["view", "create", "edit"], "Online Live Classes"),
            (WorkDivision.EXAMINATIONS, ["view", "create", "edit"], "Marks Entry & Online Quizzes"),
            (WorkDivision.COMMUNICATION, ["view", "create"], "Classroom Circulars"),
            (WorkDivision.LIBRARY, ["view"], "Library Reference"),
        ]:
            if not m_staff.responsibility_assignments.filter(work_division=div, revoked_at__isnull=True).exists():
                assign_staff_responsibility(
                    school=school,
                    actor_membership=m_school_admin,
                    target_membership=m_staff,
                    work_division=div,
                    actions=acts,
                    notes=note,
                )

        if not AuditEvent.objects.filter(school_id=school.id).exists():
            AuditEvent.objects.create(
                tenant_id=tenant.id,
                school_id=school.id,
                actor_user_id=admin_user.id,
                actor_name=admin_user.full_name,
                actor_role_label="SCHOOL_ADMIN",
                category=AuditEvent.Category.SETTINGS,
                action="FOUNDATION_INITIALIZED",
                target_type="School",
                target_id=str(school.id),
                ip_address="127.0.0.1",
                status=AuditEvent.Status.SUCCESS,
            )

        if not InAppNotification.objects.filter(school=school).exists():
            InAppNotification.objects.create(
                school=school,
                branch=primary_branch,
                recipient_user_id=admin_user.id,
                title="Phase 1 Backend Foundation Active",
                description="Multi-tenant isolation, JWT rotation, and responsibility RBAC are online.",
                notification_type=InAppNotification.Type.SUCCESS,
            )

        # ─── Phase 2 Seed: Academics, Staff, Students, Admissions ───────────
        session_2627, _ = AcademicSession.objects.get_or_create(
            school=school,
            code="2026-2027",
            defaults={
                "branch": primary_branch,
                "name": "Academic Session 2026-2027",
                "start_date": date(2026, 4, 1),
                "end_date": date(2027, 3, 31),
                "is_current": True,
            },
        )
        AcademicSession.objects.get_or_create(
            school=school,
            code="2027-2028",
            defaults={
                "branch": primary_branch,
                "name": "Academic Session 2027-2028",
                "start_date": date(2027, 4, 1),
                "end_date": date(2028, 3, 31),
                "is_current": False,
            },
        )

        dept_math, _ = Department.objects.get_or_create(
            school=school,
            code="DEPT-MATH",
            defaults={"branch": primary_branch, "name": "Mathematics", "head_staff_name": "Dr. R. K. Verma"},
        )
        dept_sci, _ = Department.objects.get_or_create(
            school=school,
            code="DEPT-SCI",
            defaults={"branch": primary_branch, "name": "Physics & Science", "head_staff_name": "Ms. S. Nair"},
        )
        House.objects.get_or_create(
            school=school, code="ASHOKA", defaults={"name": "Ashoka House", "color_hex": "#2563EB"}
        )
        Stream.objects.get_or_create(
            school=school, code="SCIENCE", defaults={"name": "Science (PCM/PCB)"}
        )

        classes_seed = [
            ("CLS-09", "Class 9", "कक्षा 9", 9, GradeClass.Stage.SECONDARY, "Dr. R. K. Verma"),
            ("CLS-10", "Class 10", "कक्षा 10", 10, GradeClass.Stage.SECONDARY, "Ms. S. Nair"),
            ("CLS-11", "Class 11 (Science)", "कक्षा 11 (विज्ञान)", 11, GradeClass.Stage.SENIOR, "Prof. A. K. Gupta"),
            ("CLS-12", "Class 12 (Science)", "कक्षा 12 (विज्ञान)", 12, GradeClass.Stage.SENIOR, "Dr. P. Sharma"),
        ]
        cls_10_obj = None
        sec_10a_obj = None
        for c_code, c_name, c_hindi, c_order, c_stage, c_mentor in classes_seed:
            gc, _ = GradeClass.objects.get_or_create(
                school=school,
                code=c_code,
                defaults={
                    "branch": primary_branch,
                    "name": c_name,
                    "hindi_name": c_hindi,
                    "numeric_grade": c_order,
                    "stage": c_stage,
                    "class_mentor_name": c_mentor,
                    "room_number": f"R-{c_order}01",
                    "display_order": c_order,
                },
            )
            sec_a, _ = Section.objects.get_or_create(
                school=school,
                grade_class=gc,
                name="A",
                defaults={
                    "branch": primary_branch,
                    "code": f"{c_code}-A",
                    "room_number": f"R-{c_order}01",
                    "capacity": 40,
                },
            )
            Section.objects.get_or_create(
                school=school,
                grade_class=gc,
                name="B",
                defaults={
                    "branch": primary_branch,
                    "code": f"{c_code}-B",
                    "room_number": f"R-{c_order}02",
                    "capacity": 40,
                },
            )
            if c_code == "CLS-10":
                cls_10_obj = gc
                sec_10a_obj = sec_a

        subjects_seed = [
            ("MATH-101", "Mathematics Standard", dept_math, Subject.Tier.CORE_COMPULSORY, False, 6, 80, 20, "Dr. R. K. Verma"),
            ("SCI-102", "Integrated Science (Phy/Chem/Bio)", dept_sci, Subject.Tier.CORE_SCIENCE, False, 7, 80, 20, "Ms. S. Nair"),
            ("ENG-103", "English Language & Literature", None, Subject.Tier.LANGUAGE_COMMS, False, 5, 80, 20, "Mr. V. Singh"),
            ("SST-104", "Social Studies & Civics", None, Subject.Tier.HUMANITIES_CORE, False, 5, 80, 20, "Ms. K. Iyer"),
            ("AI-417", "Artificial Intelligence & Coding", None, Subject.Tier.SKILL_IT, True, 4, 50, 50, "Prof. A. K. Gupta"),
        ]
        for s_code, s_name, s_dept, s_tier, s_elec, s_hrs, s_th, s_pr, s_tchr in subjects_seed:
            subj, _ = Subject.objects.get_or_create(
                school=school,
                code=s_code,
                defaults={
                    "branch": primary_branch,
                    "name": s_name,
                    "department": s_dept,
                    "curriculum_tier": s_tier,
                    "is_elective": s_elec,
                },
            )
            if cls_10_obj:
                ClassSubjectMapping.objects.get_or_create(
                    school=school,
                    grade_class=cls_10_obj,
                    subject=subj,
                    defaults={
                        "branch": primary_branch,
                        "weekly_periods": s_hrs,
                        "theory_marks": s_th,
                        "internal_marks": s_pr,
                        "teacher_in_charge": s_tchr,
                    },
                )

        if cls_10_obj:
            milestones_seed = [
                ("Term 1 — Unit I & II Foundation", "Term 1", date(2026, 4, 1), date(2026, 7, 31), 100, AcademicMilestone.AssessmentType.PERIODIC, AcademicMilestone.Status.COMPLETED),
                ("Mid-Term — Half-Yearly Syllabus", "Term 1", date(2026, 8, 1), date(2026, 10, 31), 94, AcademicMilestone.AssessmentType.MID_TERM, AcademicMilestone.Status.COMPLETED),
                ("Term 2 — Core Modules V to VII", "Term 2", date(2026, 11, 1), date(2027, 1, 31), 72, AcademicMilestone.AssessmentType.PRE_BOARD, AcademicMilestone.Status.IN_PROGRESS),
                ("Pre-Board Revision & Practicals", "Term 2", date(2027, 2, 1), date(2027, 3, 25), 35, AcademicMilestone.AssessmentType.FINAL_BOARD, AcademicMilestone.Status.UPCOMING),
            ]
            for m_title, m_term, m_start, m_end, m_pct, m_assess, m_stat in milestones_seed:
                AcademicMilestone.objects.get_or_create(
                    school=school,
                    grade_class=cls_10_obj,
                    academic_session=session_2627,
                    title=m_title,
                    defaults={
                        "branch": primary_branch,
                        "term": m_term,
                        "start_date": m_start,
                        "end_date": m_end,
                        "target_syllabus_coverage": m_pct,
                        "assessment_type": m_assess,
                        "status": m_stat,
                    },
                )

        staff_seed = [
            ("FAC-101", "Dr. Rajesh Kumar Verma", "HOD - Mathematics", "Mathematics", "Mathematics", "Ph.D. Mathematics, B.Ed.", 14, "+919811122001", "r.verma@vidyafloww.edu.in", ["Class 10-A", "Class 12-A"], 24, StaffProfile.EmploymentStatus.ACTIVE, m_school_admin),
            ("FAC-102", "Ms. Anita Verma", "Senior PGT - Physics", "Physics & Science", "Physics", "M.Sc. Physics, M.Ed.", 9, "+919876500001", "faculty@vidyafloww.edu.in", ["Class 10-A", "Class 11-A", "Class 12-B"], 22, StaffProfile.EmploymentStatus.ACTIVE, m_staff),
            ("FAC-103", "Mr. Vikramaditya Singh", "TGT - English Literature", "Languages", "English", "M.A. English, B.Ed.", 6, "+919876500002", "staff@vidyafloww.edu.in", ["Class 9-A", "Class 10-A", "Class 10-B"], 26, StaffProfile.EmploymentStatus.ACTIVE, m_staff2),
        ]
        for emp_code, fn, desig, dept_lbl, prim_subj, qual, exp_y, ph, em, cls_list, wl, st, mem_obj in staff_seed:
            StaffProfile.objects.update_or_create(
                school=school,
                employee_code=emp_code,
                defaults={
                    "branch": primary_branch,
                    "membership": mem_obj,
                    "full_name": fn,
                    "designation_title": desig,
                    "department_name": dept_lbl,
                    "primary_subject": prim_subj,
                    "qualification": qual,
                    "experience_years": exp_y,
                    "joining_date": date(2020, 6, 15),
                    "phone": ph,
                    "email": em,
                    "assigned_classes_json": cls_list,
                    "weekly_periods_load": wl,
                    "employment_status": st,
                },
            )

        students_seed = [
            ("ADM-2024-089", "Aarav Sharma", "Rajesh Sharma", "+919876543210", "Paid", "96.4", "Ashoka House", Student.Status.ACTIVE, Student.Gender.MALE, student_user, None),
            ("ADM-2024-092", "Diya Patel", "Vikram Patel", "+919876543211", "Pending", "91.0", "Tagore House", Student.Status.ACTIVE, Student.Gender.FEMALE, None, parent_user),
            ("ADM-2024-104", "Rohan Verma", "Suresh Verma", "+919876543212", "Overdue", "88.5", "Raman House", Student.Status.ACTIVE, Student.Gender.MALE, None, None),
        ]
        for idx, (adm_no, f_name, g_name, g_phone, f_stat, att_str, h_lbl, st_lbl, gender_val, stu_usr, guard_usr) in enumerate(students_seed, start=1):
            stu, _ = Student.objects.update_or_create(
                school=school,
                admission_number=adm_no,
                defaults={
                    "branch": primary_branch,
                    "user": stu_usr,
                    "full_name": f_name,
                    "gender": gender_val,
                    "date_of_birth": date(2011, 5, 10 + idx),
                    "blood_group": "O+",
                    "joined_date": date(2024, 4, 1),
                    "current_academic_session": session_2627,
                    "current_grade_class": cls_10_obj,
                    "current_section": sec_10a_obj,
                    "current_roll_number": str(idx),
                    "class_section_label": "10-A",
                    "house_name": h_lbl,
                    "primary_guardian_name": g_name,
                    "guardian_phone": g_phone,
                    "fee_status": f_stat,
                    "attendance_pct": Decimal(att_str),
                    "status": st_lbl,
                },
            )
            if cls_10_obj and sec_10a_obj:
                StudentEnrollment.objects.get_or_create(
                    school=school,
                    student=stu,
                    academic_session=session_2627,
                    defaults={
                        "branch": primary_branch,
                        "grade_class": cls_10_obj,
                        "section": sec_10a_obj,
                        "roll_number": str(idx),
                        "house_name": h_lbl,
                        "enrollment_status": StudentEnrollment.EnrollmentStatus.ACTIVE,
                    },
                )
            guardian, _ = Guardian.objects.update_or_create(
                school=school,
                full_name=g_name,
                phone=g_phone,
                defaults={
                    "branch": primary_branch,
                    "user": guard_usr,
                    "relationship": "father",
                },
            )
            StudentGuardianLink.objects.get_or_create(
                school=school,
                student=stu,
                guardian=guardian,
                defaults={"branch": primary_branch, "is_primary_contact": True},
            )

        if cls_10_obj:
            AdmissionApplication.objects.get_or_create(
                school=school,
                application_number="APP-2026-001",
                defaults={
                    "branch": primary_branch,
                    "academic_session": session_2627,
                    "applied_class": cls_10_obj,
                    "applied_grade_label": "Class 10",
                    "candidate_name": "Kavya Iyer",
                    "gender": "female",
                    "date_of_birth": date(2011, 8, 21),
                    "primary_guardian_name": "Subramanian Iyer",
                    "guardian_phone": "+919876543299",
                    "stage": AdmissionApplication.Stage.APPROVED,
                    "decided_by_id": admin_user.id,
                    "decided_at": timezone.now(),
                },
            )

        # ─── Phase 3–8 Seed: Daily Operations, Finance, School Ops & Governance ─
        TimetableEntry.objects.get_or_create(
            school=school,
            class_section_label="10-A",
            day_of_week=TimetableEntry.DayOfWeek.MONDAY,
            period_number=1,
            defaults={
                "branch": primary_branch,
                "academic_session": session_2627,
                "grade_class": cls_10_obj,
                "section": sec_10a_obj,
                "subject_code": "MATH-101",
                "subject_name": "Mathematics Standard",
                "teacher_name": "Dr. Rajesh Kumar Verma",
                "room_label": "R-1001",
                "entry_type": TimetableEntry.EntryType.CORE,
            },
        )

        StudentAttendanceRecord.objects.get_or_create(
            school=school,
            admission_number="ADM-2024-089",
            attendance_date=date(2026, 8, 20),
            defaults={
                "branch": primary_branch,
                "academic_session": session_2627,
                "student_name": "Aarav Sharma",
                "roll_number": "1",
                "class_section_label": "10-A",
                "status": StudentAttendanceRecord.Status.PRESENT,
            },
        )

        LessonPlan.objects.get_or_create(
            school=school,
            plan_code="LP-2026-101",
            defaults={
                "branch": primary_branch,
                "class_section_label": "Class 10-A",
                "subject_name": "Physics",
                "teacher_name": "Ms. Sunita Nair",
                "unit_title": "Unit III: Magnetic Effects of Current",
                "topic_title": "Electromagnetic Induction & Faraday's Laws",
                "completion_pct": 85,
                "status": LessonPlan.Status.IN_PROGRESS,
            },
        )

        HomeworkAssignment.objects.get_or_create(
            school=school,
            assignment_code="HW-2026-01",
            defaults={
                "branch": primary_branch,
                "title": "Quadratic Equations — Problem Set",
                "class_section_label": "Class 10-A",
                "subject_name": "Mathematics",
                "teacher_name": "Dr. Rajesh Kumar Verma",
                "due_date": date(2026, 9, 15),
                "max_marks": 20,
                "submitted_count": 38,
                "total_students": 40,
            },
        )

        ExaminationCycle.objects.get_or_create(
            school=school,
            code="MIDTERM-2026",
            defaults={
                "branch": primary_branch,
                "academic_session": session_2627,
                "name": "Term 1 Mid-Year Summative Evaluation",
                "term_label": "Term 1",
                "start_date": date(2026, 9, 15),
                "end_date": date(2026, 9, 30),
                "status": ExaminationCycle.Status.SCHEDULED,
            },
        )

        ChartOfAccount.objects.get_or_create(
            school=school,
            account_code="INC-1001",
            defaults={
                "branch": primary_branch,
                "account_name": "Annual Tuition & Academic Fee Revenue",
                "account_type": ChartOfAccount.AccountType.INCOME,
                "balance_inr": Decimal("1850000.00"),
            },
        )

        ScholarshipGrant.objects.get_or_create(
            school=school,
            admission_number="ADM-2024-089",
            scheme_name="National Means-cum-Merit Scholarship (NSP Scheme)",
            defaults={
                "branch": primary_branch,
                "student_name": "Aarav Sharma",
                "category": "Govt RTE / NSP",
                "waiver_pct": 50,
                "waiver_amount_inr": Decimal("21000.00"),
                "sanction_ref": "NSP-2026-HR-991823",
            },
        )

        StudentFeeInvoice.objects.get_or_create(
            school=school,
            invoice_number="INV-STU-2026-089",
            defaults={
                "branch": primary_branch,
                "admission_number": "ADM-2024-089",
                "student_name": "Aarav Sharma",
                "class_section_label": "10-A",
                "gross_fee_inr": Decimal("54000.00"),
                "scholarship_relief_inr": Decimal("21000.00"),
                "net_assessed_fee_inr": Decimal("33000.00"),
                "paid_amount_inr": Decimal("33000.00"),
                "due_amount_inr": Decimal("0.00"),
                "status": StudentFeeInvoice.Status.CLEARED,
            },
        )

        CertificateTemplate.objects.get_or_create(
            school=school,
            code="TMPL-BONAFIDE",
            defaults={
                "branch": primary_branch,
                "title": "Official Student Bonafide Certificate",
                "certificate_type": "Bonafide",
            },
        )

        LibraryBookSummary.objects.get_or_create(
            school=school,
            isbn_or_code="NCERT-1062",
            defaults={
                "branch": primary_branch,
                "title": "Mathematics – Textbook for Class X",
                "author": "NCERT",
                "total_copies": 45,
                "available_copies": 38,
            },
        )

        TransportRouteRecord.objects.get_or_create(
            school=school,
            route_code="RT-01",
            defaults={
                "branch": primary_branch,
                "route_name": "Connaught Place – Main Campus Corridor",
                "vehicle_number": "DL-01-PC-4021",
            },
        )

        InventoryStockItem.objects.get_or_create(
            school=school,
            sku_code="LAB-OPT-01",
            defaults={
                "branch": primary_branch,
                "item_name": "Convex Lenses & Optical Bench Kits",
                "quantity_on_hand": 35,
            },
        )

        SchoolCalendarEvent.objects.get_or_create(
            school=school,
            title="Annual Inter-House Science & Robotics Expo",
            defaults={
                "branch": primary_branch,
                "category": "Academic",
                "start_date": date(2026, 11, 14),
                "end_date": date(2026, 11, 15),
            },
        )

        CircularBroadcast.objects.get_or_create(
            school=school,
            circular_number="CIR-2026-01",
            defaults={
                "branch": primary_branch,
                "title": "Term 1 Parent-Teacher Conclave Notification",
                "message_body": "Scheduled for Saturday from 09:00 AM to 01:30 PM.",
            },
        )

        SurveyCampaign.objects.get_or_create(
            school=school,
            survey_code="SURV-101",
            defaults={
                "branch": primary_branch,
                "title": "Annual Parent Satisfaction & Academic Pacing Survey 2026",
                "target_audience": "Parents",
                "responses_count": 482,
                "total_target": 600,
                "satisfaction_score": "92.4%",
            },
        )

        GrievanceTicket.objects.get_or_create(
            school=school,
            ticket_number="TKT-2026-089",
            defaults={
                "branch": primary_branch,
                "complainant_type": "Parent",
                "complainant_name": "Sunil Verma",
                "category": "Transport",
                "subject": "Bus Route 2 morning arrival timing adjustment",
                "priority": "High",
                "status": "In Progress",
            },
        )

        GeneratedReportRecord.objects.get_or_create(
            school=school,
            report_code="REP-CBSE-01",
            defaults={
                "branch": primary_branch,
                "domain": "compliance",
                "title": "CBSE Annual Accreditation Compliance Dossier",
                "export_format": "csv",
                "row_count": 124,
            },
        )

        StatutoryComplianceFiling.objects.get_or_create(
            school=school,
            filing_code="CBSE-OASIS-2026",
            defaults={
                "branch": primary_branch,
                "authority_name": "CBSE OASIS / UDISE+",
                "title": "Annual Institutional Infrastructure & Faculty Return 2026-27",
                "submission_status": "Compliant & Verified",
            },
        )

        from .seed_modules import seed_all_remaining_modules

        seed_all_remaining_modules(
            school=school,
            primary_branch=primary_branch,
            session_2627=session_2627,
            admin_user=admin_user,
            staff_user=staff_user,
            staff2_user=staff2_user,
            parent_user=parent_user,
            student_user=student_user,
            alumni_user=alumni_user,
            m_school_admin=m_school_admin,
            m_staff=m_staff,
            m_staff2=m_staff2,
            m_parent=m_parent,
            m_student=m_student,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded school '{school.name}' ({school.id}) across all Work Divisions & roles cleanly."
            )
        )
