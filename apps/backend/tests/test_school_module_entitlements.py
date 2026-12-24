import pytest
from django.contrib.auth.hashers import make_password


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
