"""
Consent-based support access: grant creation, redemption, revocation and expiry.
Every state change is written to the immutable audit trail.
"""

from __future__ import annotations

import hmac
import hashlib
import secrets
import uuid
from datetime import timedelta
from typing import Optional

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework_simplejwt.tokens import AccessToken

from common.exceptions import VidyaFlowError
from core.accounts.models import User
from core.sessions.models import DeviceSession
from core.users.models import Membership, UserType
from platform_services.audit.services import record_audit_event

from .models import SupportAccessGrant

CODE_TTL_MINUTES = 15
MAX_CODE_ATTEMPTS = 5
ALLOWED_DURATIONS_MINUTES = (30, 60, 120, 240, 480)
PLATFORM_SUPPORT_ROLES = (UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE)
GRANT_TARGET_TYPE = "SupportAccessGrant"


def _hash_code(grant_id: uuid.UUID, code: str) -> str:
    key = settings.SECRET_KEY.encode("utf-8")
    return hmac.new(key, f"{grant_id}:{code}".encode("utf-8"), hashlib.sha256).hexdigest()


def _audit(grant: SupportAccessGrant, action: str, *, actor_id, actor_name, role, request_ip=None,
           status_: str = "Success", metadata: Optional[dict] = None) -> None:
    record_audit_event(
        action=action,
        category="Permissions",
        status=status_,
        school_id=grant.school_id,
        tenant_id=grant.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_name,
        actor_role_label=role,
        target_type=GRANT_TARGET_TYPE,
        target_id=str(grant.id),
        ip_address=request_ip,
        metadata={"grant_user_id": str(grant.user_id), **(metadata or {})},
    )


def is_platform_support_user(user: User) -> bool:
    return Membership.objects.filter(
        user=user, is_active=True, user_type__in=PLATFORM_SUPPORT_ROLES
    ).exists()


def create_grant(*, user: User, membership: Optional[Membership], duration_minutes: int,
                 note: str = "", ip: Optional[str] = None) -> tuple[SupportAccessGrant, str]:
    if duration_minutes not in ALLOWED_DURATIONS_MINUTES:
        raise VidyaFlowError(
            message="Choose a duration of 30 minutes, 1, 2, 4 or 8 hours.",
            code="SUPPORT_INVALID_DURATION",
        )
    if is_platform_support_user(user):
        raise VidyaFlowError(
            message="Platform support accounts cannot issue support access codes.",
            code="SUPPORT_NOT_ALLOWED",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    now = timezone.now()
    # One live code per user: invalidate earlier pending codes.
    SupportAccessGrant.objects.filter(user=user, status=SupportAccessGrant.Status.PENDING).update(
        status=SupportAccessGrant.Status.REVOKED, ended_at=now
    )
    code = f"{secrets.randbelow(10**8):08d}"
    grant_id = uuid.uuid4()
    grant = SupportAccessGrant.objects.create(
        id=grant_id,
        user=user,
        tenant_id=membership.tenant_id if membership else None,
        school_id=membership.school_id if membership else None,
        school_name=membership.school.name if membership and membership.school else "",
        code_hash=_hash_code(grant_id, code),
        code_expires_at=now + timedelta(minutes=CODE_TTL_MINUTES),
        duration_minutes=duration_minutes,
        note=note[:200],
    )
    _audit(grant, "SUPPORT_ACCESS_GRANTED", actor_id=user.id, actor_name=user.full_name,
           role=membership.user_type if membership else "USER", request_ip=ip,
           metadata={"duration_minutes": duration_minutes, "code_valid_minutes": CODE_TTL_MINUTES})
    return grant, code


def _expire_if_needed(grant: SupportAccessGrant) -> SupportAccessGrant:
    now = timezone.now()
    if grant.status == SupportAccessGrant.Status.PENDING and grant.code_expires_at <= now:
        grant.status = SupportAccessGrant.Status.EXPIRED
        grant.ended_at = now
        grant.save(update_fields=["status", "ended_at", "updated_at"])
        _audit(grant, "SUPPORT_ACCESS_CODE_EXPIRED", actor_id=None, actor_name="System", role="SYSTEM")
    elif grant.status == SupportAccessGrant.Status.ACTIVE and grant.access_ends_at and grant.access_ends_at <= now:
        close_grant(grant, SupportAccessGrant.Status.EXPIRED, actor_id=None, actor_name="System",
                    role="SYSTEM", action="SUPPORT_ACCESS_EXPIRED")
    return grant


def refresh_grant_state(grant: SupportAccessGrant) -> SupportAccessGrant:
    return _expire_if_needed(grant)


def close_grant(grant: SupportAccessGrant, new_status: str, *, actor_id, actor_name, role,
                action: str, ip: Optional[str] = None) -> SupportAccessGrant:
    now = timezone.now()
    grant.status = new_status
    grant.ended_at = now
    grant.save(update_fields=["status", "ended_at", "updated_at"])
    DeviceSession.objects.filter(
        user=grant.user, platform="support-session", device_id=str(grant.id), revoked_at__isnull=True
    ).update(revoked_at=now, revoke_reason=action[:120])
    _audit(grant, action, actor_id=actor_id, actor_name=actor_name, role=role, request_ip=ip)
    return grant


def redeem_grant(*, staff: User, user_identifier: str, code: str, ip: Optional[str] = None) -> dict:
    from core.authentication.services import _find_user_by_identifier

    generic = VidyaFlowError(
        message="That user ID and code do not match an active support request.",
        code="SUPPORT_CODE_INVALID",
        status_code=status.HTTP_400_BAD_REQUEST,
    )
    if not is_platform_support_user(staff):
        raise VidyaFlowError(
            message="Only platform support staff can start a support session.",
            code="SUPPORT_NOT_ALLOWED",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    target = _find_user_by_identifier(user_identifier or "")
    if not target or not target.is_active or target.id == staff.id or is_platform_support_user(target):
        raise generic

    failure: Optional[VidyaFlowError] = None
    result: Optional[dict] = None
    with transaction.atomic():
        grant = (
            SupportAccessGrant.objects.select_for_update()
            .filter(user=target, status=SupportAccessGrant.Status.PENDING)
            .order_by("-created_at")
            .first()
        )
        if not grant:
            raise generic
        _expire_if_needed(grant)
        if grant.status != SupportAccessGrant.Status.PENDING:
            failure = generic

        supplied = _hash_code(grant.id, (code or "").strip())
        if failure is None and not hmac.compare_digest(supplied, grant.code_hash):
            grant.failed_attempts += 1
            if grant.failed_attempts >= MAX_CODE_ATTEMPTS:
                grant.status = SupportAccessGrant.Status.REVOKED
                grant.ended_at = timezone.now()
            grant.save(update_fields=["failed_attempts", "status", "ended_at", "updated_at"])
            _audit(grant, "SUPPORT_ACCESS_CODE_FAILED", actor_id=staff.id, actor_name=staff.full_name,
                   role="PLATFORM", request_ip=ip, status_="Blocked",
                   metadata={"attempts": grant.failed_attempts})
            failure = generic

        if failure is None:
            result = _start_session(grant, staff, target, ip)

    # Raised after the transaction commits so the failed-attempt counter and audit row persist.
    if failure is not None:
        raise failure
    assert result is not None
    return result


def _start_session(grant: SupportAccessGrant, staff: User, target: User, ip: Optional[str]) -> dict:
    if True:
        now = timezone.now()
        ends_at = now + timedelta(minutes=grant.duration_minutes)
        grant.status = SupportAccessGrant.Status.ACTIVE
        grant.redeemed_by_id = staff.id
        grant.redeemed_by_name = staff.full_name
        grant.redeemed_at = now
        grant.access_ends_at = ends_at
        grant.save(update_fields=[
            "status", "redeemed_by_id", "redeemed_by_name", "redeemed_at", "access_ends_at", "updated_at"
        ])

        session_id = uuid.uuid4()
        DeviceSession.objects.create(
            id=session_id,
            user=target,
            refresh_jti=uuid.uuid4().hex,
            device_id=str(grant.id),
            platform="support-session",
            ip_address=ip,
            user_agent="Platform support session",
            expires_at=ends_at,
        )

        membership = (
            Membership.objects.filter(user=target, is_active=True, school_id=grant.school_id).first()
            or Membership.objects.filter(user=target, is_active=True).first()
        )
        token = AccessToken.for_user(target)
        token["user_type"] = membership.user_type if membership else "UNSCOPED"
        token["default_school_id"] = str(membership.school_id) if membership and membership.school_id else None
        token["session_id"] = str(session_id)
        token["support_grant_id"] = str(grant.id)
        token["support_staff_id"] = str(staff.id)
        token.set_exp(from_time=now, lifetime=timedelta(minutes=grant.duration_minutes))

        _audit(grant, "SUPPORT_ACCESS_STARTED", actor_id=staff.id, actor_name=staff.full_name,
               role="PLATFORM", request_ip=ip, metadata={"ends_at": ends_at.isoformat()})

    return {
        "access_token": str(token),
        "grant_id": str(grant.id),
        "access_ends_at": ends_at,
        "target": {"id": str(target.id), "full_name": target.full_name, "erp_id": target.erp_id},
    }
