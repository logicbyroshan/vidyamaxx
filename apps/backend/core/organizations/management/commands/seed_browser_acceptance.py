"""
Isolated dev-only synthetic login fixture & operational dataset for browser acceptance testing.

Usage:
    python apps/backend/manage.py seed_browser_acceptance --dev-password "<your-local-password>"

Safety:
- Refuses to execute if `not settings.DEBUG` (unless `settings.TESTING` is True).
- Requires `--dev-password` as a non-empty CLI argument (never hardcoded).
- Strictly isolated under tenant `acceptance-testing-trust` and `@acceptance.vidyafloww.local`
  so it never collides with `seed_foundation.py`.
"""

from datetime import date, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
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
from core.permissions.models import (
    SecurityPolicy,
    StaffResponsibilityAssignment,
    WorkDivision,
)
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.academics.models import (
    AcademicSession,
    ClassSubjectMapping,
    GradeClass,
    Section,
    Subject,
)
from modules.accounting.models import (
    AccountingPeriod,
    ChartOfAccount,
    JournalEntry,
    JournalLine,
)
from modules.admissions.models import AdmissionApplication, AdmissionEnquiry
from modules.attendance.models import StudentAttendanceRecord
from modules.communication.models import CircularBroadcast
from modules.events.models import SchoolCalendarEvent
from modules.examinations.models import (
    ExaminationCycle,
    OnlineExam,
    QuestionBankItem,
    StudentExamMark,
)
from modules.finance.models import StudentFeeInvoice
from modules.homework.models import HomeworkAssignment
from modules.hr.models import StaffProfile
from modules.inventory.models import FixedAssetRecord, InventoryStockItem
from modules.library.models import BookLoan, LibraryBookSummary, LibraryFine
from modules.students.models import (
    Guardian,
    Student,
    StudentEnrollment,
    StudentGuardianLink,
)
from modules.timetable.models import TimetableEntry
from platform_services.notifications.models import NotificationConsentPreference


class Command(BaseCommand):
    help = (
        "Seeds an isolated dev-only synthetic dataset across all 7 role types, "
        "2 schools, and 2 branches for browser acceptance testing."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--restricted-plan",
            action="store_true",
            help="Enable a subset of modules for browser entitlement checks.",
        )
        parser.add_argument(
            "--dev-password",
            type=str,
            required=False,
            default=None,
            help="Required non-empty local development password applied to seeded acceptance accounts.",
        )

    def _upsert_user(
        self,
        *,
        email: str,
        phone: str,
        full_name: str,
        hindi_name: str,
        dev_password: str,
        is_staff: bool = False,
    ) -> User:
        user, _ = User.objects.get_or_create(
            email=email,
            defaults={
                "phone": phone,
                "full_name": full_name,
                "hindi_name": hindi_name,
                "date_of_birth": date(1990, 1, 15),
                "is_verified": True,
                "is_active": True,
                "is_staff": is_staff,
            },
        )
        user.set_password(dev_password)
        user.is_verified = True
        user.is_active = True
        user.save(update_fields=["password", "is_verified", "is_active"])
        return user

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG and not getattr(settings, "TESTING", False):
            raise CommandError(
                "seed_browser_acceptance is strictly dev-only and cannot run when DEBUG=False."
            )

        dev_password = (options.get("dev_password") or "").strip()
        if not dev_password:
            raise CommandError(
                "--dev-password is required and must be a non-empty string."
            )

        # ── 1. Synthetic Users across all 7 Role Types (+ unscoped TEACHER control) ──
        platform_admin = self._upsert_user(
            email="acc.superadmin@acceptance.vidyafloww.local",
            phone="+919900010001",
            full_name="Acceptance Platform Admin",
            hindi_name="स्वीकृति प्लेटफ़ॉर्म एडमिन",
            dev_password=dev_password,
            is_staff=True,
        )
        platform_exec = self._upsert_user(
            email="acc.superexec@acceptance.vidyafloww.local",
            phone="+919900010002",
            full_name="Acceptance Platform Executive",
            hindi_name="स्वीकृति प्लेटफ़ॉर्म कार्यपालक",
            dev_password=dev_password,
        )
        school_admin_north = self._upsert_user(
            email="acc.principal@acceptance.vidyafloww.local",
            phone="+919900010003",
            full_name="Acceptance North School Admin",
            hindi_name="स्वीकृति उत्तर विद्यालय एडमिन",
            dev_password=dev_password,
        )
        school_admin_south = self._upsert_user(
            email="acc.south.principal@acceptance.vidyafloww.local",
            phone="+919900010004",
            full_name="Acceptance South School Admin",
            hindi_name="स्वीकृति दक्षिण विद्यालय एडमिन",
            dev_password=dev_password,
        )
        school_exec = self._upsert_user(
            email="acc.exec@acceptance.vidyafloww.local",
            phone="+919900010005",
            full_name="Acceptance School Executive",
            hindi_name="स्वीकृति विद्यालय कार्यपालक",
            dev_password=dev_password,
        )
        teacher_user = self._upsert_user(
            email="acc.teacher@acceptance.vidyafloww.local",
            phone="+919900010006",
            full_name="Acceptance Scoped Teacher",
            hindi_name="स्वीकृति शिक्षक",
            dev_password=dev_password,
        )
        unscoped_teacher = self._upsert_user(
            email="acc.unscoped@acceptance.vidyafloww.local",
            phone="+919900010007",
            full_name="Acceptance Unscoped Teacher",
            hindi_name="स्वीकृति असीमित शिक्षक",
            dev_password=dev_password,
        )
        student_user = self._upsert_user(
            email="acc.student@acceptance.vidyafloww.local",
            phone="+919900010008",
            full_name="Aarav Acceptance",
            hindi_name="आरव स्वीकृति",
            dev_password=dev_password,
        )
        parent_user = self._upsert_user(
            email="acc.parent@acceptance.vidyafloww.local",
            phone="+919900010009",
            full_name="Vikram Acceptance",
            hindi_name="विक्रम स्वीकृति",
            dev_password=dev_password,
        )
        demo_user = self._upsert_user(
            email="acc.demo@acceptance.vidyafloww.local",
            phone="+919900010010",
            full_name="Acceptance Demo User",
            hindi_name="स्वीकृति डेमो उपयोगकर्ता",
            dev_password=dev_password,
            is_staff=True,
        )

        # ── 2. Isolated Tenant, Subscription, 2 Schools, and 3 Branches ──
        tenant, _ = CustomerTenant.objects.get_or_create(
            slug="acceptance-testing-trust",
            defaults={
                "name": "Acceptance Testing Education Trust",
                "owner_user": platform_admin,
                "contact_email": "trust@acceptance.vidyafloww.local",
                "contact_phone": "+919900010001",
                "gstin": "07AAACA9999A1Z5",
            },
        )

        plan, _ = SubscriptionPlan.objects.get_or_create(
            code="ACC_ENTERPRISE",
            defaults={
                "name": "Acceptance Enterprise Tier",
                "max_schools": 10,
                "max_students": 10000,
                "price_monthly_inr": Decimal("19999.00"),
                "price_annual_inr": Decimal("199999.00"),
            },
        )

        sub, _ = CustomerSubscription.objects.get_or_create(
            tenant=tenant,
            plan=plan,
            defaults={
                "license_key_prefix": "VF-ACC-2026",
                "license_key_hash": "acceptance-non-secret-hash",
                "status": CustomerSubscription.Status.ACTIVE,
                "current_period_start": date(2026, 4, 1),
                "current_period_end": date(2027, 3, 31),
                "payment_method_brand": "VISA",
                "payment_method_last4": "1111",
            },
        )
        if options["restricted_plan"]:
            plan.features_json = {"modules": [
                "students", "teachers", "academics", "attendance", "timetable",
                "teaching", "homework", "examinations", "messages", "reports",
                "transport", "alumni",
            ]}
            plan.save(update_fields=["features_json"])
            sub.license_activated_at = timezone.now()
            sub.current_period_start = timezone.localdate()
            sub.current_period_end = sub.current_period_start + timedelta(days=30)
            sub.save(update_fields=["license_activated_at", "current_period_start", "current_period_end"])

        PlatformInvoice.objects.get_or_create(
            invoice_number="ACC-PLAT-2026-001",
            defaults={
                "subscription": sub,
                "billing_date": date(2026, 4, 1),
                "amount_inr": Decimal("199999.00"),
                "description": "Acceptance Testing Annual License",
                "payment_method_label": "Sandbox NEFT",
                "status": PlatformInvoice.Status.PAID,
                "paid_at": timezone.now() - timedelta(days=15),
            },
        )

        school_north, _ = School.objects.get_or_create(
            tenant=tenant,
            short_code="ACC-NORTH",
            defaults={
                "name": "Acceptance North Academy",
                "tagline": "Browser Acceptance Primary Institution",
                "city": "New Delhi, India",
                "state": "Delhi",
                "pincode": "110001",
                "board_affiliation": School.BoardAffiliation.CBSE,
                "affiliation_number": "ACC-99001",
                "established_year": "2005",
                "academic_level": "K-12 Senior Secondary",
                "principal_name": "Acceptance North Principal",
                "active_academic_session_label": "2026-2027",
            },
        )

        school_south, _ = School.objects.get_or_create(
            tenant=tenant,
            short_code="ACC-SOUTH",
            defaults={
                "name": "Acceptance South Academy",
                "tagline": "Multi-School Isolation Control Campus",
                "city": "Bengaluru, India",
                "state": "Karnataka",
                "pincode": "560001",
                "board_affiliation": School.BoardAffiliation.CBSE,
                "affiliation_number": "ACC-99002",
                "established_year": "2010",
                "academic_level": "K-12 Senior Secondary",
                "principal_name": "Acceptance South Principal",
                "active_academic_session_label": "2026-2027",
            },
        )

        branch_n_main, _ = Branch.objects.get_or_create(
            school=school_north,
            code="ACC-N-MAIN",
            defaults={
                "name": "Acceptance North — Main Campus",
                "city": "New Delhi, India",
                "board": "CBSE #ACC-99001",
                "principal_name": "Acceptance North Principal",
                "is_primary": True,
                "status": Branch.Status.ACTIVE,
            },
        )
        branch_n_east, _ = Branch.objects.get_or_create(
            school=school_north,
            code="ACC-N-EAST",
            defaults={
                "name": "Acceptance North — East Wing",
                "city": "Noida, Uttar Pradesh",
                "board": "CBSE #ACC-99001-E",
                "principal_name": "East Wing Coordinator",
                "is_primary": False,
                "status": Branch.Status.ACTIVE,
            },
        )
        branch_s_main, _ = Branch.objects.get_or_create(
            school=school_south,
            code="ACC-S-MAIN",
            defaults={
                "name": "Acceptance South — Main Campus",
                "city": "Bengaluru, India",
                "board": "CBSE #ACC-99002",
                "principal_name": "Acceptance South Principal",
                "is_primary": True,
                "status": Branch.Status.ACTIVE,
            },
        )

        for sch in (school_north, school_south):
            SecurityPolicy.objects.get_or_create(
                school=sch,
                defaults={
                    "two_factor_enforced": False,
                    "session_timeout_minutes": 60,
                    "ip_whitelist_cidrs": [],
                },
            )

        # ── 3. Memberships & Scoped Teacher Responsibilities ──
        Membership.objects.get_or_create(
            user=platform_admin,
            tenant=tenant,
            school=None,
            user_type=UserType.PLATFORM_ADMIN,
        )
        Membership.objects.get_or_create(
            user=platform_exec,
            tenant=tenant,
            school=None,
            user_type=UserType.PLATFORM_EXECUTIVE,
        )
        m_school_admin_north, _ = Membership.objects.get_or_create(
            user=school_admin_north,
            tenant=tenant,
            school=school_north,
            user_type=UserType.SCHOOL_ADMIN,
            defaults={"default_branch": branch_n_main},
        )
        Membership.objects.get_or_create(
            user=school_admin_south,
            tenant=tenant,
            school=school_south,
            user_type=UserType.SCHOOL_ADMIN,
            defaults={"default_branch": branch_s_main},
        )
        Membership.objects.get_or_create(
            user=school_exec,
            tenant=tenant,
            school=school_north,
            user_type=UserType.SCHOOL_EXECUTIVE,
            defaults={"default_branch": branch_n_main},
        )
        m_teacher, _ = Membership.objects.get_or_create(
            user=teacher_user,
            tenant=tenant,
            school=school_north,
            user_type=UserType.TEACHER,
            defaults={"default_branch": branch_n_main},
        )
        # Secondary Executive membership so teacher can switch roles when assigned operational tasks
        Membership.objects.get_or_create(
            user=teacher_user,
            tenant=tenant,
            school=school_north,
            user_type=UserType.SCHOOL_EXECUTIVE,
            defaults={"default_branch": branch_n_main},
        )
        m_unscoped, _ = Membership.objects.get_or_create(
            user=unscoped_teacher,
            tenant=tenant,
            school=school_north,
            user_type=UserType.TEACHER,
            defaults={"default_branch": branch_n_main},
        )
        Membership.objects.get_or_create(
            user=student_user,
            tenant=tenant,
            school=school_north,
            user_type=UserType.STUDENT,
            defaults={"default_branch": branch_n_main},
        )
        Membership.objects.get_or_create(
            user=parent_user,
            tenant=tenant,
            school=school_north,
            user_type=UserType.PARENT,
            defaults={"default_branch": branch_n_main},
        )
        Membership.objects.get_or_create(
            user=demo_user,
            tenant=tenant,
            school=school_north,
            user_type=UserType.DEMO,
            defaults={"default_branch": branch_n_main},
        )

        # Ensure unscoped teacher has zero active responsibilities
        StaffResponsibilityAssignment.objects.filter(
            school=school_north,
            membership=m_unscoped,
        ).delete()

        # Grant teaching-only WorkDivisions to acc.teacher@acceptance.vidyafloww.local
        # Operational tasks (finance, purchasing/inventory, library, communication) require switching to Executive.
        teacher_divisions = [
            WorkDivision.ATTENDANCE,
            WorkDivision.HOMEWORK,
            WorkDivision.EXAMINATIONS,
        ]
        StaffResponsibilityAssignment.objects.filter(
            school=school_north,
            membership=m_teacher,
        ).exclude(work_division__in=teacher_divisions).delete()
        for division in teacher_divisions:
            exists = StaffResponsibilityAssignment.objects.filter(
                school=school_north,
                membership=m_teacher,
                work_division=division,
                revoked_at__isnull=True,
            ).exists()
            if not exists:
                assign_staff_responsibility(
                    school=school_north,
                    actor_membership=m_school_admin_north,
                    target_membership=m_teacher,
                    work_division=division,
                    actions=["view", "create", "edit", "manage"],
                    branch_ids=[str(branch_n_main.id)],
                    notes=f"Acceptance teacher grant for {division}",
                )

        StaffProfile.objects.get_or_create(
            school=school_north,
            employee_code="ACC-FAC-101",
            defaults={
                "branch": branch_n_main,
                "membership": m_teacher,
                "full_name": "Acceptance Scoped Teacher",
                "designation_title": "Senior TGT - Mathematics",
                "department_name": "Mathematics",
                "primary_subject": "Mathematics",
                "qualification": "M.Sc. Mathematics, B.Ed.",
                "experience_years": 8,
                "joining_date": date(2021, 4, 1),
                "phone": "+919900010006",
                "email": "acc.teacher@acceptance.vidyafloww.local",
                "assigned_classes_json": ["Class 10-A"],
                "weekly_periods_load": 20,
                "employment_status": StaffProfile.EmploymentStatus.ACTIVE,
            },
        )

        # ── 4. Academics, Students, Guardians & Enrollments ──
        session_north, _ = AcademicSession.objects.get_or_create(
            school=school_north,
            code="ACC-2026-27",
            defaults={
                "branch": branch_n_main,
                "name": "Acceptance Session 2026-2027",
                "start_date": date(2026, 4, 1),
                "end_date": date(2027, 3, 31),
                "is_current": True,
            },
        )
        cls10_north, _ = GradeClass.objects.get_or_create(
            school=school_north,
            code="ACC-CLS-10",
            defaults={
                "branch": branch_n_main,
                "name": "Class 10",
                "hindi_name": "कक्षा 10",
                "numeric_grade": 10,
                "stage": GradeClass.Stage.SECONDARY,
                "class_mentor_name": "Acceptance Scoped Teacher",
                "room_number": "ACC-101",
                "display_order": 10,
            },
        )
        sec10a_north, _ = Section.objects.get_or_create(
            school=school_north,
            grade_class=cls10_north,
            name="A",
            defaults={
                "branch": branch_n_main,
                "code": "ACC-10-A",
                "room_number": "ACC-101",
                "capacity": 40,
            },
        )
        sec10a_east, _ = Section.objects.get_or_create(
            school=school_north,
            grade_class=cls10_north,
            name="E",
            defaults={
                "branch": branch_n_east,
                "code": "ACC-10-EAST",
                "room_number": "ACC-E-101",
                "capacity": 40,
            },
        )

        subj_math, _ = Subject.objects.get_or_create(
            school=school_north,
            code="ACC-MATH-101",
            defaults={
                "branch": branch_n_main,
                "name": "Mathematics Standard",
                "curriculum_tier": Subject.Tier.CORE_COMPULSORY,
                "is_elective": False,
            },
        )
        subj_sci, _ = Subject.objects.get_or_create(
            school=school_north,
            code="ACC-SCI-102",
            defaults={
                "branch": branch_n_main,
                "name": "Integrated Science",
                "curriculum_tier": Subject.Tier.CORE_SCIENCE,
                "is_elective": False,
            },
        )
        for subj, periods in ((subj_math, 6), (subj_sci, 6)):
            ClassSubjectMapping.objects.get_or_create(
                school=school_north,
                grade_class=cls10_north,
                subject=subj,
                defaults={
                    "branch": branch_n_main,
                    "weekly_periods": periods,
                    "theory_marks": 80,
                    "internal_marks": 20,
                    "teacher_in_charge": "Acceptance Scoped Teacher",
                },
            )

        TimetableEntry.objects.get_or_create(
            school=school_north,
            class_section_label="10-A",
            day_of_week=TimetableEntry.DayOfWeek.MONDAY,
            period_number=1,
            defaults={
                "branch": branch_n_main,
                "academic_session": session_north,
                "grade_class": cls10_north,
                "section": sec10a_north,
                "subject_code": "ACC-MATH-101",
                "subject_name": "Mathematics Standard",
                "teacher_name": "Acceptance Scoped Teacher",
                "room_label": "ACC-101",
                "entry_type": TimetableEntry.EntryType.CORE,
            },
        )

        # Primary student in Branch ACC-N-MAIN linked to acc.student@acceptance.vidyafloww.local
        stu_101, _ = Student.objects.get_or_create(
            school=school_north,
            admission_number="ACC-STU-101",
            defaults={
                "branch": branch_n_main,
                "user": student_user,
                "full_name": "Aarav Acceptance",
                "gender": Student.Gender.MALE,
                "date_of_birth": date(2011, 5, 10),
                "blood_group": "O+",
                "joined_date": date(2024, 4, 1),
                "current_academic_session": session_north,
                "current_grade_class": cls10_north,
                "current_section": sec10a_north,
                "current_roll_number": "1",
                "class_section_label": "10-A",
                "house_name": "Ashoka House",
                "primary_guardian_name": "Vikram Acceptance",
                "guardian_phone": "+919900010009",
                "guardian_email": "acc.parent@acceptance.vidyafloww.local",
                "fee_status": "Pending",
                "fee_dues_inr": Decimal("12500.00"),
                "attendance_pct": Decimal("94.50"),
                "status": Student.Status.ACTIVE,
            },
        )
        if stu_101.user_id != student_user.id:
            stu_101.user = student_user
            stu_101.save(update_fields=["user"])

        StudentEnrollment.objects.get_or_create(
            school=school_north,
            student=stu_101,
            academic_session=session_north,
            defaults={
                "branch": branch_n_main,
                "grade_class": cls10_north,
                "section": sec10a_north,
                "roll_number": "1",
                "house_name": "Ashoka House",
                "enrollment_status": StudentEnrollment.EnrollmentStatus.ACTIVE,
            },
        )

        guardian_parent, _ = Guardian.objects.get_or_create(
            school=school_north,
            phone="+919900010009",
            defaults={
                "branch": branch_n_main,
                "user": parent_user,
                "full_name": "Vikram Acceptance",
                "relationship": "father",
                "email": "acc.parent@acceptance.vidyafloww.local",
            },
        )
        if guardian_parent.user_id != parent_user.id:
            guardian_parent.user = parent_user
            guardian_parent.save(update_fields=["user"])

        StudentGuardianLink.objects.get_or_create(
            school=school_north,
            student=stu_101,
            guardian=guardian_parent,
            defaults={
                "branch": branch_n_main,
                "relationship": "father",
                "is_primary_contact": True,
            },
        )

        # Control student in Branch ACC-N-EAST
        stu_201, _ = Student.objects.get_or_create(
            school=school_north,
            admission_number="ACC-STU-201",
            defaults={
                "branch": branch_n_east,
                "full_name": "Meera EastWing",
                "gender": Student.Gender.FEMALE,
                "date_of_birth": date(2011, 7, 14),
                "blood_group": "A+",
                "joined_date": date(2024, 4, 1),
                "current_academic_session": session_north,
                "current_grade_class": cls10_north,
                "current_section": sec10a_east,
                "current_roll_number": "1",
                "class_section_label": "10-E",
                "house_name": "Tagore House",
                "primary_guardian_name": "Suresh EastWing",
                "guardian_phone": "+919900020001",
                "fee_status": "Paid",
                "attendance_pct": Decimal("92.00"),
                "status": Student.Status.ACTIVE,
            },
        )
        StudentEnrollment.objects.get_or_create(
            school=school_north,
            student=stu_201,
            academic_session=session_north,
            defaults={
                "branch": branch_n_east,
                "grade_class": cls10_north,
                "section": sec10a_east,
                "roll_number": "1",
                "house_name": "Tagore House",
                "enrollment_status": StudentEnrollment.EnrollmentStatus.ACTIVE,
            },
        )

        # Control student & academics in School 2 (ACC-SOUTH)
        session_south, _ = AcademicSession.objects.get_or_create(
            school=school_south,
            code="ACC-S-2026-27",
            defaults={
                "branch": branch_s_main,
                "name": "South Acceptance Session 2026-2027",
                "start_date": date(2026, 4, 1),
                "end_date": date(2027, 3, 31),
                "is_current": True,
            },
        )
        cls10_south, _ = GradeClass.objects.get_or_create(
            school=school_south,
            code="ACC-S-CLS-10",
            defaults={
                "branch": branch_s_main,
                "name": "Class 10",
                "hindi_name": "कक्षा 10",
                "numeric_grade": 10,
                "stage": GradeClass.Stage.SECONDARY,
                "class_mentor_name": "South Faculty",
                "room_number": "S-101",
                "display_order": 10,
            },
        )
        sec10a_south, _ = Section.objects.get_or_create(
            school=school_south,
            grade_class=cls10_south,
            name="A",
            defaults={
                "branch": branch_s_main,
                "code": "ACC-S-10-A",
                "room_number": "S-101",
                "capacity": 40,
            },
        )
        stu_301, _ = Student.objects.get_or_create(
            school=school_south,
            admission_number="ACC-STU-301",
            defaults={
                "branch": branch_s_main,
                "full_name": "Karthik SouthCampus",
                "gender": Student.Gender.MALE,
                "date_of_birth": date(2011, 9, 22),
                "blood_group": "B+",
                "joined_date": date(2024, 4, 1),
                "current_academic_session": session_south,
                "current_grade_class": cls10_south,
                "current_section": sec10a_south,
                "current_roll_number": "1",
                "class_section_label": "10-A",
                "house_name": "Raman House",
                "primary_guardian_name": "Narayan SouthCampus",
                "guardian_phone": "+919900030001",
                "fee_status": "Paid",
                "attendance_pct": Decimal("96.00"),
                "status": Student.Status.ACTIVE,
            },
        )
        StudentEnrollment.objects.get_or_create(
            school=school_south,
            student=stu_301,
            academic_session=session_south,
            defaults={
                "branch": branch_s_main,
                "grade_class": cls10_south,
                "section": sec10a_south,
                "roll_number": "1",
                "house_name": "Raman House",
                "enrollment_status": StudentEnrollment.EnrollmentStatus.ACTIVE,
            },
        )

        # ── 5. Admissions, Attendance & Homework (ACC-N-MAIN) ──
        AdmissionEnquiry.objects.get_or_create(
            school=school_north,
            enquiry_number="ACC-ENQ-001",
            defaults={
                "branch": branch_n_main,
                "candidate_name": "Ananya Prospective",
                "applied_grade_label": "Class 10",
                "guardian_name": "Ramesh Prospective",
                "phone": "+919900040001",
                "email": "enq1@acceptance.vidyafloww.local",
                "source": "Portal",
                "status": AdmissionEnquiry.Status.OPEN,
            },
        )
        AdmissionApplication.objects.get_or_create(
            school=school_north,
            application_number="ACC-APP-001",
            defaults={
                "branch": branch_n_main,
                "academic_session": session_north,
                "applied_class": cls10_north,
                "applied_grade_label": "Class 10",
                "candidate_name": "Devika Applicant",
                "gender": "female",
                "date_of_birth": date(2011, 11, 5),
                "primary_guardian_name": "Suresh Applicant",
                "guardian_phone": "+919900040002",
                "guardian_email": "app1@acceptance.vidyafloww.local",
                "stage": AdmissionApplication.Stage.PENDING,
            },
        )

        StudentAttendanceRecord.objects.get_or_create(
            school=school_north,
            admission_number="ACC-STU-101",
            attendance_date=date(2026, 8, 20),
            defaults={
                "branch": branch_n_main,
                "academic_session": session_north,
                "student_name": "Aarav Acceptance",
                "roll_number": "1",
                "class_section_label": "10-A",
                "status": StudentAttendanceRecord.Status.PRESENT,
            },
        )

        HomeworkAssignment.objects.get_or_create(
            school=school_north,
            assignment_code="ACC-HW-001",
            defaults={
                "branch": branch_n_main,
                "title": "Acceptance Linear Equations Worksheet",
                "description": "Solve exercises 1 to 10 from Chapter 3.",
                "class_section_label": "10-A",
                "subject_name": "Mathematics Standard",
                "teacher_name": "Acceptance Scoped Teacher",
                "due_date": timezone.localdate() + timedelta(days=5),
                "max_marks": 20,
                "total_students": 40,
                "submitted_count": 12,
                "status": HomeworkAssignment.Status.ACTIVE,
            },
        )

        # ── 6. Examinations, Question Bank & Online Exams ──
        exam_pub, _ = ExaminationCycle.objects.get_or_create(
            school=school_north,
            code="ACC-EXAM-PUB-2026",
            defaults={
                "branch": branch_n_main,
                "academic_session": session_north,
                "name": "Acceptance Unit Test 1 (Published)",
                "term_label": "Term 1",
                "start_date": date(2026, 7, 10),
                "end_date": date(2026, 7, 15),
                "weightage_pct": 25,
                "is_marks_locked": True,
                "is_published": True,
                "status": ExaminationCycle.Status.PUBLISHED,
            },
        )
        ExaminationCycle.objects.get_or_create(
            school=school_north,
            code="ACC-EXAM-SCH-2026",
            defaults={
                "branch": branch_n_main,
                "academic_session": session_north,
                "name": "Acceptance Mid-Term (Scheduled)",
                "term_label": "Term 1",
                "start_date": date(2026, 9, 20),
                "end_date": date(2026, 9, 30),
                "weightage_pct": 50,
                "is_marks_locked": False,
                "is_published": False,
                "status": ExaminationCycle.Status.SCHEDULED,
            },
        )
        StudentExamMark.objects.get_or_create(
            school=school_north,
            examination=exam_pub,
            admission_number="ACC-STU-101",
            subject_code="ACC-MATH-101",
            defaults={
                "branch": branch_n_main,
                "student": stu_101,
                "student_name": "Aarav Acceptance",
                "class_section_label": "10-A",
                "subject_name": "Mathematics Standard",
                "theory_marks": Decimal("72.00"),
                "max_theory_marks": Decimal("80.00"),
                "practical_marks": Decimal("18.00"),
                "max_practical_marks": Decimal("20.00"),
                "total_marks": Decimal("90.00"),
                "max_total_marks": Decimal("100.00"),
                "grade": "A1",
                "is_locked": True,
            },
        )
        QuestionBankItem.objects.get_or_create(
            school=school_north,
            subject="Mathematics Standard",
            class_section="10-A",
            topic="Quadratic Equations",
            defaults={
                "branch": branch_n_main,
                "learning_outcome": "Solve quadratic roots using discriminant",
                "difficulty": QuestionBankItem.Difficulty.MEDIUM,
                "bloom_level": QuestionBankItem.BloomLevel.APPLY,
                "prompt": "What is the discriminant of x^2 - 5x + 6 = 0?",
                "choices": ["1", "5", "-1", "25"],
                "correct": 0,
                "marks": 2,
                "is_active": True,
            },
        )
        OnlineExam.objects.get_or_create(
            school=school_north,
            title="Acceptance Diagnostic Quiz — Class 10",
            defaults={
                "branch": branch_n_main,
                "class_section": "10-A",
                "duration_minutes": 30,
                "questions": [
                    {
                        "prompt": "What is the discriminant of x^2 - 5x + 6 = 0?",
                        "choices": ["1", "5", "-1", "25"],
                        "correct": 0,
                        "marks": 2,
                    }
                ],
                "status": "published",
            },
        )

        # ── 7. Library (Book, Overdue Loan & Fine) ──
        book_main, _ = LibraryBookSummary.objects.get_or_create(
            school=school_north,
            isbn_or_code="ACC-LIB-101",
            defaults={
                "branch": branch_n_main,
                "title": "Acceptance Mathematics Reference Vol. 1",
                "author": "NCERT Editorial",
                "category": "Academic Textbook",
                "total_copies": 15,
                "available_copies": 14,
            },
        )
        overdue_due = timezone.localdate() - timedelta(days=5)
        loan_main, _ = BookLoan.objects.get_or_create(
            school=school_north,
            book=book_main,
            student=stu_101,
            returned_at=None,
            defaults={
                "branch": branch_n_main,
                "due_date": overdue_due,
            },
        )
        LibraryFine.objects.get_or_create(
            school=school_north,
            loan=loan_main,
            defaults={
                "branch": branch_n_main,
                "student": stu_101,
                "overdue_days": 5,
                "daily_rate_inr": Decimal("5.00"),
                "amount_inr": Decimal("25.00"),
                "status": LibraryFine.Status.UNPAID,
                "notes": "Seeded overdue fine for acceptance testing",
            },
        )

        # Branch & School control library items
        LibraryBookSummary.objects.get_or_create(
            school=school_north,
            isbn_or_code="ACC-LIB-EAST-101",
            defaults={
                "branch": branch_n_east,
                "title": "East Wing Physics Compendium",
                "author": "HC Verma",
                "total_copies": 10,
                "available_copies": 10,
            },
        )
        LibraryBookSummary.objects.get_or_create(
            school=school_south,
            isbn_or_code="ACC-LIB-SOUTH-101",
            defaults={
                "branch": branch_s_main,
                "title": "South Campus Chemistry Manual",
                "author": "NCERT",
                "total_copies": 12,
                "available_copies": 12,
            },
        )

        # ── 8. Inventory & Fixed Assets ──
        InventoryStockItem.objects.get_or_create(
            school=school_north,
            sku_code="ACC-INV-001",
            defaults={
                "branch": branch_n_main,
                "item_name": "Acceptance Science Lab Beakers (250ml)",
                "category": "Lab Consumables",
                "quantity_on_hand": 40,
                "reorder_threshold": 10,
                "unit_label": "Units",
            },
        )
        FixedAssetRecord.objects.get_or_create(
            school=school_north,
            asset_tag="ACC-AST-001",
            defaults={
                "branch": branch_n_main,
                "asset_name": "Acceptance Smartboard Projector #1",
                "location_room": "Room ACC-101",
                "purchase_value_inr": Decimal("65000.00"),
                "condition_status": "Operational",
            },
        )
        InventoryStockItem.objects.get_or_create(
            school=school_north,
            sku_code="ACC-INV-EAST-001",
            defaults={
                "branch": branch_n_east,
                "item_name": "East Wing Whiteboard Markers",
                "category": "Stationery",
                "quantity_on_hand": 100,
                "reorder_threshold": 20,
                "unit_label": "Boxes",
            },
        )
        InventoryStockItem.objects.get_or_create(
            school=school_south,
            sku_code="ACC-INV-SOUTH-001",
            defaults={
                "branch": branch_s_main,
                "item_name": "South Campus Microscope Kits",
                "category": "Lab Consumables",
                "quantity_on_hand": 20,
                "reorder_threshold": 5,
                "unit_label": "Units",
            },
        )

        # ── 9. Accounting (5 Account Types, Open Period & Balanced Journal) ──
        coa_specs = [
            ("ACC-1001", "Cash & Bank Operating Account", ChartOfAccount.AccountType.ASSET, Decimal("250000.00")),
            ("ACC-2001", "Caution Deposit Liability", ChartOfAccount.AccountType.LIABILITY, Decimal("50000.00")),
            ("ACC-3001", "Institutional Capital Fund", ChartOfAccount.AccountType.EQUITY, Decimal("150000.00")),
            ("ACC-4001", "Tuition & Academic Fee Income", ChartOfAccount.AccountType.INCOME, Decimal("100000.00")),
            ("ACC-5001", "Laboratory & Utilities Expense", ChartOfAccount.AccountType.EXPENSE, Decimal("50000.00")),
        ]
        coa_map = {}
        for code, name, acc_type, bal in coa_specs:
            coa, _ = ChartOfAccount.objects.get_or_create(
                school=school_north,
                account_code=code,
                defaults={
                    "branch": branch_n_main,
                    "account_name": name,
                    "account_type": acc_type,
                    "balance_inr": bal,
                },
            )
            coa_map[acc_type] = coa

        AccountingPeriod.objects.get_or_create(
            school=school_north,
            branch=branch_n_main,
            name="Acceptance FY 2026-27",
            defaults={
                "start_date": date(2026, 4, 1),
                "end_date": date(2027, 3, 31),
                "status": AccountingPeriod.Status.OPEN,
            },
        )

        journal, j_created = JournalEntry.objects.get_or_create(
            school=school_north,
            entry_number="ACC-JE-2026-001",
            defaults={
                "branch": branch_n_main,
                "entry_date": date(2026, 4, 15),
                "description": "Acceptance Opening Tuition Fee Collection Entry",
                "reference": "ACC-REF-001",
                "status": JournalEntry.Status.POSTED,
                "total_debit_inr": Decimal("25000.00"),
                "total_credit_inr": Decimal("25000.00"),
            },
        )
        if j_created or not journal.lines.exists():
            JournalLine.objects.get_or_create(
                school=school_north,
                entry=journal,
                line_number=1,
                defaults={
                    "branch": branch_n_main,
                    "account": coa_map[ChartOfAccount.AccountType.ASSET],
                    "description": "Bank receipt for tuition",
                    "debit_inr": Decimal("25000.00"),
                    "credit_inr": Decimal("0.00"),
                },
            )
            JournalLine.objects.get_or_create(
                school=school_north,
                entry=journal,
                line_number=2,
                defaults={
                    "branch": branch_n_main,
                    "account": coa_map[ChartOfAccount.AccountType.INCOME],
                    "description": "Tuition fee revenue recognized",
                    "debit_inr": Decimal("0.00"),
                    "credit_inr": Decimal("25000.00"),
                },
            )

        ChartOfAccount.objects.get_or_create(
            school=school_south,
            account_code="ACC-S-4001",
            defaults={
                "branch": branch_s_main,
                "account_name": "South Tuition Fee Income",
                "account_type": ChartOfAccount.AccountType.INCOME,
                "balance_inr": Decimal("75000.00"),
            },
        )

        # ── 10. Unpaid StudentFeeInvoice for Payment Sandbox / Razorpay Test Checkout ──
        StudentFeeInvoice.objects.get_or_create(
            school=school_north,
            invoice_number="ACC-INV-STU-101",
            defaults={
                "branch": branch_n_main,
                "student": stu_101,
                "admission_number": "ACC-STU-101",
                "student_name": "Aarav Acceptance",
                "class_section_label": "10-A",
                "payment_plan": "Quarterly Installments",
                "gross_fee_inr": Decimal("25000.00"),
                "scholarship_relief_inr": Decimal("0.00"),
                "net_assessed_fee_inr": Decimal("25000.00"),
                "paid_amount_inr": Decimal("12500.00"),
                "due_amount_inr": Decimal("12500.00"),
                "status": StudentFeeInvoice.Status.PENDING,
            },
        )

        # ── 11. Communication, Events & Notification Consent ──
        CircularBroadcast.objects.get_or_create(
            school=school_north,
            circular_number="ACC-CIR-001",
            defaults={
                "branch": branch_n_main,
                "title": "Acceptance Term 1 Parent-Teacher Meeting",
                "audience": "All Parents & Faculty",
                "channel": "In-App + Email",
                "message_body": "PTM is scheduled on Saturday from 09:30 AM to 01:00 PM.",
                "status": "Published",
            },
        )
        CircularBroadcast.objects.get_or_create(
            school=school_north,
            circular_number="ACC-CIR-EAST-001",
            defaults={
                "branch": branch_n_east,
                "title": "East Wing Orientation Notice",
                "audience": "East Wing Parents",
                "channel": "In-App",
                "message_body": "East Wing campus orientation starts at 10:00 AM.",
                "status": "Published",
            },
        )
        CircularBroadcast.objects.get_or_create(
            school=school_south,
            circular_number="ACC-CIR-SOUTH-001",
            defaults={
                "branch": branch_s_main,
                "title": "South Campus Annual Day Notice",
                "audience": "South Campus Parents",
                "channel": "In-App",
                "message_body": "South Campus Annual Day rehearsals begin next week.",
                "status": "Published",
            },
        )

        SchoolCalendarEvent.objects.get_or_create(
            school=school_north,
            title="Acceptance Science & Innovation Fair",
            defaults={
                "branch": branch_n_main,
                "category": "Academic",
                "start_date": date(2026, 11, 20),
                "end_date": date(2026, 11, 21),
            },
        )

        for target_user in (parent_user, student_user):
            NotificationConsentPreference.objects.get_or_create(
                school=school_north,
                branch=branch_n_main,
                user=target_user,
                defaults={
                    "in_app_enabled": True,
                    "email_enabled": True,
                    "sms_enabled": False,
                    "whatsapp_enabled": False,
                    "reminders_enabled": True,
                    "consent_source": "acceptance_seed",
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                "Seeded isolated browser acceptance fixture under tenant "
                f"'{tenant.slug}' ({school_north.short_code} + {school_south.short_code}) successfully."
            )
        )
