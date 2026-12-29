"""
JWT authentication that enforces consent-based support sessions on every request.
A token carrying `support_grant_id` is only valid while its grant is ACTIVE and unexpired,
which lets the account owner revoke access instantly. Write actions are audit-logged.
"""

from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework.permissions import SAFE_METHODS
from rest_framework_simplejwt.authentication import JWTAuthentication

GRANT_TARGET_TYPE = "SupportAccessGrant"

# Sensitive account-takeover surfaces that a support session must never touch.
BLOCKED_PATH_PREFIXES = (
    "/api/v1/auth/password/",
    "/api/v1/auth/otp/",
    "/api/v1/auth/register/",
    "/api/v1/support/access/grants/",
)


class SupportAwareJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, token = result
        grant_id = token.get("support_grant_id")
        if not grant_id:
            return result

        # Imported lazily: DRF imports this module while settings load (avoids circular imports).
        from common.utils import get_client_ip
        from platform_services.audit.services import record_audit_event

        from .models import SupportAccessGrant
        from .services import refresh_grant_state

        grant = SupportAccessGrant.objects.filter(id=grant_id, user_id=user.id).first()
        if grant is not None:
            refresh_grant_state(grant)
        if grant is None or grant.status != SupportAccessGrant.Status.ACTIVE:
            raise AuthenticationFailed("This support session has ended.", code="support_session_ended")

        path = request.path
        is_end_call = path.rstrip("/") == "/api/v1/support/access/end"
        if not is_end_call and any(path.startswith(p) for p in BLOCKED_PATH_PREFIXES):
            record_audit_event(
                action="SUPPORT_ACTION_BLOCKED", category="Permissions", status="Blocked",
                school_id=grant.school_id, tenant_id=grant.tenant_id,
                actor_user_id=grant.redeemed_by_id, actor_name=grant.redeemed_by_name or "Support",
                actor_role_label="PLATFORM_SUPPORT", target_type=GRANT_TARGET_TYPE,
                target_id=str(grant.id), ip_address=get_client_ip(request),
                metadata={"method": request.method, "path": path},
            )
            raise PermissionDenied("This action is not available during a support session.")

        if request.method not in SAFE_METHODS and not is_end_call:
            record_audit_event(
                action="SUPPORT_ACTION", category="Permissions", status="Success",
                school_id=grant.school_id, tenant_id=grant.tenant_id,
                actor_user_id=grant.redeemed_by_id, actor_name=grant.redeemed_by_name or "Support",
                actor_role_label="PLATFORM_SUPPORT", target_type=GRANT_TARGET_TYPE,
                target_id=str(grant.id), ip_address=get_client_ip(request),
                metadata={"method": request.method, "path": path, "acting_as": str(user.id)},
            )
        request.support_grant = grant
        return result
