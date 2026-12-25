"""
Integration tests for Double-Entry Accounting (Chart of Accounts, Journal Entries,
Reversals, General Ledger, Trial Balance, School Admin RBAC, and School/Branch Scoping).
"""

from datetime import date
from decimal import Decimal
import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType
from modules.accounting.models import ChartOfAccount


BASE_URL = "/api/v1/accounting/"


@pytest.fixture
def accounting_env(db):
    """Generic multi-school, multi-branch fixture using force_authenticate (no passwords)."""
    admin_a = User.objects.create(
        full_name="School Admin A",
        email="acct.admin.a@example.invalid",
        is_verified=True,
    )
    staff_a = User.objects.create(
        full_name="Staff Member A",
        email="acct.staff.a@example.invalid",
        is_verified=True,
    )
    exec_a = User.objects.create(
        full_name="School Executive A",
        email="acct.exec.a@example.invalid",
        is_verified=True,
    )
    parent_a = User.objects.create(
        full_name="Parent User A",
        email="acct.parent.a@example.invalid",
        is_verified=True,
    )
    super_admin = User.objects.create(
        full_name="Platform Owner",
        email="acct.owner@example.invalid",
        is_verified=True,
    )
    admin_b = User.objects.create(
        full_name="School Admin B",
        email="acct.admin.b@example.invalid",
        is_verified=True,
    )

    tenant_a = CustomerTenant.objects.create(
        name="Alpha Education Trust",
        slug="alpha-acct-trust",
        owner_user=super_admin,
        contact_email="trust.a@example.invalid",
    )
    school_a = School.objects.create(
        tenant=tenant_a,
        name="Alpha Academy",
        short_code="ACCT-A1",
    )
    branch_a1 = Branch.objects.create(
        school=school_a,
        code="BR-A1",
        name="Alpha Main Campus",
        is_primary=True,
    )
    branch_a2 = Branch.objects.create(
        school=school_a,
        code="BR-A2",
        name="Alpha North Campus",
        is_primary=False,
    )

    tenant_b = CustomerTenant.objects.create(
        name="Beta Education Trust",
        slug="beta-acct-trust",
        contact_email="trust.b@example.invalid",
    )
    school_b = School.objects.create(
        tenant=tenant_b,
        name="Beta Academy",
        short_code="ACCT-B1",
    )
    branch_b1 = Branch.objects.create(
        school=school_b,
        code="BR-B1",
        name="Beta Main Campus",
        is_primary=True,
    )

    Membership.objects.create(
        user=admin_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_ADMIN,
    )
    Membership.objects.create(
        user=staff_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )
    Membership.objects.create(
        user=exec_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )
    Membership.objects.create(
        user=parent_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    Membership.objects.create(
        user=super_admin,
        tenant=tenant_a,
        school=None,
        user_type=UserType.PLATFORM_ADMIN,
    )
    Membership.objects.create(
        user=admin_b,
        tenant=tenant_b,
        school=school_b,
        default_branch=branch_b1,
        user_type=UserType.SCHOOL_ADMIN,
    )

    headers_a1 = {
        "HTTP_X_SCHOOL_ID": str(school_a.id),
        "HTTP_X_BRANCH_ID": str(branch_a1.id),
    }
    headers_a2 = {
        "HTTP_X_SCHOOL_ID": str(school_a.id),
        "HTTP_X_BRANCH_ID": str(branch_a2.id),
    }
    headers_b1 = {
        "HTTP_X_SCHOOL_ID": str(school_b.id),
        "HTTP_X_BRANCH_ID": str(branch_b1.id),
    }

    client = APIClient()
    client.force_authenticate(user=admin_a)

    return {
        "client": client,
        "admin_a": admin_a,
        "staff_a": staff_a,
        "exec_a": exec_a,
        "parent_a": parent_a,
        "super_admin": super_admin,
        "admin_b": admin_b,
        "school_a": school_a,
        "school_b": school_b,
        "branch_a1": branch_a1,
        "branch_a2": branch_a2,
        "branch_b1": branch_b1,
        "headers_a1": headers_a1,
        "headers_a2": headers_a2,
        "headers_b1": headers_b1,
    }


def _create_account(client, headers, code, name, account_type):
    res = client.post(
        f"{BASE_URL}accounts/",
        {
            "account_code": code,
            "account_name": name,
            "account_type": account_type,
        },
        format="json",
        **headers,
    )
    assert res.status_code == 201, res.data
    return res.data


@pytest.mark.django_db
def test_double_entry_journal_ledger_trial_balance_and_reversal(accounting_env):
    client = accounting_env["client"]
    h1 = accounting_env["headers_a1"]

    cash = _create_account(client, h1, "1001", "Cash in Hand", "ASSET")
    tuition = _create_account(client, h1, "4001", "Tuition Fee Income", "INCOME")
    supplies = _create_account(client, h1, "5001", "Lab Supplies Expense", "EXPENSE")

    # Duplicate account code in same school returns 409
    dup = client.post(
        f"{BASE_URL}accounts/",
        {"account_code": "1001", "account_name": "Duplicate Cash", "account_type": "ASSET"},
        format="json",
        **h1,
    )
    assert dup.status_code == 409

    # 1. Post balanced entry: Dr Cash 10000.00 / Cr Tuition 10000.00
    je1 = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-01",
            "description": "Term 1 Tuition Collection",
            "reference": "RCPT-001",
            "lines": [
                {"account_id": cash["id"], "debit_inr": "10000.00", "credit_inr": "0.00"},
                {"account_id": tuition["id"], "debit_inr": "0.00", "credit_inr": "10000.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert je1.status_code == 201, je1.data
    assert je1.data["status"] == "POSTED"
    assert je1.data["total_debit_inr"] == "10000.00"
    assert je1.data["total_credit_inr"] == "10000.00"
    assert len(je1.data["lines"]) == 2

    # 2. Post second balanced entry: Dr Lab Supplies 2500.00 / Cr Cash 2500.00
    je2 = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-05",
            "description": "Chemistry Lab Purchase",
            "reference": "VCH-012",
            "lines": [
                {"account_id": supplies["id"], "debit_inr": "2500.00", "credit_inr": "0.00"},
                {"account_id": cash["id"], "debit_inr": "0.00", "credit_inr": "2500.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert je2.status_code == 201, je2.data

    # Verify ChartOfAccount running balances
    assert ChartOfAccount.objects.get(pk=cash["id"]).balance_inr == Decimal("7500.00")
    assert ChartOfAccount.objects.get(pk=tuition["id"]).balance_inr == Decimal("10000.00")
    assert ChartOfAccount.objects.get(pk=supplies["id"]).balance_inr == Decimal("2500.00")

    # 3. Verify General Ledger with running balance & date window
    ledger_all = client.get(f"{BASE_URL}ledger/{cash['id']}/", **h1)
    assert ledger_all.status_code == 200
    assert ledger_all.data["opening_balance_inr"] == "0.00"
    assert ledger_all.data["total_debit_inr"] == "10000.00"
    assert ledger_all.data["total_credit_inr"] == "2500.00"
    assert ledger_all.data["closing_balance_inr"] == "7500.00"
    assert [row["running_balance_inr"] for row in ledger_all.data["entries"]] == [
        "10000.00",
        "7500.00",
    ]

    ledger_window = client.get(
        f"{BASE_URL}ledger/?account_id={cash['id']}&date_from=2026-04-03&date_to=2026-04-10",
        **h1,
    )
    assert ledger_window.status_code == 200
    assert ledger_window.data["opening_balance_inr"] == "10000.00"
    assert ledger_window.data["closing_balance_inr"] == "7500.00"
    assert len(ledger_window.data["entries"]) == 1

    # 4. Verify Trial Balance is balanced
    tb = client.get(f"{BASE_URL}trial-balance/", **h1)
    assert tb.status_code == 200
    assert tb.data["totals"]["is_balanced"] is True
    assert tb.data["totals"]["total_debit_inr"] == "12500.00"
    assert tb.data["totals"]["total_credit_inr"] == "12500.00"
    assert tb.data["totals"]["net_debit_inr"] == "10000.00"
    assert tb.data["totals"]["net_credit_inr"] == "10000.00"

    # Verify as_of filter excludes April 5 entry
    tb_as_of = client.get(f"{BASE_URL}trial-balance/?as_of=2026-04-02", **h1)
    assert tb_as_of.status_code == 200
    assert tb_as_of.data["totals"]["is_balanced"] is True
    assert tb_as_of.data["totals"]["total_debit_inr"] == "10000.00"
    assert tb_as_of.data["totals"]["total_credit_inr"] == "10000.00"

    # 5. Reverse je2 (cannot reverse earlier than entry date, cannot omit reason)
    bad_rev_reason = client.post(
        f"{BASE_URL}entries/{je2.data['id']}/reverse/",
        {"reason": "   "},
        format="json",
        **h1,
    )
    assert bad_rev_reason.status_code == 400

    bad_rev_date = client.post(
        f"{BASE_URL}entries/{je2.data['id']}/reverse/",
        {"reason": "Wrong date", "reversal_date": "2026-04-04"},
        format="json",
        **h1,
    )
    assert bad_rev_date.status_code == 400

    rev = client.post(
        f"{BASE_URL}entries/{je2.data['id']}/reverse/",
        {"reason": "Duplicate purchase voucher", "reversal_date": "2026-04-06"},
        format="json",
        **h1,
    )
    assert rev.status_code == 201, rev.data
    assert rev.data["original_entry"]["status"] == "REVERSED"
    assert rev.data["original_entry"]["reversal_entry_id"] == rev.data["reversal_entry"]["id"]
    assert rev.data["reversal_entry"]["is_reversal"] is True
    assert rev.data["reversal_entry"]["reversed_entry_id"] == je2.data["id"]

    # Balances restored after reversal
    assert ChartOfAccount.objects.get(pk=cash["id"]).balance_inr == Decimal("10000.00")
    assert ChartOfAccount.objects.get(pk=supplies["id"]).balance_inr == Decimal("0.00")

    # Trial balance still balanced after reversal
    tb_after = client.get(f"{BASE_URL}trial-balance/", **h1)
    assert tb_after.status_code == 200
    assert tb_after.data["totals"]["is_balanced"] is True
    assert tb_after.data["totals"]["net_debit_inr"] == "10000.00"
    assert tb_after.data["totals"]["net_credit_inr"] == "10000.00"

    # Double reversal blocked (409)
    double_rev = client.post(
        f"{BASE_URL}entries/{je2.data['id']}/reverse/",
        {"reason": "Second attempt"},
        format="json",
        **h1,
    )
    assert double_rev.status_code == 409

    # Reversing a reversal entry blocked (409)
    rev_of_rev = client.post(
        f"{BASE_URL}entries/{rev.data['reversal_entry']['id']}/reverse/",
        {"reason": "Reverse the reversal"},
        format="json",
        **h1,
    )
    assert rev_of_rev.status_code == 409


@pytest.mark.django_db
def test_journal_validation_rules(accounting_env):
    client = accounting_env["client"]
    h1 = accounting_env["headers_a1"]

    cash = _create_account(client, h1, "1010", "Petty Cash", "ASSET")
    income = _create_account(client, h1, "4010", "Admission Fee", "INCOME")

    # Unbalanced entry rejected
    unbalanced = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-10",
            "description": "Unbalanced test",
            "lines": [
                {"account_id": cash["id"], "debit_inr": "500.00", "credit_inr": "0.00"},
                {"account_id": income["id"], "debit_inr": "0.00", "credit_inr": "450.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert unbalanced.status_code == 400

    # Single line rejected
    single_line = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-10",
            "description": "Single line",
            "lines": [
                {"account_id": cash["id"], "debit_inr": "500.00", "credit_inr": "0.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert single_line.status_code == 400

    # Both debit and credit on same line rejected
    both_sides = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-10",
            "description": "Both sides",
            "lines": [
                {"account_id": cash["id"], "debit_inr": "500.00", "credit_inr": "500.00"},
                {"account_id": income["id"], "debit_inr": "0.00", "credit_inr": "500.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert both_sides.status_code == 400

    # Zero line rejected
    zero_line = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-10",
            "description": "Zero line",
            "lines": [
                {"account_id": cash["id"], "debit_inr": "0.00", "credit_inr": "0.00"},
                {"account_id": income["id"], "debit_inr": "0.00", "credit_inr": "0.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert zero_line.status_code == 400

    # Negative amount rejected
    negative = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-10",
            "description": "Negative",
            "lines": [
                {"account_id": cash["id"], "debit_inr": "-100.00", "credit_inr": "0.00"},
                {"account_id": income["id"], "debit_inr": "0.00", "credit_inr": "-100.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert negative.status_code == 400

    # Same account on both lines rejected
    same_account = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-10",
            "description": "Same account",
            "lines": [
                {"account_id": cash["id"], "debit_inr": "100.00", "credit_inr": "0.00"},
                {"account_id": cash["id"], "debit_inr": "0.00", "credit_inr": "100.00"},
            ],
        },
        format="json",
        **h1,
    )
    assert same_account.status_code == 400


@pytest.mark.django_db
def test_school_admin_only_and_school_branch_isolation(accounting_env):
    client = accounting_env["client"]
    h_a1 = accounting_env["headers_a1"]
    h_a2 = accounting_env["headers_a2"]
    h_b1 = accounting_env["headers_b1"]

    # Create accounts & entry in School A Branch 1
    cash_a1 = _create_account(client, h_a1, "1101", "Branch 1 Cash", "ASSET")
    inc_a1 = _create_account(client, h_a1, "4101", "Branch 1 Fees", "INCOME")
    je_a1 = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": str(date(2026, 4, 15)),
            "description": "Branch 1 Fee Receipt",
            "lines": [
                {"account_id": cash_a1["id"], "debit_inr": "3000.00", "credit_inr": "0.00"},
                {"account_id": inc_a1["id"], "debit_inr": "0.00", "credit_inr": "3000.00"},
            ],
        },
        format="json",
        **h_a1,
    )
    assert je_a1.status_code == 201

    # Switch to School A Branch 2 (same school, different branch)
    assert client.get(f"{BASE_URL}accounts/", **h_a2).data["results"] == []
    assert client.get(f"{BASE_URL}entries/", **h_a2).data["results"] == []
    assert client.get(f"{BASE_URL}entries/{je_a1.data['id']}/", **h_a2).status_code == 404
    assert client.get(f"{BASE_URL}ledger/{cash_a1['id']}/", **h_a2).status_code == 404
    assert (
        client.post(
            f"{BASE_URL}entries/{je_a1.data['id']}/reverse/",
            {"reason": "Cross-branch reversal attempt"},
            format="json",
            **h_a2,
        ).status_code
        == 404
    )

    # Branch 2 cannot post using Branch 1 accounts
    cash_a2 = _create_account(client, h_a2, "1201", "Branch 2 Cash", "ASSET")
    cross_branch_post = client.post(
        f"{BASE_URL}entries/",
        {
            "entry_date": "2026-04-16",
            "description": "Cross branch posting",
            "lines": [
                {"account_id": cash_a2["id"], "debit_inr": "500.00", "credit_inr": "0.00"},
                {"account_id": inc_a1["id"], "debit_inr": "0.00", "credit_inr": "500.00"},
            ],
        },
        format="json",
        **h_a2,
    )
    assert cross_branch_post.status_code == 400

    # Branch 2 trial balance has 0 totals (isolated from Branch 1)
    tb_a2 = client.get(f"{BASE_URL}trial-balance/", **h_a2)
    assert tb_a2.status_code == 200
    assert tb_a2.data["totals"]["total_debit_inr"] == "0.00"

    # Switch to School B admin: isolated from School A
    client.force_authenticate(user=accounting_env["admin_b"])
    assert client.get(f"{BASE_URL}accounts/", **h_b1).data["results"] == []
    assert client.get(f"{BASE_URL}entries/{je_a1.data['id']}/", **h_b1).status_code == 404
    # School B admin trying to access School A headers -> 403
    assert client.get(f"{BASE_URL}accounts/", **h_a1).status_code == 403

    # Non-school-admin roles strictly denied (403)
    for denied_user in (
        accounting_env["staff_a"],
        accounting_env["exec_a"],
        accounting_env["parent_a"],
        accounting_env["super_admin"],
    ):
        client.force_authenticate(user=denied_user)
        for endpoint in (
            f"{BASE_URL}accounts/",
            f"{BASE_URL}entries/",
            f"{BASE_URL}ledger/{cash_a1['id']}/",
            f"{BASE_URL}trial-balance/",
        ):
            assert client.get(endpoint, **h_a1).status_code == 403

    # Unauthenticated request denied (401/403)
    client.force_authenticate(user=None)
    assert client.get(f"{BASE_URL}accounts/", **h_a1).status_code in (401, 403)
