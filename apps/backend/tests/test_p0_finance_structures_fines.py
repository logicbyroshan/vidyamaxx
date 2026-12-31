"""
P0 Closure Tests for Workstream A (Fees & Finance):
- Configurable Fee Structures (CRUD, server-side totals, archiving, bulk invoice generation, scholarships)
- Conservative Opt-in Late Fine Assessment (grace period, cap, cleared guard, idempotency, FeeTransaction + AuditEvent)
- Server-computed invoice creation (anti-spoofing)
- Transaction Ledger, Printable Receipt + DELETE immutability, CSV Export
- SCHOOL_EXECUTIVE class-scope, branch isolation, cross-school denial, and CoA write RBAC
"""

from datetime import date, timedelta
from decimal import Decimal
import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.permissions.services import CLASS_SCOPE_SUBMODULE
from core.users.models import Membership, UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.finance.models import (
    FeeReceipt,
    FeeStructure,
    FeeTransaction,
    ScholarshipGrant,
    StudentFeeInvoice,
)
from modules.students.models import Student
from platform_services.audit.models import AuditEvent


def _make_user(email: str, full_name: str) -> User:
    u = User.objects.create(
        email=email,
        full_name=full_name,
        is_verified=True,
        is_active=True,
    )
    u.set_unusable_password()
    u.save()
    return u


def _client(user: User, school: School, branch: Branch | None = None) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    c.credentials(**headers)
    return c


@pytest.fixture
def finance_p0_env(db):
    admin = _make_user("fin.admin@p0test.edu.in", "Principal Admin")
    exec_user = _make_user("fin.exec@p0test.edu.in", "Scoped Executive")
    other_admin = _make_user("other.admin@p0other.edu.in", "Other School Admin")

    tenant = CustomerTenant.objects.create(name="P0 Trust", slug="p0-trust", owner_user=admin)
    school = School.objects.create(tenant=tenant, name="P0 Academy", short_code="P0A", city="Delhi")
    branch_main = Branch.objects.create(school=school, code="MAIN", name="Main Campus", city="Delhi", is_primary=True)
    branch_east = Branch.objects.create(school=school, code="EAST", name="East Campus", city="Delhi", is_primary=False)

    other_tenant = CustomerTenant.objects.create(name="Other Trust", slug="other-p0-trust", owner_user=other_admin)
    other_school = School.objects.create(tenant=other_tenant, name="Other Academy", short_code="OTH", city="Noida")
    other_branch = Branch.objects.create(school=other_school, code="MAIN", name="Other Main", city="Noida", is_primary=True)

    Membership.objects.create(user=admin, tenant=tenant, school=school, default_branch=branch_main, user_type=UserType.SCHOOL_ADMIN)
    exec_membership = Membership.objects.create(
        user=exec_user,
        tenant=tenant,
        school=school,
        default_branch=branch_main,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )
    Membership.objects.create(
        user=other_admin,
        tenant=other_tenant,
        school=other_school,
        default_branch=other_branch,
        user_type=UserType.SCHOOL_ADMIN,
    )

    session = AcademicSession.objects.create(
        school=school,
        name="2026-2027",
        code="2026-27",
        start_date=date(2026, 4, 1),
        end_date=date(2027, 3, 31),
        is_current=True,
    )
    cls_10 = GradeClass.objects.create(school=school, code="CLS10", name="Class 10", numeric_grade=10)
    cls_9 = GradeClass.objects.create(school=school, code="CLS9", name="Class 9", numeric_grade=9)
    sec_10a = Section.objects.create(school=school, grade_class=cls_10, name="A", code="10-A")
    sec_9a = Section.objects.create(school=school, grade_class=cls_9, name="A", code="9-A")

    stu_10a = Student.objects.create(
        school=school,
        branch=branch_main,
        admission_number="ADM-10-001",
        full_name="Aarav Verma",
        current_academic_session=session,
        current_grade_class=cls_10,
        current_section=sec_10a,
        class_section_label="10-A",
        status=Student.Status.ACTIVE,
    )
    stu_10a_b2 = Student.objects.create(
        school=school,
        branch=branch_main,
        admission_number="ADM-10-002",
        full_name="Diya Nair",
        current_academic_session=session,
        current_grade_class=cls_10,
        current_section=sec_10a,
        class_section_label="10-A",
        status=Student.Status.ACTIVE,
    )
    stu_10_inactive = Student.objects.create(
        school=school,
        branch=branch_main,
        admission_number="ADM-10-999",
        full_name="Withdrawn Student",
        current_academic_session=session,
        current_grade_class=cls_10,
        current_section=sec_10a,
        class_section_label="10-A",
        status=Student.Status.WITHDRAWN,
    )
    stu_9a = Student.objects.create(
        school=school,
        branch=branch_main,
        admission_number="ADM-09-001",
        full_name="Rohan Kapoor",
        current_academic_session=session,
        current_grade_class=cls_9,
        current_section=sec_9a,
        class_section_label="9-A",
        status=Student.Status.ACTIVE,
    )
    stu_east = Student.objects.create(
        school=school,
        branch=branch_east,
        admission_number="ADM-EAST-001",
        full_name="East Campus Student",
        current_academic_session=session,
        current_grade_class=cls_10,
        current_section=sec_10a,
        class_section_label="10-A",
        status=Student.Status.ACTIVE,
    )

    return {
        "admin": admin,
        "exec_user": exec_user,
        "exec_membership": exec_membership,
        "other_admin": other_admin,
        "school": school,
        "other_school": other_school,
        "branch_main": branch_main,
        "branch_east": branch_east,
        "other_branch": other_branch,
        "session": session,
        "cls_10": cls_10,
        "cls_9": cls_9,
        "sec_10a": sec_10a,
        "sec_9a": sec_9a,
        "stu_10a": stu_10a,
        "stu_10a_b2": stu_10a_b2,
        "stu_10_inactive": stu_10_inactive,
        "stu_9a": stu_9a,
        "stu_east": stu_east,
    }


@pytest.mark.django_db
def test_fee_structure_crud_server_totals_archive_and_bulk_generation(finance_p0_env):
    env = finance_p0_env
    client = _client(env["admin"], env["school"], env["branch_main"])

    # 1. Create fee structure with custom heads + spoofed annual_total_inr (must be overridden server-side)
    res = client.post(
        "/api/v1/finance/structures/",
        {
            "name": "Class 10 Annual Plan",
            "structure_code": "CLS10-26",
            "grade_class": str(env["cls_10"].id),
            "academic_session": str(env["session"].id),
            "billing_frequency": "monthly",
            "due_day_of_month": 10,
            "base_tuition_inr": "48000.00",
            "lab_tech_fee_inr": "6000.00",
            "transport_fee_inr": "0.00",
            "library_fee_inr": "0.00",
            "fee_heads_json": [
                {"code": "EXAM", "label": "Exam Fee", "amount_inr": "6000.00"},
            ],
            "annual_total_inr": "1.00",  # spoof attempt
            "late_fine_enabled": True,
            "late_fine_grace_days": 5,
            "late_fine_type": "flat",
            "late_fine_amount_inr": "250.00",
            "late_fine_cap_inr": "500.00",
        },
        format="json",
    )
    assert res.status_code == 201
    struct = res.json()["data"]
    struct_id = struct["id"]
    assert Decimal(struct["annual_total_inr"]) == Decimal("60000.00")
    assert Decimal(struct["period_gross_inr"]) == Decimal("5000.00")
    assert struct["grade_class_label"] == "Class 10"

    # 2. Custom-only fee heads (omitted standard heads must default to 0.00, not 54000!)
    custom_only_res = client.post(
        "/api/v1/finance/structures/",
        {
            "name": "Class 9 Custom Only",
            "structure_code": "CLS9-CUST",
            "grade_class": str(env["cls_9"].id),
            "billing_frequency": "annual",
            "fee_heads_json": [{"code": "COMP", "label": "Composite", "amount_inr": "24000.00"}],
        },
        format="json",
    )
    assert custom_only_res.status_code == 201
    assert Decimal(custom_only_res.json()["data"]["annual_total_inr"]) == Decimal("24000.00")

    # 3. PATCH updates annual_total_inr server-side
    patch_res = client.patch(
        f"/api/v1/finance/structures/{struct_id}/",
        {"transport_fee_inr": "12000.00"},
        format="json",
    )
    assert patch_res.status_code == 200
    assert Decimal(patch_res.json()["data"]["annual_total_inr"]) == Decimal("72000.00")
    assert Decimal(patch_res.json()["data"]["period_gross_inr"]) == Decimal("6000.00")

    # 4. Create Active Disbursed scholarship for stu_10a + Pending scholarship for stu_10a_b2
    ScholarshipGrant.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        student=env["stu_10a"],
        admission_number=env["stu_10a"].admission_number,
        student_name=env["stu_10a"].full_name,
        scheme_name="Merit Grant",
        waiver_pct=50,
        waiver_amount_inr=Decimal("24000.00"),  # 2000/month
        status=ScholarshipGrant.Status.ACTIVE,
    )
    ScholarshipGrant.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        student=env["stu_10a_b2"],
        admission_number=env["stu_10a_b2"].admission_number,
        student_name=env["stu_10a_b2"].full_name,
        scheme_name="Pending Grant",
        waiver_pct=50,
        waiver_amount_inr=Decimal("24000.00"),
        status=ScholarshipGrant.Status.PENDING,
    )

    # 5. Bulk generate invoices for May 2026
    gen_res = client.post(
        f"/api/v1/finance/structures/{struct_id}/generate-invoices/",
        {"period_label": "May 2026", "due_date": "2026-05-10"},
        format="json",
    )
    assert gen_res.status_code == 201
    gen_data = gen_res.json()["data"]
    assert gen_data["created_count"] == 2  # stu_10a and stu_10a_b2 (skips withdrawn, class 9, and east branch)
    assert gen_data["skipped_count"] == 0

    inv_a = StudentFeeInvoice.objects.get(school=env["school"], student=env["stu_10a"], period_label="May 2026")
    inv_b = StudentFeeInvoice.objects.get(school=env["school"], student=env["stu_10a_b2"], period_label="May 2026")
    assert inv_a.fee_structure_id == env["stu_10a"].fee_invoices.first().fee_structure_id
    assert inv_a.academic_session_id == env["session"].id
    assert inv_a.due_date == date(2026, 5, 10)
    assert inv_a.gross_fee_inr == Decimal("6000.00")
    assert inv_a.scholarship_relief_inr == Decimal("2000.00")
    assert inv_a.net_assessed_fee_inr == Decimal("4000.00")
    # Pending scholarship must NOT be deducted
    assert inv_b.scholarship_relief_inr == Decimal("0.00")
    assert inv_b.net_assessed_fee_inr == Decimal("6000.00")

    # 6. Duplicate prevention for same (school, student, period_label)
    replay_gen = client.post(
        f"/api/v1/finance/structures/{struct_id}/generate-invoices/",
        {"period_label": "May 2026", "due_date": "2026-05-10"},
        format="json",
    )
    assert replay_gen.status_code == 200
    assert replay_gen.json()["data"]["created_count"] == 0
    assert replay_gen.json()["data"]["skipped_count"] == 2

    # 7. Archive via DELETE (soft-delete) and confirm invoice generation is blocked for archived structure
    del_res = client.delete(f"/api/v1/finance/structures/{struct_id}/")
    assert del_res.status_code == 200
    assert del_res.json()["data"]["is_active"] is False
    assert del_res.json()["data"]["archived_at"] is not None

    active_list = client.get("/api/v1/finance/structures/").json()["results"]
    assert all(row["id"] != struct_id for row in active_list)
    all_list = client.get("/api/v1/finance/structures/?include_archived=true").json()["results"]
    assert any(row["id"] == struct_id for row in all_list)

    arch_gen = client.post(
        f"/api/v1/finance/structures/{struct_id}/generate-invoices/",
        {"period_label": "June 2026"},
        format="json",
    )
    assert arch_gen.status_code == 409


@pytest.mark.django_db
def test_invoice_server_computation_and_late_fine_assessment_idempotency(finance_p0_env):
    env = finance_p0_env
    client = _client(env["admin"], env["school"], env["branch_main"])

    # 1. Spoofed paid_amount_inr & status on POST /invoices/ must be ignored/computed server-side
    spoof_res = client.post(
        "/api/v1/finance/invoices/",
        {
            "invoice_number": "INV-SPOOF-01",
            "student": str(env["stu_10a"].id),
            "admission_number": env["stu_10a"].admission_number,
            "student_name": env["stu_10a"].full_name,
            "class_section_label": "10-A",
            "gross_fee_inr": "10000.00",
            "scholarship_relief_inr": "2000.00",
            "net_assessed_fee_inr": "100.00",
            "paid_amount_inr": "10000.00",
            "due_amount_inr": "0.00",
            "status": "Cleared",
        },
        format="json",
    )
    assert spoof_res.status_code == 201
    inv_data = spoof_res.json()["data"]
    assert Decimal(inv_data["net_assessed_fee_inr"]) == Decimal("8000.00")
    assert Decimal(inv_data["paid_amount_inr"]) == Decimal("0.00")
    assert Decimal(inv_data["due_amount_inr"]) == Decimal("8000.00")
    assert inv_data["status"] == "Pending"

    # 2. Structure with daily late fine policy & cap
    structure = FeeStructure.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        grade_class=env["cls_10"],
        grade_class_label="Class 10",
        name="Late Fine Policy Structure",
        billing_frequency=FeeStructure.BillingFrequency.MONTHLY,
        late_fine_enabled=True,
        late_fine_grace_days=5,
        late_fine_type=FeeStructure.LateFineType.DAILY,
        late_fine_amount_inr=Decimal("50.00"),
        late_fine_cap_inr=Decimal("300.00"),
    )
    today = timezone.localdate()
    due_within_grace = today - timedelta(days=3)
    due_past_grace = today - timedelta(days=15)  # 10 days past grace -> 10 * 50 = 500, capped at 300

    inv_grace = StudentFeeInvoice.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        invoice_number="INV-GRACE-01",
        student=env["stu_10a"],
        fee_structure=structure,
        admission_number=env["stu_10a"].admission_number,
        student_name=env["stu_10a"].full_name,
        due_date=due_within_grace,
        gross_fee_inr=Decimal("5000.00"),
        net_assessed_fee_inr=Decimal("5000.00"),
        due_amount_inr=Decimal("5000.00"),
        status=StudentFeeInvoice.Status.PENDING,
    )
    # Within grace period -> rejected
    grace_err = client.post(
        f"/api/v1/finance/invoices/{inv_grace.id}/assess-late-fine/",
        {"idempotency_key": "FINE-GRACE-1"},
        format="json",
    )
    assert grace_err.status_code == 400
    assert grace_err.json()["code"] == "WITHIN_GRACE_PERIOD"

    # Past grace period with existing partial payment -> preserves receipt & paid_amount_inr, caps fine at 300
    inv_overdue = StudentFeeInvoice.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        invoice_number="INV-OVERDUE-01",
        student=env["stu_10a"],
        fee_structure=structure,
        admission_number=env["stu_10a"].admission_number,
        student_name=env["stu_10a"].full_name,
        due_date=due_past_grace,
        gross_fee_inr=Decimal("5000.00"),
        net_assessed_fee_inr=Decimal("5000.00"),
        due_amount_inr=Decimal("5000.00"),
        status=StudentFeeInvoice.Status.OVERDUE,
    )
    pay_res = client.post(
        "/api/v1/finance/collect/",
        {
            "invoice_id": str(inv_overdue.id),
            "receipt_number": "REC-PART-01",
            "amount_inr": "2000.00",
        },
        format="json",
    )
    assert pay_res.status_code == 201
    receipt_id = pay_res.json()["data"]["receipt"]["id"]

    # Explicit amount exceeding cap -> 400
    cap_err = client.post(
        f"/api/v1/finance/invoices/{inv_overdue.id}/assess-late-fine/",
        {"amount_inr": "400.00", "idempotency_key": "FINE-OVER-CAP"},
        format="json",
    )
    assert cap_err.status_code == 400
    assert cap_err.json()["code"] == "LATE_FINE_EXCEEDS_CAP"

    # Policy-driven assessment -> capped at 300.00
    fine_res = client.post(
        f"/api/v1/finance/invoices/{inv_overdue.id}/assess-late-fine/",
        {"idempotency_key": "FINE-CYCLE-01"},
        format="json",
    )
    assert fine_res.status_code == 201
    fine_payload = fine_res.json()["data"]
    assert fine_payload["idempotent_replay"] is False
    assert Decimal(fine_payload["invoice"]["late_fine_inr"]) == Decimal("300.00")
    assert Decimal(fine_payload["invoice"]["paid_amount_inr"]) == Decimal("2000.00")
    assert Decimal(fine_payload["invoice"]["due_amount_inr"]) == Decimal("3300.00")
    assert fine_payload["invoice"]["status"] == "Overdue"
    assert fine_payload["transaction"]["transaction_type"] == "DEBIT_LATE_FINE"
    assert fine_payload["transaction"]["receipt"] is None

    # Idempotent replay with same idempotency_key -> 200, no double charge!
    replay_res = client.post(
        f"/api/v1/finance/invoices/{inv_overdue.id}/assess-late-fine/",
        {"idempotency_key": "FINE-CYCLE-01"},
        format="json",
    )
    assert replay_res.status_code == 200
    assert replay_res.json()["data"]["idempotent_replay"] is True
    assert Decimal(replay_res.json()["data"]["invoice"]["late_fine_inr"]) == Decimal("300.00")
    assert Decimal(replay_res.json()["data"]["invoice"]["due_amount_inr"]) == Decimal("3300.00")

    # Audit event logged
    assert AuditEvent.objects.filter(
        school_id=env["school"].id, action="LATE_FINE_ASSESSED", target_id=str(inv_overdue.id)
    ).exists()

    # Clear the remaining 3300 -> status Cleared -> subsequent late fine must fail
    clear_res = client.post(
        "/api/v1/finance/collect/",
        {
            "invoice_id": str(inv_overdue.id),
            "receipt_number": "REC-CLEAR-02",
            "amount_inr": "3300.00",
        },
        format="json",
    )
    assert clear_res.status_code == 201
    assert clear_res.json()["data"]["invoice"]["status"] == "Cleared"

    cleared_fine_err = client.post(
        f"/api/v1/finance/invoices/{inv_overdue.id}/assess-late-fine/",
        {"amount_inr": "50.00", "force_overdue": True, "idempotency_key": "FINE-CLEARED"},
        format="json",
    )
    assert cleared_fine_err.status_code == 400
    assert cleared_fine_err.json()["code"] == "INVOICE_ALREADY_CLEARED"

    # Ledger, printable receipt, receipt delete 403, and CSV export
    ledger_res = client.get("/api/v1/finance/ledger/")
    assert ledger_res.status_code == 200
    ledger_rows = ledger_res.json()["results"]
    assert len(ledger_rows) >= 3
    assert any(r["transaction_type"] == "DEBIT_LATE_FINE" for r in ledger_rows)

    rec_get = client.get(f"/api/v1/finance/receipts/{receipt_id}/")
    assert rec_get.status_code == 200
    assert rec_get.json()["data"]["receipt"]["receipt_number"] == "REC-PART-01"
    assert rec_get.json()["data"]["school"]["name"] == "P0 Academy"

    rec_del = client.delete(f"/api/v1/finance/receipts/{receipt_id}/")
    assert rec_del.status_code == 403

    csv_res = client.get("/api/v1/finance/invoices/export/")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res["Content-Type"]
    assert "INV-OVERDUE-01" in csv_res.content.decode("utf-8")


@pytest.mark.django_db
def test_school_executive_class_branch_school_scope_and_coa_rbac(finance_p0_env):
    env = finance_p0_env

    # Restrict executive to Class 10 only
    StaffResponsibilityAssignment.objects.create(
        school=env["school"],
        membership=env["exec_membership"],
        work_division=WorkDivision.STUDENTS,
        submodule_code=CLASS_SCOPE_SUBMODULE,
        actions=["view"],
        grade_class_ids=[str(env["cls_10"].id)],
        section_ids=[],
    )

    inv_10 = StudentFeeInvoice.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        invoice_number="INV-EXEC-10",
        student=env["stu_10a"],
        admission_number=env["stu_10a"].admission_number,
        student_name=env["stu_10a"].full_name,
        class_section_label="10-A",
        due_date=timezone.localdate() - timedelta(days=10),
        gross_fee_inr=Decimal("5000.00"),
        net_assessed_fee_inr=Decimal("5000.00"),
        due_amount_inr=Decimal("5000.00"),
    )
    inv_9 = StudentFeeInvoice.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        invoice_number="INV-EXEC-09",
        student=env["stu_9a"],
        admission_number=env["stu_9a"].admission_number,
        student_name=env["stu_9a"].full_name,
        class_section_label="9-A",
        gross_fee_inr=Decimal("5000.00"),
        net_assessed_fee_inr=Decimal("5000.00"),
        due_amount_inr=Decimal("5000.00"),
    )
    inv_unassigned = StudentFeeInvoice.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        invoice_number="INV-EXEC-UNASSIGNED",
        student=None,
        admission_number="ADM-GHOST",
        student_name="Unassigned Student",
        gross_fee_inr=Decimal("5000.00"),
        net_assessed_fee_inr=Decimal("5000.00"),
        due_amount_inr=Decimal("5000.00"),
    )
    inv_east = StudentFeeInvoice.objects.create(
        school=env["school"],
        branch=env["branch_east"],
        invoice_number="INV-EXEC-EAST",
        student=env["stu_east"],
        admission_number=env["stu_east"].admission_number,
        student_name=env["stu_east"].full_name,
        class_section_label="10-A",
        gross_fee_inr=Decimal("5000.00"),
        net_assessed_fee_inr=Decimal("5000.00"),
        due_amount_inr=Decimal("5000.00"),
    )

    exec_client = _client(env["exec_user"], env["school"], env["branch_main"])

    # Executive only sees Class 10 in Main Campus (not Class 9, not unassigned, not East Campus)
    list_res = exec_client.get("/api/v1/finance/invoices/")
    assert list_res.status_code == 200
    visible_ids = {row["id"] for row in list_res.json()["results"]}
    assert str(inv_10.id) in visible_ids
    assert str(inv_9.id) not in visible_ids
    assert str(inv_unassigned.id) not in visible_ids
    assert str(inv_east.id) not in visible_ids

    # CSV export respects same scope
    csv_text = exec_client.get("/api/v1/finance/invoices/export/").content.decode("utf-8")
    assert "INV-EXEC-10" in csv_text
    assert "INV-EXEC-09" not in csv_text
    assert "INV-EXEC-EAST" not in csv_text

    # Executive CAN collect & assess late fine on Class 10 in Main Campus
    collect_10 = exec_client.post(
        "/api/v1/finance/collect/",
        {"invoice_id": str(inv_10.id), "receipt_number": "REC-EXEC-10", "amount_inr": "1000.00"},
        format="json",
    )
    assert collect_10.status_code == 201
    rec_10_id = collect_10.json()["data"]["receipt"]["id"]

    fine_10 = exec_client.post(
        f"/api/v1/finance/invoices/{inv_10.id}/assess-late-fine/",
        {"amount_inr": "100.00", "force_overdue": True, "idempotency_key": "EXEC-FINE-10"},
        format="json",
    )
    assert fine_10.status_code == 201

    # Executive CANNOT collect on Class 9, unassigned, or East Campus invoice
    assert (
        exec_client.post(
            "/api/v1/finance/collect/",
            {"invoice_id": str(inv_9.id), "receipt_number": "REC-EXEC-9", "amount_inr": "500.00"},
            format="json",
        ).status_code
        == 404
    )
    assert (
        exec_client.post(
            "/api/v1/finance/collect/",
            {"invoice_id": str(inv_unassigned.id), "receipt_number": "REC-EXEC-U", "amount_inr": "500.00"},
            format="json",
        ).status_code
        == 404
    )
    assert (
        exec_client.post(
            "/api/v1/finance/collect/",
            {"invoice_id": str(inv_east.id), "receipt_number": "REC-EXEC-E", "amount_inr": "500.00"},
            format="json",
        ).status_code
        == 404
    )

    # Executive CANNOT create invoice for Class 9 student (403)
    post_inv_9 = exec_client.post(
        "/api/v1/finance/invoices/",
        {
            "invoice_number": "INV-DENY-9",
            "student": str(env["stu_9a"].id),
            "admission_number": env["stu_9a"].admission_number,
            "student_name": env["stu_9a"].full_name,
            "gross_fee_inr": "3000.00",
        },
        format="json",
    )
    assert post_inv_9.status_code == 403

    # CoA: GET readable by executive, POST restricted strictly to SCHOOL_ADMIN (403 for executive, 201 for admin)
    assert exec_client.get("/api/v1/finance/accounts/").status_code == 200
    coa_deny = exec_client.post(
        "/api/v1/finance/accounts/",
        {
            "account_code": "INC-EXEC",
            "account_name": "Unauthorized CoA",
            "account_type": "INCOME",
            "balance_inr": "0.00",
        },
        format="json",
    )
    assert coa_deny.status_code == 403

    admin_client = _client(env["admin"], env["school"], env["branch_main"])
    coa_ok = admin_client.post(
        "/api/v1/finance/accounts/",
        {
            "account_code": "INC-ADMIN",
            "account_name": "Admin Tuition CoA",
            "account_type": "INCOME",
            "balance_inr": "0.00",
        },
        format="json",
    )
    assert coa_ok.status_code == 201

    # Cross-school isolation: other_admin cannot access school's invoices, receipts, or ledger
    other_client = _client(env["other_admin"], env["other_school"], env["other_branch"])
    assert other_client.get(f"/api/v1/finance/receipts/{rec_10_id}/").status_code == 404
    assert other_client.post(
        f"/api/v1/finance/invoices/{inv_10.id}/assess-late-fine/",
        {"amount_inr": "50.00", "force_overdue": True, "idempotency_key": "CROSS-SCHOOL"},
        format="json",
    ).status_code == 404
    assert other_client.get("/api/v1/finance/ledger/").json()["results"] == []

    # Cross-school header spoof with exec_user -> 403
    spoof_school_client = _client(env["exec_user"], env["other_school"])
    assert spoof_school_client.get("/api/v1/finance/invoices/").status_code == 403


@pytest.mark.django_db
def test_fee_student_lookup_finds_roll_and_hides_deleted_and_other_branches(finance_p0_env):
    env = finance_p0_env
    student = env["stu_10a"]
    student.current_roll_number = "ROLL-107"
    student.save(update_fields=["current_roll_number"])
    deleted_student = env["stu_10a_b2"]
    deleted_student.deleted_at = timezone.now()
    deleted_student.save(update_fields=["deleted_at"])

    client = _client(env["admin"], env["school"], env["branch_main"])
    url = "/api/v1/finance/students/lookup/"
    for search in (student.full_name, student.admission_number, student.current_roll_number):
        response = client.get(url, {"search": search})
        assert response.status_code == 200
        rows = response.json()["results"]
        assert [row["id"] for row in rows] == [str(student.id)]
        assert rows[0]["summary"]["invoice_count"] == 0

    assert client.get(url, {"search": deleted_student.admission_number}).json()["results"] == []
    assert client.get(url, {"search": env["stu_east"].admission_number}).json()["results"] == []


@pytest.mark.django_db
def test_fee_lookup_refreshes_after_executive_collection(finance_p0_env):
    env = finance_p0_env
    student = env["stu_10a"]
    StaffResponsibilityAssignment.objects.create(
        school=env["school"],
        membership=env["exec_membership"],
        work_division=WorkDivision.STUDENTS,
        submodule_code=CLASS_SCOPE_SUBMODULE,
        actions=["view"],
        grade_class_ids=[str(env["cls_10"].id)],
    )
    invoice = StudentFeeInvoice.objects.create(
        school=env["school"],
        branch=env["branch_main"],
        student=student,
        invoice_number="SYN-FEE-LOOKUP-1",
        admission_number=student.admission_number,
        student_name=student.full_name,
        gross_fee_inr=Decimal("500.00"),
        net_assessed_fee_inr=Decimal("500.00"),
        due_amount_inr=Decimal("500.00"),
    )
    lookup = "/api/v1/finance/students/lookup/"
    executive = _client(env["exec_user"], env["school"], env["branch_main"])
    rows = executive.get(lookup, {"search": student.admission_number}).json()["results"]
    assert rows[0]["summary"]["total_due_inr"] == "500.00"
    assert executive.get(lookup, {"search": env["stu_9a"].admission_number}).json()["results"] == []
    payload = {
        "invoice_id": str(invoice.id),
        "receipt_number": "SYN-FEE-R-1",
        "amount_inr": "125.00",
        "payment_mode": "Cash",
    }
    oversight = _client(env["admin"], env["school"], env["branch_main"])
    assert oversight.post("/api/v1/finance/collect/", payload, format="json").status_code == 403
    payment = executive.post("/api/v1/finance/collect/", payload, format="json")
    assert payment.status_code == 201
    receipt_id = payment.json()["data"]["receipt"]["id"]
    assert executive.get(f"/api/v1/finance/receipts/{receipt_id}/").status_code == 200
    updated = executive.get(lookup, {"search": student.admission_number}).json()["results"][0]
    assert updated["summary"]["total_due_inr"] == "375.00"
    assert updated["summary"]["total_paid_inr"] == "125.00"


@pytest.mark.django_db
def test_fee_collection_batch_rolls_back_and_replays(finance_p0_env):
    env = finance_p0_env
    student = env["stu_10a"]
    invoices = [
        StudentFeeInvoice.objects.create(
            school=env["school"],
            branch=env["branch_main"],
            student=student,
            invoice_number=f"SYN-BATCH-{index}",
            admission_number=student.admission_number,
            student_name=student.full_name,
            gross_fee_inr=Decimal("100.00"),
            net_assessed_fee_inr=Decimal("100.00"),
            due_amount_inr=Decimal("100.00"),
        )
        for index in (1, 2)
    ]
    payments = [
        {
            "invoice_id": str(invoice.id),
            "receipt_number": f"SYN-BATCH-R-{index}",
            "idempotency_key": f"synthetic-fee-batch:{index}",
            "amount_inr": amount,
            "payment_mode": "Cash",
        }
        for index, (invoice, amount) in enumerate(zip(invoices, ("100.00", "200.00")), 1)
    ]
    client = _client(env["exec_user"], env["school"], env["branch_main"])
    url = "/api/v1/finance/collect/"
    rejected = client.post(url, {"payments": payments}, format="json")
    assert rejected.status_code == 400
    assert not FeeReceipt.objects.filter(invoice__in=invoices).exists()
    assert all(
        invoice.paid_amount_inr == 0
        for invoice in StudentFeeInvoice.objects.filter(pk__in=[invoice.pk for invoice in invoices])
    )

    payments[1]["amount_inr"] = "100.00"
    accepted = client.post(url, {"payments": payments}, format="json")
    assert accepted.status_code == 201
    assert all(row["invoice"]["due_amount_inr"] == "0.00" for row in accepted.json()["data"])
    replayed = client.post(url, {"payments": payments}, format="json")
    assert replayed.status_code == 200
    assert all(row["idempotent_replay"] for row in replayed.json()["data"])
    assert FeeReceipt.objects.filter(invoice__in=invoices).count() == 2

    wrong_invoice = {**payments[0], "invoice_id": str(invoices[1].id)}
    rejected_replay = client.post(url, wrong_invoice, format="json")
    assert rejected_replay.status_code == 409
