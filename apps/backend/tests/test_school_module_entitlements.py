import pytest
from django.contrib.auth.hashers import make_password
from django.utils import timezone
from core.users.models import Membership, UserType


SETTINGS = "/api/v1/schools/module-settings/"
ACTIVATE = "/api/v1/platform/subscription/activate/"
LIBRARY = "/api/v1/operations/library/books/"


@pytest.mark.django_db
def test_activation_and_school_module_permissions(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    subscription = fixture["subscription"]
    subscription.plan.features_json = {"modules": ["library", "reports"]}
    subscription.plan.save(update_fields=["features_json"])
    test_example = "synthetic-activation-fixture"
    subscription.license_key_hash = make_password(test_example)
    subscription.save(update_fields=["license_key_hash"])

    school_a = {"HTTP_X_SCHOOL_ID": str(fixture["school_a"].id)}
    school_b = {"HTTP_X_SCHOOL_ID": str(fixture["school_b"].id)}
    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.get(LIBRARY, **school_a).json()["code"] == "MODULE_UNAVAILABLE"
    assert api_client.post(ACTIVATE, {"license_key": test_example}, format="json", **school_a).status_code == 403
    assert api_client.patch(SETTINGS, {"disabled": []}, format="json", **school_a).status_code == 403

    api_client.force_authenticate(fixture["super_admin"])
    assert api_client.get("/api/v1/platform/module-schools/").json()["schools"][0]["id"] == str(fixture["school_a"].id)
    forbidden_school = f"/api/v1/platform/module-schools/{fixture['school_b'].id}/"
    assert api_client.patch(forbidden_school, {"disabled": []}, format="json").status_code == 404
    assert api_client.post(ACTIVATE, {"license_key": "invalid-example"}, format="json", **school_a).status_code == 400
    assert api_client.post(ACTIVATE, {"license_key": test_example}, format="json", **school_a).status_code == 200
    school_settings = f"/api/v1/platform/module-schools/{fixture['school_a'].id}/"
    assert api_client.patch(school_settings, {"disabled": ["library"]}, format="json").status_code == 200
    assert api_client.get(LIBRARY, **school_b).status_code == 403
    api_client.force_authenticate(fixture["school_admin_b"])
    assert api_client.get(LIBRARY, **school_b).status_code == 200

    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.get(LIBRARY, **school_a).status_code == 403
    assert api_client.get("/api/v1/analytics/reports/export/?domain=fees", **school_a).status_code == 403

    api_client.force_authenticate(fixture["super_exec"])
    assert api_client.get(school_settings).status_code == 200
    assert api_client.patch(school_settings, {"disabled": []}, format="json").status_code == 403


@pytest.mark.django_db
def test_restricted_module_aliases_and_aggregates(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    subscription = fixture["subscription"]
    subscription.plan.features_json = {"modules": ["students", "statistics", "reports"]}
    subscription.plan.save(update_fields=["features_json"])
    subscription.license_activated_at = timezone.now()
    subscription.save(update_fields=["license_activated_at"])

    api_client.force_authenticate(fixture["school_admin_a"])
    for path in (
        "/api/v1/students/id-cards/",
        "/api/v1/notifications/deliveries/",
        "/api/v1/attendance/records/",
    ):
        response = api_client.get(path)
        assert response.status_code == 403
        assert response.json()["code"] == "MODULE_UNAVAILABLE"

    dashboard = api_client.get("/api/v1/analytics/dashboard/").json()["data"]
    assert "total_students" in dashboard
    assert "attendance_exceptions" not in dashboard
    assert "fee_total_due_inr" not in dashboard
    statistics = api_client.get("/api/v1/analytics/statistics/").json()["data"]
    assert "students_summary" not in statistics
    assert "finance_summary" not in statistics
    assistant = api_client.post("/api/v1/analytics/ai/assist/", {"prompt": "Show fee totals"}, format="json")
    assert assistant.status_code == 403
    history = api_client.post("/api/v1/analytics/reports/", {"domain": "fees", "row_count": 1}, format="json")
    assert history.status_code == 403


@pytest.mark.django_db
def test_selected_workspace_is_honored_and_must_belong_to_the_user(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    teacher = fixture["m_staff_a"]
    executive = Membership.objects.create(
        user=fixture["staff_a"], tenant=fixture["tenant"],
        school=fixture["school_a"], user_type=UserType.SCHOOL_EXECUTIVE,
    )
    api_client.force_authenticate(fixture["staff_a"])
    scope = {"HTTP_X_SCHOOL_ID": str(fixture["school_a"].id)}
    for membership in (teacher, executive):
        response = api_client.get("/api/v1/auth/me/", HTTP_X_MEMBERSHIP_ID=str(membership.id), **scope)
        assert response.status_code == 200
        assert response.json()["active_membership"]["id"] == str(membership.id)
    foreign = str(fixture["m_admin_a"].id)
    response = api_client.get("/api/v1/auth/me/", HTTP_X_MEMBERSHIP_ID=foreign, **scope)
    assert response.status_code == 403
    assert response.json()["code"] == "WORKSPACE_UNAVAILABLE"


@pytest.mark.django_db
def test_module_addon_catalog_and_request_endpoint(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school_a_id = fixture["school_a"].id
    school_b_id = fixture["school_b"].id
    settings_url = f"/api/v1/platform/module-schools/{school_a_id}/"
    request_url = f"/api/v1/platform/module-schools/{school_a_id}/request-addon/"

    # Non-platform users cannot submit platform add-on requests
    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.post(request_url, {"module_ids": ["transport"]}, format="json").status_code == 403

    # Platform admin sees addon catalog with INR pricing
    api_client.force_authenticate(fixture["super_admin"])
    res = api_client.get(settings_url)
    assert res.status_code == 200
    body = res.json()
    assert len(body["addon_catalog"]) >= 10
    assert any(item["id"] == "transport" and item["price_annual_inr"] > 0 for item in body["addon_catalog"])

    # Cannot request for another tenant's school
    assert api_client.post(
        f"/api/v1/platform/module-schools/{school_b_id}/request-addon/",
        {"module_ids": ["transport"]},
        format="json",
    ).status_code == 404

    # Platform admin & executive can submit quote requests (logged, never bypasses license)
    req_res = api_client.post(
        request_url,
        {"module_ids": ["transport", "hostel"], "billing_cycle": "annual", "note": "Need for AY 2026-27"},
        format="json",
    )
    assert req_res.status_code == 201
    data = req_res.json()
    assert data["success"] is True
    assert data["reference"].startswith("ADDON-")
    assert data["estimated_total_inr"] == 19990 + 17990

    api_client.force_authenticate(fixture["super_exec"])
    exec_res = api_client.post(
        request_url,
        {"module_ids": ["library"], "billing_cycle": "monthly"},
        format="json",
    )
    assert exec_res.status_code == 201
    assert exec_res.json()["estimated_total_inr"] == 1299
