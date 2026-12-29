"""
Synthetic verification suite for Library Fines & Barcode Scanning:
- Automatic overdue fine assessment on loan return & scan-return
- Manual fine assessment, payment collection, waiver, and AuditEvent logging
- Barcode/ISBN scanner lookup, quick issue, and quick return
- Role & WorkDivision (LIBRARY) authorization enforcement
- Strict two-school and two-branch isolation
"""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.library.models import BookHold, BookLoan, LibraryBookSummary, LibraryFine
from modules.students.models import Student
from platform_services.audit.models import AuditEvent


def _make_user(email: str, full_name: str) -> User:
    user = User.objects.create(
        email=email,
        full_name=full_name,
        is_verified=True,
        is_active=True,
    )
    user.set_unusable_password()
    user.save()
    return user


@pytest.fixture
def library_env(db):
    admin_a = _make_user("syn.lib.admin.a@example.test", "Synthetic Admin Alpha")
    admin_b = _make_user("syn.lib.admin.b@example.test", "Synthetic Admin Beta")
    staff_a = _make_user("syn.lib.staff.a@example.test", "Synthetic Staff Alpha")
    student_user_a = _make_user("syn.lib.student.a@example.test", "Synthetic Student User")
    parent_user_a = _make_user("syn.lib.parent.a@example.test", "Synthetic Parent User")

    tenant_a = CustomerTenant.objects.create(
        name="Synthetic Trust Alpha",
        slug="syn-lib-trust-alpha",
        owner_user=admin_a,
    )
    school_a = School.objects.create(
        tenant=tenant_a,
        name="Synthetic Academy Alpha",
        short_code="SYN-LIB-A",
        city="Synthetic City A",
    )
    branch_a1 = Branch.objects.create(
        school=school_a,
        code="BR-A1",
        name="Alpha Main Branch",
        city="Synthetic City A",
        is_primary=True,
    )
    branch_a2 = Branch.objects.create(
        school=school_a,
        code="BR-A2",
        name="Alpha North Branch",
        city="Synthetic City A",
        is_primary=False,
    )

    tenant_b = CustomerTenant.objects.create(
        name="Synthetic Trust Beta",
        slug="syn-lib-trust-beta",
        owner_user=admin_b,
    )
    school_b = School.objects.create(
        tenant=tenant_b,
        name="Synthetic Academy Beta",
        short_code="SYN-LIB-B",
        city="Synthetic City B",
    )
    branch_b1 = Branch.objects.create(
        school=school_b,
        code="BR-B1",
        name="Beta Main Branch",
        city="Synthetic City B",
        is_primary=True,
    )

    m_admin_a = Membership.objects.create(
        user=admin_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_ADMIN,
    )
    Membership.objects.create(
        user=admin_b,
        tenant=tenant_b,
        school=school_b,
        default_branch=branch_b1,
        user_type=UserType.SCHOOL_ADMIN,
    )
    m_staff_a = Membership.objects.create(
        user=staff_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )
    Membership.objects.create(
        user=student_user_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.STUDENT,
    )
    Membership.objects.create(
        user=parent_user_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )

    student_a1 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="SYN-ADM-101",
        full_name="Synthetic Student One",
        status=Student.Status.ACTIVE,
    )
    student_a2 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="SYN-ADM-102",
        full_name="Synthetic Student Two",
        status=Student.Status.ACTIVE,
    )
    book_a1 = LibraryBookSummary.objects.create(
        school=school_a,
        branch=branch_a1,
        isbn_or_code="ISBN-SYN-1001",
        title="Synthetic Physics Volume 1",
        author="Synthetic Author",
        category="Science",
        total_copies=5,
        available_copies=5,
    )
    book_a2_branch = LibraryBookSummary.objects.create(
        school=school_a,
        branch=branch_a2,
        isbn_or_code="ISBN-SYN-2002",
        title="Synthetic Chemistry Branch 2",
        author="Synthetic Author",
        category="Science",
        total_copies=3,
        available_copies=3,
    )
    book_b1 = LibraryBookSummary.objects.create(
        school=school_b,
        branch=branch_b1,
        isbn_or_code="ISBN-SYN-9009",
        title="Synthetic Beta Book",
        author="Synthetic Author",
        category="General",
        total_copies=4,
        available_copies=4,
    )

    return {
        "admin_a": admin_a,
        "admin_b": admin_b,
        "staff_a": staff_a,
        "student_user_a": student_user_a,
        "parent_user_a": parent_user_a,
        "m_admin_a": m_admin_a,
        "m_staff_a": m_staff_a,
        "school_a": school_a,
        "school_b": school_b,
        "branch_a1": branch_a1,
        "branch_a2": branch_a2,
        "branch_b1": branch_b1,
        "student_a1": student_a1,
        "student_a2": student_a2,
        "book_a1": book_a1,
        "book_a2_branch": book_a2_branch,
        "book_b1": book_b1,
        "headers_a1": {
            "HTTP_X_SCHOOL_ID": str(school_a.id),
            "HTTP_X_BRANCH_ID": str(branch_a1.id),
        },
        "headers_a2": {
            "HTTP_X_SCHOOL_ID": str(school_a.id),
            "HTTP_X_BRANCH_ID": str(branch_a2.id),
        },
        "headers_b1": {
            "HTTP_X_SCHOOL_ID": str(school_b.id),
            "HTTP_X_BRANCH_ID": str(branch_b1.id),
        },
    }


def test_overdue_return_auto_fine_pay_waive_and_audit(library_env):
    client = APIClient()
    client.force_authenticate(user=library_env["admin_a"])
    headers = library_env["headers_a1"]
    book = library_env["book_a1"]
    student_1 = library_env["student_a1"]
    student_2 = library_env["student_a2"]

    # Create an overdue loan (5 days overdue)
    overdue_date = timezone.localdate() - timedelta(days=5)
    loan = BookLoan.objects.create(
        school=library_env["school_a"],
        branch=library_env["branch_a1"],
        book=book,
        student=student_1,
        due_date=overdue_date,
    )
    book.available_copies = 4
    book.save(update_fields=["available_copies"])

    # Return via ReturnView with custom daily rate -> auto-creates unpaid fine
    res = client.post(
        f"/api/v1/operations/library/loans/{loan.id}/return/",
        {"daily_rate_inr": "10.00"},
        format="json",
        **headers,
    )
    assert res.status_code == 200
    assert res.data["fine"] is not None
    fine_id = res.data["fine"]["id"]
    assert res.data["fine"]["overdue_days"] == 5
    assert Decimal(res.data["fine"]["amount_inr"]) == Decimal("50.00")
    assert res.data["fine"]["status"] == "unpaid"

    # Inline fine metadata appears on LoansView GET
    loans_res = client.get("/api/v1/operations/library/loans/", **headers)
    assert loans_res.status_code == 200
    loan_row = next(r for r in loans_res.data["results"] if r["id"] == str(loan.id))
    assert loan_row["fine_id"] == fine_id
    assert loan_row["fine_status"] == "unpaid"
    assert Decimal(loan_row["fine_amount_inr"]) == Decimal("50.00")

    # Fines list summary totals
    fines_res = client.get("/api/v1/operations/library/fines/", **headers)
    assert fines_res.status_code == 200
    assert Decimal(fines_res.data["total_unpaid_inr"]) == Decimal("50.00")
    assert Decimal(fines_res.data["total_paid_inr"]) == Decimal("0.00")

    # Pay fine & verify AuditEvent
    pay_res = client.post(
        f"/api/v1/operations/library/fines/{fine_id}/pay/",
        {"receipt_reference": "RCPT-SYN-001", "notes": "Cash collected"},
        format="json",
        **headers,
    )
    assert pay_res.status_code == 200
    assert pay_res.data["data"]["status"] == "paid"
    assert pay_res.data["data"]["receipt_reference"] == "RCPT-SYN-001"
    assert Decimal(pay_res.data["data"]["paid_amount_inr"]) == Decimal("50.00")
    assert AuditEvent.objects.filter(
        school_id=library_env["school_a"].id,
        action="LIBRARY_FINE_PAID",
        target_id=fine_id,
    ).exists()

    # Paying or waiving an already paid fine fails validation
    assert (
        client.post(f"/api/v1/operations/library/fines/{fine_id}/pay/", {}, format="json", **headers).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/v1/operations/library/fines/{fine_id}/waive/",
            {"waiver_reason": "Duplicate waiver"},
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # Manual assessment on an active non-overdue loan fails
    future_loan = BookLoan.objects.create(
        school=library_env["school_a"],
        branch=library_env["branch_a1"],
        book=book,
        student=student_2,
        due_date=timezone.localdate() + timedelta(days=7),
    )
    assert (
        client.post(
            "/api/v1/operations/library/fines/",
            {"loan": str(future_loan.id)},
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # Make second loan overdue, assess fine manually, test blank waiver rejection, then waive
    future_loan.due_date = timezone.localdate() - timedelta(days=3)
    future_loan.save(update_fields=["due_date"])

    assess_res = client.post(
        "/api/v1/operations/library/fines/",
        {"loan": str(future_loan.id), "daily_rate_inr": "5.00", "notes": "Overdue check"},
        format="json",
        **headers,
    )
    assert assess_res.status_code == 201
    fine2_id = assess_res.data["data"]["id"]
    assert Decimal(assess_res.data["data"]["amount_inr"]) == Decimal("15.00")

    # Blank waiver reason fails
    assert (
        client.post(
            f"/api/v1/operations/library/fines/{fine2_id}/waive/",
            {"waiver_reason": "   "},
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # Valid waiver succeeds & records AuditEvent
    waive_res = client.post(
        f"/api/v1/operations/library/fines/{fine2_id}/waive/",
        {"waiver_reason": "Synthetic medical exemption"},
        format="json",
        **headers,
    )
    assert waive_res.status_code == 200
    assert waive_res.data["data"]["status"] == "waived"
    assert AuditEvent.objects.filter(
        school_id=library_env["school_a"].id,
        action="LIBRARY_FINE_WAIVED",
        target_id=fine2_id,
    ).exists()

    # Check updated totals & status filter
    waived_list = client.get("/api/v1/operations/library/fines/?status=waived", **headers)
    assert waived_list.status_code == 200
    assert len(waived_list.data["results"]) == 1
    assert Decimal(waived_list.data["total_paid_inr"]) == Decimal("50.00")
    assert Decimal(waived_list.data["total_waived_inr"]) == Decimal("15.00")
    assert Decimal(waived_list.data["total_unpaid_inr"]) == Decimal("0.00")


def test_barcode_scan_lookup_issue_return_and_errors(library_env):
    client = APIClient()
    client.force_authenticate(user=library_env["admin_a"])
    headers = library_env["headers_a1"]
    book = library_env["book_a1"]
    student_1 = library_env["student_a1"]
    student_2 = library_env["student_a2"]

    # Invalid barcode -> 400
    bad_scan = client.post(
        "/api/v1/operations/library/scan/",
        {"code": "NON-EXISTENT-BARCODE", "mode": "lookup"},
        format="json",
        **headers,
    )
    assert bad_scan.status_code == 400

    # Place a hold so lookup also returns holds
    BookHold.objects.create(
        school=library_env["school_a"],
        branch=library_env["branch_a1"],
        book=book,
        student=student_2,
        status=BookHold.Status.WAITING,
    )

    # Case-insensitive lookup
    lookup_res = client.post(
        "/api/v1/operations/library/scan/",
        {"code": "isbn-syn-1001", "mode": "lookup"},
        format="json",
        **headers,
    )
    assert lookup_res.status_code == 200
    assert lookup_res.data["book"]["id"] == str(book.id)
    assert len(lookup_res.data["active_holds"]) == 1

    # Quick Issue by barcode
    due_future = (timezone.localdate() + timedelta(days=10)).isoformat()
    issue_res = client.post(
        "/api/v1/operations/library/scan/",
        {
            "code": "ISBN-SYN-1001",
            "mode": "issue",
            "admission_number": student_1.admission_number,
            "due_date": due_future,
        },
        format="json",
        **headers,
    )
    assert issue_res.status_code == 200
    assert issue_res.data["loan"] is not None
    assert issue_res.data["book"]["available_copies"] == 4
    loan1_id = issue_res.data["loan"]["id"]

    # Issue second copy to student_2 to test ambiguous return rejection
    issue2_res = client.post(
        "/api/v1/operations/library/scan/",
        {
            "code": "ISBN-SYN-1001",
            "mode": "issue",
            "admission_number": student_2.admission_number,
            "due_date": due_future,
        },
        format="json",
        **headers,
    )
    assert issue2_res.status_code == 200
    assert issue2_res.data["book"]["available_copies"] == 3

    # Return without admission_number or loan_id when 2 active loans exist -> 400
    ambiguous_ret = client.post(
        "/api/v1/operations/library/scan/",
        {"code": "ISBN-SYN-1001", "mode": "return"},
        format="json",
        **headers,
    )
    assert ambiguous_ret.status_code == 400

    # Backdate loan1 so scan-return automatically generates an overdue fine
    BookLoan.objects.filter(pk=loan1_id).update(due_date=timezone.localdate() - timedelta(days=4))

    scan_ret = client.post(
        "/api/v1/operations/library/scan/",
        {
            "code": "isbn-syn-1001",
            "mode": "return",
            "admission_number": student_1.admission_number,
        },
        format="json",
        **headers,
    )
    assert scan_ret.status_code == 200
    assert scan_ret.data["book"]["available_copies"] == 4
    assert scan_ret.data["fine"] is not None
    assert scan_ret.data["fine"]["overdue_days"] == 4
    assert Decimal(scan_ret.data["fine"]["amount_inr"]) == Decimal("20.00")


def test_library_fines_and_scan_rbac_and_isolation(library_env):
    headers_a1 = library_env["headers_a1"]
    headers_a2 = library_env["headers_a2"]
    headers_b1 = library_env["headers_b1"]

    # Create a fine in School A / Branch A1
    loan_a1 = BookLoan.objects.create(
        school=library_env["school_a"],
        branch=library_env["branch_a1"],
        book=library_env["book_a1"],
        student=library_env["student_a1"],
        due_date=timezone.localdate() - timedelta(days=2),
    )
    fine_a1 = LibraryFine.objects.create(
        school=library_env["school_a"],
        branch=library_env["branch_a1"],
        loan=loan_a1,
        student=library_env["student_a1"],
        overdue_days=2,
        daily_rate_inr=Decimal("5.00"),
        amount_inr=Decimal("10.00"),
    )

    # 1. Unauthorized roles (STUDENT, PARENT, unscoped TEACHER) denied 403
    for user_key in ("student_user_a", "parent_user_a", "staff_a"):
        c = APIClient()
        c.force_authenticate(user=library_env[user_key])
        assert c.get("/api/v1/operations/library/fines/", **headers_a1).status_code == 403
        assert (
            c.post(
                "/api/v1/operations/library/scan/",
                {"code": "ISBN-SYN-1001", "mode": "lookup"},
                format="json",
                **headers_a1,
            ).status_code
            == 403
        )

    # 2. TEACHER with LIBRARY view-only can lookup & view fines, but cannot issue/pay
    assign_staff_responsibility(
        school=library_env["school_a"],
        actor_membership=library_env["m_admin_a"],
        target_membership=library_env["m_staff_a"],
        work_division=WorkDivision.LIBRARY,
        actions=["view"],
    )
    staff_client = APIClient()
    staff_client.force_authenticate(user=library_env["staff_a"])
    assert staff_client.get("/api/v1/operations/library/fines/", **headers_a1).status_code == 200
    assert (
        staff_client.post(
            "/api/v1/operations/library/scan/",
            {"code": "ISBN-SYN-1001", "mode": "lookup"},
            format="json",
            **headers_a1,
        ).status_code
        == 200
    )
    assert (
        staff_client.post(
            "/api/v1/operations/library/scan/",
            {"code": "ISBN-SYN-1001", "mode": "issue", "admission_number": "SYN-ADM-102"},
            format="json",
            **headers_a1,
        ).status_code
        == 403
    )
    assert (
        staff_client.post(
            f"/api/v1/operations/library/fines/{fine_a1.id}/pay/",
            {},
            format="json",
            **headers_a1,
        ).status_code
        == 403
    )

    # 3. Grant edit/create to TEACHER -> succeeds
    assign_staff_responsibility(
        school=library_env["school_a"],
        actor_membership=library_env["m_admin_a"],
        target_membership=library_env["m_staff_a"],
        work_division=WorkDivision.LIBRARY,
        actions=["view", "create", "edit"],
    )
    assert (
        staff_client.post(
            f"/api/v1/operations/library/fines/{fine_a1.id}/pay/",
            {"receipt_reference": "RCPT-STAFF-1"},
            format="json",
            **headers_a1,
        ).status_code
        == 200
    )

    # 4. Two-branch isolation (Branch A2 cannot see Branch A1 fines or scan Branch A1 barcode)
    admin_a_client = APIClient()
    admin_a_client.force_authenticate(user=library_env["admin_a"])
    a2_fines = admin_a_client.get("/api/v1/operations/library/fines/", **headers_a2)
    assert a2_fines.status_code == 200
    assert a2_fines.data["results"] == []
    assert (
        admin_a_client.post(
            "/api/v1/operations/library/scan/",
            {"code": "ISBN-SYN-1001", "mode": "lookup"},
            format="json",
            **headers_a2,
        ).status_code
        == 400
    )
    assert (
        admin_a_client.post(
            "/api/v1/operations/library/scan/",
            {"code": "ISBN-SYN-2002", "mode": "lookup"},
            format="json",
            **headers_a2,
        ).status_code
        == 200
    )

    # 5. Two-school isolation (School B cannot access School A fines or scan School A barcodes)
    admin_b_client = APIClient()
    admin_b_client.force_authenticate(user=library_env["admin_b"])
    b_fines = admin_b_client.get("/api/v1/operations/library/fines/", **headers_b1)
    assert b_fines.status_code == 200
    assert b_fines.data["results"] == []
    assert (
        admin_b_client.post(
            f"/api/v1/operations/library/fines/{fine_a1.id}/waive/",
            {"waiver_reason": "Cross school attempt"},
            format="json",
            **headers_b1,
        ).status_code
        == 404
    )
    assert (
        admin_b_client.post(
            "/api/v1/operations/library/scan/",
            {"code": "ISBN-SYN-1001", "mode": "lookup"},
            format="json",
            **headers_b1,
        ).status_code
        == 400
    )


def test_catalogue_edit_preserves_reserved_stock(library_env):
    client = APIClient()
    client.force_authenticate(user=library_env["admin_a"])
    headers = library_env["headers_a1"]
    base = "/api/v1/operations/library/books/"
    created = client.post(
        base, {"title": "Test catalogue", "isbn_or_code": "SYN-CATALOGUE", "total_copies": 2},
        format="json", **headers,
    )
    assert created.status_code == 201
    book = LibraryBookSummary.objects.get(pk=created.data["data"]["id"])
    assert book.available_copies == 2
    BookHold.objects.create(
        school=book.school, branch=book.branch, book=book,
        student=library_env["student_a1"], status=BookHold.Status.READY,
    )
    url = f"{base}{book.pk}/"
    denied = client.patch(url, {"available_copies": 0}, format="json", **headers)
    assert denied.status_code == 400
    book.refresh_from_db()
    assert book.available_copies == 2
    saved = client.patch(url, {"available_copies": 1}, format="json", **headers)
    assert saved.status_code == 200
    assert client.get(url, **headers).data["data"]["available_copies"] == 1
    assert client.patch(
        url, {"available_copies": 0}, format="json", **library_env["headers_a2"]
    ).status_code == 404
