"""
Regression tests for the DEMO role across all modules, restricted-plan bypass,
Security Matrix, and strict cross-tenant isolation.
"""

from datetime import date
from decimal import Decimal
import pytest

from core.accounts.models import User
from core.organizations.models import CustomerSubscription, CustomerTenant, SubscriptionPlan
from core.users.models import Membership, UserType


@pytest.mark.django_db
def test_demo_role_full_module_access_and_plan_bypass(api_client, saas_ecosystem):
    tenant = saas_ecosystem["tenant"]
    school_a = saas_ecosystem["school_a"]
    branch_a1 = saas_ecosystem["branch_a1"]

    demo_user = User.objects.create_user(
        email="demo.tester@springfield.edu.in",
        password="TestPassword!123",
        full_name="Demo Tester",
        is_verified=True,
        is_staff=True,
    )
    Membership.objects.create(
        user=demo_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.DEMO,
    )

    # Lock school_a with restricted subscription plan + disabled modules
    restricted_plan = SubscriptionPlan.objects.create(
        code="DEMO_RESTRICTED_TEST",
        name="Minimal Plan",
        max_schools=1,
        max_students=500,
        price_monthly_inr=Decimal("0.00"),
        price_annual_inr=Decimal("0.00"),
        features_json={"modules": ["students"]},
        is_active=True,
    )
    CustomerSubscription.objects.create(
        tenant=tenant,
        plan=restricted_plan,
        status=CustomerSubscription.Status.ACTIVE,
        current_period_start=date(2026, 1, 1),
        current_period_end=date(2027, 12, 31),
        license_key_prefix="VF-RST-1",
        license_key_hash="non-secret-test-hash",
        license_activated_at=saas_ecosystem["super_admin"].date_joined,
    )
    school_a.disabled_modules = ["accounting", "finance", "library", "hostel", "transport", "payroll"]
    school_a.save(update_fields=["disabled_modules"])

    api_client.force_authenticate(user=demo_user)
    hdr_a = {"HTTP_X_SCHOOL_ID": str(school_a.id), "HTTP_X_BRANCH_ID": str(branch_a1.id)}

    # 1. /auth/me/ accurately exposes DEMO identity
    me_res = api_client.get("/api/v1/auth/me/", **hdr_a)
    assert me_res.status_code == 200
    assert me_res.json()["active_membership"]["user_type"] == UserType.DEMO

    # 2. All modules (Platform governance + School Admin + Finance/Accounting + Academics + Operations + Family Forms/Messages) work
    endpoints = [
        "/api/v1/platform/subscription/",
        "/api/v1/platform/module-schools/",
        "/api/v1/permissions/policies/",
        "/api/v1/audit/events/",
        "/api/v1/students/",
        "/api/v1/admissions/enquiries/",
        "/api/v1/academics/sessions/",
        "/api/v1/attendance/roster/",
        "/api/v1/timetable/entries/",
        "/api/v1/homework/assignments/",
        "/api/v1/examinations/cycles/",
        "/api/v1/examinations/online/",
        "/api/v1/finance/invoices/",
        "/api/v1/accounting/accounts/",
        "/api/v1/staff/payroll/runs/",
        "/api/v1/purchasing/",
        "/api/v1/operations/library/books/",
        "/api/v1/operations/hostel/allocations/",
        "/api/v1/operations/transport/routes/",
        "/api/v1/operations/calendar/year/",
        "/api/v1/operations/tasks/",
        "/api/v1/operations/leave/",
        "/api/v1/engagement/circulars/",
        "/api/v1/engagement/complaints/",
        "/api/v1/engagement/surveys/",
        "/api/v1/analytics/statistics/",
        "/api/v1/analytics/reports/",
        "/api/v1/forms/",
        "/api/v1/messages/",
    ]
    for ep in endpoints:
        res = api_client.get(ep, **hdr_a)
        assert res.status_code == 200, f"Expected 200 on {ep} for DEMO, got {res.status_code}: {res.content}"

    # 3. Interactive writes succeed across restricted & admin modules
    enquiry_res = api_client.post(
        "/api/v1/admissions/enquiries/",
        {
            "candidate_name": "Demo Enquiry Child",
            "guardian_name": "Demo Parent",
            "phone": "+919876543299",
            "applied_grade_label": "Grade 5",
        },
        format="json",
        **hdr_a,
    )
    assert enquiry_res.status_code in (200, 201), enquiry_res.content

    policy_res = api_client.patch(
        "/api/v1/permissions/policies/",
        {"session_timeout_minutes": 45},
        format="json",
        **hdr_a,
    )
    assert policy_res.status_code == 200

    # 4. Cross-tenant boundary remains strictly enforced (403)
    other_tenant = CustomerTenant.objects.create(
        slug="other-tenant-isolation",
        name="Other Trust",
        owner_user=saas_ecosystem["school_admin_a"],
        contact_email="other@isolation.local",
        contact_phone="+919999988888",
    )
    from core.organizations.models import School

    other_school = School.objects.create(
        tenant=other_tenant,
        short_code="OTH-01",
        name="Other Tenant School",
        city="Mumbai",
    )
    cross_res = api_client.get("/api/v1/students/", HTTP_X_SCHOOL_ID=str(other_school.id))
    assert cross_res.status_code == 403
