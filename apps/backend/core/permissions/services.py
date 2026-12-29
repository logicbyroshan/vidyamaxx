"""
VidyaFloww Responsibility Assignment & Security Policy Services
"""

import json
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status

from common.exceptions import VidyaFlowError
from core.users.models import Membership, UserType
from platform_services.audit.services import record_audit_event
from .models import (
    ALLOWED_ACTIONS,
    ResponsibilityAssignmentHistory,
    SecurityPolicy,
    StaffResponsibilityAssignment,
    WorkDivision,
)

CLASS_SCOPE_SUBMODULE = "class_scope"
TEACHER_MODULES_SUBMODULE = "teacher_modules"

ASSIGNABLE_TEACHER_MODULE_IDS = (
    "students",
    "attendance",
    "timetable",
    "academics",
    "teaching",
    "homework",
    "examinations",
    "online-exams",
    "communication",
    "leave",
    "tasks",
    "complaints",
    "surveys",
    "reports",
)


def _snapshot(assignment: StaffResponsibilityAssignment) -> dict:
    return {
        "work_division": assignment.work_division,
        "submodule_code": assignment.submodule_code,
        "actions": assignment.actions,
        "branch_ids": [str(x) for x in (assignment.branch_ids or [])],
        "grade_class_ids": [str(x) for x in (assignment.grade_class_ids or [])],
        "section_ids": [str(x) for x in (assignment.section_ids or [])],
        "subject_ids": [str(x) for x in (assignment.subject_ids or [])],
        "student_ids": [str(x) for x in (assignment.student_ids or [])],
        "valid_from": assignment.valid_from.isoformat() if assignment.valid_from else None,
        "valid_until": assignment.valid_until.isoformat() if assignment.valid_until else None,
        "revoked_at": assignment.revoked_at.isoformat() if assignment.revoked_at else None,
    }


@transaction.atomic
def assign_staff_responsibility(
    *,
    school,
    actor_membership: Membership,
    target_membership: Membership,
    work_division: str,
    actions: list[str],
    submodule_code: str = "*",
    branch_ids: list | None = None,
    grade_class_ids: list | None = None,
    section_ids: list | None = None,
    subject_ids: list | None = None,
    student_ids: list | None = None,
    valid_from=None,
    valid_until=None,
    notes: str = "",
) -> StaffResponsibilityAssignment:
    if target_membership.school_id != school.id:
        raise VidyaFlowError(
            message="Target membership does not belong to the active school.",
            code="CROSS_SCHOOL_MEMBERSHIP",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if target_membership.user_type != UserType.TEACHER:
        raise VidyaFlowError(
            message="Work responsibilities can only be assigned to TEACHER memberships.",
            code="INVALID_TARGET_USER_TYPE",
        )

    invalid_actions = [a for a in actions if a not in ALLOWED_ACTIONS]
    if not actions or invalid_actions:
        raise VidyaFlowError(
            message=f"Invalid permission actions: {invalid_actions or 'none provided'}.",
            code="VALIDATION_ERROR",
        )

    assignment = StaffResponsibilityAssignment.objects.create(
        school=school,
        created_by_id=actor_membership.user_id,
        granted_by_id=actor_membership.user_id,
        membership=target_membership,
        work_division=work_division,
        submodule_code=submodule_code,
        actions=actions,
        branch_ids=[str(x) for x in (branch_ids or [])],
        grade_class_ids=[str(x) for x in (grade_class_ids or [])],
        section_ids=[str(x) for x in (section_ids or [])],
        subject_ids=[str(x) for x in (subject_ids or [])],
        student_ids=[str(x) for x in (student_ids or [])],
        valid_from=valid_from or timezone.now(),
        valid_until=valid_until,
        notes=notes,
    )

    ResponsibilityAssignmentHistory.objects.create(
        school_id=school.id,
        assignment_id=assignment.id,
        membership_id=target_membership.id,
        event_type=ResponsibilityAssignmentHistory.EventType.GRANTED,
        actor_user_id=actor_membership.user_id,
        snapshot_json=_snapshot(assignment),
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Permissions",
        action="RESPONSIBILITY_ASSIGNED",
        target_type="StaffResponsibilityAssignment",
        target_id=str(assignment.id),
        metadata={"staff_user_id": str(target_membership.user_id), "division": work_division, "actions": actions},
    )
    return assignment


@transaction.atomic
def revoke_staff_responsibility(*, assignment: StaffResponsibilityAssignment, actor_membership: Membership) -> StaffResponsibilityAssignment:
    if assignment.revoked_at is not None:
        return assignment

    assignment.revoked_at = timezone.now()
    assignment.revoked_by_id = actor_membership.user_id
    assignment.save(update_fields=["revoked_at", "revoked_by_id", "updated_at"])

    ResponsibilityAssignmentHistory.objects.create(
        school_id=assignment.school_id,
        assignment_id=assignment.id,
        membership_id=assignment.membership_id,
        event_type=ResponsibilityAssignmentHistory.EventType.REVOKED,
        actor_user_id=actor_membership.user_id,
        snapshot_json=_snapshot(assignment),
    )

    record_audit_event(
        school_id=assignment.school_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Permissions",
        action="RESPONSIBILITY_REVOKED",
        target_type="StaffResponsibilityAssignment",
        target_id=str(assignment.id),
    )
    return assignment


ROLE_MATRIX_KEY = "__role_matrix__"


def extract_policy_matrix(policy: SecurityPolicy) -> tuple[list[str], list | dict]:
    """Separates plain IP CIDR strings from dedicated role_matrix_json (with legacy fallback)."""
    raw = policy.ip_whitelist_cidrs or []
    cidrs: list[str] = [item for item in raw if isinstance(item, str)]
    matrix: list | dict = policy.role_matrix_json or {}
    if not matrix:
        for item in raw:
            if isinstance(item, dict) and ROLE_MATRIX_KEY in item:
                matrix = item[ROLE_MATRIX_KEY]
                break
    return cidrs, matrix


@transaction.atomic
def update_security_policy(*, school, actor_membership: Membership, validated_data: dict) -> SecurityPolicy:
    policy, _ = SecurityPolicy.objects.get_or_create(school=school)
    existing_cidrs, existing_matrix = extract_policy_matrix(policy)
    data = dict(validated_data)
    has_cidrs = "ip_whitelist_cidrs" in data
    has_matrix = "role_matrix" in data or "role_matrix_json" in data
    new_matrix = data.pop("role_matrix", data.pop("role_matrix_json", existing_matrix))
    new_cidrs = [c for c in data.pop("ip_whitelist_cidrs", existing_cidrs) if isinstance(c, str)]

    for k, v in data.items():
        setattr(policy, k, v)
    if has_cidrs:
        policy.ip_whitelist_cidrs = list(new_cidrs)
    if has_matrix:
        policy.role_matrix_json = new_matrix if isinstance(new_matrix, (dict, list)) else {}
    policy.updated_by_id = actor_membership.user_id
    policy.save()

    audit_meta = {**data}
    if has_cidrs:
        audit_meta["ip_whitelist_cidrs"] = new_cidrs
    if has_matrix:
        audit_meta["role_matrix_updated"] = True

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action="SECURITY_POLICY_UPDATED",
        target_type="SecurityPolicy",
        target_id=str(policy.id),
        metadata=audit_meta,
    )
    return policy


def _active_assignments_qs(school_id, membership_id, *, work_division: str, submodule_code: str):
    now = timezone.now()
    return (
        StaffResponsibilityAssignment.objects.filter(
            school_id=school_id,
            membership_id=membership_id,
            work_division=work_division,
            submodule_code=submodule_code,
            revoked_at__isnull=True,
        )
        .filter(Q(valid_from__isnull=True) | Q(valid_from__lte=now))
        .filter(Q(valid_until__isnull=True) | Q(valid_until__gt=now))
        .order_by("-created_at")
    )


def get_active_class_scope(school_id, membership: Membership) -> dict | None:
    """
    Returns None when no explicit class-scope assignment exists:
      - For SCHOOL_EXECUTIVE: None means DEFAULT ALL STUDENTS.
      - For TEACHER: None means DEFAULT NO STUDENTS.
    When an assignment exists, returns {"grade_class_ids": [...], "section_ids": [...]}.
    """
    assignment = _active_assignments_qs(
        school_id,
        membership.id,
        work_division=WorkDivision.STUDENTS,
        submodule_code=CLASS_SCOPE_SUBMODULE,
    ).first()
    if assignment is None:
        return None
    return {
        "grade_class_ids": [str(x) for x in (assignment.grade_class_ids or [])],
        "section_ids": [str(x) for x in (assignment.section_ids or [])],
    }


def get_active_teacher_modules(school_id, membership: Membership) -> list[str] | None:
    """
    Returns None when teacher uses default teacher modules, or an explicit allowlist of module IDs.
    """
    assignment = _active_assignments_qs(
        school_id,
        membership.id,
        work_division=WorkDivision.SCHOOL_ADMINISTRATION,
        submodule_code=TEACHER_MODULES_SUBMODULE,
    ).first()
    if assignment is None:
        return None
    try:
        parsed = json.loads(assignment.notes or "{}")
        mods = parsed.get("allowed_modules")
        if isinstance(mods, list):
            allowed_set = set(ASSIGNABLE_TEACHER_MODULE_IDS)
            return [str(m) for m in mods if str(m) in allowed_set]
    except (ValueError, TypeError):
        pass
    return None


@transaction.atomic
def set_delegated_class_scope(
    *,
    school,
    actor_membership: Membership,
    target_membership: Membership,
    all_classes: bool,
    grade_class_ids: list[str],
    section_ids: list[str],
    actor_roles: set[str] | None = None,
) -> dict:
    """
    Assign or reset student class/section visibility with strict anti-escalation guards:
      - SCHOOL_ADMIN can configure SCHOOL_EXECUTIVE or TEACHER (including all_classes=True).
      - SCHOOL_EXECUTIVE can configure ONLY TEACHER, and CANNOT assign classes/sections they cannot see.
    """
    from modules.academics.models import GradeClass, Section

    if target_membership.school_id != school.id:
        raise VidyaFlowError(
            message="Target membership does not belong to the active school.",
            code="CROSS_SCHOOL_MEMBERSHIP",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    roles = actor_roles if actor_roles is not None else {actor_membership.user_type}
    is_admin = bool(roles & {UserType.SCHOOL_ADMIN, UserType.PLATFORM_ADMIN})
    is_exec = (UserType.SCHOOL_EXECUTIVE in roles) and not is_admin
    if not (is_admin or is_exec):
        raise VidyaFlowError(
            message="Only School Admin or School Executive can delegate student class access.",
            code="PERMISSION_DENIED",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if is_exec and target_membership.user_type != UserType.TEACHER:
        raise VidyaFlowError(
            message="School Executives can only assign class access to Teachers.",
            code="PERMISSION_DENIED",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if target_membership.user_type not in (UserType.TEACHER, UserType.SCHOOL_EXECUTIVE):
        raise VidyaFlowError(
            message="Class scope can only be configured for School Executive or Teacher accounts.",
            code="INVALID_TARGET_USER_TYPE",
        )

    # Validate submitted IDs belong to this school
    clean_grade_ids = sorted(set(str(g) for g in grade_class_ids if g))
    clean_section_ids = sorted(set(str(s) for s in section_ids if s))

    if clean_grade_ids:
        valid_grades = set(
            str(x)
            for x in GradeClass.objects.filter(school=school, id__in=clean_grade_ids).values_list("id", flat=True)
        )
        if valid_grades != set(clean_grade_ids):
            raise VidyaFlowError(
                message="One or more classes do not belong to the active school.",
                code="VALIDATION_ERROR",
            )

    sec_map: dict[str, str] = {}
    if clean_section_ids:
        for sid, gid in Section.objects.filter(school=school, id__in=clean_section_ids).values_list(
            "id", "grade_class_id"
        ):
            sec_map[str(sid)] = str(gid)
        if set(sec_map.keys()) != set(clean_section_ids):
            raise VidyaFlowError(
                message="One or more sections do not belong to the active school.",
                code="VALIDATION_ERROR",
            )

    # Anti-escalation: restricted Executive CANNOT grant all_classes or classes/sections outside their own scope
    if is_exec:
        actor_scope = get_active_class_scope(school.id, actor_membership)
        if all_classes and actor_scope is not None:
            raise VidyaFlowError(
                message="You cannot grant unrestricted access when your own class scope is restricted.",
                code="CLASS_SCOPE_ESCALATION",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        if actor_scope is not None:
            allowed_grades = set(actor_scope["grade_class_ids"])
            allowed_sections = set(actor_scope["section_ids"])
            for gid in clean_grade_ids:
                if gid not in allowed_grades:
                    raise VidyaFlowError(
                        message="You cannot assign a class that you do not have access to view.",
                        code="CLASS_SCOPE_ESCALATION",
                        status_code=status.HTTP_403_FORBIDDEN,
                    )
            for sid in clean_section_ids:
                parent_gid = sec_map.get(sid)
                if sid not in allowed_sections and parent_gid not in allowed_grades:
                    raise VidyaFlowError(
                        message="You cannot assign a section that you do not have access to view.",
                        code="CLASS_SCOPE_ESCALATION",
                        status_code=status.HTTP_403_FORBIDDEN,
                    )

    # Revoke any previous class_scope assignment(s)
    prev_qs = StaffResponsibilityAssignment.objects.filter(
        school=school,
        membership=target_membership,
        work_division=WorkDivision.STUDENTS,
        submodule_code=CLASS_SCOPE_SUBMODULE,
        revoked_at__isnull=True,
    )
    now = timezone.now()
    for prev in prev_qs:
        prev.revoked_at = now
        prev.revoked_by_id = actor_membership.user_id
        prev.save(update_fields=["revoked_at", "revoked_by_id", "updated_at"])

    if all_classes:
        if target_membership.user_type == UserType.SCHOOL_EXECUTIVE:
            # Removing restriction restores Executive's default ALL STUDENTS access
            result = {"restricted": False, "grade_class_ids": [], "section_ids": []}
        else:
            # For TEACHER, grant every grade class currently visible to the actor
            if is_admin:
                all_gids = [
                    str(x) for x in GradeClass.objects.filter(school=school).values_list("id", flat=True)
                ]
                all_sids = []
            else:
                actor_scope = get_active_class_scope(school.id, actor_membership)
                if actor_scope is None:
                    all_gids = [
                        str(x) for x in GradeClass.objects.filter(school=school).values_list("id", flat=True)
                    ]
                    all_sids = []
                else:
                    all_gids = actor_scope["grade_class_ids"]
                    all_sids = actor_scope["section_ids"]
            assignment = StaffResponsibilityAssignment.objects.create(
                school=school,
                created_by_id=actor_membership.user_id,
                granted_by_id=actor_membership.user_id,
                membership=target_membership,
                work_division=WorkDivision.STUDENTS,
                submodule_code=CLASS_SCOPE_SUBMODULE,
                actions=["view"],
                grade_class_ids=all_gids,
                section_ids=all_sids,
                valid_from=now,
                notes="Assigned all permitted classes",
            )
            ResponsibilityAssignmentHistory.objects.create(
                school_id=school.id,
                assignment_id=assignment.id,
                membership_id=target_membership.id,
                event_type=ResponsibilityAssignmentHistory.EventType.GRANTED,
                actor_user_id=actor_membership.user_id,
                snapshot_json=_snapshot(assignment),
            )
            result = {"restricted": True, "grade_class_ids": all_gids, "section_ids": all_sids}
    else:
        assignment = StaffResponsibilityAssignment.objects.create(
            school=school,
            created_by_id=actor_membership.user_id,
            granted_by_id=actor_membership.user_id,
            membership=target_membership,
            work_division=WorkDivision.STUDENTS,
            submodule_code=CLASS_SCOPE_SUBMODULE,
            actions=["view"],
            grade_class_ids=clean_grade_ids,
            section_ids=clean_section_ids,
            valid_from=now,
            notes="Delegated student class scope",
        )
        ResponsibilityAssignmentHistory.objects.create(
            school_id=school.id,
            assignment_id=assignment.id,
            membership_id=target_membership.id,
            event_type=ResponsibilityAssignmentHistory.EventType.GRANTED,
            actor_user_id=actor_membership.user_id,
            snapshot_json=_snapshot(assignment),
        )
        result = {"restricted": True, "grade_class_ids": clean_grade_ids, "section_ids": clean_section_ids}

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Permissions",
        action="CLASS_SCOPE_UPDATED",
        target_type="Membership",
        target_id=str(target_membership.id),
        metadata={"target_role": target_membership.user_type, "all_classes": all_classes, **result},
    )
    return result


@transaction.atomic
def set_delegated_teacher_modules(
    *,
    school,
    actor_membership: Membership,
    target_membership: Membership,
    allowed_modules: list[str] | None,
    actor_roles: set[str] | None = None,
) -> list[str] | None:
    """
    Add or remove Teacher modules. None resets to default teacher modules.
    Callable by SCHOOL_ADMIN and SCHOOL_EXECUTIVE.
    """
    if target_membership.school_id != school.id:
        raise VidyaFlowError(
            message="Target membership does not belong to the active school.",
            code="CROSS_SCHOOL_MEMBERSHIP",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    roles = actor_roles if actor_roles is not None else {actor_membership.user_type}
    if not (roles & {UserType.SCHOOL_ADMIN, UserType.SCHOOL_EXECUTIVE, UserType.PLATFORM_ADMIN}):
        raise VidyaFlowError(
            message="Only School Admin or School Executive can assign teacher modules.",
            code="PERMISSION_DENIED",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    if target_membership.user_type != UserType.TEACHER:
        raise VidyaFlowError(
            message="Module assignment overrides apply only to Teacher accounts.",
            code="INVALID_TARGET_USER_TYPE",
        )

    prev_qs = StaffResponsibilityAssignment.objects.filter(
        school=school,
        membership=target_membership,
        work_division=WorkDivision.SCHOOL_ADMINISTRATION,
        submodule_code=TEACHER_MODULES_SUBMODULE,
        revoked_at__isnull=True,
    )
    now = timezone.now()
    for prev in prev_qs:
        prev.revoked_at = now
        prev.revoked_by_id = actor_membership.user_id
        prev.save(update_fields=["revoked_at", "revoked_by_id", "updated_at"])

    result: list[str] | None = None
    if allowed_modules is not None:
        valid_set = set(ASSIGNABLE_TEACHER_MODULE_IDS)
        clean_mods = sorted(set(str(m) for m in allowed_modules if str(m) in valid_set))
        assignment = StaffResponsibilityAssignment.objects.create(
            school=school,
            created_by_id=actor_membership.user_id,
            granted_by_id=actor_membership.user_id,
            membership=target_membership,
            work_division=WorkDivision.SCHOOL_ADMINISTRATION,
            submodule_code=TEACHER_MODULES_SUBMODULE,
            actions=["view"],
            valid_from=now,
            notes=json.dumps({"allowed_modules": clean_mods}),
        )
        ResponsibilityAssignmentHistory.objects.create(
            school_id=school.id,
            assignment_id=assignment.id,
            membership_id=target_membership.id,
            event_type=ResponsibilityAssignmentHistory.EventType.GRANTED,
            actor_user_id=actor_membership.user_id,
            snapshot_json=_snapshot(assignment),
        )
        result = clean_mods

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Permissions",
        action="TEACHER_MODULES_UPDATED",
        target_type="Membership",
        target_id=str(target_membership.id),
        metadata={"allowed_modules": result},
    )
    return result


@transaction.atomic
def set_teacher_executive_access(
    *,
    school,
    actor_membership: Membership,
    target_membership: Membership,
    grant_executive: bool,
    actor_roles: set[str] | None = None,
) -> bool:
    """
    Allows School Admin to select a Teacher and mark them as School Executive too,
    granting/revoking a SCHOOL_EXECUTIVE membership alongside their TEACHER membership.
    """
    roles = actor_roles if actor_roles is not None else {actor_membership.user_type}
    if not (roles & {UserType.SCHOOL_ADMIN, UserType.PLATFORM_ADMIN}):
        raise VidyaFlowError(
            message="Only School Admin can grant or revoke School Executive access for a Teacher.",
            code="PERMISSION_DENIED",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    if target_membership.school_id != school.id:
        raise VidyaFlowError(
            message="Target membership does not belong to the active school.",
            code="CROSS_SCHOOL_MEMBERSHIP",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    if target_membership.user_type != UserType.TEACHER:
        raise VidyaFlowError(
            message="School Executive toggle can only be managed on Teacher accounts.",
            code="INVALID_TARGET_USER_TYPE",
        )

    if grant_executive:
        Membership.objects.update_or_create(
            user=target_membership.user,
            tenant=school.tenant,
            school=school,
            user_type=UserType.SCHOOL_EXECUTIVE,
            defaults={"default_branch": target_membership.default_branch, "is_active": True},
        )
        action_name = "TEACHER_EXECUTIVE_GRANTED"
    else:
        Membership.objects.filter(
            user=target_membership.user,
            school=school,
            user_type=UserType.SCHOOL_EXECUTIVE,
        ).update(is_active=False)
        action_name = "TEACHER_EXECUTIVE_REVOKED"

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Permissions",
        action=action_name,
        target_type="User",
        target_id=str(target_membership.user_id),
        metadata={"email": target_membership.user.email, "also_school_executive": grant_executive},
    )
    return grant_executive
