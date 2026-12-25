"""
Comprehensive Verification Suite for Accounting Close Periods & Financial Statements:
- AccountingPeriod CRUD, date validation, overlap prevention, and duplicate name rejection.
- Period Close snapshot verification (trial balance balanced + net surplus) and AuditEvent logging.
- Strict period lock enforcement blocking new journal entries and reversals touching CLOSED periods.
- Period Reopen with mandatory reason lifting the lock and logging a finance warning AuditEvent.
- Income & Expenditure Statement (P&L) and Balance Sheet exact arithmetic + balanced equation check.
- Strict two-school and two-branch isolation across periods, locks, and financial statements.
- Strict School Admin only RBAC enforcement across all period and statement endpoints.
"""

from decimal import Decimal
import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from modules.accounting.models import AccountingPeriod, ChartOfAccount
from platform_services.audit.models import AuditEvent


def _headers(school, branch=None):
    hdrs = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        hdrs["HTTP_X_BRANCH_ID"] = str(branch.id)
    return hdrs


def _create_account(client, hdrs, code: str, name: str, account_type: str) -> dict:
    res = client.post(
        "/api/v1/accounting/accounts/",
        {
            "account_code": code,
            "account_name": name,
            "account_type": account_type,
        },
        format="json",
        **hdrs,
    )
    assert res.status_code == 201, res.content
    return res.json()


def _post_entry(client, hdrs, entry_date: str, description: str, lines: list[dict], reference: str = ""):
    return client.post(
        "/api/v1/accounting/entries/",
        {
            "entry_date": entry_date,
            "description": description,
            "reference": reference,
            "lines": lines,
        },
        format="json",
        **hdrs,
    )


@pytest.fixture
def accounting_env(saas_ecosystem):
    school_a = saas_ecosystem["school_a"]
    school_b = saas_ecosystem["school_b"]
    branch_a1 = saas_ecosystem["branch_a1"]
    branch_b1 = saas_ecosystem["branch_b1"]
    tenant = saas_ecosystem["tenant"]

    branch_a2 = Branch.objects.create(
        school=school_a,
        code="CMP-02",
        name="Springfield West Campus",
        city="New Delhi",
        is_primary=False,
    )

    school_exec_a = User.objects.create_user(
        email="acct.exec@example.invalid",
        password="SyntheticPass!2026",
        full_name="School Executive Synthetic",
        is_verified=True,
    )
    Membership.objects.create(
        user=school_exec_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )

    student_a = User.objects.create_user(
        email="acct.student@example.invalid",
        password="SyntheticPass!2026",
        full_name="Student Synthetic",
        is_verified=True,
    )
    Membership.objects.create(
        user=student_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.STUDENT,
    )

    parent_a = User.objects.create_user(
        email="acct.parent@example.invalid",
        password="SyntheticPass!2026",
        full_name="Parent Synthetic",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )

    # Grant FEES_FINANCE manage rights to staff_a to confirm accounting still strictly blocks TEACHER
    StaffResponsibilityAssignment.objects.create(
        school=school_a,
        membership=saas_ecosystem["m_staff_a"],
        work_division=WorkDivision.FEES_FINANCE,
        submodule_code="*",
        actions=["view", "create", "edit", "delete", "manage"],
    )

    return {
        **saas_ecosystem,
        "branch_a2": branch_a2,
        "school_exec_a": school_exec_a,
        "student_a": student_a,
        "parent_a": parent_a,
    }


def _seed_standard_accounts(client, hdrs) -> dict[str, dict]:
    return {
        "cash": _create_account(client, hdrs, "1001", "Cash & Bank", ChartOfAccount.AccountType.ASSET),
        "furniture": _create_account(client, hdrs, "1100", "Furniture & Equipment", ChartOfAccount.AccountType.ASSET),
        "payables": _create_account(client, hdrs, "2001", "Accounts Payable", ChartOfAccount.AccountType.LIABILITY),
        "corpus": _create_account(client, hdrs, "3001", "Corpus Fund", ChartOfAccount.AccountType.EQUITY),
        "tuition": _create_account(client, hdrs, "4001", "Tuition Fee Revenue", ChartOfAccount.AccountType.INCOME),
        "transport": _create_account(client, hdrs, "4002", "Transport Fee Revenue", ChartOfAccount.AccountType.INCOME),
        "salaries": _create_account(client, hdrs, "5001", "Staff Salaries Expense", ChartOfAccount.AccountType.EXPENSE),
        "utilities": _create_account(client, hdrs, "5002", "Utilities Expense", ChartOfAccount.AccountType.EXPENSE),
    }


def test_accounting_period_creation_and_overlap_validation(accounting_env):
    hdrs = _headers(accounting_env["school_a"], accounting_env["branch_a1"])
    client = APIClient()
    client.force_authenticate(user=accounting_env["school_admin_a"])

    # 1. Invalid date range (end_date < start_date) rejected -> 400
    bad_dates = client.post(
        "/api/v1/accounting/periods/",
        {"name": "Invalid Range", "start_date": "2026-06-30", "end_date": "2026-04-01"},
        format="json",
        **hdrs,
    )
    assert bad_dates.status_code == 400

    # 2. Valid Q1 period created -> 201
    q1_res = client.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q1", "start_date": "2026-04-01", "end_date": "2026-06-30"},
        format="json",
        **hdrs,
    )
    assert q1_res.status_code == 201
    q1 = q1_res.json()
    assert q1["name"] == "FY 2026-27 Q1"
    assert q1["status"] == AccountingPeriod.Status.OPEN
    assert q1["start_date"] == "2026-04-01"
    assert q1["end_date"] == "2026-06-30"
    assert Decimal(q1["closing_total_debit_inr"]) == Decimal("0.00")

    # 3. Duplicate name (case-insensitive) rejected -> 409
    dup_name = client.post(
        "/api/v1/accounting/periods/",
        {"name": "fy 2026-27 q1", "start_date": "2026-07-01", "end_date": "2026-09-30"},
        format="json",
        **hdrs,
    )
    assert dup_name.status_code == 409

    # 4. Overlapping date ranges rejected -> 400 (partial, boundary touch, contained)
    for idx, (s, e) in enumerate(
        [
            ("2026-06-15", "2026-08-31"),
            ("2026-06-30", "2026-09-30"),
            ("2026-04-15", "2026-05-15"),
            ("2026-03-01", "2026-04-01"),
        ],
        start=1,
    ):
        overlap_res = client.post(
            "/api/v1/accounting/periods/",
            {"name": f"Overlap Test {idx}", "start_date": s, "end_date": e},
            format="json",
            **hdrs,
        )
        assert overlap_res.status_code == 400
        assert "overlaps" in overlap_res.json()["detail"].lower()

    # 5. Adjacent non-overlapping Q2 succeeds -> 201
    q2_res = client.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q2", "start_date": "2026-07-01", "end_date": "2026-09-30"},
        format="json",
        **hdrs,
    )
    assert q2_res.status_code == 201

    # 6. Listing & status filter
    list_all = client.get("/api/v1/accounting/periods/", **hdrs)
    assert list_all.status_code == 200
    assert len(list_all.json()["results"]) == 2

    list_closed = client.get("/api/v1/accounting/periods/?status=CLOSED", **hdrs)
    assert list_closed.status_code == 200
    assert len(list_closed.json()["results"]) == 0

    bad_status = client.get("/api/v1/accounting/periods/?status=INVALID", **hdrs)
    assert bad_status.status_code == 400

    # Audit event recorded
    assert AuditEvent.objects.filter(
        school_id=accounting_env["school_a"].id,
        action="ACCOUNTING_PERIOD_CREATED",
    ).exists()


def test_close_period_locks_postings_and_reversals_and_reopen_restores_access(accounting_env):
    hdrs = _headers(accounting_env["school_a"], accounting_env["branch_a1"])
    client = APIClient()
    client.force_authenticate(user=accounting_env["school_admin_a"])
    accts = _seed_standard_accounts(client, hdrs)

    q1 = client.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q1", "start_date": "2026-04-01", "end_date": "2026-06-30"},
        format="json",
        **hdrs,
    ).json()
    q2 = client.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q2", "start_date": "2026-07-01", "end_date": "2026-09-30"},
        format="json",
        **hdrs,
    ).json()

    # Post balanced entries in Q1
    e1_res = _post_entry(
        client,
        hdrs,
        "2026-04-15",
        "Synthetic Q1 Tuition Collection",
        [
            {"account_id": accts["cash"]["id"], "debit_inr": "150000.00", "credit_inr": "0.00"},
            {"account_id": accts["tuition"]["id"], "debit_inr": "0.00", "credit_inr": "150000.00"},
        ],
    )
    assert e1_res.status_code == 201
    e1 = e1_res.json()

    e2_res = _post_entry(
        client,
        hdrs,
        "2026-05-10",
        "Synthetic Q1 Salaries",
        [
            {"account_id": accts["salaries"]["id"], "debit_inr": "60000.00", "credit_inr": "0.00"},
            {"account_id": accts["cash"]["id"], "debit_inr": "0.00", "credit_inr": "60000.00"},
        ],
    )
    assert e2_res.status_code == 201

    # Close Q1
    close_res = client.post(
        f"/api/v1/accounting/periods/{q1['id']}/close/",
        {"closing_notes": "Q1 books verified"},
        format="json",
        **hdrs,
    )
    assert close_res.status_code == 200
    closed_q1 = close_res.json()
    assert closed_q1["status"] == AccountingPeriod.Status.CLOSED
    assert closed_q1["closed_at"] is not None
    assert closed_q1["closed_by_name"] == "School Admin A"
    assert closed_q1["closing_notes"] == "Q1 books verified"
    assert Decimal(closed_q1["closing_total_debit_inr"]) == Decimal("210000.00")
    assert Decimal(closed_q1["closing_total_credit_inr"]) == Decimal("210000.00")
    # Net surplus = 150,000 - 60,000 = 90,000
    assert Decimal(closed_q1["closing_net_surplus_inr"]) == Decimal("90000.00")

    # Closing already CLOSED period -> 409
    assert (
        client.post(
            f"/api/v1/accounting/periods/{q1['id']}/close/",
            {},
            format="json",
            **hdrs,
        ).status_code
        == 409
    )

    # New journal entry inside closed Q1 (start, mid, end dates) -> BLOCKED (400) naming period
    for blocked_date in ("2026-04-01", "2026-05-20", "2026-06-30"):
        blocked_post = _post_entry(
            client,
            hdrs,
            blocked_date,
            "Blocked Late Entry",
            [
                {"account_id": accts["cash"]["id"], "debit_inr": "1000.00", "credit_inr": "0.00"},
                {"account_id": accts["tuition"]["id"], "debit_inr": "0.00", "credit_inr": "1000.00"},
            ],
        )
        assert blocked_post.status_code == 400
        assert "FY 2026-27 Q1" in blocked_post.json()["detail"]

    # Reversing an entry whose original date is inside closed Q1 (even with open Q2 reversal_date) -> BLOCKED (400)
    blocked_rev_orig = client.post(
        f"/api/v1/accounting/entries/{e1['id']}/reverse/",
        {"reason": "Attempt reverse of closed entry", "reversal_date": "2026-07-05"},
        format="json",
        **hdrs,
    )
    assert blocked_rev_orig.status_code == 400
    assert "FY 2026-27 Q1" in blocked_rev_orig.json()["detail"]

    # Posting in open Q2 is ALLOWED (201)
    q2_post = _post_entry(
        client,
        hdrs,
        "2026-07-10",
        "Open Q2 Entry",
        [
            {"account_id": accts["cash"]["id"], "debit_inr": "25000.00", "credit_inr": "0.00"},
            {"account_id": accts["tuition"]["id"], "debit_inr": "0.00", "credit_inr": "25000.00"},
        ],
    )
    assert q2_post.status_code == 201

    # Reopen Q1 requires non-blank reason
    blank_reopen = client.post(
        f"/api/v1/accounting/periods/{q1['id']}/reopen/",
        {"reason": "   "},
        format="json",
        **hdrs,
    )
    assert blank_reopen.status_code == 400

    # Reopening an OPEN period (Q2) -> 409
    open_reopen = client.post(
        f"/api/v1/accounting/periods/{q2['id']}/reopen/",
        {"reason": "Should fail because open"},
        format="json",
        **hdrs,
    )
    assert open_reopen.status_code == 409

    # Reopen Q1 with valid reason -> 200
    reopen_res = client.post(
        f"/api/v1/accounting/periods/{q1['id']}/reopen/",
        {"reason": "Auditor adjusting entry approved"},
        format="json",
        **hdrs,
    )
    assert reopen_res.status_code == 200
    reopened_q1 = reopen_res.json()
    assert reopened_q1["status"] == AccountingPeriod.Status.OPEN
    assert reopened_q1["reopened_at"] is not None
    assert reopened_q1["reopen_reason"] == "Auditor adjusting entry approved"

    # Now posting into reopened Q1 succeeds -> 201
    restored_post = _post_entry(
        client,
        hdrs,
        "2026-06-28",
        "Adjusting Entry in Reopened Q1",
        [
            {"account_id": accts["utilities"]["id"], "debit_inr": "5000.00", "credit_inr": "0.00"},
            {"account_id": accts["cash"]["id"], "debit_inr": "0.00", "credit_inr": "5000.00"},
        ],
    )
    assert restored_post.status_code == 201

    # Now close Q2 while Q1 is OPEN, then test that reversing an OPEN Q1 entry using a reversal_date inside CLOSED Q2 is BLOCKED
    assert (
        client.post(
            f"/api/v1/accounting/periods/{q2['id']}/close/",
            {"closing_notes": "Close Q2"},
            format="json",
            **hdrs,
        ).status_code
        == 200
    )
    blocked_rev_target = client.post(
        f"/api/v1/accounting/entries/{e1['id']}/reverse/",
        {"reason": "Target reversal date in closed Q2", "reversal_date": "2026-07-15"},
        format="json",
        **hdrs,
    )
    assert blocked_rev_target.status_code == 400
    assert "FY 2026-27 Q2" in blocked_rev_target.json()["detail"]

    # Reversing e1 with reversal_date inside open Q1 succeeds -> 201
    ok_rev = client.post(
        f"/api/v1/accounting/entries/{e1['id']}/reverse/",
        {"reason": "Correction inside open Q1", "reversal_date": "2026-06-29"},
        format="json",
        **hdrs,
    )
    assert ok_rev.status_code == 201

    # Verify AuditEvents recorded for close and reopen
    audit_actions = set(
        AuditEvent.objects.filter(school_id=accounting_env["school_a"].id).values_list(
            "action", flat=True
        )
    )
    assert "ACCOUNTING_PERIOD_CLOSED" in audit_actions
    assert "ACCOUNTING_PERIOD_REOPENED" in audit_actions


def test_income_statement_and_balance_sheet_exact_math_and_equation(accounting_env):
    hdrs = _headers(accounting_env["school_a"], accounting_env["branch_a1"])
    client = APIClient()
    client.force_authenticate(user=accounting_env["school_admin_a"])
    accts = _seed_standard_accounts(client, hdrs)

    q1 = client.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q1", "start_date": "2026-04-01", "end_date": "2026-06-30"},
        format="json",
        **hdrs,
    ).json()
    q2 = client.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q2", "start_date": "2026-07-01", "end_date": "2026-09-30"},
        format="json",
        **hdrs,
    ).json()

    # Q1 transactions
    entries = [
        ("2026-04-02", "Initial Corpus Contribution", accts["cash"]["id"], accts["corpus"]["id"], "500000.00"),
        ("2026-04-10", "Q1 Tuition Fees", accts["cash"]["id"], accts["tuition"]["id"], "200000.00"),
        ("2026-05-05", "Q1 Transport Fees", accts["cash"]["id"], accts["transport"]["id"], "50000.00"),
        ("2026-05-20", "Q1 Staff Salaries", accts["salaries"]["id"], accts["cash"]["id"], "120000.00"),
        ("2026-06-15", "Classroom Furniture on Credit", accts["furniture"]["id"], accts["payables"]["id"], "80000.00"),
        ("2026-06-25", "Q1 Utilities Paid", accts["utilities"]["id"], accts["cash"]["id"], "30000.00"),
        # Q2 transactions (intentional net deficit in Q2 alone: +100k - 140k = -40k)
        ("2026-07-10", "Q2 Tuition Fees", accts["cash"]["id"], accts["tuition"]["id"], "100000.00"),
        ("2026-07-20", "Q2 Staff Salaries", accts["salaries"]["id"], accts["cash"]["id"], "140000.00"),
    ]
    for dt, desc, dr_id, cr_id, amt in entries:
        res = _post_entry(
            client,
            hdrs,
            dt,
            desc,
            [
                {"account_id": dr_id, "debit_inr": amt, "credit_inr": "0.00"},
                {"account_id": cr_id, "debit_inr": "0.00", "credit_inr": amt},
            ],
        )
        assert res.status_code == 201

    # 1. Income Statement for Q1 (Surplus)
    inc_q1_res = client.get(
        f"/api/v1/accounting/statements/income-statement/?period_id={q1['id']}",
        **hdrs,
    )
    assert inc_q1_res.status_code == 200
    inc_q1 = inc_q1_res.json()
    assert inc_q1["period"]["id"] == q1["id"]
    assert inc_q1["date_from"] == "2026-04-01"
    assert inc_q1["date_to"] == "2026-06-30"
    assert Decimal(inc_q1["total_income_inr"]) == Decimal("250000.00")
    assert Decimal(inc_q1["total_expense_inr"]) == Decimal("150000.00")
    assert Decimal(inc_q1["net_surplus_inr"]) == Decimal("100000.00")
    assert inc_q1["is_surplus"] is True
    income_by_code = {r["account_code"]: Decimal(r["net_amount_inr"]) for r in inc_q1["income_rows"]}
    assert income_by_code == {"4001": Decimal("200000.00"), "4002": Decimal("50000.00")}
    expense_by_code = {r["account_code"]: Decimal(r["net_amount_inr"]) for r in inc_q1["expense_rows"]}
    assert expense_by_code == {"5001": Decimal("120000.00"), "5002": Decimal("30000.00")}

    # 2. Income Statement for Q2 (Deficit)
    inc_q2_res = client.get(
        f"/api/v1/accounting/statements/income-statement/?period_id={q2['id']}",
        **hdrs,
    )
    assert inc_q2_res.status_code == 200
    inc_q2 = inc_q2_res.json()
    assert Decimal(inc_q2["total_income_inr"]) == Decimal("100000.00")
    assert Decimal(inc_q2["total_expense_inr"]) == Decimal("140000.00")
    assert Decimal(inc_q2["net_surplus_inr"]) == Decimal("-40000.00")
    assert inc_q2["is_surplus"] is False

    # 3. Income Statement for custom date range covering Q1 + Q2
    inc_custom_res = client.get(
        "/api/v1/accounting/statements/income-statement/?date_from=2026-04-01&date_to=2026-07-31",
        **hdrs,
    )
    assert inc_custom_res.status_code == 200
    inc_custom = inc_custom_res.json()
    assert inc_custom["period"] is None
    assert Decimal(inc_custom["total_income_inr"]) == Decimal("350000.00")
    assert Decimal(inc_custom["total_expense_inr"]) == Decimal("290000.00")
    assert Decimal(inc_custom["net_surplus_inr"]) == Decimal("60000.00")
    assert inc_custom["is_surplus"] is True

    # Invalid custom range -> 400
    assert (
        client.get(
            "/api/v1/accounting/statements/income-statement/?date_from=2026-08-01&date_to=2026-07-01",
            **hdrs,
        ).status_code
        == 400
    )

    # 4. Balance Sheet as of Q1 end (2026-06-30)
    bs_q1_res = client.get(
        f"/api/v1/accounting/statements/balance-sheet/?period_id={q1['id']}",
        **hdrs,
    )
    assert bs_q1_res.status_code == 200
    bs_q1 = bs_q1_res.json()
    assert bs_q1["period"]["id"] == q1["id"]
    assert bs_q1["as_of"] == "2026-06-30"
    # Assets: Cash 600,000 + Furniture 80,000 = 680,000
    assert Decimal(bs_q1["total_assets_inr"]) == Decimal("680000.00")
    # Liabilities: Payables 80,000; Equity: Corpus 500,000; Retained Surplus: 100,000
    assert Decimal(bs_q1["total_liabilities_inr"]) == Decimal("80000.00")
    assert Decimal(bs_q1["total_equity_inr"]) == Decimal("500000.00")
    assert Decimal(bs_q1["retained_surplus_inr"]) == Decimal("100000.00")
    assert Decimal(bs_q1["total_liabilities_and_equity_inr"]) == Decimal("680000.00")
    assert Decimal(bs_q1["difference_inr"]) == Decimal("0.00")
    assert bs_q1["is_balanced"] is True

    # 5. Balance Sheet cumulative as of 2026-07-31
    bs_july_res = client.get(
        "/api/v1/accounting/statements/balance-sheet/?as_of=2026-07-31",
        **hdrs,
    )
    assert bs_july_res.status_code == 200
    bs_july = bs_july_res.json()
    assert bs_july["period"] is None
    assert bs_july["as_of"] == "2026-07-31"
    # Assets: Cash 560,000 + Furniture 80,000 = 640,000
    assert Decimal(bs_july["total_assets_inr"]) == Decimal("640000.00")
    # Liabilities 80,000 + Equity 500,000 + Retained Surplus 60,000 = 640,000
    assert Decimal(bs_july["retained_surplus_inr"]) == Decimal("60000.00")
    assert Decimal(bs_july["total_liabilities_and_equity_inr"]) == Decimal("640000.00")
    assert Decimal(bs_july["difference_inr"]) == Decimal("0.00")
    assert bs_july["is_balanced"] is True


def test_two_school_and_two_branch_isolation(accounting_env):
    school_a = accounting_env["school_a"]
    school_b = accounting_env["school_b"]
    branch_a1 = accounting_env["branch_a1"]
    branch_a2 = accounting_env["branch_a2"]
    branch_b1 = accounting_env["branch_b1"]

    hdrs_a1 = _headers(school_a, branch_a1)
    hdrs_a2 = _headers(school_a, branch_a2)
    hdrs_b1 = _headers(school_b, branch_b1)

    client_a = APIClient()
    client_a.force_authenticate(user=accounting_env["school_admin_a"])
    client_b = APIClient()
    client_b.force_authenticate(user=accounting_env["school_admin_b"])

    # Branch A1 accounts, entry, and closed Q1 period
    cash_a1 = _create_account(client_a, hdrs_a1, "1001", "A1 Cash", ChartOfAccount.AccountType.ASSET)
    inc_a1 = _create_account(client_a, hdrs_a1, "4001", "A1 Fees", ChartOfAccount.AccountType.INCOME)
    assert (
        _post_entry(
            client_a,
            hdrs_a1,
            "2026-04-12",
            "Branch A1 Fee Receipt",
            [
                {"account_id": cash_a1["id"], "debit_inr": "75000.00", "credit_inr": "0.00"},
                {"account_id": inc_a1["id"], "debit_inr": "0.00", "credit_inr": "75000.00"},
            ],
        ).status_code
        == 201
    )
    q1_a1 = client_a.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q1", "start_date": "2026-04-01", "end_date": "2026-06-30"},
        format="json",
        **hdrs_a1,
    ).json()
    assert (
        client_a.post(
            f"/api/v1/accounting/periods/{q1_a1['id']}/close/",
            {"closing_notes": "Close A1 Q1"},
            format="json",
            **hdrs_a1,
        ).status_code
        == 200
    )

    # Branch A2 can create the same period name & date range independently
    q1_a2_res = client_a.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q1", "start_date": "2026-04-01", "end_date": "2026-06-30"},
        format="json",
        **hdrs_a2,
    )
    assert q1_a2_res.status_code == 201
    q1_a2 = q1_a2_res.json()

    # Closing Branch A1's Q1 does NOT block posting on 2026-04-15 in Branch A2!
    cash_a2 = _create_account(client_a, hdrs_a2, "1002", "A2 Cash", ChartOfAccount.AccountType.ASSET)
    inc_a2 = _create_account(client_a, hdrs_a2, "4002", "A2 Fees", ChartOfAccount.AccountType.INCOME)
    assert (
        _post_entry(
            client_a,
            hdrs_a2,
            "2026-04-15",
            "Branch A2 Fee Receipt",
            [
                {"account_id": cash_a2["id"], "debit_inr": "20000.00", "credit_inr": "0.00"},
                {"account_id": inc_a2["id"], "debit_inr": "0.00", "credit_inr": "20000.00"},
            ],
        ).status_code
        == 201
    )

    # Branch A2 lists only Branch A2 periods
    list_a2 = client_a.get("/api/v1/accounting/periods/", **hdrs_a2).json()["results"]
    assert {p["id"] for p in list_a2} == {q1_a2["id"]}

    # Branch A2 cannot mutate or reference Branch A1's period -> 404
    assert (
        client_a.post(
            f"/api/v1/accounting/periods/{q1_a1['id']}/reopen/",
            {"reason": "Cross branch attempt"},
            format="json",
            **hdrs_a2,
        ).status_code
        == 404
    )
    assert (
        client_a.get(
            f"/api/v1/accounting/statements/income-statement/?period_id={q1_a1['id']}",
            **hdrs_a2,
        ).status_code
        == 404
    )
    assert (
        client_a.get(
            f"/api/v1/accounting/statements/balance-sheet/?period_id={q1_a1['id']}",
            **hdrs_a2,
        ).status_code
        == 404
    )

    # Branch A2 statements show ONLY Branch A2 figures (20,000, zero A1 bleed)
    inc_a2_stmt = client_a.get(
        f"/api/v1/accounting/statements/income-statement/?period_id={q1_a2['id']}",
        **hdrs_a2,
    ).json()
    assert Decimal(inc_a2_stmt["total_income_inr"]) == Decimal("20000.00")

    bs_a2_stmt = client_a.get(
        f"/api/v1/accounting/statements/balance-sheet/?period_id={q1_a2['id']}",
        **hdrs_a2,
    ).json()
    assert Decimal(bs_a2_stmt["total_assets_inr"]) == Decimal("20000.00")
    assert bs_a2_stmt["is_balanced"] is True

    # Cross-school isolation: School B admin cannot access School A via header (403)
    assert client_b.get("/api/v1/accounting/periods/", **hdrs_a1).status_code == 403
    assert client_b.get("/api/v1/accounting/statements/income-statement/", **hdrs_a1).status_code == 403
    assert client_b.get("/api/v1/accounting/statements/balance-sheet/", **hdrs_a1).status_code == 403

    # Cross-school isolation: School B admin under own headers gets 404 on School A's period IDs
    assert (
        client_b.post(
            f"/api/v1/accounting/periods/{q1_a1['id']}/reopen/",
            {"reason": "Cross tenant attempt"},
            format="json",
            **hdrs_b1,
        ).status_code
        == 404
    )
    assert (
        client_b.get(
            f"/api/v1/accounting/statements/income-statement/?period_id={q1_a1['id']}",
            **hdrs_b1,
        ).status_code
        == 404
    )
    assert (
        client_b.get(
            f"/api/v1/accounting/statements/balance-sheet/?period_id={q1_a1['id']}",
            **hdrs_b1,
        ).status_code
        == 404
    )

    # School B statements show zero School A data
    bs_b1 = client_b.get("/api/v1/accounting/statements/balance-sheet/", **hdrs_b1).json()
    assert Decimal(bs_b1["total_assets_inr"]) == Decimal("0.00")
    assert bs_b1["is_balanced"] is True


def test_unauthorized_roles_denied_across_periods_and_statements(accounting_env):
    hdrs = _headers(accounting_env["school_a"], accounting_env["branch_a1"])

    admin_client = APIClient()
    admin_client.force_authenticate(user=accounting_env["school_admin_a"])
    period = admin_client.post(
        "/api/v1/accounting/periods/",
        {"name": "FY 2026-27 Q1", "start_date": "2026-04-01", "end_date": "2026-06-30"},
        format="json",
        **hdrs,
    ).json()

    endpoints = [
        ("GET", "/api/v1/accounting/periods/", None),
        (
            "POST",
            "/api/v1/accounting/periods/",
            {"name": "Unauthorized Q2", "start_date": "2026-07-01", "end_date": "2026-09-30"},
        ),
        ("POST", f"/api/v1/accounting/periods/{period['id']}/close/", {"closing_notes": "Denied"}),
        ("POST", f"/api/v1/accounting/periods/{period['id']}/reopen/", {"reason": "Denied"}),
        ("GET", "/api/v1/accounting/statements/income-statement/", None),
        ("GET", "/api/v1/accounting/statements/balance-sheet/", None),
    ]

    # Unauthenticated -> 401
    anon = APIClient()
    for method, url, payload in endpoints:
        res = (
            anon.get(url, **hdrs)
            if method == "GET"
            else anon.post(url, payload, format="json", **hdrs)
        )
        assert res.status_code == 401, f"Expected 401 for anon {method} {url}, got {res.status_code}"

    # All non-SCHOOL_ADMIN roles -> 403
    denied_users = [
        accounting_env["staff_a"],        # TEACHER even with FEES_FINANCE manage rights
        accounting_env["school_exec_a"],  # SCHOOL_EXECUTIVE
        accounting_env["student_a"],      # STUDENT
        accounting_env["parent_a"],       # PARENT
        accounting_env["super_admin"],    # PLATFORM_ADMIN
        accounting_env["super_exec"],     # PLATFORM_EXECUTIVE
    ]
    for user in denied_users:
        client = APIClient()
        client.force_authenticate(user=user)
        for method, url, payload in endpoints:
            res = (
                client.get(url, **hdrs)
                if method == "GET"
                else client.post(url, payload, format="json", **hdrs)
            )
            assert (
                res.status_code == 403
            ), f"Expected 403 for {user.email} on {method} {url}, got {res.status_code}"
