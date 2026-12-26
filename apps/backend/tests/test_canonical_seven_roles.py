"""
Regression tests for the 7 canonical roles and dynamic combined-role rules:
- Exact 7 UserType choices and zero legacy SUPER_ADMIN / SUPER_EXECUTIVE / STAFF.
- POST /api/v1/platform/subscriptions/create/ with mark_platform_admin_as_school_admin=True / False.
- PUT /api/v1/platform/dual-admin/ for Platform Admin + School Admin toggle & non-Platform-Admin 403.
- PUT /api/v1/permissions/delegation/<membership_id>/ with also_school_executive=True / False
  granting/revoking SCHOOL_EXECUTIVE for a TEACHER membership & non-School-Admin 403.
"""

import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.organizations.models import CustomerSubscription, School
from core.users.models import Membership, UserType


@pytest.mark.django_db
def test_exact_seven_canonical_user_types_and_no_legacy_roles():
    assert list(UserType.values) == [
        "PLATFORM_ADMIN",
        "PLATFORM_EXECUTIVE",
        "SCHOOL_ADMIN",
        "SCHOOL_EXECUTIVE",
        "TEACHER",
        "STUDENT",
        "PARENT",
        "DEMO",
    ]
    assert dict(UserType.choices) == {
        "PLATFORM_ADMIN": "Platform Admin",
        "PLATFORM_EXECUTIVE": "Platform Executive",
        "SCHOOL_ADMIN": "School Admin",
        "SCHOOL_EXECUTIVE": "School Executive",
        "TEACHER": "Teacher",
        "STUDENT": "Student",
        "PARENT": "Parent",
        "DEMO": "Demo",
    }
    for legacy in ("SUPER_ADMIN", "SUPER_EXECUTIVE", "STAFF"):
        assert legacy not in UserType.values
        assert not hasattr(UserType, legacy)


@pytest.mark.django_db
def test_subscription_create_with_and_without_dual_school_admin(api_client, saas_ecosystem):
    platform_admin = saas_ecosystem["super_admin"]
    platform_exec = saas_ecosystem["super_exec"]
    school_admin = saas_ecosystem["school_admin_a"]
    teacher = saas_ecosystem["staff_a"]

    # Non-Platform-Admin callers are rejected (403)
    for caller in (platform_exec, school_admin, teacher):
        api_client.force_authenticate(user=caller)
        denied = api_client.post(
            "/api/v1/platform/subscriptions/create/",
            {
                "plan_code": "ENTERPRISE_K12",
                "school_name": "Unauthorized School",
                "school_short_code": "UNAUTH-01",
                "platform_admin_email": platform_admin.email,
                "mark_platform_admin_as_school_admin": True,
            },
            format="json",
        )
        assert denied.status_code == 403

    api_client.force_authenticate(user=platform_admin)

    # 1. Provision with mark_platform_admin_as_school_admin=True
    dual_res = api_client.post(
        "/api/v1/platform/subscriptions/create/",
        {
            "plan_code": "ENTERPRISE_K12",
            "school_name": "Dual Role Academy",
            "school_short_code": "DUAL-01",
            "city": "Pune",
            "platform_admin_email": platform_admin.email,
            "platform_admin_name": platform_admin.full_name,
            "mark_platform_admin_as_school_admin": True,
            "billing_cycle": "annual",
        },
        format="json",
    )
    assert dual_res.status_code == 201
    dual_data = dual_res.json()
    assert dual_data["is_school_admin"] is True
    dual_school_id = dual_data["school"]["id"]
    assert School.objects.filter(id=dual_school_id, short_code="DUAL-01").exists()
    assert CustomerSubscription.objects.filter(id=dual_data["subscription"]["id"]).exists()
    assert Membership.objects.filter(
        user=platform_admin,
        school_id=dual_school_id,
        user_type=UserType.SCHOOL_ADMIN,
        is_active=True,
    ).exists()

    hdr_dual = {"HTTP_X_SCHOOL_ID": dual_school_id}
    me_dual = api_client.get("/api/v1/auth/me/", **hdr_dual)
    assert me_dual.status_code == 200
    me_dual_json = me_dual.json()
    assert me_dual_json["active_membership"]["user_type"] == UserType.SCHOOL_ADMIN
    dual_roles = {
        m["user_type"]
        for m in me_dual_json["memberships"]
        if m["school_id"] is None or m["school_id"] == dual_school_id
    }
    assert {UserType.PLATFORM_ADMIN, UserType.SCHOOL_ADMIN}.issubset(dual_roles)

    # Unlocks BOTH platform endpoints and school-admin-only endpoints
    assert api_client.get("/api/v1/platform/subscription/", **hdr_dual).status_code == 200
    assert api_client.get("/api/v1/platform/dual-admin/", **hdr_dual).status_code == 200
    assert api_client.get("/api/v1/accounting/accounts/", **hdr_dual).status_code == 200
    assert api_client.get("/api/v1/staff/payroll/runs/", **hdr_dual).status_code == 200
    assert api_client.get("/api/v1/forms/", **hdr_dual).status_code == 200

    # 2. Provision with mark_platform_admin_as_school_admin=False
    plat_only_res = api_client.post(
        "/api/v1/platform/subscriptions/create/",
        {
            "plan_code": "ENTERPRISE_K12",
            "school_name": "Platform Only Academy",
            "school_short_code": "PLAT-02",
            "city": "Jaipur",
            "platform_admin_email": platform_admin.email,
            "mark_platform_admin_as_school_admin": False,
            "billing_cycle": "monthly",
        },
        format="json",
    )
    assert plat_only_res.status_code == 201
    assert plat_only_res.json()["is_school_admin"] is False
    plat_only_school_id = plat_only_res.json()["school"]["id"]
    assert not Membership.objects.filter(
        user=platform_admin,
        school_id=plat_only_school_id,
        user_type=UserType.SCHOOL_ADMIN,
        is_active=True,
    ).exists()

    hdr_plat_only = {"HTTP_X_SCHOOL_ID": plat_only_school_id}
    me_plat_only = api_client.get("/api/v1/auth/me/", **hdr_plat_only)
    assert me_plat_only.status_code == 200
    school_roles = {
        m["user_type"]
        for m in me_plat_only.json()["memberships"]
        if m["school_id"] == plat_only_school_id
    }
    assert UserType.SCHOOL_ADMIN not in school_roles

    # Platform endpoints work, school-admin-only endpoints return 403
    assert api_client.get("/api/v1/platform/subscription/", **hdr_plat_only).status_code == 200
    assert api_client.get("/api/v1/accounting/accounts/", **hdr_plat_only).status_code == 403
    assert api_client.get("/api/v1/staff/payroll/runs/", **hdr_plat_only).status_code == 403
    assert api_client.get("/api/v1/forms/", **hdr_plat_only).status_code == 403

    # Toggle on via PUT /api/v1/platform/dual-admin/ -> unlocks school-admin endpoints
    toggle_on = api_client.put(
        "/api/v1/platform/dual-admin/",
        {
            "email": platform_admin.email,
            "school_id": plat_only_school_id,
            "is_school_admin": True,
        },
        format="json",
    )
    assert toggle_on.status_code == 200
    assert toggle_on.json()["is_school_admin"] is True
    assert api_client.get("/api/v1/accounting/accounts/", **hdr_plat_only).status_code == 200
    assert api_client.get("/api/v1/staff/payroll/runs/", **hdr_plat_only).status_code == 200
    assert api_client.get("/api/v1/forms/", **hdr_plat_only).status_code == 200


@pytest.mark.django_db
def test_platform_dual_admin_grant_revoke_and_authorization(api_client, saas_ecosystem):
    platform_admin = saas_ecosystem["super_admin"]
    platform_exec = saas_ecosystem["super_exec"]
    school_admin = saas_ecosystem["school_admin_a"]
    teacher = saas_ecosystem["staff_a"]
    school_a = saas_ecosystem["school_a"]
    hdr_a = {"HTTP_X_SCHOOL_ID": str(school_a.id)}

    # Non-Platform-Admin callers receive 403 on GET and PUT /api/v1/platform/dual-admin/
    exec_school_user = User.objects.create_user(
        email="schoolexec.dual@springfield.edu.in",
        password="TestPassword!123",
        full_name="School Exec Dual Test",
        is_verified=True,
    )
    Membership.objects.create(
        user=exec_school_user,
        tenant=saas_ecosystem["tenant"],
        school=school_a,
        default_branch=saas_ecosystem["branch_a1"],
        user_type=UserType.SCHOOL_EXECUTIVE,
    )
    for caller in (platform_exec, school_admin, exec_school_user, teacher):
        api_client.force_authenticate(user=caller)
        assert api_client.get("/api/v1/platform/dual-admin/").status_code == 403
        assert (
            api_client.put(
                "/api/v1/platform/dual-admin/",
                {
                    "email": platform_admin.email,
                    "school_id": str(school_a.id),
                    "is_school_admin": True,
                },
                format="json",
            ).status_code
            == 403
        )

    # Platform Admin grants SCHOOL_ADMIN for school_a, verifies access, then revokes
    api_client.force_authenticate(user=platform_admin)
    assert api_client.get("/api/v1/accounting/accounts/", **hdr_a).status_code == 403

    grant_res = api_client.put(
        "/api/v1/platform/dual-admin/",
        {
            "email": platform_admin.email,
            "school_id": str(school_a.id),
            "is_school_admin": True,
        },
        format="json",
    )
    assert grant_res.status_code == 200
    assert grant_res.json()["is_school_admin"] is True
    assert Membership.objects.filter(
        user=platform_admin,
        school=school_a,
        user_type=UserType.SCHOOL_ADMIN,
        is_active=True,
    ).exists()
    assert api_client.get("/api/v1/accounting/accounts/", **hdr_a).status_code == 200

    list_res = api_client.get("/api/v1/platform/dual-admin/")
    assert list_res.status_code == 200
    admin_row = next(
        a for a in list_res.json()["platform_admins"] if a["email"] == platform_admin.email
    )
    assert str(school_a.id) in admin_row["school_admin_school_ids"]

    revoke_res = api_client.put(
        "/api/v1/platform/dual-admin/",
        {
            "email": platform_admin.email,
            "school_id": str(school_a.id),
            "is_school_admin": False,
        },
        format="json",
    )
    assert revoke_res.status_code == 200
    assert revoke_res.json()["is_school_admin"] is False
    assert not Membership.objects.filter(
        user=platform_admin,
        school=school_a,
        user_type=UserType.SCHOOL_ADMIN,
        is_active=True,
    ).exists()
    assert api_client.get("/api/v1/accounting/accounts/", **hdr_a).status_code == 403


@pytest.mark.django_db
def test_teacher_also_school_executive_delegation_toggle_and_rbac(saas_ecosystem):
    school = saas_ecosystem["school_a"]
    branch = saas_ecosystem["branch_a1"]
    tenant = saas_ecosystem["tenant"]
    admin = saas_ecosystem["school_admin_a"]
    teacher = saas_ecosystem["staff_a"]
    m_teacher = saas_ecosystem["m_staff_a"]
    hdr = {"HTTP_X_SCHOOL_ID": str(school.id), "HTTP_X_BRANCH_ID": str(branch.id)}

    exec_caller = User.objects.create_user(
        email="exec.caller@springfield.edu.in",
        password="TestPassword!123",
        full_name="Exec Caller",
        is_verified=True,
    )
    Membership.objects.create(
        user=exec_caller,
        tenant=tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.SCHOOL_EXECUTIVE,
    )
    other_teacher = User.objects.create_user(
        email="other.teacher@springfield.edu.in",
        password="TestPassword!123",
        full_name="Other Teacher",
        is_verified=True,
    )
    Membership.objects.create(
        user=other_teacher,
        tenant=tenant,
        school=school,
        default_branch=branch,
        user_type=UserType.TEACHER,
    )

    c_admin = APIClient()
    c_admin.force_authenticate(user=admin)
    c_exec = APIClient()
    c_exec.force_authenticate(user=exec_caller)
    c_teacher = APIClient()
    c_teacher.force_authenticate(user=teacher)
    c_other_teacher = APIClient()
    c_other_teacher.force_authenticate(user=other_teacher)

    # Non-School-Admin (SCHOOL_EXECUTIVE and TEACHER) CANNOT toggle also_school_executive -> 403
    assert (
        c_exec.put(
            f"/api/v1/permissions/delegation/{m_teacher.id}/",
            {"also_school_executive": True},
            format="json",
            **hdr,
        ).status_code
        == 403
    )
    assert (
        c_teacher.put(
            f"/api/v1/permissions/delegation/{m_teacher.id}/",
            {"also_school_executive": True},
            format="json",
            **hdr,
        ).status_code
        == 403
    )

    # Baseline: TEACHER can submit leave (Teacher endpoint) but is blocked from Executive endpoints
    other_leave = c_other_teacher.post(
        "/api/v1/operations/leave/",
        {"start": "2030-05-01", "end": "2030-05-02", "reason": "Other Teacher Leave"},
        format="json",
        **hdr,
    )
    assert other_leave.status_code == 201
    other_leave_id = other_leave.data["id"]

    leave_1 = c_teacher.post(
        "/api/v1/operations/leave/",
        {"start": "2030-05-05", "end": "2030-05-06", "reason": "Conference"},
        format="json",
        **hdr,
    )
    assert leave_1.status_code == 201
    assert c_teacher.get("/api/v1/permissions/delegation/targets/", **hdr).status_code == 403
    assert (
        c_teacher.post(
            f"/api/v1/operations/leave/{other_leave_id}/decision/",
            {"status": "approved"},
            format="json",
            **hdr,
        ).status_code
        == 403
    )

    # SCHOOL_ADMIN grants also_school_executive=True to TEACHER membership
    grant_res = c_admin.put(
        f"/api/v1/permissions/delegation/{m_teacher.id}/",
        {"also_school_executive": True},
        format="json",
        **hdr,
    )
    assert grant_res.status_code == 200
    assert grant_res.data["is_school_executive"] is True
    assert Membership.objects.filter(
        user=teacher,
        school=school,
        user_type=UserType.SCHOOL_EXECUTIVE,
        is_active=True,
    ).exists()

    # GET /api/v1/auth/me/ reports both TEACHER and SCHOOL_EXECUTIVE memberships for this school
    me_dual = c_teacher.get("/api/v1/auth/me/", **hdr)
    assert me_dual.status_code == 200
    school_roles = {
        m["user_type"]
        for m in me_dual.json()["memberships"]
        if m["school_id"] == str(school.id)
    }
    assert school_roles == {UserType.TEACHER, UserType.SCHOOL_EXECUTIVE}

    # User can now access BOTH Teacher endpoints and School Executive endpoints
    assert c_teacher.get("/api/v1/operations/leave/", **hdr).status_code == 200
    leave_2 = c_teacher.post(
        "/api/v1/operations/leave/",
        {"start": "2030-06-10", "end": "2030-06-11", "reason": "Workshop"},
        format="json",
        **hdr,
    )
    assert leave_2.status_code == 201
    assert c_teacher.get("/api/v1/permissions/delegation/targets/", **hdr).status_code == 200
    assert (
        c_teacher.post(
            f"/api/v1/operations/leave/{other_leave_id}/decision/",
            {"status": "approved"},
            format="json",
            **hdr,
        ).status_code
        == 200
    )

    # SCHOOL_ADMIN revokes also_school_executive=False -> SCHOOL_EXECUTIVE membership deactivated
    revoke_res = c_admin.put(
        f"/api/v1/permissions/delegation/{m_teacher.id}/",
        {"also_school_executive": False},
        format="json",
        **hdr,
    )
    assert revoke_res.status_code == 200
    assert revoke_res.data["is_school_executive"] is False
    assert not Membership.objects.filter(
        user=teacher,
        school=school,
        user_type=UserType.SCHOOL_EXECUTIVE,
        is_active=True,
    ).exists()
    assert Membership.objects.filter(
        user=teacher,
        school=school,
        user_type=UserType.TEACHER,
        is_active=True,
    ).exists()

    me_revoked = c_teacher.get("/api/v1/auth/me/", **hdr)
    assert me_revoked.status_code == 200
    school_roles_after = {
        m["user_type"]
        for m in me_revoked.json()["memberships"]
        if m["school_id"] == str(school.id)
    }
    assert school_roles_after == {UserType.TEACHER}

    assert c_teacher.get("/api/v1/permissions/delegation/targets/", **hdr).status_code == 403
    assert (
        c_teacher.post(
            f"/api/v1/operations/leave/{other_leave_id}/decision/",
            {"status": "approved"},
            format="json",
            **hdr,
        ).status_code
        == 403
    )
