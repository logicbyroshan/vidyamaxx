"""
Synthetic verification suite for Library Parity Screens & Endpoints:
- Masters & Setup: Author, Publisher, Distributor, Classification, Accession Series & Register,
  Language, Rack/Shelf, Member Policy, Barcode Setup & Allocation
- Books Management: Bulk Book Update (dry-run preview, validation, atomic commit via save_catalogue_book),
  Book Verification (session creation, barcode/item recording, variance summary, completion & AuditEvent)
- Transaction & Reports: Book Status Report, Book Combination Report, Issue Combination Report,
  Return Combination Report (+ CSV export), Library Members List
- Strict WorkDivision.LIBRARY RBAC + two-school & two-branch isolation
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
from modules.hr.models import StaffProfile
from modules.library.models import (
    BookHold,
    BookLoan,
    BookVerificationSession,
    LibraryBookSummary,
)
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
def parity_env(db):
    admin_a = _make_user("syn.lib.par.admin.a@example.test", "Parity Admin Alpha")
    admin_b = _make_user("syn.lib.par.admin.b@example.test", "Parity Admin Beta")
    staff_a = _make_user("syn.lib.par.staff.a@example.test", "Parity Staff Alpha")
    student_user = _make_user("syn.lib.par.student@example.test", "Parity Student User")

    tenant_a = CustomerTenant.objects.create(
        name="Parity Trust Alpha", slug="syn-lib-par-alpha", owner_user=admin_a
    )
    school_a = School.objects.create(
        tenant=tenant_a, name="Parity Academy Alpha", short_code="SYN-PA", city="City A"
    )
    branch_a1 = Branch.objects.create(
        school=school_a, code="PA-1", name="Alpha Main", city="City A", is_primary=True
    )
    branch_a2 = Branch.objects.create(
        school=school_a, code="PA-2", name="Alpha North", city="City A", is_primary=False
    )

    tenant_b = CustomerTenant.objects.create(
        name="Parity Trust Beta", slug="syn-lib-par-beta", owner_user=admin_b
    )
    school_b = School.objects.create(
        tenant=tenant_b, name="Parity Academy Beta", short_code="SYN-PB", city="City B"
    )
    branch_b1 = Branch.objects.create(
        school=school_b, code="PB-1", name="Beta Main", city="City B", is_primary=True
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
        user=student_user,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.STUDENT,
    )

    student_a = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="PAR-STU-001",
        full_name="Synthetic Parity Student",
        class_section_label="Class 10-A",
        status=Student.Status.ACTIVE,
    )
    StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="PAR-EMP-001",
        full_name="Synthetic Parity Librarian",
        department_name="Library",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
    )

    book_1 = LibraryBookSummary.objects.create(
        school=school_a,
        branch=branch_a1,
        isbn_or_code="PAR-ISBN-101",
        title="Synthetic Quantum Mechanics",
        author="Dr. A. Sen",
        category="Physics",
        total_copies=4,
        available_copies=4,
    )
    book_2 = LibraryBookSummary.objects.create(
        school=school_a,
        branch=branch_a1,
        isbn_or_code="PAR-ISBN-102",
        title="Synthetic Organic Synthesis",
        author="Dr. B. Rao",
        category="Chemistry",
        total_copies=3,
        available_copies=3,
    )

    def _client_for(user, school, branch):
        c = APIClient()
        c.force_authenticate(user=user)
        return c, {"HTTP_X_SCHOOL_ID": str(school.id), "HTTP_X_BRANCH_ID": str(branch.id)}

    return {
        "admin_a": admin_a,
        "m_admin_a": m_admin_a,
        "admin_b": admin_b,
        "staff_a": staff_a,
        "m_staff_a": m_staff_a,
        "student_user": student_user,
        "school_a": school_a,
        "school_b": school_b,
        "branch_a1": branch_a1,
        "branch_a2": branch_a2,
        "branch_b1": branch_b1,
        "student_a": student_a,
        "book_1": book_1,
        "book_2": book_2,
        "client_for": _client_for,
    }


def test_library_masters_and_setup_crud_and_isolation(parity_env):
    c_a1, h_a1 = parity_env["client_for"](parity_env["admin_a"], parity_env["school_a"], parity_env["branch_a1"])
    c_a2, h_a2 = parity_env["client_for"](parity_env["admin_a"], parity_env["school_a"], parity_env["branch_a2"])
    c_b1, h_b1 = parity_env["client_for"](parity_env["admin_b"], parity_env["school_b"], parity_env["branch_b1"])

    # 1. Authors, Publishers, Distributors, Classifications, Languages, Racks, Member Policy
    author_res = c_a1.post(
        "/api/v1/operations/library/authors/",
        {"code": "AUTH-01", "name": "H.C. Verma", "nationality": "Indian"},
        format="json",
        **h_a1,
    )
    assert author_res.status_code == 201
    author_id = author_res.data["data"]["id"]

    pub_res = c_a1.post(
        "/api/v1/operations/library/publishers/",
        {"code": "PUB-01", "name": "Bharati Bhawan", "city": "Patna"},
        format="json",
        **h_a1,
    )
    assert pub_res.status_code == 201

    dist_res = c_a1.post(
        "/api/v1/operations/library/distributors/",
        {"code": "DIST-01", "name": "Vidya Book Distributors", "city": "Delhi"},
        format="json",
        **h_a1,
    )
    assert dist_res.status_code == 201

    class_res = c_a1.post(
        "/api/v1/operations/library/classifications/",
        {"code": "DDC-530", "name": "Physics"},
        format="json",
        **h_a1,
    )
    assert class_res.status_code == 201

    lang_res = c_a1.post(
        "/api/v1/operations/library/languages/",
        {"code": "EN", "name": "English"},
        format="json",
        **h_a1,
    )
    assert lang_res.status_code == 201

    rack_res = c_a1.post(
        "/api/v1/operations/library/racks/",
        {"rack_code": "R1", "shelf_code": "S2", "wing_or_floor": "1st Floor", "capacity": 80},
        format="json",
        **h_a1,
    )
    assert rack_res.status_code == 201
    assert rack_res.data["data"]["label"] == "R1/S2"

    policy_res = c_a1.post(
        "/api/v1/operations/library/member-policies/",
        {
            "borrower_type": "student",
            "max_books": 4,
            "loan_days": 21,
            "max_renewals": 2,
            "fine_per_day_inr": "5.00",
            "grace_days": 1,
        },
        format="json",
        **h_a1,
    )
    assert policy_res.status_code == 201

    # 2. Accession Series + Next Number + Accession Entry
    series_res = c_a1.post(
        "/api/v1/operations/library/accession-series/",
        {"name": "Main Register", "prefix": "ACC-", "padding": 4, "next_sequence": 10},
        format="json",
        **h_a1,
    )
    assert series_res.status_code == 201
    series_id = series_res.data["data"]["id"]

    next_acc = c_a1.post(
        "/api/v1/operations/library/accessions/next-number/",
        {"series_id": series_id, "commit": True},
        format="json",
        **h_a1,
    )
    assert next_acc.status_code == 200
    assert next_acc.data["data"]["accession_number"] == "ACC-0010"

    acc_res = c_a1.post(
        "/api/v1/operations/library/accessions/",
        {
            "series": series_id,
            "accession_number": "ACC-0010",
            "book": str(parity_env["book_1"].id),
            "source": "Purchase",
            "cost_inr": "450.00",
            "condition": "good",
        },
        format="json",
        **h_a1,
    )
    assert acc_res.status_code == 201

    # 3. Barcode Setup & Allocation
    bc_get = c_a1.get("/api/v1/operations/library/barcode-setup/", **h_a1)
    assert bc_get.status_code == 200
    bc_patch = c_a1.patch(
        "/api/v1/operations/library/barcode-setup/",
        {"prefix": "LIB", "padding": 4, "next_sequence": 7, "include_school_code": True},
        format="json",
        **h_a1,
    )
    assert bc_patch.status_code == 200
    bc_alloc = c_a1.post(
        "/api/v1/operations/library/barcode-setup/allocate/",
        {"commit": True},
        format="json",
        **h_a1,
    )
    assert bc_alloc.status_code == 200
    assert "0007" in bc_alloc.data["data"]["barcode"]

    # 4. Branch & School isolation: branch_a2 and school_b cannot see branch_a1's author
    assert c_a2.get("/api/v1/operations/library/authors/", **h_a2).data["results"] == []
    assert c_b1.get("/api/v1/operations/library/authors/", **h_b1).data["results"] == []
    assert c_a2.get(f"/api/v1/operations/library/authors/{author_id}/", **h_a2).status_code == 404
    assert c_b1.get(f"/api/v1/operations/library/authors/{author_id}/", **h_b1).status_code == 404


def test_bulk_book_update_dry_run_validation_and_atomic_commit(parity_env):
    c_a1, h_a1 = parity_env["client_for"](parity_env["admin_a"], parity_env["school_a"], parity_env["branch_a1"])
    book_1 = parity_env["book_1"]
    book_2 = parity_env["book_2"]

    # Create an active loan + ready hold on book_1 so reducing total_copies to 1 fails for book_1 only
    BookLoan.objects.create(
        school=parity_env["school_a"],
        branch=parity_env["branch_a1"],
        book=book_1,
        student=parity_env["student_a"],
        due_date=timezone.localdate() + timedelta(days=7),
    )
    BookHold.objects.create(
        school=parity_env["school_a"],
        branch=parity_env["branch_a1"],
        book=book_1,
        student=Student.objects.create(
            school=parity_env["school_a"],
            branch=parity_env["branch_a1"],
            admission_number="PAR-STU-002",
            full_name="Synthetic Hold Student",
            status=Student.Status.ACTIVE,
        ),
        status=BookHold.Status.READY,
    )
    book_1.available_copies = 3
    book_1.save(update_fields=["available_copies"])

    rack_id = c_a1.post(
        "/api/v1/operations/library/racks/",
        {"rack_code": "R2", "shelf_code": "S1"},
        format="json",
        **h_a1,
    ).data["data"]["id"]

    # Dry-run with total_copies=1 (book_1 has 1 active loan + 1 ready hold -> invalid; book_2 -> valid)
    dry_bad = c_a1.post(
        "/api/v1/operations/library/books/bulk-update/",
        {
            "book_ids": [str(book_1.id), str(book_2.id)],
            "updates": {"total_copies": 1, "rack_shelf_ref": rack_id},
            "dry_run": True,
            "adjust_available_by_delta": True,
        },
        format="json",
        **h_a1,
    )
    assert dry_bad.status_code == 200
    assert dry_bad.data["dry_run"] is True
    assert dry_bad.data["invalid_count"] == 1
    assert dry_bad.data["updated_count"] == 0

    # Commit with invalid row must abort atomically without touching book_2
    commit_bad = c_a1.post(
        "/api/v1/operations/library/books/bulk-update/",
        {
            "book_ids": [str(book_1.id), str(book_2.id)],
            "updates": {"total_copies": 1, "rack_shelf_ref": rack_id},
            "dry_run": False,
            "adjust_available_by_delta": True,
        },
        format="json",
        **h_a1,
    )
    assert commit_bad.status_code == 400
    book_2.refresh_from_db()
    assert book_2.rack_shelf_ref_id is None

    # Valid dry-run + commit via save_catalogue_book
    dry_ok = c_a1.post(
        "/api/v1/operations/library/books/bulk-update/",
        {
            "book_ids": [str(book_1.id), str(book_2.id)],
            "updates": {"edition": "2026 Revised", "rack_shelf_ref": rack_id, "total_copies": 6},
            "dry_run": True,
            "adjust_available_by_delta": True,
        },
        format="json",
        **h_a1,
    )
    assert dry_ok.status_code == 200
    assert dry_ok.data["valid_count"] == 2
    assert dry_ok.data["invalid_count"] == 0

    commit_ok = c_a1.post(
        "/api/v1/operations/library/books/bulk-update/",
        {
            "book_ids": [str(book_1.id), str(book_2.id)],
            "updates": {"edition": "2026 Revised", "rack_shelf_ref": rack_id, "total_copies": 6},
            "dry_run": False,
            "adjust_available_by_delta": True,
        },
        format="json",
        **h_a1,
    )
    assert commit_ok.status_code == 200
    assert commit_ok.data["updated_count"] == 2
    book_1.refresh_from_db()
    book_2.refresh_from_db()
    assert book_1.total_copies == 6 and book_1.available_copies == 5
    assert book_2.total_copies == 6 and book_2.available_copies == 6
    assert str(book_1.rack_shelf_ref_id) == rack_id
    assert AuditEvent.objects.filter(
        school_id=parity_env["school_a"].id, action="LIBRARY_BOOKS_BULK_UPDATED"
    ).exists()


def test_book_verification_session_variance_and_audit(parity_env):
    c_a1, h_a1 = parity_env["client_for"](parity_env["admin_a"], parity_env["school_a"], parity_env["branch_a1"])

    create_res = c_a1.post(
        "/api/v1/operations/library/verifications/",
        {"session_code": "VER-SYN-01", "title": "Annual Stock Audit"},
        format="json",
        **h_a1,
    )
    assert create_res.status_code == 201
    session_id = create_res.data["data"]["id"]
    assert create_res.data["data"]["expected_titles"] == 2
    assert create_res.data["data"]["expected_copies"] == 7

    # Scan book_1 (exact match via barcode)
    rec_1 = c_a1.post(
        f"/api/v1/operations/library/verifications/{session_id}/record/",
        {"isbn_or_code": "PAR-ISBN-101"},
        format="json",
        **h_a1,
    )
    assert rec_1.status_code == 200
    assert rec_1.data["item"]["status"] == "verified"

    # Record book_2 with 1 missing copy
    rec_2 = c_a1.post(
        f"/api/v1/operations/library/verifications/{session_id}/record/",
        {
            "book_id": str(parity_env["book_2"].id),
            "counted_copies": 2,
            "missing_copies": 1,
            "damaged_copies": 0,
            "notes": "1 copy missing from shelf",
        },
        format="json",
        **h_a1,
    )
    assert rec_2.status_code == 200
    assert rec_2.data["item"]["status"] == "discrepancy"
    assert rec_2.data["session"]["counted_copies"] == 6
    assert rec_2.data["session"]["missing_copies"] == 1
    assert rec_2.data["session"]["variance_copies"] == -1

    # Complete & lock session
    complete_res = c_a1.post(
        f"/api/v1/operations/library/verifications/{session_id}/complete/",
        {},
        format="json",
        **h_a1,
    )
    assert complete_res.status_code == 200
    assert complete_res.data["data"]["status"] == BookVerificationSession.Status.COMPLETED
    assert AuditEvent.objects.filter(
        school_id=parity_env["school_a"].id,
        action="LIBRARY_VERIFICATION_COMPLETED",
        target_id=session_id,
    ).exists()

    # Completed session is locked
    locked_res = c_a1.post(
        f"/api/v1/operations/library/verifications/{session_id}/record/",
        {"isbn_or_code": "PAR-ISBN-101"},
        format="json",
        **h_a1,
    )
    assert locked_res.status_code == 400


def test_library_reports_csv_members_and_rbac(parity_env):
    c_a1, h_a1 = parity_env["client_for"](parity_env["admin_a"], parity_env["school_a"], parity_env["branch_a1"])
    today = timezone.localdate()

    # Issue and return book_1 to populate both Issue & Return combination reports
    issue_res = c_a1.post(
        "/api/v1/operations/library/loans/",
        {
            "book": str(parity_env["book_1"].id),
            "admission_number": parity_env["student_a"].admission_number,
            "due_date": (today + timedelta(days=5)).isoformat(),
        },
        format="json",
        **h_a1,
    )
    assert issue_res.status_code == 201
    loan_id = issue_res.data["data"]["id"]

    for url in (
        "/api/v1/operations/library/reports/book-status/",
        "/api/v1/operations/library/reports/book-combination/",
        "/api/v1/operations/library/reports/issue-combination/",
        "/api/v1/operations/library/members/",
    ):
        res = c_a1.get(url, **h_a1)
        assert res.status_code == 200
        assert len(res.data["results"]) >= 1

    # Return loan and verify return combination report + CSV export
    ret_res = c_a1.post(f"/api/v1/operations/library/loans/{loan_id}/return/", {}, format="json", **h_a1)
    assert ret_res.status_code == 200

    ret_rep = c_a1.get("/api/v1/operations/library/reports/return-combination/", **h_a1)
    assert ret_rep.status_code == 200
    assert ret_rep.data["summary"]["total_returns"] == 1

    csv_res = c_a1.get("/api/v1/operations/library/reports/return-combination/?export=csv", **h_a1)
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res["Content-Type"]
    assert "PAR-ISBN-101" in csv_res.content.decode("utf-8")

    # RBAC: student user & unprivileged staff denied; staff with LIBRARY view allowed GET
    c_stu, h_stu = parity_env["client_for"](parity_env["student_user"], parity_env["school_a"], parity_env["branch_a1"])
    assert c_stu.get("/api/v1/operations/library/authors/", **h_stu).status_code == 403

    c_staff, h_staff = parity_env["client_for"](parity_env["staff_a"], parity_env["school_a"], parity_env["branch_a1"])
    assert c_staff.get("/api/v1/operations/library/reports/book-status/", **h_staff).status_code == 403

    assign_staff_responsibility(
        school=parity_env["school_a"],
        actor_membership=parity_env["m_admin_a"],
        target_membership=parity_env["m_staff_a"],
        work_division=WorkDivision.LIBRARY,
        actions=["view"],
    )
    assert c_staff.get("/api/v1/operations/library/reports/book-status/", **h_staff).status_code == 200
    assert c_staff.post(
        "/api/v1/operations/library/authors/",
        {"name": "Unauthorized Author"},
        format="json",
        **h_staff,
    ).status_code == 403
