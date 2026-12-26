"""
Tests for strict Test Mode live-key guards and /integrations/payment/status/ readiness API.
"""

from decimal import Decimal

import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from core.accounts.models import User
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType
from modules.finance.models import StudentFeeInvoice


@pytest.mark.django_db
@override_settings(
    PAYMENT_SANDBOX_ENABLED=False,
    RAZORPAY_TEST_MODE_ENABLED=False,
    RAZORPAY_PROVIDER_TEST_MODE=False,
)
def test_payment_provider_blocks_live_keys_and_unconfigured_orders(monkeypatch):
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_live_forbidden_key")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "synthetic-secret")
    monkeypatch.delenv("RAZORPAY_WEBHOOK_SECRET", raising=False)

    admin = User.objects.create_user(
        email="pay.guard@test.local", phone="+919900002001", full_name="Pay Guard Admin", is_verified=True
    )
    teacher = User.objects.create_user(
        email="pay.tchr@test.local", phone="+919900002002", full_name="Pay Teacher", is_verified=True
    )
    tenant = CustomerTenant.objects.create(name="Pay Trust", slug="pay-guard-trust", owner_user=admin)
    school = School.objects.create(tenant=tenant, short_code="PAY-GRD", name="Pay Guard School")
    Membership.objects.create(user=admin, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN)
    Membership.objects.create(user=teacher, tenant=tenant, school=school, user_type=UserType.TEACHER)

    inv = StudentFeeInvoice.objects.create(
        school=school,
        invoice_number="INV-GRD-001",
        student_name="Test Student",
        class_section_label="10-A",
        net_assessed_fee_inr=Decimal("1000.00"),
        due_amount_inr=Decimal("1000.00"),
    )

    client = APIClient()
    client.force_authenticate(user=admin)
    client.credentials(HTTP_X_SCHOOL_ID=str(school.id))

    # Readiness endpoint reports unconfigured + live key rejected + never leaks key strings
    status_res = client.get("/api/v1/integrations/payment/status/")
    assert status_res.status_code == 200
    status_body = status_res.json()
    assert status_body["active_mode"] == "unconfigured"
    assert status_body["live_keys_blocked"] is True
    assert status_body["live_key_rejected"] is True
    assert status_body["razorpay_credentials_configured"] is False
    assert "rzp_live_forbidden_key" not in str(status_body)
    assert "synthetic-secret" not in str(status_body)

    # Order creation fails closed cleanly when sandbox=False with rzp_live_* and when sandbox=True with sandbox disabled
    order_res = client.post(
        "/api/v1/integrations/payment/orders/",
        {"invoice_id": str(inv.id), "amount_inr": "500.00", "provider": "razorpay", "sandbox": False},
        format="json",
    )
    assert order_res.status_code == 400
    assert order_res.json()["code"] == "LIVE_KEY_FORBIDDEN_IN_TEST_MODE"

    sb_res = client.post(
        "/api/v1/integrations/payment/orders/",
        {"invoice_id": str(inv.id), "amount_inr": "500.00", "provider": "razorpay", "sandbox": True},
        format="json",
    )
    assert sb_res.status_code == 403
    assert sb_res.json()["code"] == "SANDBOX_DISABLED"

    # Unscoped Teacher denied access to payment status
    t_client = APIClient()
    t_client.force_authenticate(user=teacher)
    t_client.credentials(HTTP_X_SCHOOL_ID=str(school.id))
    assert t_client.get("/api/v1/integrations/payment/status/").status_code == 403


@pytest.mark.django_db
@override_settings(PAYMENT_SANDBOX_ENABLED=True, RAZORPAY_TEST_MODE_ENABLED=True)
def test_payment_provider_status_labels_test_mode_vs_simulation_and_matches_notifications(monkeypatch):
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_validprefix123")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "synthetic-test-secret")
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", "synthetic-wh-secret")

    admin = User.objects.create_user(
        email="pay.ok@test.local", phone="+919900002011", full_name="Pay Ready Admin", is_verified=True
    )
    tenant = CustomerTenant.objects.create(name="Pay Ready Trust", slug="pay-ready-trust", owner_user=admin)
    school = School.objects.create(tenant=tenant, short_code="PAY-RDY", name="Pay Ready School")
    Membership.objects.create(user=admin, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN)

    client = APIClient()
    client.force_authenticate(user=admin)
    client.credentials(HTTP_X_SCHOOL_ID=str(school.id))

    pay_res = client.get("/api/v1/integrations/payment/status/")
    assert pay_res.status_code == 200
    p = pay_res.json()
    assert p["active_mode"] == "razorpay_test_mode"
    assert p["is_simulated"] is False
    assert p["razorpay_credentials_configured"] is True
    assert p["razorpay_webhook_secret_configured"] is True
    assert "rzp_test_validprefix123" not in str(p)
    assert "synthetic-test-secret" not in str(p)
    assert "synthetic-wh-secret" not in str(p)

    # Notification channel status consistency check
    notif_res = client.get("/api/v1/notifications/channel-status/")
    assert notif_res.status_code == 200
    n = notif_res.json()
    assert "channels" in n
    assert n["channels"]["sms"]["mode"] == "sandbox"
    assert n["channels"]["whatsapp"]["mode"] in ("sandbox", "unconfigured")
