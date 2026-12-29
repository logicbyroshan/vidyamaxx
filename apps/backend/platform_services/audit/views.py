from django.db.models import Q
from rest_framework import serializers
from rest_framework.generics import ListAPIView

from common.permissions import HasWorkDivisionAccess, effective_roles, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from core.users.models import UserType
from .models import AuditEvent

ALLOWED_AUDIT_CATEGORIES = set(AuditEvent.Category.values)
ALLOWED_AUDIT_STATUSES = set(AuditEvent.Status.values)
ALLOWED_AUDIT_ROLES = set(UserType.values)


class AuditEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditEvent
        fields = [
            "id",
            "school_id",
            "created_at",
            "actor_user_id",
            "actor_name",
            "actor_role_label",
            "category",
            "action",
            "target_type",
            "target_id",
            "ip_address",
            "status",
            "metadata_json",
        ]


class AuditEventListView(ListAPIView):
    """Read-only paginated Audit Trail scoped to the verified School (plus tenant-level events for platform roles)."""

    work_division = WorkDivision.SECURITY_AUDIT
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = AuditEventSerializer
    queryset = AuditEvent.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return AuditEvent.objects.none()
        membership = resolve_user_tenant_context(self.request, require_school=True)
        roles = effective_roles(self.request)
        tenant_id = getattr(membership, "tenant_id", None) or getattr(self.request.school, "tenant_id", None)

        if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE} and tenant_id:
            qs = AuditEvent.objects.filter(
                Q(school_id=self.request.school.id)
                | (Q(school_id__isnull=True) & Q(tenant_id=tenant_id))
            )
        else:
            qs = AuditEvent.objects.filter(school_id=self.request.school.id)

        role = (self.request.query_params.get("role") or "").strip().upper()
        if role and role != "ALL":
            if role not in ALLOWED_AUDIT_ROLES:
                return AuditEvent.objects.none()
            qs = qs.filter(actor_role_label=role)

        category = (self.request.query_params.get("category") or "").strip()
        if category and category != "All":
            if category not in ALLOWED_AUDIT_CATEGORIES:
                return AuditEvent.objects.none()
            qs = qs.filter(category=category)

        status_param = (self.request.query_params.get("status") or "").strip()
        if status_param and status_param != "All":
            if status_param not in ALLOWED_AUDIT_STATUSES:
                return AuditEvent.objects.none()
            qs = qs.filter(status=status_param)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(actor_name__icontains=search)
                | Q(action__icontains=search)
                | Q(target_id__icontains=search)
                | Q(target_type__icontains=search)
                | Q(ip_address__icontains=search)
            )
        return qs
