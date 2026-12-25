"""
Accounting Module Permissions — Strictly School Admin Only (School & Branch Scoped)
"""

from rest_framework.permissions import BasePermission

from common.permissions import request_has_role, resolve_user_tenant_context
from core.users.models import UserType


class IsSchoolAdminOnly(BasePermission):
    """Allows access strictly to active SCHOOL_ADMIN members within a resolved school/branch scope."""

    message = "Only school administrators can access double-entry accounting."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership or not getattr(request, "school", None):
            return False
        return request_has_role(request, UserType.SCHOOL_ADMIN)
