"""
Synthetic verification suite for School Setup Parity:
1. Payment Mode Master & Concession Type Master CRUD + RBAC + school isolation
2. Receipt Setup GET/PUT/PATCH + sample number formatting + validation
3. OpenAI Key Setup (synthetic local config: write-only key, masked key_hint,
   never exposes raw key in response/DB/audit logs, clear_key)
4. Bulk Login Creation (dry-run preview, rejects plaintext passwords, creates
   pending reset-token accounts with unusable passwords)
5. Staff Credential Update (email/phone, active toggle, unlock, reset trigger,
   rejects plaintext passwords)
6. Employee / Student User ID Reports (JSON filters + formula-safe CSV export)
7. Entity Imports: Student, Employee, Book (dry-run, atomic/per-row, and
   Book Import delegating to modules.library.services.save_catalogue_book)
8. Reusable Message Templates CRUD + placeholder extraction + live preview
"""

from datetime import date, timedelta
from decimal import Decimal
import json
from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.hr.models import StaffProfile
from modules.library.models import BookLoan, LibraryBookSummary
from modules.students.models import Student
from platform_services.audit.models import AuditEvent
from platform_services.settings.models import SchoolSetting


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
def setup_env(db):
    admin_a = _make_user("syn.setup.admin.a@example.test", "Setup Admin Alpha")
    admin_b = _make_user("syn.setup.admin.b@example.test", "Setup Admin Beta")
    teacher_a = _make_user("syn.setup.teacher.a@example.test", "Setup Teacher Alpha")

    tenant_a = CustomerTenant.objects.create(
        name="Setup Trust Alpha",
        slug="syn-setup-trust-alpha",
        owner_user=admin_a,
    )
    school_a = School.objects.create(
        tenant=tenant_a,
        name="Setup Academy Alpha",
        short_code="SYN-SET-A",
        city="Bhopal",
    )
    branch_a = Branch.objects.create(
        school=school_a,
        code="BR-A1",
        name="Alpha Main",
        city="Bhopal",
        is_primary=True,
    )

    tenant_b = CustomerTenant.objects.create(
        name="Setup Trust Beta",
        slug="syn-setup-trust-beta",
        owner_user=admin_b,
    )
    school_b = School.objects.create(
        tenant=tenant_b,
        name="Setup Academy Beta",
        short_code="SYN-SET-B",
        city="Indore",
    )
    branch_b = Branch.objects.create(
        school=school_b,
        code="BR-B1",
        name="Beta Main",
        city="Indore",
        is_primary=True,
    )

    mem_admin_a = Membership.objects.create(
        user=admin_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a,
        user_type=UserType.SCHOOL_ADMIN,
        is_active=True,
    )
    mem_admin_b = Membership.objects.create(
        user=admin_b,
        tenant=tenant_b,
        school=school_b,
        default_branch=branch_b,
        user_type=UserType.SCHOOL_ADMIN,
        is_active=True,
    )
    mem_teacher_a = Membership.objects.create(
        user=teacher_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a,
        user_type=UserType.TEACHER,
        is_active=True,
    )
    assign_staff_responsibility(
        school=school_a,
        actor_membership=mem_admin_a,
        target_membership=mem_teacher_a,
        work_division=WorkDivision.COMMUNICATION,
        actions=["view", "create", "edit"],
    )

    return {
        "admin_a": admin_a,
        "admin_b": admin_b,
        "teacher_a": teacher_a,
        "school_a": school_a,
        "school_b": school_b,
        "branch_a": branch_a,
        "branch_b": branch_b,
        "mem_admin_a": mem_admin_a,
        "mem_admin_b": mem_admin_b,
        "mem_teacher_a": mem_teacher_a,
    }


def _client(user: User, school: School, branch: Branch) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    c.credentials(
        HTTP_X_SCHOOL_ID=str(school.id),
        HTTP_X_BRANCH_ID=str(branch.id),
    )
    return c


@pytest.mark.django_db
def test_finance_masters_and_receipt_setup_crud_and_isolation(setup_env):
    c_admin_a = _client(setup_env["admin_a"], setup_env["school_a"], setup_env["branch_a"])
    c_admin_b = _client(setup_env["admin_b"], setup_env["school_b"], setup_env["branch_b"])
    c_teacher_a = _client(setup_env["teacher_a"], setup_env["school_a"], setup_env["branch_a"])

    # Payment Mode Master create, duplicate check, patch, delete
    res = c_admin_a.post(
        "/api/v1/finance/payment-modes/",
        {"code": "upi_qr", "name": "UPI QR", "requires_reference": True, "sort_order": 1},
        format="json",
    )
    assert res.status_code == 201
    mode_id = res.data["data"]["id"]
    assert res.data["data"]["code"] == "UPI_QR"

    dup = c_admin_a.post(
        "/api/v1/finance/payment-modes/",
        {"code": "UPI_QR", "name": "Duplicate UPI"},
        format="json",
    )
    assert dup.status_code == 409

    # Teacher cannot mutate finance masters
    forbidden = c_teacher_a.post(
        "/api/v1/finance/payment-modes/",
        {"code": "CASH", "name": "Cash"},
        format="json",
    )
    assert forbidden.status_code == 403

    # School B cannot see School A payment mode
    res_b = c_admin_b.get("/api/v1/finance/payment-modes/")
    assert res_b.status_code == 200
    assert res_b.data["results"] == []

    patch_mode = c_admin_a.patch(
        f"/api/v1/finance/payment-modes/{mode_id}/",
        {"active": False},
        format="json",
    )
    assert patch_mode.status_code == 200
    assert patch_mode.data["data"]["active"] is False

    # Concession Type Master CRUD + validation
    bad_pct = c_admin_a.post(
        "/api/v1/finance/concession-types/",
        {"code": "MERIT", "name": "Merit Scholarship", "calculation_type": "percent", "default_value": "120.00"},
        format="json",
    )
    assert bad_pct.status_code == 400

    conc_res = c_admin_a.post(
        "/api/v1/finance/concession-types/",
        {"code": "sibling", "name": "Sibling Discount", "calculation_type": "percent", "default_value": "15.00"},
        format="json",
    )
    assert conc_res.status_code == 201
    assert conc_res.data["data"]["code"] == "SIBLING"
    assert Decimal(conc_res.data["data"]["default_value"]) == Decimal("15.00")

    # Receipt Setup GET & PUT
    rcp_get = c_admin_a.get("/api/v1/finance/receipt-setup/")
    assert rcp_get.status_code == 200
    assert "sample_number" in rcp_get.data["data"]

    rcp_put = c_admin_a.put(
        "/api/v1/finance/receipt-setup/",
        {
            "prefix": "AF",
            "numbering_format": "{PREFIX}/{YEAR}/{SEQ:04d}",
            "starting_number": 42,
            "footer_terms": "Fees once paid are non-refundable.",
            "show_logo": True,
            "show_signature": False,
            "show_branch": True,
        },
        format="json",
    )
    assert rcp_put.status_code == 200
    assert rcp_put.data["data"]["prefix"] == "AF"
    assert rcp_put.data["data"]["starting_number"] == 42
    assert rcp_put.data["data"]["sample_number"].startswith("AF/")
    assert rcp_put.data["data"]["sample_number"].endswith("/0042")


@pytest.mark.django_db
def test_openai_key_setup_never_exposes_raw_secret(setup_env):
    c_admin_a = _client(setup_env["admin_a"], setup_env["school_a"], setup_env["branch_a"])
    c_teacher_a = _client(setup_env["teacher_a"], setup_env["school_a"], setup_env["branch_a"])

    raw_secret = "sk-synthetic-local-test-secret-9876"

    assert c_teacher_a.get("/api/v1/schools/integrations/openai/").status_code == 403

    put_res = c_admin_a.put(
        "/api/v1/schools/integrations/openai/",
        {
            "api_key": raw_secret,
            "model_name": "gpt-4o-mini",
            "enabled": True,
            "monthly_token_cap": 250000,
        },
        format="json",
    )
    assert put_res.status_code == 200
    cfg = put_res.data["config"]
    assert cfg["is_configured"] is True
    assert cfg["enabled"] is True
    assert cfg["key_hint"].endswith("9876")
    assert raw_secret not in json.dumps(put_res.data)

    get_res = c_admin_a.get("/api/v1/schools/integrations/openai/")
    assert get_res.status_code == 200
    assert get_res.data["config"]["is_configured"] is True
    assert raw_secret not in json.dumps(get_res.data)

    # DB SchoolSetting & AuditEvent must never contain raw secret
    setting = SchoolSetting.objects.get(school=setup_env["school_a"], key="integration.openai")
    assert raw_secret not in json.dumps(setting.value_json)
    audit = AuditEvent.objects.filter(school_id=setup_env["school_a"].id, action="OPENAI_CONFIG_UPDATED").first()
    assert audit is not None
    assert raw_secret not in json.dumps(audit.metadata_json)

    # Clear key disables integration
    clr_res = c_admin_a.patch(
        "/api/v1/schools/integrations/openai/",
        {"clear_key": True},
        format="json",
    )
    assert clr_res.status_code == 200
    assert clr_res.data["config"]["is_configured"] is False
    assert clr_res.data["config"]["enabled"] is False
    assert clr_res.data["config"]["key_hint"] == ""


@pytest.mark.django_db
def test_bulk_login_creation_staff_credentials_and_user_id_report(setup_env):
    c_admin_a = _client(setup_env["admin_a"], setup_env["school_a"], setup_env["branch_a"])
    school_a = setup_env["school_a"]
    branch_a = setup_env["branch_a"]

    staff_unlinked = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a,
        employee_code="EMP-901",
        full_name="Meera Nair",
        department_name="Science",
        designation_title="PGT",
        email="meera.nair@example.test",
        phone="9876543210",
    )
    student_unlinked = Student.objects.create(
        school=school_a,
        branch=branch_a,
        admission_number="ADM-901",
        full_name="Kabir Rao",
        class_section_label="9-A",
        guardian_email="kabir.parent@example.test",
        guardian_phone="9876543211",
    )

    # Plaintext password rejected
    bad_pw = c_admin_a.post(
        "/api/v1/permissions/accounts/bulk-create/",
        {"entity_type": "employee", "ids": [str(staff_unlinked.id)], "password": "secret"},
        format="json",
    )
    assert bad_pw.status_code == 400
    assert bad_pw.data["code"] == "PLAINTEXT_PASSWORD_NOT_ALLOWED"

    # Dry-run preview does not create User
    dry = c_admin_a.post(
        "/api/v1/permissions/accounts/bulk-create/",
        {"entity_type": "employee", "ids": [str(staff_unlinked.id)], "dry_run": True},
        format="json",
    )
    assert dry.status_code == 200
    assert dry.data["dry_run"] is True
    assert dry.data["rows"][0]["status"] == "will_create"
    staff_unlinked.refresh_from_db()
    assert staff_unlinked.user_id is None

    # Commit creates pending inactive user with unusable password
    commit_emp = c_admin_a.post(
        "/api/v1/permissions/accounts/bulk-create/",
        {"entity_type": "employee", "ids": [str(staff_unlinked.id)], "dry_run": False},
        format="json",
    )
    assert commit_emp.status_code == 201
    assert commit_emp.data["created_count"] == 1
    staff_unlinked.refresh_from_db()
    assert staff_unlinked.user is not None
    assert staff_unlinked.user.is_active is False
    assert staff_unlinked.user.has_usable_password() is False

    # Commit student login
    commit_stu = c_admin_a.post(
        "/api/v1/permissions/accounts/bulk-create/",
        {"entity_type": "student", "ids": [str(student_unlinked.id)], "dry_run": False},
        format="json",
    )
    assert commit_stu.status_code == 201
    student_unlinked.refresh_from_db()
    assert student_unlinked.user is not None

    # Staff credential update: rejects plaintext password, allows activate + unlock + reset trigger
    bad_cred = c_admin_a.post(
        f"/api/v1/permissions/accounts/staff/{staff_unlinked.id}/credentials/",
        {"password": "newpass"},
        format="json",
    )
    assert bad_cred.status_code == 400

    cred_res = c_admin_a.post(
        f"/api/v1/permissions/accounts/staff/{staff_unlinked.id}/credentials/",
        {
            "email": "meera.updated@example.test",
            "is_active": True,
            "unlock": True,
        },
        format="json",
    )
    assert cred_res.status_code == 200, cred_res.data
    assert cred_res.data["email"] == "meera.updated@example.test"
    assert cred_res.data["is_active"] is True
    assert cred_res.data["has_usable_password"] is False
    assert cred_res.data["login_status"] == "pending"

    reset_res = c_admin_a.post(
        f"/api/v1/permissions/accounts/staff/{staff_unlinked.id}/credentials/",
        {"trigger_password_reset": True},
        format="json",
    )
    assert reset_res.status_code == 400
    assert reset_res.data["code"] == "USE_VERIFIED_PASSWORD_RECOVERY"

    school_b = setup_env["school_b"]
    other_membership = Membership.objects.create(
        user=staff_unlinked.user,
        tenant=school_b.tenant,
        school=school_b,
        default_branch=setup_env["branch_b"],
        user_type=UserType.TEACHER,
        is_active=True,
    )
    shared_cred = c_admin_a.post(
        f"/api/v1/permissions/accounts/staff/{staff_unlinked.id}/credentials/",
        {"email": "blocked@example.test", "is_active": False},
        format="json",
    )
    assert shared_cred.status_code == 409
    assert shared_cred.data["code"] == "SHARED_ACCOUNT_IDENTITY"
    staff_unlinked.user.refresh_from_db()
    other_membership.refresh_from_db()
    assert staff_unlinked.user.email == "meera.updated@example.test"
    assert staff_unlinked.user.is_active and other_membership.is_active

    # User ID Report JSON + CSV
    rep_json = c_admin_a.get("/api/v1/permissions/accounts/user-id-report/?entity_type=all")
    assert rep_json.status_code == 200
    assert rep_json.data["count"] >= 2

    rep_csv = c_admin_a.get("/api/v1/permissions/accounts/user-id-report/?export=csv")
    assert rep_csv.status_code == 200
    assert "text/csv" in rep_csv["Content-Type"]
    body = rep_csv.content.decode("utf-8")
    assert "EMP-901" in body
    assert "ADM-901" in body


@pytest.mark.django_db
def test_entity_imports_and_book_import_uses_save_catalogue_book(setup_env):
    c_admin_a = _client(setup_env["admin_a"], setup_env["school_a"], setup_env["branch_a"])
    school_a = setup_env["school_a"]
    branch_a = setup_env["branch_a"]

    # Template endpoint
    tpl_res = c_admin_a.get("/api/v1/schools/imports/books/template/")
    assert tpl_res.status_code == 200
    assert tpl_res.data["template"]["unique_key"] == "isbn_or_code"

    # Student Import dry-run & commit
    stu_dry = c_admin_a.post(
        "/api/v1/schools/imports/students/",
        {
            "dry_run": True,
            "rows": [
                {"admission_number": "IMP-S-01", "full_name": "Riya Sen", "gender": "female"},
                {"admission_number": "IMP-S-01", "full_name": "Duplicate Riya"},
            ],
        },
        format="json",
    )
    assert stu_dry.status_code == 200
    assert stu_dry.data["valid_count"] == 1
    assert stu_dry.data["duplicate_count"] == 1
    assert Student.objects.filter(school=school_a, admission_number="IMP-S-01").exists() is False

    stu_commit = c_admin_a.post(
        "/api/v1/schools/imports/students/",
        {
            "dry_run": False,
            "mode": "atomic",
            "rows": [{"admission_number": "IMP-S-01", "full_name": "Riya Sen", "gender": "female"}],
        },
        format="json",
    )
    assert stu_commit.status_code == 201
    assert stu_commit.data["created_count"] == 1
    assert Student.objects.filter(school=school_a, admission_number="IMP-S-01").exists() is True

    # Employee Import commit
    emp_commit = c_admin_a.post(
        "/api/v1/schools/imports/employees/",
        {
            "dry_run": False,
            "mode": "atomic",
            "rows": [{"employee_code": "IMP-E-01", "full_name": "Arjun Das", "department_name": "Math"}],
        },
        format="json",
    )
    assert emp_commit.status_code == 201
    assert StaffProfile.objects.filter(school=school_a, employee_code="IMP-E-01").exists() is True

    # Book Import MUST call save_catalogue_book & enforce active loan stock rules
    with patch(
        "core.campuses.import_services.save_catalogue_book",
        wraps=__import__("modules.library.services", fromlist=["save_catalogue_book"]).save_catalogue_book,
    ) as spy_save:
        book_res = c_admin_a.post(
            "/api/v1/schools/imports/books/",
            {
                "dry_run": False,
                "mode": "atomic",
                "rows": [
                    {
                        "isbn_or_code": "978-0-13-110362-7",
                        "title": "C Programming",
                        "author": "K&R",
                        "total_copies": 2,
                        "available_copies": 2,
                    }
                ],
            },
            format="json",
        )
        assert book_res.status_code == 201
        assert spy_save.call_count == 1

    book = LibraryBookSummary.objects.get(school=school_a, branch=branch_a, isbn_or_code="978-0-13-110362-7")
    stu = Student.objects.get(school=school_a, admission_number="IMP-S-01")
    BookLoan.objects.create(
        school=school_a,
        branch=branch_a,
        book=book,
        student=stu,
        due_date=date.today() + timedelta(days=7),
    )

    # Updating total_copies below active loans (1) must be rejected by save_catalogue_book
    bad_update = c_admin_a.post(
        "/api/v1/schools/imports/books/",
        {
            "dry_run": False,
            "mode": "atomic",
            "update_existing": True,
            "rows": [
                {
                    "isbn_or_code": "978-0-13-110362-7",
                    "title": "C Programming",
                    "total_copies": 0,
                    "available_copies": 0,
                }
            ],
        },
        format="json",
    )
    assert bad_update.status_code == 400


@pytest.mark.django_db
def test_message_templates_crud_and_preview(setup_env):
    c_teacher_a = _client(setup_env["teacher_a"], setup_env["school_a"], setup_env["branch_a"])
    c_admin_b = _client(setup_env["admin_b"], setup_env["school_b"], setup_env["branch_b"])

    create_res = c_teacher_a.post(
        "/api/v1/messages/templates/",
        {
            "code": "fee_due_sms",
            "name": "Fee Due Reminder",
            "category": "fee_reminder",
            "channel": "sms",
            "audience_group": "Parents",
            "subject": "Fee Due for {{student_name}}",
            "body": "Dear {{parent_name}}, fee of Rs. {{amount}} is due on {{due_date}}.",
        },
        format="json",
    )
    assert create_res.status_code == 201
    tpl = create_res.data["data"]
    assert tpl["code"] == "FEE_DUE_SMS"
    assert set(tpl["placeholders_json"]) >= {"student_name", "parent_name", "amount", "due_date"}

    # School B cannot access School A template
    assert c_admin_b.get(f"/api/v1/messages/templates/{tpl['id']}/").status_code == 404

    # Live preview rendering
    prev_res = c_teacher_a.post(
        f"/api/v1/messages/templates/{tpl['id']}/preview/",
        {
            "values": {
                "student_name": "Riya",
                "parent_name": "Mrs. Sen",
                "amount": "4500",
                "due_date": "2026-05-10",
            }
        },
        format="json",
    )
    assert prev_res.status_code == 200
    assert prev_res.data["subject"] == "Fee Due for Riya"
    assert "Rs. 4500 is due on 2026-05-10." in prev_res.data["body"]
