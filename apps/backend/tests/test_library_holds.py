"""
Automated tests for Library renewals, holds queue, title/barcode search,
and work-division / branch isolation.
"""

from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from core.campuses.models import Branch
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from modules.library.models import BookHold, LibraryBookSummary
from modules.students.models import Student
from tests.test_phase5_school_operations import phase5_env  # noqa: F401


def test_library_search_renewals_holds_queue_and_permissions(phase5_env):
    client = phase5_env["client"]
    school = phase5_env["school"]
    headers = phase5_env["headers"]
    branch = phase5_env["m_admin"].default_branch

    student_a = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="LIB-STU-001",
        full_name="Aarav Verma",
    )
    student_b = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="LIB-STU-002",
        full_name="Diya Nair",
    )
    student_c = Student.objects.create(
        school=school,
        branch=branch,
        admission_number="LIB-STU-003",
        full_name="Kabir Joshi",
    )

    book_physics = LibraryBookSummary.objects.create(
        school=school,
        branch=branch,
        isbn_or_code="BAR-PHY-001",
        title="NCERT Physics Part I",
        total_copies=1,
        available_copies=1,
    )
    book_chem = LibraryBookSummary.objects.create(
        school=school,
        branch=branch,
        isbn_or_code="BAR-CHM-002",
        title="Organic Chemistry Basics",
        total_copies=2,
        available_copies=2,
    )

    # 1. Title or barcode search
    res_barcode = client.get("/api/v1/operations/library/search/?q=BAR-PHY-001", **headers)
    assert res_barcode.status_code == 200
    assert [row["id"] for row in res_barcode.data["results"]] == [str(book_physics.id)]

    res_title = client.get("/api/v1/operations/library/search/?q=Organic", **headers)
    assert res_title.status_code == 200
    assert [row["id"] for row in res_title.data["results"]] == [str(book_chem.id)]

    # 2. Issue book_chem to student_a and test renewals
    today = timezone.localdate()
    initial_due = today + timedelta(days=7)
    issue_chem = client.post(
        "/api/v1/operations/library/loans/",
        {"book": str(book_chem.id), "admission_number": student_a.admission_number, "due_date": initial_due.isoformat()},
        format="json",
        **headers,
    )
    assert issue_chem.status_code == 201
    chem_loan_id = issue_chem.data["data"]["id"]

    # Loan search by barcode
    loans_by_barcode = client.get("/api/v1/operations/library/loans/?q=BAR-CHM-002", **headers)
    assert loans_by_barcode.status_code == 200
    assert len(loans_by_barcode.data["results"]) == 1

    # First renewal (default +14 days)
    renew_1 = client.post(f"/api/v1/operations/library/loans/{chem_loan_id}/renew/", {}, format="json", **headers)
    assert renew_1.status_code == 200
    assert renew_1.data["data"]["renewals_count"] == 1
    assert renew_1.data["data"]["due_date"] == (initial_due + timedelta(days=14)).isoformat()

    # Second renewal (explicit due date)
    explicit_due = initial_due + timedelta(days=25)
    renew_2 = client.post(
        f"/api/v1/operations/library/loans/{chem_loan_id}/renew/",
        {"due_date": explicit_due.isoformat()},
        format="json",
        **headers,
    )
    assert renew_2.status_code == 200
    assert renew_2.data["data"]["renewals_count"] == 2
    assert renew_2.data["data"]["due_date"] == explicit_due.isoformat()

    # Third renewal blocked (max 2)
    renew_3 = client.post(f"/api/v1/operations/library/loans/{chem_loan_id}/renew/", {}, format="json", **headers)
    assert renew_3.status_code == 400

    # 3. Holds queue on single-copy book_physics
    issue_phy = client.post(
        "/api/v1/operations/library/loans/",
        {"book": str(book_physics.id), "admission_number": student_a.admission_number, "due_date": initial_due.isoformat()},
        format="json",
        **headers,
    )
    assert issue_phy.status_code == 201
    phy_loan_id = issue_phy.data["data"]["id"]

    # Student already holding loan cannot place hold
    dup_loan_hold = client.post(
        "/api/v1/operations/library/holds/",
        {"book": str(book_physics.id), "admission_number": student_a.admission_number},
        format="json",
        **headers,
    )
    assert dup_loan_hold.status_code == 400

    # Student B and Student C place holds (FIFO queue)
    hold_b_res = client.post(
        "/api/v1/operations/library/holds/",
        {"book": str(book_physics.id), "admission_number": student_b.admission_number},
        format="json",
        **headers,
    )
    assert hold_b_res.status_code == 201
    hold_b_id = hold_b_res.data["data"]["id"]
    assert hold_b_res.data["data"]["status"] == BookHold.Status.WAITING
    assert hold_b_res.data["data"]["queue_position"] == 1

    # Duplicate active hold rejected
    assert (
        client.post(
            "/api/v1/operations/library/holds/",
            {"book": str(book_physics.id), "admission_number": student_b.admission_number},
            format="json",
            **headers,
        ).status_code
        == 400
    )

    hold_c_res = client.post(
        "/api/v1/operations/library/holds/",
        {"book": str(book_physics.id), "admission_number": student_c.admission_number},
        format="json",
        **headers,
    )
    assert hold_c_res.status_code == 201
    hold_c_id = hold_c_res.data["data"]["id"]
    assert hold_c_res.data["data"]["queue_position"] == 2

    # Renewal blocked while another student has a hold
    assert (
        client.post(f"/api/v1/operations/library/loans/{phy_loan_id}/renew/", {}, format="json", **headers).status_code
        == 400
    )

    # Return book -> promotes student_b's hold to READY
    assert client.post(f"/api/v1/operations/library/loans/{phy_loan_id}/return/", **headers).status_code == 200
    holds_list = client.get("/api/v1/operations/library/holds/?status=active", **headers)
    assert holds_list.status_code == 200
    b_row = next(r for r in holds_list.data["results"] if r["id"] == hold_b_id)
    assert b_row["status"] == BookHold.Status.READY

    # Student C cannot jump the queue
    assert (
        client.post(f"/api/v1/operations/library/holds/{hold_c_id}/fulfill/", {}, format="json", **headers).status_code
        == 400
    )

    # Fulfill student_b's hold
    fulfill_b = client.post(f"/api/v1/operations/library/holds/{hold_b_id}/fulfill/", {}, format="json", **headers)
    assert fulfill_b.status_code == 200
    assert fulfill_b.data["data"]["status"] == BookHold.Status.FULFILLED
    assert fulfill_b.data["loan"]["admission_number"] == student_b.admission_number

    # Cancel student_c's hold
    cancel_c = client.post(f"/api/v1/operations/library/holds/{hold_c_id}/cancel/", {}, format="json", **headers)
    assert cancel_c.status_code == 200
    assert cancel_c.data["data"]["status"] == BookHold.Status.CANCELLED

    # 4. Work-division RBAC for staff user
    staff_client = APIClient()
    staff_client.force_authenticate(user=phase5_env["staff_user"])
    assert staff_client.get("/api/v1/operations/library/search/", **headers).status_code == 403
    assert staff_client.get("/api/v1/operations/library/holds/", **headers).status_code == 403

    assign_staff_responsibility(
        school=school,
        actor_membership=phase5_env["m_admin"],
        target_membership=phase5_env["m_staff"],
        work_division=WorkDivision.LIBRARY,
        actions=["view", "create", "edit"],
    )
    assert staff_client.get("/api/v1/operations/library/search/", **headers).status_code == 200
    assert staff_client.get("/api/v1/operations/library/holds/", **headers).status_code == 200

    # 5. Branch isolation check
    other_branch = Branch.objects.create(school=school, code="SUB", name="Sub Campus", city="Hyderabad")
    branch_headers = {**headers, "HTTP_X_BRANCH_ID": str(other_branch.id)}
    assert client.get("/api/v1/operations/library/search/?q=BAR-PHY-001", **branch_headers).data["results"] == []
