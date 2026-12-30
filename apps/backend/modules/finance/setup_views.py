"""
School Setup Finance Masters & Receipt Setup API Views
- PaymentModeMaster CRUD (/api/v1/finance/payment-modes/)
- ConcessionTypeMaster CRUD (/api/v1/finance/concession-types/)
- ReceiptSetup GET/PUT/PATCH (/api/v1/finance/receipt-setup/)
"""

from decimal import Decimal
import re

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    HasWorkDivisionAccess,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from platform_services.audit.services import record_audit_event
from .models import ConcessionTypeMaster, PaymentModeMaster, ReceiptSetup


_CODE_RE = re.compile(r"[^A-Z0-9_-]+")


def _normalize_code(raw: str) -> str:
    cleaned = _CODE_RE.sub("_", (raw or "").strip().upper()).strip("_")
    return cleaned[:40]


class IsSchoolFinanceAdmin(BasePermission):
    """Allows School/Platform Admins to modify finance masters and receipt setup."""

    message = "Only school or platform administrators can modify finance setup masters."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership or not getattr(request, "school", None):
            return False
        return request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        )


def _branch(request):
    return getattr(request, "branch", None)


class PaymentModeMasterSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentModeMaster
        fields = [
            "id",
            "code",
            "name",
            "requires_reference",
            "active",
            "sort_order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value: str) -> str:
        code = _normalize_code(value)
        if not code:
            raise serializers.ValidationError("Code must contain alphanumeric characters.")
        return code

    def validate_name(self, value: str) -> str:
        name = value.strip()
        if not name:
            raise serializers.ValidationError("Name is required.")
        return name


class ConcessionTypeMasterSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConcessionTypeMaster
        fields = [
            "id",
            "code",
            "name",
            "calculation_type",
            "default_value",
            "requires_approval",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value: str) -> str:
        code = _normalize_code(value)
        if not code:
            raise serializers.ValidationError("Code must contain alphanumeric characters.")
        return code

    def validate_name(self, value: str) -> str:
        name = value.strip()
        if not name:
            raise serializers.ValidationError("Name is required.")
        return name

    def validate(self, attrs):
        calc_type = attrs.get(
            "calculation_type",
            self.instance.calculation_type if self.instance else ConcessionTypeMaster.CalculationType.FLAT,
        )
        default_val = attrs.get(
            "default_value",
            self.instance.default_value if self.instance else Decimal("0.00"),
        )
        if default_val is not None:
            if default_val < Decimal("0.00"):
                raise serializers.ValidationError({"default_value": "Default value cannot be negative."})
            if calc_type == ConcessionTypeMaster.CalculationType.PERCENT and default_val > Decimal("100.00"):
                raise serializers.ValidationError(
                    {"default_value": "Percent concession cannot exceed 100."}
                )
        return attrs


class ReceiptSetupSerializer(serializers.ModelSerializer):
    sample_number = serializers.SerializerMethodField()
    branch_id = serializers.UUIDField(read_only=True, allow_null=True)
    branch_name = serializers.SerializerMethodField()

    class Meta:
        model = ReceiptSetup
        fields = [
            "id",
            "branch_id",
            "branch_name",
            "prefix",
            "numbering_format",
            "starting_number",
            "footer_terms",
            "show_logo",
            "show_signature",
            "show_branch",
            "sample_number",
            "updated_at",
        ]
        read_only_fields = ["id", "branch_id", "branch_name", "sample_number", "updated_at"]

    def get_sample_number(self, obj):
        return obj.format_sample_number()

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch_id else None

    def validate_prefix(self, value: str) -> str:
        cleaned = _normalize_code(value)[:30]
        if not cleaned:
            raise serializers.ValidationError("Receipt prefix is required.")
        return cleaned

    def validate_starting_number(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("Starting number must be at least 1.")
        return value

    def validate_numbering_format(self, value: str) -> str:
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Numbering format is required.")
        try:
            cleaned.format(PREFIX="RCP", YEAR=2026, SEQ=1)
        except Exception as exc:
            raise serializers.ValidationError(
                "Format may only use placeholders {PREFIX}, {YEAR}, and {SEQ} (e.g. {PREFIX}-{YEAR}-{SEQ:05d})."
            ) from exc
        return cleaned


class PaymentModeListCreateView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = PaymentModeMasterSerializer

    def get_permissions(self):
        return [HasWorkDivisionAccess()] if self.request.method == "GET" else [IsSchoolFinanceAdmin()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = PaymentModeMaster.objects.for_school(request.school.id)
        active_param = request.query_params.get("active")
        if active_param is not None:
            if active_param.lower() in ("1", "true"):
                qs = qs.filter(active=True)
            elif active_param.lower() in ("0", "false"):
                qs = qs.filter(active=False)
        payload = PaymentModeMasterSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = PaymentModeMasterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                item = PaymentModeMaster.objects.create(
                    school=request.school,
                    branch=_branch(request),
                    created_by_id=membership.user_id,
                    updated_by_id=membership.user_id,
                    **serializer.validated_data,
                )
        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "code": "DUPLICATE_CODE",
                    "message": f"Payment mode code '{serializer.validated_data['code']}' already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="PAYMENT_MODE_CREATED",
            target_type="PaymentModeMaster",
            target_id=str(item.id),
            metadata={"code": item.code, "name": item.name},
        )
        payload = PaymentModeMasterSerializer(item).data
        return Response({"success": True, "data": payload, "payment_mode": payload}, status=status.HTTP_201_CREATED)


class PaymentModeDetailView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = PaymentModeMasterSerializer

    def get_permissions(self):
        return [HasWorkDivisionAccess()] if self.request.method == "GET" else [IsSchoolFinanceAdmin()]

    def _get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        return get_object_or_404(PaymentModeMaster.objects.for_school(request.school.id), pk=pk)

    def get(self, request, pk):
        item = self._get(request, pk)
        payload = PaymentModeMasterSerializer(item).data
        return Response({"success": True, "data": payload, "payment_mode": payload})

    def _update(self, request, pk, partial: bool):
        membership = resolve_user_tenant_context(request, require_school=True)
        item = self._get(request, pk)
        serializer = PaymentModeMasterSerializer(item, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                for k, v in serializer.validated_data.items():
                    setattr(item, k, v)
                item.updated_by_id = membership.user_id
                item.save()
        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "code": "DUPLICATE_CODE",
                    "message": "A payment mode with that code already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="PAYMENT_MODE_UPDATED",
            target_type="PaymentModeMaster",
            target_id=str(item.id),
            metadata={"code": item.code, "active": item.active},
        )
        payload = PaymentModeMasterSerializer(item).data
        return Response({"success": True, "data": payload, "payment_mode": payload})

    def patch(self, request, pk):
        return self._update(request, pk, partial=True)

    def put(self, request, pk):
        return self._update(request, pk, partial=False)

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        item = self._get(request, pk)
        code = item.code
        item.delete()
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="PAYMENT_MODE_DELETED",
            target_type="PaymentModeMaster",
            target_id=str(pk),
            metadata={"code": code},
        )
        return Response({"success": True, "deleted": True, "id": str(pk)})


class ConcessionTypeListCreateView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = ConcessionTypeMasterSerializer

    def get_permissions(self):
        return [HasWorkDivisionAccess()] if self.request.method == "GET" else [IsSchoolFinanceAdmin()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = ConcessionTypeMaster.objects.for_school(request.school.id)
        active_param = request.query_params.get("active")
        if active_param is not None:
            if active_param.lower() in ("1", "true"):
                qs = qs.filter(active=True)
            elif active_param.lower() in ("0", "false"):
                qs = qs.filter(active=False)
        payload = ConcessionTypeMasterSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = ConcessionTypeMasterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                item = ConcessionTypeMaster.objects.create(
                    school=request.school,
                    branch=_branch(request),
                    created_by_id=membership.user_id,
                    updated_by_id=membership.user_id,
                    **serializer.validated_data,
                )
        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "code": "DUPLICATE_CODE",
                    "message": f"Concession type code '{serializer.validated_data['code']}' already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="CONCESSION_TYPE_CREATED",
            target_type="ConcessionTypeMaster",
            target_id=str(item.id),
            metadata={"code": item.code, "calculation_type": item.calculation_type},
        )
        payload = ConcessionTypeMasterSerializer(item).data
        return Response({"success": True, "data": payload, "concession_type": payload}, status=status.HTTP_201_CREATED)


class ConcessionTypeDetailView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = ConcessionTypeMasterSerializer

    def get_permissions(self):
        return [HasWorkDivisionAccess()] if self.request.method == "GET" else [IsSchoolFinanceAdmin()]

    def _get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        return get_object_or_404(ConcessionTypeMaster.objects.for_school(request.school.id), pk=pk)

    def get(self, request, pk):
        item = self._get(request, pk)
        payload = ConcessionTypeMasterSerializer(item).data
        return Response({"success": True, "data": payload, "concession_type": payload})

    def _update(self, request, pk, partial: bool):
        membership = resolve_user_tenant_context(request, require_school=True)
        item = self._get(request, pk)
        serializer = ConcessionTypeMasterSerializer(item, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                for k, v in serializer.validated_data.items():
                    setattr(item, k, v)
                item.updated_by_id = membership.user_id
                item.save()
        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "code": "DUPLICATE_CODE",
                    "message": "A concession type with that code already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="CONCESSION_TYPE_UPDATED",
            target_type="ConcessionTypeMaster",
            target_id=str(item.id),
            metadata={"code": item.code, "active": item.active},
        )
        payload = ConcessionTypeMasterSerializer(item).data
        return Response({"success": True, "data": payload, "concession_type": payload})

    def patch(self, request, pk):
        return self._update(request, pk, partial=True)

    def put(self, request, pk):
        return self._update(request, pk, partial=False)

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        item = self._get(request, pk)
        code = item.code
        item.delete()
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="CONCESSION_TYPE_DELETED",
            target_type="ConcessionTypeMaster",
            target_id=str(pk),
            metadata={"code": code},
        )
        return Response({"success": True, "deleted": True, "id": str(pk)})


class ReceiptSetupView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = ReceiptSetupSerializer

    def get_permissions(self):
        return [HasWorkDivisionAccess()] if self.request.method == "GET" else [IsSchoolFinanceAdmin()]

    def _get_or_default(self, request):
        branch = _branch(request)
        if branch is not None:
            existing = ReceiptSetup.objects.filter(school=request.school, branch=branch).first()
            if existing:
                return existing, False
        existing_default = ReceiptSetup.objects.filter(school=request.school, branch__isnull=True).first()
        if existing_default:
            return existing_default, (branch is not None)
        return ReceiptSetup(school=request.school, branch=branch), True

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        setup, _ = self._get_or_default(request)
        payload = ReceiptSetupSerializer(setup).data
        return Response({"success": True, "data": payload, "receipt_setup": payload})

    def _upsert(self, request, partial: bool):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = _branch(request)
        instance = ReceiptSetup.objects.filter(school=request.school, branch=branch).first()
        if instance is None:
            fallback = ReceiptSetup.objects.filter(school=request.school, branch__isnull=True).first() if branch else None
            serializer = ReceiptSetupSerializer(fallback, data=request.data, partial=partial) if fallback else ReceiptSetupSerializer(data=request.data, partial=partial)
            serializer.is_valid(raise_exception=True)
            defaults = dict(serializer.validated_data)
            if fallback:
                defaults.setdefault("prefix", fallback.prefix)
                defaults.setdefault("numbering_format", fallback.numbering_format)
                defaults.setdefault("starting_number", fallback.starting_number)
                defaults.setdefault("footer_terms", fallback.footer_terms)
                defaults.setdefault("show_logo", fallback.show_logo)
                defaults.setdefault("show_signature", fallback.show_signature)
                defaults.setdefault("show_branch", fallback.show_branch)
            instance = ReceiptSetup.objects.create(
                school=request.school,
                branch=branch,
                created_by_id=membership.user_id,
                updated_by_id=membership.user_id,
                **defaults,
            )
        else:
            serializer = ReceiptSetupSerializer(instance, data=request.data, partial=partial)
            serializer.is_valid(raise_exception=True)
            for k, v in serializer.validated_data.items():
                setattr(instance, k, v)
            instance.updated_by_id = membership.user_id
            instance.save()

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="RECEIPT_SETUP_UPDATED",
            target_type="ReceiptSetup",
            target_id=str(instance.id),
            metadata={"prefix": instance.prefix, "starting_number": instance.starting_number},
        )
        payload = ReceiptSetupSerializer(instance).data
        return Response({"success": True, "data": payload, "receipt_setup": payload})

    def put(self, request):
        return self._upsert(request, partial=False)

    def patch(self, request):
        return self._upsert(request, partial=True)
