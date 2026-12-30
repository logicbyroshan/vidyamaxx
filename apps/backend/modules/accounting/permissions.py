"""
Accounting Module Permissions — Strictly School Admin Only (School & Branch Scoped)
"""

from rest_framework.permissions import BasePermission

from common.permissions import request_has_role, resolve_user_tenant_context
from core.users.models import UserType


class IsSchoolAdminOnly(BasePermission):
    """Allows full double-entry accounting access to PRINCIPAL & SCHOOL_EXECUTIVE, read-only oversight to SCHOOL_ADMIN."""

    message = "Only the Principal or School Executive can access double-entry accounting."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership or not getattr(request, "school", None):
            return False
        if request_has_role(request, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE):
            return True
        if request.method in ("GET", "HEAD", "OPTIONS") and request_has_role(
            request, UserType.SCHOOL_ADMIN, UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE
        ):
            return True
        return False
