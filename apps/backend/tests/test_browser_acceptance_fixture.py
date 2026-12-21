"""
Automated tests for the isolated dev-only `seed_browser_acceptance` management command.
"""

from decimal import Decimal
import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings

from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from modules.accounting.models import AccountingPeriod, ChartOfAccount, JournalEntry
from modules.admissions.models import AdmissionApplication, AdmissionEnquiry
from modules.communication.models import CircularBroadcast
from modules.examinations.models import (
    ExaminationCycle,
    OnlineExam,
    QuestionBankItem,
    StudentExamMark,
)
from modules.finance.models import StudentFeeInvoice
from modules.homework.models import HomeworkAssignment
from modules.inventory.models import FixedAssetRecord, InventoryStockItem
from modules.library.models import BookLoan, LibraryBookSummary, LibraryFine
from modules.students.models import Guardian, Student, StudentGuardianLink
from platform_services.notifications.models import NotificationConsentPreference


SYNTHETIC_TEST_PW = "SyntheticAcceptanceTest!99"


@pytest.mark.django_db
@override_settings(DEBUG=False, TESTING=False)
def test_seed_browser_acceptance_refuses_when_debug_false():
    with pytest.raises(CommandError, match="DEBUG=False"):
        call_command("seed_browser_acceptance", dev_password=SYNTHETIC_TEST_PW)


@pytest.mark.django_db
@override_settings(DEBUG=True)
def test_seed_browser_acceptance_requires_non_empty_dev_password():
    with pytest.raises(CommandError, match="--dev-password"):
        call_command("seed_browser_acceptance")

    with pytest.raises(CommandError, match="--dev-password"):
        call_command("seed_browser_acceptance", dev_password="   ")


@pytest.mark.django_db
@override_settings(DEBUG=True)
def test_seed_browser_acceptance_idempotent_and_complete(api_client):
    call_command("seed_browser_acceptance", dev_password=SYNTHETIC_TEST_PW)
    # Re-run to verify strict idempotency
    call_command("seed_browser_acceptance", dev_password=SYNTHETIC_TEST_PW)

    tenant = CustomerTenant.objects.get(slug="acceptance-testing-trust")
    assert School.objects.filter(tenant=tenant).count() == 2

    school_north = School.objects.get(tenant=tenant, short_code="ACC-NORTH")
    school_south = School.objects.get(tenant=tenant, short_code="ACC-SOUTH")

    assert Branch.objects.filter(school=school_north).count() == 2
    assert Branch.objects.filter(school=school_south).count() == 1
    branch_main = Branch.objects.get(school=school_north, code="ACC-N-MAIN")
    branch_east = Branch.objects.get(school=school_north, code="ACC-N-EAST")
    branch_south = Branch.objects.get(school=school_south, code="ACC-S-MAIN")

    # Verify all 7 role types (+ unscoped staff + south principal) can log in
    expected_accounts = [
        ("acc.superadmin@acceptance.vidyafloww.local", UserType.SUPER_ADMIN),
        ("acc.superexec@acceptance.vidyafloww.local", UserType.SUPER_EXECUTIVE),
        ("acc.principal@acceptance.vidyafloww.local", UserType.SCHOOL_ADMIN),
        ("acc.south.principal@acceptance.vidyafloww.local", UserType.SCHOOL_ADMIN),
        ("acc.exec@acceptance.vidyafloww.local", UserType.SCHOOL_EXECUTIVE),
        ("acc.teacher@acceptance.vidyafloww.local", UserType.STAFF),
        ("acc.unscoped@acceptance.vidyafloww.local", UserType.STAFF),
        ("acc.student@acceptance.vidyafloww.local", UserType.STUDENT),
        ("acc.parent@acceptance.vidyafloww.local", UserType.PARENT),
    ]
    for email, expected_role in expected_accounts:
        resp = api_client.post(
            "/api/v1/auth/login/",
            {"identifier": email, "password": SYNTHETIC_TEST_PW},
            format="json",
        )
        assert resp.status_code == 200, f"Login failed for {email}: {resp.content}"
        payload = resp.json()
        assert payload["success"] is True
        assert payload["user"]["user_type"] == expected_role
        assert any(row["user_type"] == expected_role for row in payload["memberships"])

    # Verify scoped vs unscoped STAFF responsibilities
    teacher_membership = Membership.objects.get(
        user__email="acc.teacher@acceptance.vidyafloww.local",
        school=school_north,
    )
    granted_divisions = set(
        StaffResponsibilityAssignment.objects.filter(
            school=school_north,
            membership=teacher_membership,
            revoked_at__isnull=True,
        ).values_list("work_division", flat=True)
    )
    assert granted_divisions == {
        WorkDivision.ATTENDANCE,
        WorkDivision.HOMEWORK,
        WorkDivision.EXAMINATIONS,
        WorkDivision.LIBRARY,
        WorkDivision.INVENTORY,
        WorkDivision.COMMUNICATION,
        WorkDivision.FEES_FINANCE,
    }

    unscoped_membership = Membership.objects.get(
        user__email="acc.unscoped@acceptance.vidyafloww.local",
        school=school_north,
    )
    assert (
        StaffResponsibilityAssignment.objects.filter(
            school=school_north, membership=unscoped_membership
        ).count()
        == 0
    )

    # Verify Student.user & Guardian.user links + 2-branch / 2-school isolation
    stu_101 = Student.objects.get(school=school_north, admission_number="ACC-STU-101")
    assert stu_101.branch_id == branch_main.id
    assert stu_101.user is not None
    assert stu_101.user.email == "acc.student@acceptance.vidyafloww.local"

    guardian = Guardian.objects.get(school=school_north, user__email="acc.parent@acceptance.vidyafloww.local")
    assert StudentGuardianLink.objects.filter(
        school=school_north, student=stu_101, guardian=guardian
    ).exists()

    stu_201 = Student.objects.get(school=school_north, admission_number="ACC-STU-201")
    assert stu_201.branch_id == branch_east.id

    stu_301 = Student.objects.get(school=school_south, admission_number="ACC-STU-301")
    assert stu_301.branch_id == branch_south.id

    # Verify operational records in ACC-N-MAIN
    assert AdmissionEnquiry.objects.filter(school=school_north, enquiry_number="ACC-ENQ-001").exists()
    assert AdmissionApplication.objects.filter(
        school=school_north,
        application_number="ACC-APP-001",
        stage=AdmissionApplication.Stage.PENDING,
    ).exists()
    assert HomeworkAssignment.objects.filter(school=school_north, assignment_code="ACC-HW-001").exists()
    assert ExaminationCycle.objects.filter(
        school=school_north, status=ExaminationCycle.Status.PUBLISHED
    ).exists()
    assert ExaminationCycle.objects.filter(
        school=school_north, status=ExaminationCycle.Status.SCHEDULED
    ).exists()
    assert StudentExamMark.objects.filter(school=school_north, student=stu_101).exists()
    assert QuestionBankItem.objects.filter(school=school_north, is_active=True).exists()
    assert OnlineExam.objects.filter(school=school_north).exists()

    assert LibraryBookSummary.objects.filter(school=school_north, isbn_or_code="ACC-LIB-101").exists()
    assert BookLoan.objects.filter(school=school_north, student=stu_101, returned_at__isnull=True).exists()
    assert LibraryFine.objects.filter(
        school=school_north, student=stu_101, status=LibraryFine.Status.UNPAID
    ).exists()

    assert InventoryStockItem.objects.filter(school=school_north, sku_code="ACC-INV-001").exists()
    assert FixedAssetRecord.objects.filter(school=school_north, asset_tag="ACC-AST-001").exists()

    assert ChartOfAccount.objects.filter(school=school_north).count() == 5
    assert AccountingPeriod.objects.filter(
        school=school_north, status=AccountingPeriod.Status.OPEN
    ).exists()
    journal = JournalEntry.objects.get(school=school_north, entry_number="ACC-JE-2026-001")
    assert journal.total_debit_inr == journal.total_credit_inr == Decimal("25000.00")

    invoice = StudentFeeInvoice.objects.get(school=school_north, invoice_number="ACC-INV-STU-101")
    assert invoice.due_amount_inr > Decimal("0.00")

    assert CircularBroadcast.objects.filter(school=school_north, branch=branch_main).exists()
    assert CircularBroadcast.objects.filter(school=school_north, branch=branch_east).exists()
    assert CircularBroadcast.objects.filter(school=school_south, branch=branch_south).exists()
    assert NotificationConsentPreference.objects.filter(
        school=school_north, user=guardian.user
    ).exists()
