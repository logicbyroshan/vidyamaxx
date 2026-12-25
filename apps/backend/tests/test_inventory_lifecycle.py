"""
Synthetic verification suite for Inventory Lifecycle (Issue, Maintenance & Disposal Ledgers):
- Stock issue creation & partial/full returns with atomic quantity_on_hand updates
- Fixed asset maintenance logging & completion with condition_status transitions
- Asset retirement & consumable stock write-off disposals (rejecting double-disposal & over-write-off)
- Backward compatibility of existing Purchase Orders & Delivery endpoints
- Role & WorkDivision (INVENTORY / ASSETS_MAINTENANCE) authorization enforcement
- Strict two-school and two-branch isolation
"""

from decimal import Decimal
from uuid import uuid4

import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.inventory.models import FixedAssetRecord, InventoryStockItem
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


def test_view_only_inventory_staff_cannot_mutate(inventory_env):
    env = inventory_env
    assign_staff_responsibility(
        school=env["school_a"], actor_membership=env["m_admin_a"],
        target_membership=env["m_staff_a"], work_division=WorkDivision.INVENTORY,
        actions=["view"],
    )
    client = APIClient()
    client.force_authenticate(user=env["staff_a"])
    for path in ("issues", "maintenance", "disposals"):
        url = f"/api/v1/purchasing/{path}/"
        assert client.get(url, **env["headers_a1"]).status_code == 200
        assert client.post(url, {}, format="json", **env["headers_a1"]).status_code == 403
    for path in (f"issues/{uuid4()}/return", f"maintenance/{uuid4()}/complete"):
        assert client.post(f"/api/v1/purchasing/{path}/", {}, format="json", **env["headers_a1"]).status_code == 403


def test_school_export_respects_scope_and_escapes_formulas(inventory_env):
    env = inventory_env
    for branch, name in ((env["branch_a1"], "=Fixture"), (env["branch_a2"], "Other Branch"),
                         (env["branch_b1"], "Other School")):
        Student.objects.create(school=branch.school, branch=branch, admission_number=branch.code, full_name=name)
    client = APIClient()
    url = "/api/v1/analytics/reports/export/?domain=students"
    client.force_authenticate(user=env["admin_a"])
    response = client.get(url, **env["headers_a1"])
    assert response.status_code == 200
    assert b"'=Fixture" in response.content
    assert b"Other Branch" not in response.content
    assert b"Other School" not in response.content
    for domain in ("fees", "attendance", "examinations", "faculty", "compliance"):
        assert client.get(
            f"/api/v1/analytics/reports/export/?domain={domain}", **env["headers_a1"],
        ).status_code == 200
    client.force_authenticate(user=env["staff_a"])
    assert client.get(url, **env["headers_a1"]).status_code == 403


@pytest.fixture
def inventory_env(db):
    admin_a = _make_user("syn.inv.admin.a@example.test", "Synthetic Admin Alpha")
    exec_a = _make_user("syn.inv.exec.a@example.test", "Synthetic Executive Alpha")
    admin_b = _make_user("syn.inv.admin.b@example.test", "Synthetic Admin Beta")
    staff_a = _make_user("syn.inv.staff.a@example.test", "Synthetic Store Staff")
    student_a = _make_user("syn.inv.student.a@example.test", "Synthetic Student")
    parent_a = _make_user("syn.inv.parent.a@example.test", "Synthetic Parent")

    tenant_a = CustomerTenant.objects.create(
        name="Synthetic Inventory Trust Alpha",
        slug="syn-inv-trust-alpha",
        owner_user=admin_a,
    )
    school_a = School.objects.create(
        tenant=tenant_a,
        name="Synthetic Campus Alpha",
        short_code="SYN-INV-A",
        city="Synthetic City A",
    )
    branch_a1 = Branch.objects.create(
        school=school_a,
        code="INV-A1",
        name="Alpha Main Campus",
        city="Synthetic City A",
        is_primary=True,
    )
    branch_a2 = Branch.objects.create(
        school=school_a,
        code="INV-A2",
        name="Alpha Annex Campus",
        city="Synthetic City A",
        is_primary=False,
    )

    tenant_b = CustomerTenant.objects.create(
        name="Synthetic Inventory Trust Beta",
        slug="syn-inv-trust-beta",
        owner_user=admin_b,
    )
    school_b = School.objects.create(
        tenant=tenant_b,
        name="Synthetic Campus Beta",
        short_code="SYN-INV-B",
        city="Synthetic City B",
    )
    branch_b1 = Branch.objects.create(
        school=school_b,
        code="INV-B1",
        name="Beta Main Campus",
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
        user=exec_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_EXECUTIVE,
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
        user=student_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.STUDENT,
    )
    Membership.objects.create(
        user=parent_a,
        tenant=tenant_a,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )

    stock_a1 = InventoryStockItem.objects.create(
        school=school_a,
        branch=branch_a1,
        sku_code="SYN-SKU-01",
        item_name="Synthetic Lab Beakers",
        category="Lab Consumables",
        quantity_on_hand=20,
        reorder_threshold=5,
        unit_label="Units",
    )
    stock_a2 = InventoryStockItem.objects.create(
        school=school_a,
        branch=branch_a2,
        sku_code="SYN-SKU-02",
        item_name="Synthetic Annex Markers",
        category="Stationery",
        quantity_on_hand=15,
        reorder_threshold=3,
        unit_label="Boxes",
    )
    stock_b1 = InventoryStockItem.objects.create(
        school=school_b,
        branch=branch_b1,
        sku_code="SYN-SKU-99",
        item_name="Synthetic Beta Paper",
        category="Stationery",
        quantity_on_hand=30,
        unit_label="Reams",
    )

    asset_a1 = FixedAssetRecord.objects.create(
        school=school_a,
        branch=branch_a1,
        asset_tag="SYN-AST-01",
        asset_name="Synthetic Classroom Projector",
        location_room="Lab 101",
        purchase_value_inr=Decimal("52000.00"),
        condition_status="Operational",
    )
    asset_a2 = FixedAssetRecord.objects.create(
        school=school_a,
        branch=branch_a2,
        asset_tag="SYN-AST-02",
        asset_name="Synthetic Annex Printer",
        location_room="Annex Office",
        purchase_value_inr=Decimal("18000.00"),
        condition_status="Operational",
    )
    asset_b1 = FixedAssetRecord.objects.create(
        school=school_b,
        branch=branch_b1,
        asset_tag="SYN-AST-99",
        asset_name="Synthetic Beta Server",
        location_room="Server Room",
        purchase_value_inr=Decimal("95000.00"),
        condition_status="Operational",
    )

    return {
        "admin_a": admin_a,
        "exec_a": exec_a,
        "admin_b": admin_b,
        "staff_a": staff_a,
        "student_a": student_a,
        "parent_a": parent_a,
        "m_admin_a": m_admin_a,
        "m_staff_a": m_staff_a,
        "school_a": school_a,
        "school_b": school_b,
        "branch_a1": branch_a1,
        "branch_a2": branch_a2,
        "branch_b1": branch_b1,
        "stock_a1": stock_a1,
        "stock_a2": stock_a2,
        "stock_b1": stock_b1,
        "asset_a1": asset_a1,
        "asset_a2": asset_a2,
        "asset_b1": asset_b1,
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


def test_stock_issue_and_return_lifecycle(inventory_env):
    client = APIClient()
    client.force_authenticate(user=inventory_env["admin_a"])
    headers = inventory_env["headers_a1"]
    stock = inventory_env["stock_a1"]

    # Insufficient stock rejected
    over_issue = client.post(
        "/api/v1/purchasing/issues/",
        {
            "item": str(stock.id),
            "issued_to": "Chemistry Lab",
            "purpose": "Practical session",
            "quantity_issued": 25,
        },
        format="json",
        **headers,
    )
    assert over_issue.status_code == 400
    stock.refresh_from_db()
    assert stock.quantity_on_hand == 20

    # Valid issue decrements stock atomically
    issue_res = client.post(
        "/api/v1/purchasing/issues/",
        {
            "item": str(stock.id),
            "issued_to": "Chemistry Lab",
            "purpose": "Term practicals",
            "quantity_issued": 8,
        },
        format="json",
        **headers,
    )
    assert issue_res.status_code == 201
    issue_id = issue_res.data["data"]["id"]
    assert issue_res.data["data"]["status"] == "issued"
    stock.refresh_from_db()
    assert stock.quantity_on_hand == 12
    assert AuditEvent.objects.filter(
        school_id=inventory_env["school_a"].id,
        action="INVENTORY_STOCK_ISSUED",
        target_id=issue_id,
    ).exists()

    # Over-return rejected
    over_ret = client.post(
        f"/api/v1/purchasing/issues/{issue_id}/return/",
        {"quantity": 9},
        format="json",
        **headers,
    )
    assert over_ret.status_code == 400
    stock.refresh_from_db()
    assert stock.quantity_on_hand == 12

    # Partial return
    part_ret = client.post(
        f"/api/v1/purchasing/issues/{issue_id}/return/",
        {"quantity": 3},
        format="json",
        **headers,
    )
    assert part_ret.status_code == 200
    assert part_ret.data["data"]["status"] == "partially_returned"
    assert part_ret.data["data"]["quantity_returned"] == 3
    assert part_ret.data["data"]["quantity_remaining"] == 5
    stock.refresh_from_db()
    assert stock.quantity_on_hand == 15

    # Remaining return closes issue
    full_ret = client.post(
        f"/api/v1/purchasing/issues/{issue_id}/return/",
        {"quantity": 5},
        format="json",
        **headers,
    )
    assert full_ret.status_code == 200
    assert full_ret.data["data"]["status"] == "returned"
    assert full_ret.data["data"]["returned_at"] is not None
    stock.refresh_from_db()
    assert stock.quantity_on_hand == 20
    assert AuditEvent.objects.filter(
        school_id=inventory_env["school_a"].id,
        action="INVENTORY_STOCK_RETURNED",
        target_id=issue_id,
    ).exists()

    # Further return on closed issue rejected
    assert (
        client.post(
            f"/api/v1/purchasing/issues/{issue_id}/return/",
            {"quantity": 1},
            format="json",
            **headers,
        ).status_code
        == 400
    )


def test_asset_maintenance_and_disposal_lifecycle(inventory_env):
    client = APIClient()
    client.force_authenticate(user=inventory_env["admin_a"])
    headers = inventory_env["headers_a1"]
    asset = inventory_env["asset_a1"]
    stock = inventory_env["stock_a1"]

    # 1. Open maintenance -> sets asset to Under Maintenance
    m_res = client.post(
        "/api/v1/purchasing/maintenance/",
        {
            "asset": str(asset.id),
            "maintenance_type": "corrective",
            "vendor_or_technician": "Synthetic AV Tech",
            "reported_issue": "Lens focus motor jammed",
            "cost_inr": "1200.00",
        },
        format="json",
        **headers,
    )
    assert m_res.status_code == 201
    log_id = m_res.data["data"]["id"]
    asset.refresh_from_db()
    assert asset.condition_status == "Under Maintenance"
    assert AuditEvent.objects.filter(
        school_id=inventory_env["school_a"].id,
        action="ASSET_MAINTENANCE_LOGGED",
        target_id=log_id,
    ).exists()

    # Blank resolution notes rejected
    assert (
        client.post(
            f"/api/v1/purchasing/maintenance/{log_id}/complete/",
            {"resolution_notes": "   "},
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # 2. Complete maintenance -> restores asset to Operational & updates notes
    comp_res = client.post(
        f"/api/v1/purchasing/maintenance/{log_id}/complete/",
        {"resolution_notes": "Motor cleaned and calibrated", "cost_inr": "1450.00"},
        format="json",
        **headers,
    )
    assert comp_res.status_code == 200
    assert comp_res.data["data"]["status"] == "completed"
    asset.refresh_from_db()
    assert asset.condition_status == "Operational"
    assert asset.last_service_notes == "Motor cleaned and calibrated"
    assert AuditEvent.objects.filter(
        school_id=inventory_env["school_a"].id,
        action="ASSET_MAINTENANCE_COMPLETED",
        target_id=log_id,
    ).exists()

    # Double completion rejected
    assert (
        client.post(
            f"/api/v1/purchasing/maintenance/{log_id}/complete/",
            {"resolution_notes": "Again"},
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # 3. Dispose fixed asset -> marks Retired
    disp_res = client.post(
        "/api/v1/purchasing/disposals/",
        {
            "asset": str(asset.id),
            "disposal_method": "scrap",
            "salvage_value_inr": "2500.00",
            "reason": "End of service life",
            "approved_by_name": "Synthetic Asset Committee",
            "reference_code": "DISP-SYN-01",
        },
        format="json",
        **headers,
    )
    assert disp_res.status_code == 201
    asset.refresh_from_db()
    assert asset.condition_status == "Retired"
    assert AuditEvent.objects.filter(
        school_id=inventory_env["school_a"].id,
        action="INVENTORY_DISPOSAL_RECORDED",
        target_id=disp_res.data["data"]["id"],
    ).exists()

    # Double-disposal of Retired asset rejected
    assert (
        client.post(
            "/api/v1/purchasing/disposals/",
            {
                "asset": str(asset.id),
                "disposal_method": "auction",
                "reason": "Duplicate attempt",
                "approved_by_name": "Synthetic Admin",
                "reference_code": "DISP-SYN-02",
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # Maintenance on Retired asset rejected
    assert (
        client.post(
            "/api/v1/purchasing/maintenance/",
            {
                "asset": str(asset.id),
                "maintenance_type": "inspection",
                "vendor_or_technician": "Tech",
                "reported_issue": "Check retired unit",
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # 4. Stock write-off disposal validates quantity & decrements stock
    assert (
        client.post(
            "/api/v1/purchasing/disposals/",
            {
                "stock_item": str(stock.id),
                "quantity": 99,
                "disposal_method": "write_off",
                "reason": "Too many units",
                "approved_by_name": "Synthetic Admin",
                "reference_code": "DISP-SYN-03",
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # Passing both asset and stock_item rejected
    assert (
        client.post(
            "/api/v1/purchasing/disposals/",
            {
                "asset": str(asset.id),
                "stock_item": str(stock.id),
                "quantity": 1,
                "disposal_method": "write_off",
                "reason": "Invalid dual target",
                "approved_by_name": "Synthetic Admin",
                "reference_code": "DISP-SYN-04",
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # Valid stock write-off
    wo_res = client.post(
        "/api/v1/purchasing/disposals/",
        {
            "stock_item": str(stock.id),
            "quantity": 4,
            "disposal_method": "write_off",
            "salvage_value_inr": "0.00",
            "reason": "Broken glassware during transit",
            "approved_by_name": "Synthetic Store Head",
            "reference_code": "DISP-SYN-05",
        },
        format="json",
        **headers,
    )
    assert wo_res.status_code == 201
    stock.refresh_from_db()
    assert stock.quantity_on_hand == 16

    # Duplicate reference_code in same school rejected
    assert (
        client.post(
            "/api/v1/purchasing/disposals/",
            {
                "stock_item": str(stock.id),
                "quantity": 1,
                "disposal_method": "write_off",
                "reason": "Duplicate ref test",
                "approved_by_name": "Synthetic Store Head",
                "reference_code": "disp-syn-05",
            },
            format="json",
            **headers,
        ).status_code
        == 400
    )

    # 5. Backward compatibility check: Purchase Order + Delivery still work
    po_res = client.post(
        "/api/v1/purchasing/",
        {
            "item": str(stock.id),
            "reference": "PO-SYN-100",
            "supplier": "Synthetic Lab Supplies",
            "quantity": 10,
            "unit_price": "150.00",
        },
        format="json",
        **headers,
    )
    assert po_res.status_code == 201
    deliv_res = client.post(
        f"/api/v1/purchasing/{po_res.data['id']}/",
        {"action": "receive", "expected_received": 0, "quantity": 4},
        format="json",
        **headers,
    )
    assert deliv_res.status_code == 204
    stock.refresh_from_db()
    assert stock.quantity_on_hand == 20


def test_inventory_lifecycle_rbac_and_two_school_two_branch_isolation(inventory_env):
    headers_a1 = inventory_env["headers_a1"]
    headers_a2 = inventory_env["headers_a2"]
    headers_b1 = inventory_env["headers_b1"]

    # 1. STUDENT, PARENT, unscoped TEACHER denied 403 on all lifecycle endpoints
    for user_key in ("student_a", "parent_a", "staff_a"):
        c = APIClient()
        c.force_authenticate(user=inventory_env[user_key])
        assert c.get("/api/v1/purchasing/issues/", **headers_a1).status_code == 403
        assert c.get("/api/v1/purchasing/maintenance/", **headers_a1).status_code == 403
        assert c.get("/api/v1/purchasing/disposals/", **headers_a1).status_code == 403

    # 2. SCHOOL_EXECUTIVE allowed on lifecycle endpoints
    exec_client = APIClient()
    exec_client.force_authenticate(user=inventory_env["exec_a"])
    assert exec_client.get("/api/v1/purchasing/issues/", **headers_a1).status_code == 200
    assert exec_client.get("/api/v1/purchasing/maintenance/", **headers_a1).status_code == 200
    assert exec_client.get("/api/v1/purchasing/disposals/", **headers_a1).status_code == 200

    # 3. TEACHER granted INVENTORY responsibility can issue & return stock
    assign_staff_responsibility(
        school=inventory_env["school_a"],
        actor_membership=inventory_env["m_admin_a"],
        target_membership=inventory_env["m_staff_a"],
        work_division=WorkDivision.INVENTORY,
        actions=["view", "create", "edit"],
    )
    staff_client = APIClient()
    staff_client.force_authenticate(user=inventory_env["staff_a"])
    issue_res = staff_client.post(
        "/api/v1/purchasing/issues/",
        {
            "item": str(inventory_env["stock_a1"].id),
            "issued_to": "Physics Lab",
            "quantity_issued": 2,
        },
        format="json",
        **headers_a1,
    )
    assert issue_res.status_code == 201
    issue_a1_id = issue_res.data["data"]["id"]

    # 4. Branch A2 cannot view or return Branch A1 stock issues, nor access Branch A1 assets
    admin_a_client = APIClient()
    admin_a_client.force_authenticate(user=inventory_env["admin_a"])
    a2_issues = admin_a_client.get("/api/v1/purchasing/issues/", **headers_a2)
    assert a2_issues.status_code == 200
    assert a2_issues.data["results"] == []
    assert all(s["sku_code"] == "SYN-SKU-02" for s in a2_issues.data["stock"])
    assert (
        admin_a_client.post(
            f"/api/v1/purchasing/issues/{issue_a1_id}/return/",
            {"quantity": 1},
            format="json",
            **headers_a2,
        ).status_code
        == 404
    )
    assert (
        admin_a_client.post(
            "/api/v1/purchasing/maintenance/",
            {
                "asset": str(inventory_env["asset_a1"].id),
                "vendor_or_technician": "Cross Branch Tech",
                "reported_issue": "Should fail",
            },
            format="json",
            **headers_a2,
        ).status_code
        == 404
    )

    # 5. School B cannot view or mutate School A stock issues, assets, or disposals
    admin_b_client = APIClient()
    admin_b_client.force_authenticate(user=inventory_env["admin_b"])
    assert admin_b_client.get("/api/v1/purchasing/issues/", **headers_b1).data["results"] == []
    assert (
        admin_b_client.post(
            f"/api/v1/purchasing/issues/{issue_a1_id}/return/",
            {"quantity": 1},
            format="json",
            **headers_b1,
        ).status_code
        == 404
    )
    assert (
        admin_b_client.post(
            "/api/v1/purchasing/disposals/",
            {
                "asset": str(inventory_env["asset_a1"].id),
                "disposal_method": "scrap",
                "reason": "Cross school attempt",
                "approved_by_name": "Beta Admin",
                "reference_code": "DISP-B-01",
            },
            format="json",
            **headers_b1,
        ).status_code
        == 404
    )
