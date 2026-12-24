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
    IsSuperAdminOnly,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from platform_services.audit.services import record_audit_event
from .models import CustomerSubscription, School
from .entitlements import SERVER_CONTROLLED_MODULES, current_subscription, plan_modules
from .serializers import SchoolSerializer, SubscriptionSerializer
from .services import cancel_customer_subscription, update_school_profile, update_subscription_payment_method


class SchoolModuleSettingsView(APIView):
    def get_permissions(self):
        return [IsSuperAdminOnly() if self.request.method == "PATCH" else IsAuthenticatedTenantMember()]

    def response(self, school):
        included = plan_modules(current_subscription(school.tenant_id))
        return Response({
            "controlled": sorted(SERVER_CONTROLLED_MODULES),
            "included": sorted(included),
            "configured_disabled": school.disabled_modules,
            "disabled": sorted(set(school.disabled_modules) | (SERVER_CONTROLLED_MODULES - included)),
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
        return [IsSuperAdminOnly() if self.request.method == "PATCH" else IsAuthenticatedPlatformUser()]

    def school(self, request, school_id):
        return get_object_or_404(School, id=school_id, tenant_id=request.membership.tenant_id, is_active=True)

    def get(self, request, school_id):
        return self.response(self.school(request, school_id))

    def patch(self, request, school_id):
        return self.update(request, self.school(request, school_id))


class LicenseActivationInput(drf_serializers.Serializer):
    license_key = drf_serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)


class LicenseActivationView(APIView):
    permission_classes = [IsSuperAdminOnly]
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
    """Allows Super Admin or delegated Super Executive to update payment card summary."""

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
            subscription=sub, actor_membership=membership, brand=brand, last4=last4
        )
        return Response({"success": True, "subscription": SubscriptionSerializer(updated).data})


@extend_schema(request=SubscriptionCancelInputSerializer, responses={200: SubscriptionSerializer})
class SubscriptionCancelView(APIView):
    """Strictly Super Admin only; Super Executive receives 403 Forbidden."""

    permission_classes = [IsSuperAdminOnly]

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
        )
        return Response({"success": True, "subscription": SubscriptionSerializer(updated).data})
