"""
School Executive Control API & helpers.

Allows both SCHOOL_ADMIN and PRINCIPAL (plus Platform Admin/Executive) to:
  - Create / promote School Executive accounts
  - Enable / disable School Executive memberships
  - Configure granular module + action toggles (stored in StaffResponsibilityAssignment
    with submodule_code="executive_access" — no schema migration required)

Default when no restriction row exists: unrestricted operational access (same as Principal).
"""

import json
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import VidyaFlowError
from common.permissions import effective_roles, resolve_user_tenant_context
from core.accounts.models import User
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.users.models import Membership, UserType
from platform_services.audit.services import record_audit_event

EXECUTIVE_ACCESS_SUBMODULE = "executive_access"

EXECUTIVE_MODULE_IDS = (
    "admissions",
    "students",
    "attendance",
    "academics",
    "timetable",
    "examinations",
    "teachers",
    "hr",
    "payroll",
    "finance",
    "accounting",
    "reports",
    "tasks",
    "school-profile",
    "help",
)

EXECUTIVE_ACTIONS = ("view", "create", "edit", "delete", "approve")

# Divisions that School Executives must never access (platform/security governance)
NON_EXECUTIVE_GOVERNANCE_DIVISIONS = frozenset({
    "security_audit",
    "platform_settings",
    "licensing",
    "settings",
    "modules",
    "audit",
})

# Teacher-owned classroom divisions where School Executives must not mutate records
TEACHER_OWNED_DIVISIONS = frozenset({
    WorkDivision.ATTENDANCE,
    WorkDivision.EXAMINATIONS,
    WorkDivision.TEACHING,
})

# Maps backend WorkDivision values to canonical frontend module IDs
DIVISION_TO_MODULE = {
    WorkDivision.ADMISSIONS: "admissions",
    "enquiries": "admissions",
    WorkDivision.STUDENTS: "students",
    WorkDivision.ATTENDANCE: "attendance",
    WorkDivision.ACADEMICS: "academics",
    WorkDivision.TIMETABLE: "timetable",
    WorkDivision.EVENTS_CALENDAR: "timetable",
    "calendar": "timetable",
    WorkDivision.EXAMINATIONS: "examinations",
    WorkDivision.TEACHING: "academics",
    WorkDivision.HOMEWORK: "academics",
    WorkDivision.LEARNING_RESOURCES: "academics",
    WorkDivision.ONLINE_CLASSES: "academics",
    WorkDivision.STAFF_HR: "teachers",
    "hr": "hr",
    "leave": "hr",
    "payroll": "payroll",
    WorkDivision.FEES_FINANCE: "finance",
    "fees": "finance",
    "accounting": "accounting",
    WorkDivision.REPORTS_ANALYTICS: "reports",
    WorkDivision.COMPLIANCE_RECORDS: "reports",
    "reports": "reports",
    "tasks": "tasks",
    "school_profile": "school-profile",
    "support": "help",
}


def get_executive_access(school_id, membership: Membership | None) -> dict | None:
    """
    Returns None when the School Executive has full unrestricted access (default),
    or {"modules": [...], "actions": [...]} when explicitly configured.
    """
    if not school_id or not membership:
        return None
    now = timezone.now()
    row = (
        StaffResponsibilityAssignment.objects.filter(
            school_id=school_id,
            membership=membership,
            work_division="school_administration",
            submodule_code=EXECUTIVE_ACCESS_SUBMODULE,
            revoked_at__isnull=True,
            valid_from__lte=now,
        )
        .order_by("-created_at")
        .first()
    )
    if row is None:
        return None
    try:
        parsed = json.loads(row.notes or "{}")
        modules = [
            str(m)
            for m in (parsed.get("modules") or [])
            if str(m) in EXECUTIVE_MODULE_IDS
        ]
        actions = [
            str(a)
            for a in (parsed.get("actions") or [])
            if str(a) in EXECUTIVE_ACTIONS
        ]
        return {"modules": sorted(set(modules)), "actions": sorted(set(actions))}
    except (ValueError, TypeError):
        return None


def executive_access_allows(access: dict | None, work_division: str, action: str) -> bool:
    """Evaluate whether a School Executive access config permits (division, action)."""
    if work_division in NON_EXECUTIVE_GOVERNANCE_DIVISIONS:
        return False
    if work_division == "school_administration" and action != "view":
        return False
    if work_division in TEACHER_OWNED_DIVISIONS and action != "view":
        return False
    if access is None:
        return True
    if work_division == "school_administration" and action == "view":
        return True
    module_id = DIVISION_TO_MODULE.get(work_division)
    if module_id is None:
        return False
    allowed_modules = set(access.get("modules") or [])
    if module_id not in allowed_modules:
        # Treat teachers delegation as covering hr when checking HR/leave endpoints
        if not (module_id == "hr" and "teachers" in allowed_modules):
            return False
    allowed_actions = set(access.get("actions") or [])
    if action == "manage":
        return "edit" in allowed_actions or "create" in allowed_actions
    return action in allowed_actions


@transaction.atomic
def set_executive_access(
    *,
    school,
    actor_membership: Membership,
    target_membership: Membership,
    unrestricted: bool,
    modules: list[str] | None,
    actions: list[str] | None,
) -> dict | None:
    if target_membership.school_id != school.id:
        raise VidyaFlowError(
            message="Target membership does not belong to the active school.",
            code="CROSS_SCHOOL_MEMBERSHIP",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    if target_membership.user_type != UserType.SCHOOL_EXECUTIVE:
        raise VidyaFlowError(
            message="Executive access toggles can only be applied to School Executive accounts.",
            code="INVALID_TARGET_USER_TYPE",
        )

    now = timezone.now()
    StaffResponsibilityAssignment.objects.filter(
        school=school,
        membership=target_membership,
        work_division="school_administration",
        submodule_code=EXECUTIVE_ACCESS_SUBMODULE,
        revoked_at__isnull=True,
    ).update(revoked_at=now, revoked_by_id=actor_membership.user_id)

    result = None
    if not unrestricted:
        clean_modules = sorted({str(m) for m in (modules or []) if str(m) in EXECUTIVE_MODULE_IDS})
        clean_actions = sorted({str(a) for a in (actions or []) if str(a) in EXECUTIVE_ACTIONS})
        StaffResponsibilityAssignment.objects.create(
            school=school,
            membership=target_membership,
            work_division="school_administration",
            submodule_code=EXECUTIVE_ACCESS_SUBMODULE,
            actions=clean_actions or ["view"],
            valid_from=now,
            notes=json.dumps({"modules": clean_modules, "actions": clean_actions}),
            created_by_id=actor_membership.user_id,
        )
        result = {"modules": clean_modules, "actions": clean_actions}

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Security",
        action="EXECUTIVE_ACCESS_UPDATED",
        target_type="Membership",
        target_id=str(target_membership.id),
        metadata={"unrestricted": unrestricted, "access": result},
    )
    return result


class CanManageSchoolExecutives(BasePermission):
    """Both SCHOOL_ADMIN and PRINCIPAL (plus Platform Admin/Executive) control School Executives."""

    ALLOWED = {
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
        UserType.SCHOOL_ADMIN,
        UserType.PRINCIPAL,
    }

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return bool(membership and (effective_roles(request) & self.ALLOWED))


class ExecutiveCreateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(min_length=6, max_length=128, required=False, allow_blank=True)
    unrestricted = serializers.BooleanField(default=True)
    modules = serializers.ListField(child=serializers.CharField(max_length=40), required=False)
    actions = serializers.ListField(child=serializers.CharField(max_length=20), required=False)


class ExecutiveUpdateSerializer(serializers.Serializer):
    is_active = serializers.BooleanField(required=False)
    unrestricted = serializers.BooleanField(required=False)
    modules = serializers.ListField(child=serializers.CharField(max_length=40), required=False)
    actions = serializers.ListField(child=serializers.CharField(max_length=20), required=False)


def _serialize_executive(school_id, m: Membership) -> dict:
    access = get_executive_access(school_id, m)
    return {
        "membership_id": str(m.id),
        "user_id": str(m.user_id),
        "full_name": m.user.full_name,
        "email": m.user.email,
        "is_active": m.is_active,
        "unrestricted": access is None,
        "modules": list(EXECUTIVE_MODULE_IDS) if access is None else access["modules"],
        "actions": list(EXECUTIVE_ACTIONS) if access is None else access["actions"],
        "created_at": m.created_at.isoformat() if m.created_at else None,
    }


class SchoolExecutiveListCreateView(APIView):
    permission_classes = [CanManageSchoolExecutives]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        memberships = (
            Membership.objects.select_related("user")
            .filter(school=request.school, user_type=UserType.SCHOOL_EXECUTIVE)
            .order_by("-is_active", "user__full_name")
        )
        items = [_serialize_executive(request.school.id, m) for m in memberships]
        return Response({
            "success": True,
            "results": items,
            "available_modules": list(EXECUTIVE_MODULE_IDS),
            "available_actions": list(EXECUTIVE_ACTIONS),
        })

    @transaction.atomic
    def post(self, request):
        actor = resolve_user_tenant_context(request, require_school=True)
        ser = ExecutiveCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        email = d["email"].strip().lower()
        user = User.objects.filter(email__iexact=email).first()
        if user is None:
            raw_pwd = (d.get("password") or "").strip()
            if not raw_pwd:
                raise VidyaFlowError(
                    message="Password is required when creating a new School Executive account.",
                    code="PASSWORD_REQUIRED",
                )
            user = User.objects.create_user(
                email=email,
                password=raw_pwd,
                full_name=d["full_name"].strip(),
            )

        mem, created = Membership.objects.get_or_create(
            user=user,
            school=request.school,
            user_type=UserType.SCHOOL_EXECUTIVE,
            defaults={
                "tenant_id": request.school.tenant_id,
                "is_active": True,
            },
        )
        if not created and not mem.is_active:
            mem.is_active = True
            mem.save(update_fields=["is_active", "updated_at"])

        if not d.get("unrestricted", True) or "modules" in d or "actions" in d:
            set_executive_access(
                school=request.school,
                actor_membership=actor,
                target_membership=mem,
                unrestricted=bool(d.get("unrestricted", True)),
                modules=d.get("modules"),
                actions=d.get("actions"),
            )

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=actor.user_id,
            actor_name=actor.user.full_name,
            actor_role_label=actor.user_type,
            category="Security",
            action="EXECUTIVE_CREATED" if created else "EXECUTIVE_REACTIVATED",
            target_type="Membership",
            target_id=str(mem.id),
            metadata={"email": email},
        )
        return Response(
            {"success": True, "executive": _serialize_executive(request.school.id, mem)},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class SchoolExecutiveDetailView(APIView):
    permission_classes = [CanManageSchoolExecutives]

    @transaction.atomic
    def patch(self, request, membership_id):
        actor = resolve_user_tenant_context(request, require_school=True)
        mem = get_object_or_404(
            Membership.objects.select_related("user"),
            id=membership_id,
            school=request.school,
            user_type=UserType.SCHOOL_EXECUTIVE,
        )
        ser = ExecutiveUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        if "is_active" in d:
            mem.is_active = bool(d["is_active"])
            mem.save(update_fields=["is_active", "updated_at"])
            record_audit_event(
                school_id=request.school.id,
                tenant_id=request.school.tenant_id,
                actor_user_id=actor.user_id,
                actor_name=actor.user.full_name,
                actor_role_label=actor.user_type,
                category="Security",
                action="EXECUTIVE_STATUS_UPDATED",
                target_type="Membership",
                target_id=str(mem.id),
                metadata={"is_active": mem.is_active},
            )

        if any(k in d for k in ("unrestricted", "modules", "actions")):
            set_executive_access(
                school=request.school,
                actor_membership=actor,
                target_membership=mem,
                unrestricted=bool(d.get("unrestricted", False)),
                modules=d.get("modules"),
                actions=d.get("actions"),
            )

        return Response({"success": True, "executive": _serialize_executive(request.school.id, mem)})
