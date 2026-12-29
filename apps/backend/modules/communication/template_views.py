"""
Reusable Group / Message Template CRUD & Preview API Views
Mounted under /api/v1/messages/templates/
"""

import re

from django.db import IntegrityError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from platform_services.audit.services import record_audit_event
from .models import MessageTemplate

_CODE_RE = re.compile(r"[^A-Z0-9_-]+")
_TOKEN_RE = re.compile(r"\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}")


def _extract_tokens(*texts: str) -> list[str]:
    found = []
    seen = set()
    for text in texts:
        for match in _TOKEN_RE.findall(text or ""):
            if match not in seen:
                seen.add(match)
                found.append(match)
    return found


def _render_text(text: str, values: dict) -> str:
    def _replace(match):
        key = match.group(1)
        if key in values and values[key] is not None:
            return str(values[key])
        return match.group(0)

    return _TOKEN_RE.sub(_replace, text or "")


class MessageTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = MessageTemplate
        fields = [
            "id",
            "code",
            "name",
            "category",
            "channel",
            "audience_group",
            "subject",
            "body",
            "placeholders_json",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value: str) -> str:
        cleaned = _CODE_RE.sub("_", (value or "").strip().upper()).strip("_")[:50]
        if not cleaned:
            raise serializers.ValidationError("Template code must contain alphanumeric characters.")
        return cleaned

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Template name is required.")
        return cleaned

    def validate_body(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Template body is required.")
        return cleaned

    def validate(self, attrs):
        subject = attrs.get("subject", self.instance.subject if self.instance else "")
        body = attrs.get("body", self.instance.body if self.instance else "")
        explicit = attrs.get(
            "placeholders_json",
            self.instance.placeholders_json if self.instance else [],
        )
        merged = []
        seen = set()
        if isinstance(explicit, list):
            for tok in explicit:
                clean_tok = str(tok).strip()
                if clean_tok and clean_tok not in seen:
                    seen.add(clean_tok)
                    merged.append(clean_tok)
        for tok in _extract_tokens(subject, body):
            if tok not in seen:
                seen.add(tok)
                merged.append(tok)
        attrs["placeholders_json"] = merged
        return attrs


class MessageTemplateListCreateView(APIView):
    work_division = WorkDivision.COMMUNICATION
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = MessageTemplateSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = MessageTemplate.objects.for_school(request.school.id)
        category = (request.query_params.get("category") or "").strip()
        if category:
            qs = qs.filter(category__iexact=category)
        channel = (request.query_params.get("channel") or "").strip()
        if channel:
            qs = qs.filter(channel__iexact=channel)
        is_active = request.query_params.get("is_active")
        if is_active is not None:
            if is_active.lower() in ("1", "true"):
                qs = qs.filter(is_active=True)
            elif is_active.lower() in ("0", "false"):
                qs = qs.filter(is_active=False)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(code__icontains=search)
                | Q(subject__icontains=search)
                | Q(body__icontains=search)
                | Q(audience_group__icontains=search)
            )
        payload = MessageTemplateSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = MessageTemplateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            tpl = MessageTemplate.objects.create(
                school=request.school,
                branch=getattr(request, "branch", None),
                created_by_id=membership.user_id,
                updated_by_id=membership.user_id,
                **serializer.validated_data,
            )
        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "code": "DUPLICATE_CODE",
                    "message": f"Template code '{serializer.validated_data['code']}' already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Communication",
            action="MESSAGE_TEMPLATE_CREATED",
            target_type="MessageTemplate",
            target_id=str(tpl.id),
            metadata={"code": tpl.code, "channel": tpl.channel},
        )
        payload = MessageTemplateSerializer(tpl).data
        return Response({"success": True, "data": payload, "template": payload}, status=status.HTTP_201_CREATED)


class MessageTemplateDetailView(APIView):
    work_division = WorkDivision.COMMUNICATION
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = MessageTemplateSerializer

    def _get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        return get_object_or_404(MessageTemplate.objects.for_school(request.school.id), pk=pk)

    def get(self, request, pk):
        tpl = self._get(request, pk)
        payload = MessageTemplateSerializer(tpl).data
        return Response({"success": True, "data": payload, "template": payload})

    def _update(self, request, pk, partial: bool):
        membership = resolve_user_tenant_context(request, require_school=True)
        tpl = self._get(request, pk)
        serializer = MessageTemplateSerializer(tpl, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        try:
            for k, v in serializer.validated_data.items():
                setattr(tpl, k, v)
            tpl.updated_by_id = membership.user_id
            tpl.save()
        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "code": "DUPLICATE_CODE",
                    "message": "A template with that code already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Communication",
            action="MESSAGE_TEMPLATE_UPDATED",
            target_type="MessageTemplate",
            target_id=str(tpl.id),
            metadata={"code": tpl.code, "is_active": tpl.is_active},
        )
        payload = MessageTemplateSerializer(tpl).data
        return Response({"success": True, "data": payload, "template": payload})

    def patch(self, request, pk):
        return self._update(request, pk, partial=True)

    def put(self, request, pk):
        return self._update(request, pk, partial=False)

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        tpl = self._get(request, pk)
        code = tpl.code
        tpl.delete()
        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Communication",
            action="MESSAGE_TEMPLATE_DELETED",
            target_type="MessageTemplate",
            target_id=str(pk),
            metadata={"code": code},
        )
        return Response({"success": True, "deleted": True, "id": str(pk)})


class MessageTemplatePreviewView(APIView):
    work_division = WorkDivision.COMMUNICATION
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        tpl = get_object_or_404(MessageTemplate.objects.for_school(request.school.id), pk=pk)
        values = request.data.get("values") if isinstance(request.data, dict) else {}
        if not isinstance(values, dict):
            values = {}
        rendered_subject = _render_text(tpl.subject, values)
        rendered_body = _render_text(tpl.body, values)
        missing = [
            tok for tok in (tpl.placeholders_json or [])
            if tok not in values or values[tok] in (None, "")
        ]
        return Response(
            {
                "success": True,
                "template_id": str(tpl.id),
                "channel": tpl.channel,
                "subject": rendered_subject,
                "body": rendered_body,
                "placeholders": tpl.placeholders_json or [],
                "missing_placeholders": missing,
            }
        )
