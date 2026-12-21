from test_phase5_school_operations import phase5_env  # noqa: F401

from core.organizations.models import School
from modules.inventory.models import InventoryStockItem


def test_purchasing(phase5_env):
    client, school, headers = (phase5_env[k] for k in ("client", "school", "headers"))
    url = "/api/v1/purchasing/"
    other = School.objects.create(tenant=school.tenant, name="Other", short_code="OTHER")
    item = InventoryStockItem.objects.create(
        school=school, branch=phase5_env["m_admin"].default_branch, sku_code="P", item_name="Paper", quantity_on_hand=0
    )
    foreign = InventoryStockItem.objects.create(school=other, sku_code="P", item_name="Paper")

    def post(path="", **fields):
        return client.post(url + path, fields, format="json", **headers)

    order = dict(reference="PO-1", supplier="Supplier", quantity=5, unit_price="20.50")
    assert post(item=str(foreign.pk), **order).status_code == 404
    row = post(item=str(item.pk), **order)
    assert row.status_code == 201
    assert post(item=str(item.pk), **order).status_code == 400
    path = f"{row.data['id']}/"
    delivery = dict(action="receive", quantity=2, expected_received=0)
    assert post(path, **delivery).status_code == 204
    assert post(path, **delivery).status_code == 400
    assert post(path, action="cancel", expected_received=2).status_code == 400
    assert post(path, action="receive", quantity=4, expected_received=2).status_code == 400
    assert post(path, action="receive", quantity=3, expected_received=2).status_code == 204
    item.refresh_from_db()
    assert item.quantity_on_hand == 5
    assert len(client.get(url, **headers).data["results"][0]["receipts"]) == 2
    client.force_authenticate(user=phase5_env["staff_user"])
    assert client.get(url, **headers).status_code == 403
