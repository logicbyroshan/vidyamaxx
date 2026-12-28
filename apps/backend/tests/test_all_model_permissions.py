"""
Automated audit verifying:
1. Every registered Django model has all 4 default CRUD permissions in `auth_permission`.
2. Every non-public DRF API endpoint enforces authentication (rejects anonymous requests).
3. SecurityPolicy.ip_whitelist_cidrs blocks unauthorized IPs while allowing whitelisted CIDRs and PLATFORM_ADMIN.
4. SecurityPolicy.role_matrix_json explicit overrides are enforced at runtime.
5. Self-service password change & profile update work cleanly.
"""

import pytest
from django.apps import apps
from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType
from django.urls import get_resolver
from rest_framework.test import APIClient

from core.accounts.models import User
from core.organizations.models import CustomerTenant, School
from core.permissions.models import SecurityPolicy, WorkDivision
from core.users.models import Membership, UserType


@pytest.mark.django_db
def test_every_django_model_has_crud_permissions():
    missing = []
    for model in apps.get_models():
        ct = ContentType.objects.get_for_model(model)
        perms = set(Permission.objects.filter(content_type=ct).values_list("codename", flat=True))
        expected = {
            f"add_{model._meta.model_name}",
            f"change_{model._meta.model_name}",
            f"delete_{model._meta.model_name}",
            f"view_{model._meta.model_name}",
        }
        diff = expected - perms
        if diff:
            missing.append(f"{model._meta.label}: {sorted(diff)}")
    assert not missing, f"Models missing default CRUD permissions: {missing}"


@pytest.mark.django_db
def test_core_priority_endpoints_reject_anonymous_users():
    client = APIClient()
    protected_paths = [
        "/api/v1/attendance/roster/",
        "/api/v1/students/",
        "/api/v1/students/id-cards/",
        "/api/v1/staff/",
        "/api/v1/finance/invoices/",
        "/api/v1/timetable/entries/",
        "/api/v1/timetable/periods/",
        "/api/v1/timetable/substitutions/",
        "/api/v1/examinations/cycles/",
        "/api/v1/examinations/grading-scale/",
        "/api/v1/examinations/report-card-template/",
        "/api/v1/examinations/report-cards/",
        "/api/v1/admissions/applications/",
        "/api/v1/admissions/enquiries/",
        "/api/v1/admissions/form-config/",
        "/api/v1/permissions/policies/",
        "/api/v1/audit/events/",
        "/api/v1/operations/tasks/",
        "/api/v1/messages/",
        "/api/v1/engagement/complaints/",
        "/api/v1/analytics/reports/",
        "/api/v1/auth/me/",
        "/api/v1/auth/password/change/",
    ]
    for path in protected_paths:
        resp = client.get(path) if "password/change" not in path else client.post(path, {})
        assert resp.status_code in (401, 403), f"Expected 401/403 on {path}, got {resp.status_code}"


@pytest.mark.django_db
def test_security_policy_ip_whitelist_and_role_matrix_enforced():
    tenant = CustomerTenant.objects.create(
        name="Perm Test Tenant", slug="perm-test-tenant", contact_email="perm@example.com"
    )
    school = School.objects.create(
        tenant=tenant, name="Perm Test School", short_code="PTS", city="Delhi", state="Delhi"
    )
    principal = User.objects.create_user(
        email="principal.perm@example.com", password="StrongPassword#2026!", full_name="Principal Perm"
    )
    Membership.objects.create(
        user=principal, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN, is_active=True
    )
    plat_admin = User.objects.create_user(
        email="plat.perm@example.com", password="StrongPassword#2026!", full_name="Platform Admin"
    )
    Membership.objects.create(
        user=plat_admin, tenant=tenant, school=None, user_type=UserType.PLATFORM_ADMIN, is_active=True
    )

    SecurityPolicy.objects.create(
        school=school,
        session_timeout_minutes=20,
        ip_whitelist_cidrs=["10.0.0.0/8"],
        role_matrix_json={UserType.SCHOOL_ADMIN: {WorkDivision.ADMISSIONS: {"create": False}}},
    )

    client = APIClient()
    client.force_authenticate(user=principal)
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}

    # Disallowed IP -> blocked for Principal
    blocked_resp = client.get("/api/v1/admissions/enquiries/", REMOTE_ADDR="192.0.2.55", **headers)
    assert blocked_resp.status_code == 403

    # Whitelisted IP -> GET allowed, POST blocked by role_matrix override
    allowed_get = client.get("/api/v1/admissions/enquiries/", REMOTE_ADDR="10.2.3.4", **headers)
    assert allowed_get.status_code == 200
    denied_post = client.post(
        "/api/v1/admissions/enquiries/",
        {"candidate_name": "Blocked Test", "applied_grade_label": "Class 5", "guardian_name": "Parent", "phone": "9876543210"},
        format="json",
        REMOTE_ADDR="10.2.3.4",
        **headers,
    )
    assert denied_post.status_code == 403

    # Platform Admin bypasses IP lock so school can never be permanently locked out
    plat_client = APIClient()
    plat_client.force_authenticate(user=plat_admin)
    plat_resp = plat_client.get("/api/v1/admissions/enquiries/", REMOTE_ADDR="192.0.2.55", **headers)
    assert plat_resp.status_code == 200


@pytest.mark.django_db
def test_auth_me_includes_security_policy_and_password_change_works():
    tenant = CustomerTenant.objects.create(
        name="Self Service Tenant", slug="self-svc-tenant", contact_email="svc@example.com"
    )
    school = School.objects.create(
        tenant=tenant, name="Self Service School", short_code="SSS", city="Jaipur", state="Rajasthan"
    )
    SecurityPolicy.objects.create(school=school, session_timeout_minutes=15, two_factor_enforced=True)
    user = User.objects.create_user(
        email="teacher.svc@example.com", password="OldPassword#2026!", full_name="Old Name"
    )
    Membership.objects.create(
        user=user, tenant=tenant, school=school, user_type=UserType.TEACHER, is_active=True
    )

    client = APIClient()
    client.force_authenticate(user=user)
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}

    me = client.get("/api/v1/auth/me/", **headers)
    assert me.status_code == 200
    assert me.data["security_policy"]["session_timeout_minutes"] == 15
    assert me.data["security_policy"]["two_factor_enforced"] is True

    upd = client.patch("/api/v1/auth/me/", {"full_name": "New Name", "phone": "9876500000"}, format="json", **headers)
    assert upd.status_code == 200
    assert upd.data["user"]["full_name"] == "New Name"

    pw = client.post(
        "/api/v1/auth/password/change/",
        {"current_password": "OldPassword#2026!", "new_password": "NewStrongPassword#2027!"},
        format="json",
        **headers,
    )
    assert pw.status_code == 200
    user.refresh_from_db()
    assert user.check_password("NewStrongPassword#2027!")


def test_url_resolver_loads_cleanly():
    resolver = get_resolver()
    assert len(resolver.url_patterns) > 0
