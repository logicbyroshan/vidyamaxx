from drf_spectacular.utils import extend_schema
from django.contrib.auth.hashers import check_password
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as drf_serializers, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from common.exceptions import VidyaFlowError
from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedPlatformUser,
    IsAuthenticatedTenantMember,
    IsPlatformAdminOnly,
    effective_roles,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import Membership, UserType
from platform_services.audit.services import record_audit_event
from .models import CustomerSubscription, School, SubscriptionPlan
from .entitlements import (
    MODULE_ADDON_CATALOG,
    SERVER_CONTROLLED_MODULES,
    current_subscription,
    plan_modules,
)
from .serializers import SchoolSerializer, SubscriptionSerializer
from .services import (
    cancel_customer_subscription,
    provision_subscription_with_admin,
    set_platform_admin_school_admin_access,
    update_school_profile,
    update_subscription_payment_method,
)


class SchoolModuleSettingsView(APIView):
    def get_permissions(self):
        return [IsPlatformAdminOnly() if self.request.method == "PATCH" else IsAuthenticatedTenantMember()]

    def response(self, school):
        sub = current_subscription(school.tenant_id)
        included = plan_modules(sub)
        return Response({
            "controlled": sorted(SERVER_CONTROLLED_MODULES),
            "included": sorted(included),
            "configured_disabled": school.disabled_modules,
            "disabled": sorted(set(school.disabled_modules) | (SERVER_CONTROLLED_MODULES - included)),
            "plan_name": sub.plan.name if sub and sub.plan else None,
            "plan_code": sub.plan.code if sub and sub.plan else None,
            "addon_catalog": MODULE_ADDON_CATALOG,
        })

    def get(self, request):
        return self.response(request.school)

    def patch(self, request):
        resolve_user_tenant_context(request, require_school=True)
        return self.update(request, request.school)

    @transaction.atomic
    def update(self, request, school):
        serializer = drf_serializers.ListField(child=drf_serializers.ChoiceField(
            choices=sorted(SERVER_CONTROLLED_MODULES),
        ))
        disabled = serializer.run_validation(request.data.get("disabled", drf_serializers.empty))
        school.disabled_modules = sorted(set(disabled))
        school.save(update_fields=["disabled_modules"])
        record_audit_event(
            action="SCHOOL_MODULE_SETTINGS_UPDATED",
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=request.user.id,
            actor_name=getattr(request.user, "full_name", "") or getattr(request.user, "email", ""),
            actor_role_label=request.membership.user_type,
            target_type="School",
            target_id=str(school.id),
            metadata={"disabled_modules": school.disabled_modules},
        )
        return self.response(school)


class PlatformModuleSchoolsView(APIView):
    permission_classes = [IsAuthenticatedPlatformUser]

    def get(self, request):
        schools = School.objects.filter(
            tenant_id=request.membership.tenant_id, is_active=True
        ).order_by("name").values("id", "name")
        return Response({"schools": list(schools)})


class PlatformSchoolModuleSettingsView(SchoolModuleSettingsView):
    def get_permissions(self):
        return [IsPlatformAdminOnly() if self.request.method == "PATCH" else IsAuthenticatedPlatformUser()]

    def school(self, request, school_id):
        return get_object_or_404(School, id=school_id, tenant_id=request.membership.tenant_id, is_active=True)

    def get(self, request, school_id):
        return self.response(self.school(request, school_id))

    def patch(self, request, school_id):
        return self.update(request, self.school(request, school_id))


class ModuleAddonRequestInputSerializer(drf_serializers.Serializer):
    module_ids = drf_serializers.ListField(
        child=drf_serializers.ChoiceField(choices=sorted(SERVER_CONTROLLED_MODULES)),
        allow_empty=False,
    )
    billing_cycle = drf_serializers.ChoiceField(choices=["monthly", "annual"], default="annual")
    note = drf_serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class PlatformModuleAddonRequestView(APIView):
    """Logs a real add-on upgrade quote request in the audit trail without bypassing license checks."""

    permission_classes = [IsAuthenticatedPlatformUser]

    def post(self, request, school_id):
        school = get_object_or_404(School, id=school_id, tenant_id=request.membership.tenant_id, is_active=True)
        payload = ModuleAddonRequestInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        module_ids = sorted(set(payload.validated_data["module_ids"]))
        billing_cycle = payload.validated_data["billing_cycle"]
        catalog_by_id = {item["id"]: item for item in MODULE_ADDON_CATALOG}
        price_key = "price_annual_inr" if billing_cycle == "annual" else "price_monthly_inr"
        estimated_total_inr = sum(int(catalog_by_id[mid][price_key]) for mid in module_ids if mid in catalog_by_id)
        reference = f"ADDON-{timezone.now().strftime('%Y%m%d%H%M%S')}"
        record_audit_event(
            action="MODULE_ADDON_REQUESTED",
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=request.user.id,
            actor_name=getattr(request.user, "full_name", "") or getattr(request.user, "email", ""),
            actor_role_label=request.membership.user_type,
            category="Settings",
            target_type="School",
            target_id=str(school.id),
            metadata={
                "reference": reference,
                "module_ids": module_ids,
                "billing_cycle": billing_cycle,
                "estimated_total_inr": estimated_total_inr,
                "note": payload.validated_data.get("note", ""),
            },
        )
        return Response(
            {
                "success": True,
                "reference": reference,
                "module_ids": module_ids,
                "billing_cycle": billing_cycle,
                "estimated_total_inr": estimated_total_inr,
            },
            status=status.HTTP_201_CREATED,
        )


class LicenseActivationInput(drf_serializers.Serializer):
    license_key = drf_serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)


class LicenseActivationView(APIView):
    permission_classes = [IsPlatformAdminOnly]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "license_activation"

    def post(self, request):
        payload = LicenseActivationInput(data=request.data)
        payload.is_valid(raise_exception=True)
        candidate = current_subscription(request.membership.tenant_id)
        if candidate is None:
            raise drf_serializers.ValidationError("License could not be activated.")
        with transaction.atomic():
            subscription = CustomerSubscription.objects.select_for_update().get(
                pk=candidate.pk, tenant_id=request.membership.tenant_id,
            )
            today = timezone.localdate()
            if (
                not check_password(payload.validated_data["license_key"], subscription.license_key_hash)
                or subscription.status not in {CustomerSubscription.Status.ACTIVE, CustomerSubscription.Status.TRIAL}
                or not subscription.current_period_start <= today <= subscription.current_period_end
                or not subscription.plan.is_active
            ):
                raise drf_serializers.ValidationError("License could not be activated.")
            if subscription.license_activated_at is None:
                subscription.license_activated_at = timezone.now()
                subscription.save(update_fields=["license_activated_at"])
                record_audit_event(
                    action="LICENSE_ACTIVATED",
                    tenant_id=subscription.tenant_id,
                    actor_user_id=request.user.id,
                    actor_name=getattr(request.user, "full_name", "") or getattr(request.user, "email", ""),
                    actor_role_label=request.membership.user_type,
                    target_type="CustomerSubscription",
                    target_id=str(subscription.id),
                )
        return Response({"success": True})


class CurrentSchoolView(APIView):
    """GET/PATCH active school profile & branding (backs /settings)."""

    work_division = WorkDivision.SCHOOL_ADMINISTRATION
    serializer_class = SchoolSerializer

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticatedTenantMember()]
        return [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        return Response({"success": True, "school": SchoolSerializer(request.school).data})

    def patch(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = SchoolSerializer(request.school, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        school = update_school_profile(
            school=request.school,
            actor_membership=membership,
            validated_data=serializer.validated_data,
        )
        return Response({"success": True, "school": SchoolSerializer(school).data})


class PlatformSubscriptionView(APIView):
    """GET active SaaS subscription & billing invoices (backs /license)."""

    permission_classes = [IsAuthenticatedPlatformUser]
    serializer_class = SubscriptionSerializer

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=False)
        sub = (
            CustomerSubscription.objects.select_related("plan", "tenant")
            .prefetch_related("invoices")
            .filter(tenant_id=membership.tenant_id)
            .order_by("-created_at")
            .first()
        )
        if not sub:
            raise VidyaFlowError(
                message="No subscription record found for this tenant.",
                code="SUBSCRIPTION_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return Response({"success": True, "subscription": SubscriptionSerializer(sub).data})


class PaymentMethodUpdateInputSerializer(drf_serializers.Serializer):
    brand = drf_serializers.CharField(max_length=40, default="VISA")
    last4 = drf_serializers.CharField(max_length=4)


class SubscriptionCancelInputSerializer(drf_serializers.Serializer):
    reason = drf_serializers.CharField(required=False, allow_blank=True, default="")


@extend_schema(request=PaymentMethodUpdateInputSerializer, responses={200: SubscriptionSerializer})
class SubscriptionPaymentMethodView(APIView):
    """Allows Platform Admin or Platform Executive to update payment card summary."""

    permission_classes = [IsAuthenticatedPlatformUser]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=False)
        sub = CustomerSubscription.objects.filter(tenant_id=membership.tenant_id).order_by("-created_at").first()
        if not sub:
            raise VidyaFlowError(message="Subscription not found.", code="SUBSCRIPTION_NOT_FOUND", status_code=404)
        serializer = PaymentMethodUpdateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        brand = serializer.validated_data["brand"]
        last4 = serializer.validated_data["last4"]
        if len(last4) < 4 or not last4[-4:].isdigit():
            raise VidyaFlowError(message="Valid last 4 digits required.", code="VALIDATION_ERROR")
        updated = update_subscription_payment_method(
            subscription=sub,
            actor_membership=membership,
            brand=brand,
            last4=last4,
            actor_roles=effective_roles(request),
        )
        return Response({"success": True, "subscription": SubscriptionSerializer(updated).data})


@extend_schema(request=SubscriptionCancelInputSerializer, responses={200: SubscriptionSerializer})
class SubscriptionCancelView(APIView):
    """Strictly Platform Admin only; Platform Executive receives 403 Forbidden."""

    permission_classes = [IsPlatformAdminOnly]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=False)
        sub = CustomerSubscription.objects.filter(tenant_id=membership.tenant_id).order_by("-created_at").first()
        if not sub:
            raise VidyaFlowError(message="Subscription not found.", code="SUBSCRIPTION_NOT_FOUND", status_code=404)
        serializer = SubscriptionCancelInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = cancel_customer_subscription(
            subscription=sub,
            actor_membership=membership,
            reason=serializer.validated_data.get("reason", ""),
            actor_roles=effective_roles(request),
        )
        return Response({"success": True, "subscription": SubscriptionSerializer(updated).data})


class SubscriptionProvisionInputSerializer(drf_serializers.Serializer):
    plan_code = drf_serializers.CharField(max_length=40)
    school_name = drf_serializers.CharField(max_length=200)
    school_short_code = drf_serializers.CharField(max_length=24)
    city = drf_serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    platform_admin_email = drf_serializers.EmailField()
    platform_admin_name = drf_serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    mark_platform_admin_as_school_admin = drf_serializers.BooleanField(default=False)
    billing_cycle = drf_serializers.ChoiceField(choices=["annual", "monthly"], default="annual")


class PlatformSubscriptionCreateView(APIView):
    """
    Create a new subscription + school and optionally mark the Platform Admin email
    as School Admin as well so that account sees all modules of both roles.
    """

    permission_classes = [IsPlatformAdminOnly]
    serializer_class = SubscriptionProvisionInputSerializer

    def get(self, request):
        plans = SubscriptionPlan.objects.filter(is_active=True).order_by("price_annual_inr").values(
            "code", "name", "price_monthly_inr", "price_annual_inr", "max_schools", "max_students"
        )
        return Response({"success": True, "plans": list(plans)})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=False)
        serializer = SubscriptionProvisionInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        result = provision_subscription_with_admin(
            actor_membership=membership,
            actor_roles=effective_roles(request),
            plan_code=d["plan_code"],
            school_name=d["school_name"],
            school_short_code=d["school_short_code"],
            platform_admin_email=d["platform_admin_email"],
            platform_admin_name=d.get("platform_admin_name", ""),
            mark_as_school_admin=d["mark_platform_admin_as_school_admin"],
            billing_cycle=d["billing_cycle"],
            city=d.get("city", ""),
        )
        return Response(
            {
                "success": True,
                "subscription": SubscriptionSerializer(result["subscription"]).data,
                "school": SchoolSerializer(result["school"]).data,
                "platform_admin_email": result["user"].email,
                "is_school_admin": result["is_school_admin"],
                "license_key": result.get("license_key"),
            },
            status=status.HTTP_201_CREATED,
        )


class DualAdminToggleInputSerializer(drf_serializers.Serializer):
    email = drf_serializers.EmailField()
    school_id = drf_serializers.UUIDField()
    is_school_admin = drf_serializers.BooleanField()


class PlatformDualAdminView(APIView):
    """
    Lists Platform Admin accounts on the tenant and lets Platform Admin mark/unmark
    any Platform Admin email as School Admin on a school.
    """

    permission_classes = [IsPlatformAdminOnly]
    serializer_class = DualAdminToggleInputSerializer

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=False)
        platform_admins = (
            Membership.objects.select_related("user")
            .filter(tenant_id=membership.tenant_id, user_type=UserType.PLATFORM_ADMIN, is_active=True)
            .order_by("user__full_name")
        )
        schools = list(
            School.objects.filter(tenant_id=membership.tenant_id, is_active=True)
            .order_by("name")
            .values("id", "name", "short_code")
        )
        school_admin_pairs = set(
            Membership.objects.filter(
                tenant_id=membership.tenant_id, user_type=UserType.SCHOOL_ADMIN, is_active=True, school__isnull=False
            ).values_list("user_id", "school_id")
        )
        admins_payload = []
        seen_users = set()
        for pm in platform_admins:
            if pm.user_id in seen_users:
                continue
            seen_users.add(pm.user_id)
            admins_payload.append(
                {
                    "user_id": str(pm.user_id),
                    "email": pm.user.email,
                    "full_name": pm.user.full_name,
                    "school_admin_school_ids": [
                        str(s["id"]) for s in schools if (pm.user_id, s["id"]) in school_admin_pairs
                    ],
                }
            )
        return Response(
            {
                "success": True,
                "platform_admins": admins_payload,
                "schools": [{"id": str(s["id"]), "name": s["name"], "short_code": s["short_code"]} for s in schools],
            }
        )

    def put(self, request):
        membership = resolve_user_tenant_context(request, require_school=False)
        serializer = DualAdminToggleInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        school = get_object_or_404(School, id=d["school_id"], tenant_id=membership.tenant_id, is_active=True)
        updated = set_platform_admin_school_admin_access(
            actor_membership=membership,
            actor_roles=effective_roles(request),
            school=school,
            email=d["email"],
            is_school_admin=d["is_school_admin"],
        )
        return Response({"success": True, **updated})
