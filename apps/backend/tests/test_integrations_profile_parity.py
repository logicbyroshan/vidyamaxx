"""
Verification suite for Integrations Catalog Config/Test & School Profile Parity:
1. School-scoped Integration Catalog GET/PUT/PATCH + write-only secret masking
   (raw api_key/api_secret never stored in DB, returned in API, or logged in audit)
2. Integration Catalog Test Connection endpoint (catalog items + chatgpt/openai)
3. School Contact & Digital Presence GET/PATCH (/api/v1/schools/profile/contact/)
4. School Profile (/api/v1/schools/current/) & Branches (/api/v1/schools/branches/)
5. RBAC enforcement & cross-school tenant isolation
"""

import json

import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType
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
def parity_env(db):
    platform_a = _make_user("int.platform.a@example.test", "Integration Platform Alpha")
    admin_a = _make_user("int.admin.a@example.test", "Integration Admin Alpha")
    admin_b = _make_user("int.admin.b@example.test", "Integration Admin Beta")
    teacher_a = _make_user("int.teacher.a@example.test", "Integration Teacher Alpha")

    tenant_a = CustomerTenant.objects.create(
        name="Integration Trust Alpha",
        slug="int-trust-alpha",
        owner_user=admin_a,
    )
    school_a = School.objects.create(
        tenant=tenant_a,
        name="Adarsh Alpha School",
        short_code="AAS-01",
        city="Bhopal",
        state="Madhya Pradesh",
        pincode="462001",
    )
    branch_a = Branch.objects.create(
        school=school_a,
        code="MAIN",
        name="Alpha Main Campus",
        city="Bhopal",
        board="CBSE",
        principal_name="Dr. Meera Sharma",
        is_primary=True,
    )

    tenant_b = CustomerTenant.objects.create(
        name="Integration Trust Beta",
        slug="int-trust-beta",
        owner_user=admin_b,
    )
    school_b = School.objects.create(
        tenant=tenant_b,
        name="Adarsh Beta School",
        short_code="ABS-01",
        city="Indore",
        state="Madhya Pradesh",
        pincode="452001",
    )
    Branch.objects.create(
        school=school_b,
        code="MAIN-B",
        name="Beta Main Campus",
        city="Indore",
        is_primary=True,
    )

    Membership.objects.create(
        user=platform_a,
        tenant=tenant_a,
        school=school_a,
        user_type=UserType.PLATFORM_ADMIN,
    )
    Membership.objects.create(
        user=admin_a,
        tenant=tenant_a,
        school=school_a,
        user_type=UserType.SCHOOL_ADMIN,
    )
    Membership.objects.create(
        user=teacher_a,
        tenant=tenant_a,
        school=school_a,
        user_type=UserType.TEACHER,
    )
    Membership.objects.create(
        user=admin_b,
        tenant=tenant_b,
        school=school_b,
        user_type=UserType.SCHOOL_ADMIN,
    )

    return {
        "platform_a": platform_a,
        "admin_a": admin_a,
        "admin_b": admin_b,
        "teacher_a": teacher_a,
        "school_a": school_a,
        "school_b": school_b,
        "branch_a": branch_a,
    }


def _client_for(user: User, school: School) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    client.defaults["HTTP_X_SCHOOL_ID"] = str(school.id)
    return client


@pytest.mark.django_db
def test_integration_catalog_config_masking_persistence_and_isolation(parity_env):
    client_a = _client_for(parity_env["admin_a"], parity_env["school_a"])
    client_b = _client_for(parity_env["admin_b"], parity_env["school_b"])
    teacher_client = _client_for(parity_env["teacher_a"], parity_env["school_a"])

    # Teacher cannot access or mutate catalog config
    assert teacher_client.get("/api/v1/schools/integrations/catalog/").status_code == 403
    assert (
        teacher_client.put(
            "/api/v1/schools/integrations/catalog/",
            {"integration_id": "razorpay", "enabled": True},
            format="json",
        ).status_code
        == 403
    )

    raw_key = "rzp_live_supersecret_9876"
    raw_secret = "whsec_ultra_secret_4321"

    put_resp = client_a.put(
        "/api/v1/schools/integrations/catalog/",
        {
            "integration_id": "razorpay",
            "enabled": True,
            "provider_mode": "live",
            "identifier": "rzp_live_merchant_01",
            "endpoint_url": "https://erp.example.test/webhooks/razorpay",
            "api_key": raw_key,
            "api_secret": raw_secret,
        },
        format="json",
    )
    assert put_resp.status_code == 200
    item = put_resp.json()["item"]
    assert item["integration_id"] == "razorpay"
    assert item["is_configured"] is True
    assert item["enabled"] is True
    assert item["provider_mode"] == "live"
    assert item["identifier"] == "rzp_live_merchant_01"
    assert item["key_hint"].endswith("9876")
    assert item["secret_hint"].endswith("4321")
    assert raw_key not in json.dumps(put_resp.json())
    assert raw_secret not in json.dumps(put_resp.json())

    # Reload GET returns masked config and never raw secrets
    get_resp = client_a.get("/api/v1/schools/integrations/catalog/")
    assert get_resp.status_code == 200
    rzp_saved = get_resp.json()["items"]["razorpay"]
    assert rzp_saved["enabled"] is True
    assert rzp_saved["key_hint"].endswith("9876")
    assert raw_key not in json.dumps(get_resp.json())
    assert raw_secret not in json.dumps(get_resp.json())

    # Raw secrets must never appear in DB SchoolSetting or AuditEvent
    setting = SchoolSetting.objects.get(school=parity_env["school_a"], key="integration.catalog")
    assert raw_key not in json.dumps(setting.value_json)
    assert raw_secret not in json.dumps(setting.value_json)
    audit = AuditEvent.objects.filter(
        school_id=parity_env["school_a"].id,
        action="INTEGRATION_CATALOG_UPDATED",
    ).latest("created_at")
    assert raw_key not in json.dumps(audit.metadata_json)
    assert raw_secret not in json.dumps(audit.metadata_json)

    # School B is isolated
    get_b = client_b.get("/api/v1/schools/integrations/catalog/")
    assert get_b.status_code == 200
    assert "razorpay" not in get_b.json()["items"]

    # Clear key resets configuration
    clear_resp = client_a.put(
        "/api/v1/schools/integrations/catalog/",
        {"integration_id": "razorpay", "clear_key": True},
        format="json",
    )
    assert clear_resp.status_code == 200
    cleared = clear_resp.json()["item"]
    assert cleared["is_configured"] is False
    assert cleared["enabled"] is False
    assert cleared["key_hint"] == ""
    assert cleared["secret_hint"] == ""


@pytest.mark.django_db
def test_integration_catalog_test_connection_flow(parity_env):
    client_a = _client_for(parity_env["admin_a"], parity_env["school_a"])

    # Unconfigured integration fails test cleanly
    fail_resp = client_a.post(
        "/api/v1/schools/integrations/catalog/test/",
        {"integration_id": "google-meet"},
        format="json",
    )
    assert fail_resp.status_code == 200
    assert fail_resp.json()["result"]["ok"] is False
    assert fail_resp.json()["result"]["status"] == "failed"

    # Configure Google Meet & test
    save_resp = client_a.put(
        "/api/v1/schools/integrations/catalog/",
        {
            "integration_id": "google-meet",
            "enabled": True,
            "identifier": "school.edu.in",
            "endpoint_url": "https://meet.google.com",
        },
        format="json",
    )
    assert save_resp.status_code == 200

    ok_resp = client_a.post(
        "/api/v1/schools/integrations/catalog/test/",
        {"integration_id": "google-meet"},
        format="json",
    )
    assert ok_resp.status_code == 200
    res_data = ok_resp.json()["result"]
    assert res_data["ok"] is True
    assert res_data["status"] == "connected"

    # Verify last_test_status persisted
    cat_get = client_a.get("/api/v1/schools/integrations/catalog/")
    assert cat_get.json()["items"]["google-meet"]["last_test_status"] == "passed"

    # OpenAI (chatgpt) test via catalog/test/
    client_a.put(
        "/api/v1/schools/integrations/openai/",
        {"api_key": "sk-test-openai-9988", "enabled": True, "model_name": "gpt-4o-mini"},
        format="json",
    )
    openai_test = client_a.post(
        "/api/v1/schools/integrations/catalog/test/",
        {"integration_id": "chatgpt"},
        format="json",
    )
    assert openai_test.status_code == 200
    assert openai_test.json()["result"]["ok"] is True


@pytest.mark.django_db
def test_school_profile_contact_current_and_branches(parity_env):
    client_a = _client_for(parity_env["admin_a"], parity_env["school_a"])
    client_b = _client_for(parity_env["admin_b"], parity_env["school_b"])
    teacher_client = _client_for(parity_env["teacher_a"], parity_env["school_a"])

    # Teacher can read contact profile, cannot patch
    assert teacher_client.get("/api/v1/schools/profile/contact/").status_code == 200
    assert (
        teacher_client.patch(
            "/api/v1/schools/profile/contact/",
            {"email": "hack@example.test"},
            format="json",
        ).status_code
        == 403
    )

    # Admin updates contact & digital presence
    patch_contact = client_a.patch(
        "/api/v1/schools/profile/contact/",
        {
            "email": "office@adarshalpha.edu.in",
            "phone": "+91 755 2401122",
            "website": "https://adarshalpha.edu.in",
            "address": "Plot 14, Arera Colony",
        },
        format="json",
    )
    assert patch_contact.status_code == 200
    c = patch_contact.json()["contact"]
    assert c["email"] == "office@adarshalpha.edu.in"
    assert c["phone"] == "+91 755 2401122"
    assert c["website"] == "https://adarshalpha.edu.in"
    assert c["address"] == "Plot 14, Arera Colony"

    # Reload & School B isolation
    get_a = client_a.get("/api/v1/schools/profile/contact/")
    assert get_a.status_code == 200
    assert get_a.json()["contact"]["email"] == "office@adarshalpha.edu.in"

    get_b = client_b.get("/api/v1/schools/profile/contact/")
    assert get_b.status_code == 200
    assert get_b.json()["contact"]["email"] == ""

    # School current PATCH (Platform Admin) + Branches GET
    platform_client = _client_for(parity_env["platform_a"], parity_env["school_a"])
    patch_school = platform_client.patch(
        "/api/v1/schools/current/",
        {
            "name": "Adarsh Alpha Senior Secondary",
            "udise_code": "23320104501",
            "principal_name": "Dr. Meera Sharma",
        },
        format="json",
    )
    assert patch_school.status_code == 200
    assert patch_school.json()["school"]["udise_code"] == "23320104501"

    branches_resp = client_a.get("/api/v1/schools/branches/")
    assert branches_resp.status_code == 200
    assert len(branches_resp.json()["results"]) == 1
    assert branches_resp.json()["results"][0]["code"] == "MAIN"
