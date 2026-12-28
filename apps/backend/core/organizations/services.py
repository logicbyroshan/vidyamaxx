"""
VidyaFloww Tenant, School & Subscription Domain Services
"""

from datetime import date, timedelta
from decimal import Decimal
import secrets

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import status

from common.exceptions import ForbiddenActionError, VidyaFlowError
from core.campuses.models import Branch
from core.users.models import Membership, UserType
from platform_services.audit.services import record_audit_event
from .models import CustomerSubscription, CustomerTenant, PlatformInvoice, School, SubscriptionPlan


@transaction.atomic
def update_school_profile(*, school: School, actor_membership: Membership, validated_data: dict) -> School:
    for field, value in validated_data.items():
        setattr(school, field, value)
    school.save()

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action="SCHOOL_PROFILE_UPDATED",
        target_type="School",
        target_id=str(school.id),
        metadata={"updated_fields": list(validated_data.keys())},
    )
    return school


@transaction.atomic
def update_subscription_payment_method(*, subscription: CustomerSubscription, actor_membership: Membership, brand: str, last4: str, actor_roles: set[str] | None = None) -> CustomerSubscription:
    """Both Platform Admin and Platform Executive may update payment methods."""
    roles = actor_roles if actor_roles is not None else {actor_membership.user_type}
    if not (roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE}):
        raise ForbiddenActionError(message="Platform administrative access required.")

    subscription.payment_method_brand = brand[:40]
    subscription.payment_method_last4 = last4[-4:]
    subscription.save(update_fields=["payment_method_brand", "payment_method_last4", "updated_at"])

    record_audit_event(
        tenant_id=subscription.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="SUBSCRIPTION_PAYMENT_METHOD_UPDATED",
        target_type="CustomerSubscription",
        target_id=str(subscription.id),
        metadata={"brand": subscription.payment_method_brand, "last4": subscription.payment_method_last4},
    )
    return subscription


@transaction.atomic
def cancel_customer_subscription(*, subscription: CustomerSubscription, actor_membership: Membership, reason: str = "", actor_roles: set[str] | None = None) -> CustomerSubscription:
    """
    Platform Executive must NOT be able to cancel the subscription.
    Only a Platform Admin governing the CustomerTenant can cancel.
    """
    roles = actor_roles if actor_roles is not None else {actor_membership.user_type}
    if UserType.PLATFORM_ADMIN not in roles:
        record_audit_event(
            tenant_id=subscription.tenant_id,
            actor_user_id=actor_membership.user_id,
            actor_name=actor_membership.user.full_name,
            actor_role_label=actor_membership.user_type,
            category="Permissions",
            action="SUBSCRIPTION_CANCEL_DENIED",
            target_type="CustomerSubscription",
            target_id=str(subscription.id),
            status="Blocked",
            metadata={"attempted_by_type": actor_membership.user_type},
        )
        raise ForbiddenActionError(
            message="Platform Executives are prohibited from cancelling platform subscriptions. Only Platform Admin may cancel.",
            code="PLATFORM_ADMIN_REQUIRED",
        )

    if subscription.status == CustomerSubscription.Status.CANCELLED:
        raise VidyaFlowError(
            message="Subscription is already cancelled.",
            code="ALREADY_CANCELLED",
            status_code=status.HTTP_409_CONFLICT,
        )

    subscription.status = CustomerSubscription.Status.CANCELLED
    subscription.cancelled_at = timezone.now()
    subscription.cancelled_by = actor_membership.user
    subscription.cancellation_reason = reason
    subscription.save(
        update_fields=["status", "cancelled_at", "cancelled_by", "cancellation_reason", "updated_at"]
    )

    record_audit_event(
        tenant_id=subscription.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="SUBSCRIPTION_CANCELLED",
        target_type="CustomerSubscription",
        target_id=str(subscription.id),
    )
    return subscription


@transaction.atomic
def provision_subscription_with_admin(
    *,
    actor_membership: Membership,
    actor_roles: set[str],
    plan_code: str,
    school_name: str,
    school_short_code: str,
    platform_admin_email: str,
    platform_admin_name: str = "",
    mark_as_school_admin: bool = False,
    billing_cycle: str = "annual",
    city: str = "",
) -> dict:
    """
    Creates or updates a school & subscription under the actor's tenant (or provisions a new subscription),
    ensures `platform_admin_email` holds PLATFORM_ADMIN, and when `mark_as_school_admin=True`,
    grants that same email SCHOOL_ADMIN on the provisioned school so all modules of both roles are visible.
    """
    if UserType.PLATFORM_ADMIN not in actor_roles:
        raise ForbiddenActionError(
            message="Only Platform Admin can create subscriptions or provision dual Platform + School Admin access.",
            code="PLATFORM_ADMIN_REQUIRED",
        )

    plan = SubscriptionPlan.objects.filter(code=plan_code, is_active=True).first()
    if not plan:
        raise VidyaFlowError(message=f"Subscription plan '{plan_code}' was not found.", code="PLAN_NOT_FOUND")

    User = get_user_model()
    email_norm = platform_admin_email.strip().lower()
    target_user, created = User.objects.get_or_create(
        email=email_norm,
        defaults={
            "full_name": platform_admin_name.strip() or email_norm.split("@")[0].replace(".", " ").title(),
            "is_verified": True,
            "is_active": True,
            "is_staff": True,
        },
    )
    if created:
        target_user.set_unusable_password()
        target_user.save(update_fields=["password"])

    tenant = actor_membership.tenant
    Membership.objects.update_or_create(
        user=target_user,
        tenant=tenant,
        school=None,
        user_type=UserType.PLATFORM_ADMIN,
        defaults={"is_active": True},
    )

    clean_code = school_short_code.strip().upper()
    school, _ = School.objects.get_or_create(
        tenant=tenant,
        short_code=clean_code,
        defaults={
            "name": school_name.strip(),
            "city": city.strip() or "New Delhi, India",
            "principal_name": target_user.full_name,
        },
    )
    branch, _ = Branch.objects.get_or_create(
        school=school,
        code="MAIN-01",
        defaults={
            "name": f"{school.name} (Main Campus)",
            "city": school.city,
            "principal_name": target_user.full_name,
            "is_primary": True,
            "status": Branch.Status.ACTIVE,
        },
    )

    if mark_as_school_admin:
        Membership.objects.update_or_create(
            user=target_user,
            tenant=tenant,
            school=school,
            user_type=UserType.SCHOOL_ADMIN,
            defaults={"default_branch": branch, "is_active": True},
        )
    else:
        Membership.objects.filter(
            user=target_user, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN
        ).update(is_active=False)

    today = timezone.localdate()
    period_days = 365 if billing_cycle == "annual" else 30
    amount = plan.price_annual_inr if billing_cycle == "annual" else plan.price_monthly_inr
    raw_license_key = secrets.token_urlsafe(24)
    sub = CustomerSubscription.objects.create(
        tenant=tenant,
        plan=plan,
        license_key_prefix=f"VF-{slugify(plan.code)[:6].upper()}-{today.year}",
        license_key_hash=make_password(raw_license_key),
        status=CustomerSubscription.Status.ACTIVE,
        current_period_start=today,
        current_period_end=today + timedelta(days=period_days),
        payment_method_brand="VISA",
        payment_method_last4="4242",
    )
    PlatformInvoice.objects.create(
        subscription=sub,
        invoice_number=f"INV-{today.strftime('%Y%m')}-{str(sub.id)[:6].upper()}",
        billing_date=today,
        amount_inr=amount,
        description=f"{plan.name} ({billing_cycle.title()} Subscription)",
        payment_method_label="Corporate Billing",
        status=PlatformInvoice.Status.PAID,
        paid_at=timezone.now(),
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=tenant.id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Finance",
        action="SUBSCRIPTION_PROVISIONED",
        target_type="CustomerSubscription",
        target_id=str(sub.id),
        metadata={
            "school_code": school.short_code,
            "platform_admin_email": email_norm,
            "mark_as_school_admin": mark_as_school_admin,
        },
    )
    return {
        "subscription": sub,
        "school": school,
        "user": target_user,
        "is_school_admin": mark_as_school_admin,
        "license_key": raw_license_key,
    }


@transaction.atomic
def set_platform_admin_school_admin_access(
    *,
    actor_membership: Membership,
    actor_roles: set[str],
    school: School,
    email: str,
    is_school_admin: bool,
) -> dict:
    if UserType.PLATFORM_ADMIN not in actor_roles:
        raise ForbiddenActionError(
            message="Only Platform Admin can manage dual Platform Admin + School Admin assignment.",
            code="PLATFORM_ADMIN_REQUIRED",
        )
    if school.tenant_id != actor_membership.tenant_id:
        raise ForbiddenActionError(message="School belongs to a different tenant.")

    User = get_user_model()
    target_user = User.objects.filter(email__iexact=email.strip()).first()
    if not target_user or not Membership.objects.filter(
        user=target_user, tenant_id=actor_membership.tenant_id, user_type=UserType.PLATFORM_ADMIN, is_active=True
    ).exists():
        raise VidyaFlowError(
            message="Specified email must belong to an active Platform Admin of this tenant.",
            code="PLATFORM_ADMIN_NOT_FOUND",
        )

    default_branch = Branch.objects.filter(school=school, is_primary=True).first() or Branch.objects.filter(school=school).first()
    if is_school_admin:
        Membership.objects.update_or_create(
            user=target_user,
            tenant_id=actor_membership.tenant_id,
            school=school,
            user_type=UserType.SCHOOL_ADMIN,
            defaults={"default_branch": default_branch, "is_active": True},
        )
    else:
        Membership.objects.filter(
            user=target_user, tenant_id=actor_membership.tenant_id, school=school, user_type=UserType.SCHOOL_ADMIN
        ).update(is_active=False)

    record_audit_event(
        school_id=school.id,
        tenant_id=actor_membership.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Permissions",
        action="DUAL_PLATFORM_SCHOOL_ADMIN_UPDATED",
        target_type="User",
        target_id=str(target_user.id),
        metadata={"email": target_user.email, "school_code": school.short_code, "is_school_admin": is_school_admin},
    )
    return {"email": target_user.email, "full_name": target_user.full_name, "school_id": str(school.id), "is_school_admin": is_school_admin}
