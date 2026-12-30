"""
VidyaFloww Authentication API Views
"""

from django.conf import settings
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from common.exceptions import VidyaFlowError
from common.permissions import resolve_user_tenant_context
from common.utils import get_client_ip
from common.validators import normalize_indian_phone
from core.accounts.models import User
from core.permissions.models import StaffResponsibilityAssignment
from core.users.models import Membership, UserType

from .serializers import (
    EmptyActionSerializer,
    LoginSerializer,
    MePreferencesSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    PasswordResetSerializer,
    RefreshTokenSerializer,
    RegisterSerializer,
    UsernameLookupSerializer,
)
from .services import (
    issue_otp,
    login_user,
    register_account,
    reset_user_password,
    revoke_session,
    rotate_refresh_token,
    validate_action_token,
    verify_otp,
)


class AuthAnonThrottle(AnonRateThrottle):
    rate = None

    def get_rate(self):
        if getattr(settings, "TESTING", False):
            return "10000/min"
        return "20/min"


def _set_refresh_cookie(response: Response, refresh_token: str) -> None:
    response.set_cookie(
        key="vidyafloww_refresh",
        value=refresh_token,
        httponly=True,
        secure=not settings.DEBUG,
        samesite=getattr(settings, "AUTH_COOKIE_SAMESITE", "Lax"),
        domain=getattr(settings, "AUTH_COOKIE_DOMAIN", None),
        max_age=7 * 24 * 60 * 60,
        path="/api/v1/auth/",
    )


def _serialize_membership(m: Membership) -> dict:
    from core.users.models import USER_TYPE_TIER_MAP

    return {
        "id": str(m.id),
        "user_type": m.user_type,
        "user_type_label": m.get_user_type_display(),
        "tier": USER_TYPE_TIER_MAP.get(m.user_type, "teacher"),
        "tenant_id": str(m.tenant_id),
        "tenant_name": m.tenant.name,
        "school_id": str(m.school_id) if m.school_id else None,
        "school_name": m.school.name if m.school else None,
        "school_code": m.school.short_code if m.school else None,
        "default_branch_id": str(m.default_branch_id) if m.default_branch_id else None,
        "preferences": m.preferences_json,
    }


class LoginView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]
    serializer_class = LoginSerializer

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = login_user(
            identifier=serializer.validated_data["identifier"],
            password=serializer.validated_data["password"],
            device_info=serializer.validated_data.get("device_info"),
            ip_address=get_client_ip(request),
            user_agent=request.META.get("HTTP_USER_AGENT", ""),
        )
        user = result["user"]
        pm = result["primary_membership"]
        payload = {
            "success": True,
            "access_token": result["access_token"],
            "token_type": "Bearer",
            "expires_in": result["expires_in"],
            "user": {
                "id": str(user.id),
                "full_name": user.full_name,
                "erp_id": user.erp_id,
                "username": user.username,
                "email": user.email,
                "phone": user.phone,
                "is_verified": user.is_verified,
                "user_type": pm.user_type if pm else None,
                "active_school_id": str(pm.school_id) if pm and pm.school_id else None,
            },
            "memberships": [_serialize_membership(m) for m in result["memberships"]],
        }
        resp = Response(payload, status=status.HTTP_200_OK)
        _set_refresh_cookie(resp, result["refresh_token"])
        return resp


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]
    serializer_class = RegisterSerializer

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        result = register_account(
            full_name=d["full_name"],
            email=d.get("email") or None,
            phone=d.get("phone") or None,
            school_code=d["school_code"],
            password=d["password"],
            user_type=d["user_type"],
        )
        return Response(
            {
                "success": True,
                "message": "Account initialized. Verification code dispatched.",
                "user_id": str(result["user"].id),
                "otp_expires_in": result["otp"]["expires_in"],
            },
            status=status.HTTP_201_CREATED,
        )


class OTPRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]
    serializer_class = OTPRequestSerializer

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        meta = issue_otp(**serializer.validated_data)
        return Response({"success": True, **meta}, status=status.HTTP_200_OK)


class OTPVerifyView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]
    serializer_class = OTPVerifySerializer

    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action_token = verify_otp(**serializer.validated_data)
        if serializer.validated_data["purpose"] == "registration":
            ident = serializer.validated_data["identifier"].strip()
            q = Q(email__iexact=ident) | Q(phone=ident)
            try:
                q |= Q(phone=normalize_indian_phone(ident))
            except Exception:
                pass
            User.objects.filter(q).update(is_verified=True)
        return Response(
            {"success": True, "verified": True, "action_token": action_token},
            status=status.HTTP_200_OK,
        )


class PasswordResetView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]
    serializer_class = PasswordResetSerializer

    def post(self, request):
        serializer = PasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reset_user_password(
            action_token=serializer.validated_data["action_token"],
            new_password=serializer.validated_data["new_password"],
            ip_address=get_client_ip(request),
        )
        return Response(
            {"success": True, "message": "Password updated and active sessions invalidated."},
            status=status.HTTP_200_OK,
        )


class UsernameLookupView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]
    serializer_class = UsernameLookupSerializer

    def post(self, request):
        serializer = UsernameLookupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        verified_ident = validate_action_token(action_token=d["action_token"], expected_purpose="username_lookup")
        try:
            verified_phone = normalize_indian_phone(verified_ident)
        except Exception:
            verified_phone = verified_ident
        if verified_phone != d["phone"]:
            raise VidyaFlowError(
                message="Verification token does not match the requested phone number.",
                code="ACTION_TOKEN_MISMATCH",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        user = User.objects.filter(phone=d["phone"], date_of_birth=d["date_of_birth"]).first()
        if not user:
            raise VidyaFlowError(
                message="No institutional account matched those details.",
                code="USER_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        membership = Membership.objects.select_related("school").filter(user=user, is_active=True).first()
        return Response(
            {
                "success": True,
                "matched_user": {
                    "name": user.full_name,
                    "username": user.username,
                    "user_type": membership.user_type if membership else None,
                    "institution": membership.school.name if membership and membership.school else None,
                },
            },
            status=status.HTTP_200_OK,
        )


class RefreshTokenView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]
    serializer_class = RefreshTokenSerializer

    def post(self, request):
        raw_refresh = request.data.get("refresh") or request.COOKIES.get("vidyafloww_refresh")
        if not raw_refresh:
            raise VidyaFlowError(
                message="Refresh token missing.",
                code="AUTH_REFRESH_MISSING",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        rotated = rotate_refresh_token(
            raw_refresh_token=raw_refresh, ip_address=get_client_ip(request)
        )
        resp = Response(
            {
                "success": True,
                "access_token": rotated["access_token"],
                "expires_in": rotated["expires_in"],
            },
            status=status.HTTP_200_OK,
        )
        _set_refresh_cookie(resp, rotated["refresh_token"])
        return resp


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = EmptyActionSerializer

    def post(self, request):
        raw_refresh = request.data.get("refresh") or request.COOKIES.get("vidyafloww_refresh")
        session_id = request.auth.get("session_id") if request.auth is not None and hasattr(request.auth, "get") else None
        revoke_session(
            user=request.user,
            raw_refresh_token=raw_refresh,
            session_id=session_id,
            ip_address=get_client_ip(request),
        )
        resp = Response({"success": True, "message": "Logged out cleanly."}, status=status.HTTP_200_OK)
        resp.delete_cookie(
            "vidyafloww_refresh",
            path="/api/v1/auth/",
            domain=getattr(settings, "AUTH_COOKIE_DOMAIN", None),
            samesite=getattr(settings, "AUTH_COOKIE_SAMESITE", "Lax"),
        )
        return resp


class MeView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = MePreferencesSerializer

    def get(self, request):
        from common.permissions import effective_roles

        membership = resolve_user_tenant_context(request, require_school=False)
        memberships = list(
            Membership.objects.select_related("tenant", "school", "default_branch")
            .filter(user=request.user, is_active=True)
        )

        from core.permissions.executive_views import get_executive_access
        from core.permissions.services import get_active_class_scope, get_active_teacher_modules

        responsibilities = []
        teacher_modules = None
        executive_access = None
        class_scope = None
        roles = effective_roles(request)
        active_school_id = (
            getattr(getattr(request, "school", None), "id", None)
            or (membership.school_id if membership else None)
        )
        school_mems = [
            m for m in memberships
            if active_school_id and m.school_id == active_school_id and m.user_type in (UserType.TEACHER, UserType.SCHOOL_EXECUTIVE)
        ]
        teacher_mem = next((m for m in school_mems if m.user_type == UserType.TEACHER), None)
        exec_mem = next((m for m in school_mems if m.user_type == UserType.SCHOOL_EXECUTIVE), None)

        if active_school_id and (exec_mem or teacher_mem) and UserType.SCHOOL_ADMIN not in roles:
            scope_target = exec_mem or teacher_mem
            raw_scope = get_active_class_scope(active_school_id, scope_target)
            if raw_scope is None:
                class_scope = {
                    "restricted": exec_mem is None,
                    "grade_class_ids": [],
                    "section_ids": [],
                }
            else:
                class_scope = {
                    "restricted": True,
                    "grade_class_ids": raw_scope["grade_class_ids"],
                    "section_ids": raw_scope["section_ids"],
                }

        if exec_mem and active_school_id and UserType.PRINCIPAL not in roles:
            executive_access = get_executive_access(active_school_id, exec_mem)

        if teacher_mem and active_school_id:
            if UserType.SCHOOL_EXECUTIVE not in roles and UserType.SCHOOL_ADMIN not in roles:
                teacher_modules = get_active_teacher_modules(active_school_id, teacher_mem)
            now = timezone.now()
            assignments = StaffResponsibilityAssignment.objects.filter(
                membership=teacher_mem,
                revoked_at__isnull=True,
                valid_from__lte=now,
            )
            for a in assignments:
                if a.valid_until and a.valid_until <= now:
                    continue
                responsibilities.append(
                    {
                        "id": str(a.id),
                        "work_division": a.work_division,
                        "submodule_code": a.submodule_code,
                        "actions": a.actions,
                        "branch_ids": a.branch_ids,
                        "grade_class_ids": a.grade_class_ids,
                        "section_ids": a.section_ids,
                        "subject_ids": a.subject_ids,
                    }
                )

        sec_policy_summary = {"session_timeout_minutes": 5, "two_factor_enforced": False}
        if membership and membership.school_id:
            from core.permissions.models import SecurityPolicy

            pol = (
                SecurityPolicy.objects.filter(school_id=membership.school_id)
                .only("session_timeout_minutes", "two_factor_enforced")
                .first()
            )
            if pol:
                sec_policy_summary = {
                    "session_timeout_minutes": pol.session_timeout_minutes,
                    "two_factor_enforced": pol.two_factor_enforced,
                }

        return Response(
            {
                "success": True,
                "user": {
                    "id": str(request.user.id),
                    "full_name": request.user.full_name,
                    "erp_id": request.user.erp_id,
                    "username": request.user.username,
                    "hindi_name": request.user.hindi_name,
                    "email": request.user.email,
                    "phone": request.user.phone,
                    "is_verified": request.user.is_verified,
                },
                "active_membership": _serialize_membership(membership) if membership else None,
                "memberships": [_serialize_membership(m) for m in memberships],
                "responsibilities": responsibilities,
                "teacher_modules": teacher_modules,
                "executive_access": executive_access,
                "class_scope": class_scope,
                "security_policy": sec_policy_summary,
            },
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        """Update per-membership UI preferences and/or own basic profile fields."""
        from django.core.exceptions import ValidationError as DjangoValidationError
        from django.db import transaction

        membership = resolve_user_tenant_context(request, require_school=False)
        if not membership:
            raise VidyaFlowError(
                message="No active membership found.",
                code="MEMBERSHIP_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        with transaction.atomic():
            user_fields_updated = []
            if "full_name" in request.data:
                val = str(request.data.get("full_name") or "").strip()
                if not val or len(val) > 150:
                    raise VidyaFlowError(message="Full name must be between 1 and 150 characters.", code="VALIDATION_ERROR")
                request.user.full_name = val
                user_fields_updated.append("full_name")
            if "hindi_name" in request.data:
                request.user.hindi_name = str(request.data.get("hindi_name") or "").strip()[:150]
                user_fields_updated.append("hindi_name")
            if "phone" in request.data:
                raw_phone = str(request.data.get("phone") or "").strip()[:25]
                if raw_phone:
                    try:
                        normalized = normalize_indian_phone(raw_phone)
                    except DjangoValidationError:
                        normalized = raw_phone
                    if User.objects.filter(phone=normalized).exclude(id=request.user.id).exists():
                        raise VidyaFlowError(
                            message="This phone number is already registered to another account.",
                            code="PHONE_ALREADY_IN_USE",
                            status_code=status.HTTP_409_CONFLICT,
                        )
                    request.user.phone = normalized
                else:
                    request.user.phone = None
                user_fields_updated.append("phone")
            if user_fields_updated:
                request.user.save(update_fields=user_fields_updated + ["updated_at"])

            if "preferences" in request.data:
                serializer = MePreferencesSerializer(data=request.data)
                serializer.is_valid(raise_exception=True)
                prefs = dict(membership.preferences_json or {})
                prefs.update(serializer.validated_data["preferences"])
                membership.preferences_json = prefs
                membership.save(update_fields=["preferences_json", "updated_at"])

        return Response(
            {
                "success": True,
                "preferences": membership.preferences_json,
                "user": {
                    "id": str(request.user.id),
                    "full_name": request.user.full_name,
                    "hindi_name": request.user.hindi_name,
                    "email": request.user.email,
                    "phone": request.user.phone,
                    "is_verified": request.user.is_verified,
                },
            }
        )


class ChangePasswordView(APIView):
    """Self-service password change for any authenticated user."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError as DjangoValidationError
        from django.db import transaction
        from core.sessions.models import DeviceSession
        from platform_services.audit.services import record_audit_event

        current_password = str(request.data.get("current_password") or "")
        new_password = str(request.data.get("new_password") or "")
        if not current_password or not new_password:
            raise VidyaFlowError(
                message="Both current password and new password are required.",
                code="VALIDATION_ERROR",
            )
        if not request.user.check_password(current_password):
            raise VidyaFlowError(
                message="Current password is incorrect.",
                code="INVALID_CREDENTIALS",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_password(new_password, user=request.user)
        except DjangoValidationError as exc:
            raise VidyaFlowError(message=" ".join(exc.messages), code="WEAK_PASSWORD")

        current_session_id = (
            request.auth.get("session_id")
            if request.auth is not None and hasattr(request.auth, "get")
            else None
        )
        now = timezone.now()
        with transaction.atomic():
            request.user.set_password(new_password)
            request.user.password_changed_at = now
            request.user.save(update_fields=["password", "password_changed_at", "updated_at"])
            sessions_qs = DeviceSession.objects.filter(user=request.user, revoked_at__isnull=True)
            if current_session_id:
                sessions_qs = sessions_qs.exclude(id=current_session_id)
            sessions_qs.update(revoked_at=now, revoke_reason="password_changed")
            record_audit_event(
                actor_user_id=request.user.id,
                actor_name=request.user.full_name,
                actor_role_label="User",
                category="Security",
                action="PASSWORD_CHANGED",
                target_type="User",
                target_id=str(request.user.id),
                ip_address=get_client_ip(request),
            )
        return Response({"success": True, "message": "Password updated successfully."})
