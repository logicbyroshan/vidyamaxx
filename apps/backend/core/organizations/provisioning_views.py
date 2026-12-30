"""
Seller / AdarshFlow Admin Provisioning API

Enforces the exact role architecture before handing over a tenant to a customer:
  - 4 fixed school-side roles (ALWAYS enabled): PRINCIPAL, TEACHER, STUDENT, PARENT
  - Mutually exclusive admin-side combo:
      * single_school -> SCHOOL_ADMIN (+ optional SCHOOL_EXECUTIVE)
      * multi_school  -> PLATFORM_ADMIN (+ optional PLATFORM_EXECUTIVE)
"""

from django.db import transaction
from django.db.models import Count
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError, VidyaFlowError
from common.permissions import effective_roles
from core.users.models import Membership, UserType
from .models import (
    MULTI_SCHOOL_ADMIN_ROLES,
    SCHOOL_BASE_ROLES,
    SINGLE_SCHOOL_ADMIN_ROLES,
    CustomerTenant,
    School,
)


def _assert_seller_access(request) -> None:
    if getattr(request.user, "is_superuser", False):
        return
    roles = effective_roles(request)
    if roles & {UserType.PLATFORM_ADMIN, UserType.DEMO}:
        return
    if Membership.objects.filter(
        user_id=request.user.id,
        user_type=UserType.PLATFORM_ADMIN,
        is_active=True,
    ).exists():
        return
    raise ForbiddenActionError(
        message="Seller provisioning requires Platform Admin or superuser access."
    )


def _validate_mode_and_roles(mode: str, admin_roles: list[str]) -> tuple[str, list[str]]:
    clean_mode = (mode or "").strip().lower()
    if clean_mode not in (
        CustomerTenant.ProvisioningMode.SINGLE_SCHOOL,
        CustomerTenant.ProvisioningMode.MULTI_SCHOOL,
    ):
        raise VidyaFlowError(
            message="provisioning_mode must be 'single_school' or 'multi_school'.",
            code="INVALID_PROVISIONING_MODE",
        )

    cleaned = []
    seen = set()
    for r in admin_roles or []:
        u = str(r).strip().upper()
        if u and u not in seen:
            cleaned.append(u)
            seen.add(u)

    if clean_mode == CustomerTenant.ProvisioningMode.SINGLE_SCHOOL:
        disallowed = [r for r in cleaned if r not in SINGLE_SCHOOL_ADMIN_ROLES]
        if disallowed:
            raise VidyaFlowError(
                message=(
                    f"Single-school mode only permits {list(SINGLE_SCHOOL_ADMIN_ROLES)}. "
                    f"Cannot include {disallowed}."
                ),
                code="INCOMPATIBLE_ADMIN_ROLES",
            )
        if "SCHOOL_ADMIN" not in cleaned:
            cleaned.insert(0, "SCHOOL_ADMIN")
    else:
        disallowed = [r for r in cleaned if r not in MULTI_SCHOOL_ADMIN_ROLES]
        if disallowed:
            raise VidyaFlowError(
                message=(
                    f"Multi-school mode only permits {list(MULTI_SCHOOL_ADMIN_ROLES)}. "
                    f"Cannot include {disallowed}."
                ),
                code="INCOMPATIBLE_ADMIN_ROLES",
            )
        if "PLATFORM_ADMIN" not in cleaned:
            cleaned.insert(0, "PLATFORM_ADMIN")

    return clean_mode, cleaned


def _serialize_tenant(tenant: CustomerTenant) -> dict:
    schools = list(tenant.schools.values("id", "name", "short_code", "city", "state", "is_active"))
    role_counts = {
        row["user_type"]: row["cnt"]
        for row in Membership.objects.filter(tenant=tenant, is_active=True)
        .values("user_type")
        .annotate(cnt=Count("id"))
    }
    mode = tenant.provisioning_mode or CustomerTenant.ProvisioningMode.SINGLE_SCHOOL
    enabled_admin = list(tenant.enabled_admin_roles or [])
    if not enabled_admin:
        enabled_admin = (
            list(MULTI_SCHOOL_ADMIN_ROLES)
            if mode == CustomerTenant.ProvisioningMode.MULTI_SCHOOL
            else list(SINGLE_SCHOOL_ADMIN_ROLES)
        )
    return {
        "id": str(tenant.id),
        "name": tenant.name,
        "slug": tenant.slug,
        "contact_email": tenant.contact_email,
        "contact_phone": tenant.contact_phone,
        "is_active": tenant.is_active,
        "provisioning_mode": mode,
        "school_roles": list(SCHOOL_BASE_ROLES),
        "enabled_admin_roles": enabled_admin,
        "allowed_roles": list(SCHOOL_BASE_ROLES) + enabled_admin,
        "school_count": len(schools),
        "schools": schools,
        "active_role_counts": role_counts,
        "created_at": tenant.created_at.isoformat() if tenant.created_at else None,
        "updated_at": tenant.updated_at.isoformat() if tenant.updated_at else None,
    }


class ProvisioningTenantUpdateSerializer(serializers.Serializer):
    provisioning_mode = serializers.ChoiceField(
        choices=[
            CustomerTenant.ProvisioningMode.SINGLE_SCHOOL,
            CustomerTenant.ProvisioningMode.MULTI_SCHOOL,
        ]
    )
    enabled_admin_roles = serializers.ListField(
        child=serializers.CharField(),
        allow_empty=False,
    )


class ProvisioningTenantCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    contact_email = serializers.EmailField()
    contact_phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    school_name = serializers.CharField(max_length=200)
    short_code = serializers.CharField(max_length=24, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    state = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    provisioning_mode = serializers.ChoiceField(
        choices=[
            CustomerTenant.ProvisioningMode.SINGLE_SCHOOL,
            CustomerTenant.ProvisioningMode.MULTI_SCHOOL,
        ],
        default=CustomerTenant.ProvisioningMode.SINGLE_SCHOOL,
    )
    enabled_admin_roles = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        default=list,
    )


class ProvisioningTenantListCreateView(APIView):
    """Seller endpoint listing/creating customer tenants and their mutually exclusive role setups."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        _assert_seller_access(request)
        tenants = CustomerTenant.objects.all().prefetch_related("schools").order_by("name")
        data = [_serialize_tenant(t) for t in tenants]
        return Response(
            {
                "success": True,
                "school_base_roles": list(SCHOOL_BASE_ROLES),
                "single_school_admin_roles": list(SINGLE_SCHOOL_ADMIN_ROLES),
                "multi_school_admin_roles": list(MULTI_SCHOOL_ADMIN_ROLES),
                "tenants": data,
                "results": data,
                "data": data,
            }
        )

    def post(self, request):
        _assert_seller_access(request)
        ser = ProvisioningTenantCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        mode, admin_roles = _validate_mode_and_roles(
            d["provisioning_mode"],
            d.get("enabled_admin_roles") or [],
        )
        base_slug = slugify(d["name"])[:80] or "tenant"
        slug = base_slug
        n = 1
        while CustomerTenant.objects.filter(slug=slug).exists():
            n += 1
            slug = f"{base_slug}-{n}"
        short_code = (d.get("short_code") or slugify(d["school_name"])[:10] or "SCH").upper()

        with transaction.atomic():
            tenant = CustomerTenant.objects.create(
                name=d["name"].strip(),
                slug=slug,
                contact_email=d["contact_email"].strip().lower(),
                contact_phone=d.get("contact_phone", "").strip(),
                provisioning_mode=mode,
                enabled_admin_roles=admin_roles,
                is_active=True,
            )
            School.objects.create(
                tenant=tenant,
                name=d["school_name"].strip(),
                short_code=short_code,
                city=d.get("city", "").strip(),
                state=d.get("state", "").strip(),
                is_active=True,
            )

        payload = _serialize_tenant(tenant)
        return Response({"success": True, "tenant": payload, "data": payload}, status=status.HTTP_201_CREATED)


class ProvisioningTenantDetailView(APIView):
    """Update a tenant's mutually exclusive provisioning_mode and enabled_admin_roles."""

    permission_classes = [IsAuthenticated]

    def get(self, request, tenant_id):
        _assert_seller_access(request)
        tenant = get_object_or_404(CustomerTenant.objects.prefetch_related("schools"), id=tenant_id)
        payload = _serialize_tenant(tenant)
        return Response({"success": True, "tenant": payload, "data": payload})

    def patch(self, request, tenant_id):
        _assert_seller_access(request)
        tenant = get_object_or_404(CustomerTenant.objects.prefetch_related("schools"), id=tenant_id)
        ser = ProvisioningTenantUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        mode, admin_roles = _validate_mode_and_roles(
            ser.validated_data["provisioning_mode"],
            ser.validated_data["enabled_admin_roles"],
        )
        tenant.provisioning_mode = mode
        tenant.enabled_admin_roles = admin_roles
        tenant.save(update_fields=["provisioning_mode", "enabled_admin_roles", "updated_at"])
        payload = _serialize_tenant(tenant)
        return Response({"success": True, "tenant": payload, "data": payload})
