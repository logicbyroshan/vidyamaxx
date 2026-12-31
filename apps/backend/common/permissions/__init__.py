"""
VidyaFloww Multi-Tenant Resolution & Scoped Responsibility Permission Evaluators
"""

from typing import Iterable, Optional
from django.utils import timezone
from rest_framework.permissions import BasePermission

from common.context import set_request_context
from common.exceptions import TenantAccessDeniedError
from common.middleware import bind_postgres_rls_school
from common.utils import get_client_ip


def effective_roles(request) -> set[str]:
    """Return all canonical user_type roles active for the current tenant/school request."""
    roles = getattr(request, "effective_user_types", None)
    if roles is not None:
        return roles
    membership = getattr(request, "membership", None)
    return {membership.user_type} if membership else set()


def request_has_role(request, *roles: str) -> bool:
    return bool(effective_roles(request) & set(roles))


def resolve_user_tenant_context(request, *, require_school: bool = True):
    """
    Validates that `request.user` holds an active `Membership` for the requested
    `X-School-ID` (or resolves unambiguously if user has a single active school membership).
    Also populates `request.effective_user_types` with combined memberships on the same
    tenant/school (e.g. PLATFORM_ADMIN + SCHOOL_ADMIN, or TEACHER + SCHOOL_EXECUTIVE).
    """
    from core.users.models import Membership, UserType
    from core.campuses.models import Branch
    from platform_services.audit.services import record_audit_event

    if getattr(request, "membership", None) is not None and getattr(request, "effective_user_types", None) is not None:
        return request.membership

    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return None

    requested_school_id = getattr(request, "requested_school_id", None)
    requested_branch_id = getattr(request, "requested_branch_id", None)

    all_active_memberships = list(
        Membership.objects.select_related("tenant", "school", "default_branch")
        .filter(user=user, is_active=True)
    )
    active_memberships_qs = Membership.objects.select_related(
        "tenant", "school", "default_branch"
    ).filter(user=user, is_active=True)

    requested_membership = getattr(request, "requested_membership", None)
    if requested_membership is not None:
        from common.middleware import _parse_uuid

        selected_id = _parse_uuid(requested_membership)
        active_memberships_qs = active_memberships_qs.filter(id=selected_id)
        if not active_memberships_qs.exists():
            raise TenantAccessDeniedError(
                message="The selected workspace is unavailable.",
                code="WORKSPACE_UNAVAILABLE",
            )

    membership = None
    if requested_school_id:
        school_mems = list(active_memberships_qs.filter(school_id=requested_school_id))
        membership = school_mems[0] if school_mems else None
        if not membership:
            platform_membership = active_memberships_qs.filter(
                user_type__in=[UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.DEMO],
                tenant__schools__id=requested_school_id,
            ).first()
            if platform_membership:
                from core.organizations.models import School

                school = School.objects.select_related("tenant").filter(id=requested_school_id).first()
                if school:
                    request.school = school
                    membership = platform_membership
                    request.membership = membership
            if not getattr(request, "membership", None):
                record_audit_event(
                    school_id=requested_school_id,
                    actor_user_id=user.id,
                    actor_name=user.full_name,
                    actor_role_label="Unknown",
                    category="Permissions",
                    action="CROSS_TENANT_ACCESS_BLOCKED",
                    target_type="School",
                    target_id=str(requested_school_id),
                    ip_address=get_client_ip(request),
                    status="Blocked",
                )
                raise TenantAccessDeniedError(
                    message="You do not have an active membership for the requested school."
                )
    else:
        school_memberships = [
            m for m in all_active_memberships
            if m.school_id is not None and (requested_membership is None or str(m.id) == str(requested_membership))
        ]
        distinct_school_ids = {m.school_id for m in school_memberships}
        if len(distinct_school_ids) == 1:
            membership = school_memberships[0]
        elif not require_school:
            membership = active_memberships_qs.first()
            if membership and membership.school is not None:
                request.school = membership.school
        elif len(distinct_school_ids) > 1:
            raise TenantAccessDeniedError(
                message="Multiple schools are linked to your account. Specify X-School-ID header.",
                code="SCHOOL_HEADER_REQUIRED",
            )
        else:
            membership = active_memberships_qs.filter(
                user_type__in=[UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE]
            ).first()
            if require_school:
                raise TenantAccessDeniedError(
                    message="No active school membership found or X-School-ID missing.",
                    code="SCHOOL_CONTEXT_REQUIRED",
                )

    if membership and getattr(request, "membership", None) is None:
        request.membership = membership
        request.school = membership.school

    # Resolve effective role union for this tenant & school
    effective: set[str] = set()
    if membership:
        effective.add(membership.user_type)
        same_tenant = [m for m in all_active_memberships if m.tenant_id == membership.tenant_id]
        target_school_id = getattr(getattr(request, "school", None), "id", None) or membership.school_id
        if target_school_id:
            school_roles = {m.user_type for m in same_tenant if m.school_id == target_school_id}
            # Dual Teacher + School Executive union on same school
            if UserType.TEACHER in effective or UserType.SCHOOL_EXECUTIVE in effective:
                if UserType.TEACHER in school_roles and UserType.SCHOOL_EXECUTIVE in school_roles:
                    effective.update({UserType.TEACHER, UserType.SCHOOL_EXECUTIVE})
            # Dual Platform Admin + School Admin union on same tenant + school
            has_plat = any(m.user_type == UserType.PLATFORM_ADMIN and m.school_id is None for m in same_tenant)
            if has_plat and UserType.SCHOOL_ADMIN in school_roles:
                effective.update({UserType.PLATFORM_ADMIN, UserType.SCHOOL_ADMIN})
        else:
            platform_roles = {m.user_type for m in same_tenant if m.school_id is None}
            school_admin_mems = [m for m in same_tenant if m.user_type == UserType.SCHOOL_ADMIN and m.school_id is not None]
            if UserType.PLATFORM_ADMIN in platform_roles and school_admin_mems:
                effective.update({UserType.PLATFORM_ADMIN, UserType.SCHOOL_ADMIN})
        if UserType.DEMO in effective:
            effective.update(
                {
                    UserType.DEMO,
                    UserType.PLATFORM_ADMIN,
                    UserType.PLATFORM_EXECUTIVE,
                    UserType.SCHOOL_ADMIN,
                    UserType.SCHOOL_EXECUTIVE,
                    UserType.PRINCIPAL,
                }
            )
    request.effective_user_types = effective

    # Prioritize SCHOOL_EXECUTIVE ahead of TEACHER or preserve primary school membership on request.membership
    school = getattr(request, "school", None)
    branch = None
    if school and requested_branch_id:
        branch = Branch.objects.filter(id=requested_branch_id, school=school, status="ACTIVE").first()
        if not branch:
            raise TenantAccessDeniedError(
                message="Invalid branch specified for the selected school.",
                code="INVALID_BRANCH_SCOPE",
            )
    elif school and membership and membership.default_branch_id:
        branch = membership.default_branch
        if branch.school_id != school.id or branch.status != Branch.Status.ACTIVE:
            raise TenantAccessDeniedError(
                message="Invalid default branch for the selected school.",
                code="INVALID_BRANCH_SCOPE",
            )

    request.branch = branch
    set_request_context(
        user_id=user.id,
        tenant_id=membership.tenant_id if membership else None,
        school_id=school.id if school else None,
        branch_id=branch.id if branch else None,
    )
    if school:
        enforce_school_ip_whitelist(
            school=school, roles=effective, user=user, ip_address=get_client_ip(request)
        )
        from core.organizations.entitlements import enforce_school_module

        enforce_school_module(request, school)
        bind_postgres_rls_school(school.id)

    return getattr(request, "membership", None)


def enforce_school_ip_whitelist(*, school, roles: set[str], user, ip_address: Optional[str]) -> None:
    """Enforce SecurityPolicy.ip_whitelist_cidrs when configured (never locks out PLATFORM_ADMIN)."""
    import ipaddress
    from core.users.models import UserType
    from core.permissions.models import SecurityPolicy
    from core.permissions.services import extract_policy_matrix
    from platform_services.audit.services import record_audit_event

    if UserType.PLATFORM_ADMIN in roles or UserType.DEMO in roles:
        return
    policy = SecurityPolicy.objects.filter(school_id=school.id).first()
    if not policy:
        return
    cidrs, _ = extract_policy_matrix(policy)
    clean_cidrs = [c.strip() for c in cidrs if isinstance(c, str) and c.strip()]
    if not clean_cidrs:
        return

    raw_ip = (ip_address or "").strip()
    try:
        client_ip = ipaddress.ip_address(raw_ip)
    except ValueError:
        allowed = False
    else:
        allowed = False
        for cidr in clean_cidrs:
            try:
                if client_ip in ipaddress.ip_network(cidr, strict=False):
                    allowed = True
                    break
            except ValueError:
                continue

    if not allowed:
        record_audit_event(
            school_id=school.id,
            actor_user_id=user.id,
            actor_name=user.full_name,
            actor_role_label=",".join(sorted(roles)) or "Unknown",
            category="Security",
            action="IP_WHITELIST_BLOCKED",
            target_type="SecurityPolicy",
            target_id=str(policy.id),
            ip_address=raw_ip,
            status="Blocked",
        )
        raise TenantAccessDeniedError(
            message="Access denied: your network IP address is not in this school's allowed list.",
            code="IP_NOT_ALLOWED",
        )


def _check_role_matrix_override(school_id, roles: set[str], work_division: str, action: str) -> Optional[bool]:
    """
    Checks explicit boolean overrides in SecurityPolicy.role_matrix_json.
    Supports dict shape: {role_key: {work_division: {action: bool} | bool}}.
    Returns None when no explicit override exists (preserving default RBAC).
    """
    from core.permissions.models import SecurityPolicy
    from core.permissions.services import extract_policy_matrix

    if not school_id:
        return None
    policy = SecurityPolicy.objects.filter(school_id=school_id).only("role_matrix_json", "ip_whitelist_cidrs").first()
    if not policy:
        return None
    _, matrix = extract_policy_matrix(policy)
    if not isinstance(matrix, dict) or not matrix:
        return None

    for role in roles:
        role_cfg = matrix.get(role) or matrix.get(role.lower())
        if not isinstance(role_cfg, dict):
            continue
        div_cfg = role_cfg.get(work_division)
        if isinstance(div_cfg, bool):
            return div_cfg
        if isinstance(div_cfg, dict) and action in div_cfg and isinstance(div_cfg[action], bool):
            return div_cfg[action]
    return None


def evaluate_staff_responsibility(
    membership,
    *,
    work_division: str,
    action: str,
    submodule: str = "*",
    branch_id: Optional[str] = None,
    grade_class_id: Optional[str] = None,
    section_id: Optional[str] = None,
    subject_id: Optional[str] = None,
    student_id: Optional[str] = None,
    effective_user_types: Optional[set[str]] = None,
) -> bool:
    """
    Evaluates whether a Membership (and any combined roles on the same tenant/school)
    satisfies a required division/action and optional data scope.
    """
    from core.users.models import Membership as MembershipModel, UserType
    from core.permissions.models import StaffResponsibilityAssignment

    if not membership or not membership.is_active:
        return False

    roles = effective_user_types if effective_user_types is not None else {membership.user_type}

    if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE}:
        # Platform Admin/Executive have full governance & oversight access;
        # read-only on day-to-day school operational modules (unless also Principal/School Exec).
        oversight_exempt = {
            "school_administration", "security_audit", "tasks", "reports", "reports_analytics",
            "support", "settings", "platform_settings", "licensing",
        }
        if work_division in oversight_exempt or action == "view":
            return True
        if not (roles & {UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE}):
            return False

    if UserType.PRINCIPAL in roles:
        if work_division == "security_audit":
            return False
        override = _check_role_matrix_override(membership.school_id, roles, work_division, action)
        if override is False:
            return False
        return True

    if UserType.SCHOOL_EXECUTIVE in roles:
        from core.permissions.executive_views import executive_access_allows, get_executive_access

        if work_division == "security_audit":
            return False
        if work_division == "school_administration" and action != "view":
            return False
        exec_mem = membership if membership.user_type == UserType.SCHOOL_EXECUTIVE else MembershipModel.objects.filter(
            user_id=membership.user_id,
            school_id=membership.school_id,
            user_type=UserType.SCHOOL_EXECUTIVE,
            is_active=True,
        ).first()
        access = get_executive_access(membership.school_id, exec_mem)
        if not executive_access_allows(access, work_division, action):
            return False
        override = _check_role_matrix_override(membership.school_id, roles, work_division, action)
        if override is False:
            return False
        return True

    if UserType.SCHOOL_ADMIN in roles:
        # School Admin is oversight-only for school operations (Reports, Tasks, Executive Control, Settings/Profile).
        if work_division == "security_audit":
            return False
        oversight_exempt = {
            "school_administration", "tasks", "reports", "reports_analytics",
            "support", "settings", "school_profile",
        }
        if work_division in oversight_exempt or action == "view":
            return True
        return False

    if UserType.TEACHER not in roles:
        return False

    override = _check_role_matrix_override(membership.school_id, roles, work_division, action)
    if override is False:
        return False

    teacher_membership = membership
    if teacher_membership.user_type != UserType.TEACHER:
        teacher_membership = MembershipModel.objects.filter(
            user_id=membership.user_id,
            school_id=membership.school_id,
            user_type=UserType.TEACHER,
            is_active=True,
        ).first()
        if not teacher_membership:
            return False

    now = timezone.now()
    assignments = StaffResponsibilityAssignment.objects.filter(
        membership=teacher_membership,
        school_id=teacher_membership.school_id,
        work_division=work_division,
        revoked_at__isnull=True,
        valid_from__lte=now,
    )

    for a in assignments:
        if a.valid_until and a.valid_until <= now:
            continue
        if a.submodule_code not in ("*", submodule):
            continue
        if action not in (a.actions or []) and "manage" not in (a.actions or []):
            continue
        scopes = (
            (branch_id, a.branch_ids),
            (grade_class_id, a.grade_class_ids),
            (section_id, a.section_ids),
            (subject_id, a.subject_ids),
            (student_id, a.student_ids),
        )
        if any(allowed and (value is None or str(value) not in map(str, allowed)) for value, allowed in scopes):
            continue
        return True

    return False


class IsAuthenticatedTenantMember(BasePermission):
    """Requires authenticated user with a verified active School Membership."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return membership is not None


class IsInstitutionalStaffOrAdmin(BasePermission):
    """Blocks end-user STUDENT and PARENT accounts from institutional/faculty endpoints."""

    message = "Student and parent accounts cannot access institutional directory or financial endpoints."

    def has_permission(self, request, view):
        from core.users.models import UserType

        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership:
            return False
        return bool(effective_roles(request) - {UserType.STUDENT, UserType.PARENT})


class IsAuthenticatedPlatformUser(BasePermission):
    """Requires authenticated Platform Admin or Platform Executive (including dual Platform+School Admin)."""

    allowed_user_types: Iterable[str] = ()

    def has_permission(self, request, view):
        from core.users.models import UserType

        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=False)
        if not membership:
            return False
        return request_has_role(request, UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE)


class IsPlatformAdminOnly(BasePermission):
    """Strictly requires PLATFORM_ADMIN (blocks PLATFORM_EXECUTIVE)."""

    message = "Only a Platform Admin can perform this action."

    def has_permission(self, request, view):
        from core.users.models import UserType

        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=False)
        if not membership:
            return False
        return request_has_role(request, UserType.PLATFORM_ADMIN)


def scope_operational_branch(queryset, request):
    """A teacher's delegated task applies to branch-owned records only."""
    roles = effective_roles(request)
    branch_id = getattr(getattr(request, "branch", None), "id", None)
    if roles == {"TEACHER"}:
        return queryset.filter(branch_id=branch_id) if branch_id else queryset.none()
    return queryset.for_branch(branch_id)


class HasWorkDivisionAccess(BasePermission):
    """
    DRF permission checking view.work_division and mapping HTTP method -> action.
    Platform/School Admin/Executive pass automatically; Teacher checks StaffResponsibilityAssignment
    (or School Executive membership if granted both).
    """

    METHOD_ACTION_MAP = {
        "GET": "view",
        "HEAD": "view",
        "OPTIONS": "view",
        "POST": "create",
        "PUT": "edit",
        "PATCH": "edit",
        "DELETE": "delete",
    }

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership:
            return False

        division = getattr(view, "work_division", None)
        if not division:
            return False

        action = getattr(view, "required_action", None) or self.METHOD_ACTION_MAP.get(request.method, "view")
        submodule = getattr(view, "work_submodules", {}).get(action, getattr(view, "work_submodule", "*"))

        allowed = evaluate_staff_responsibility(
            membership,
            work_division=division,
            action=action,
            submodule=submodule,
            branch_id=str(request.branch.id) if getattr(request, "branch", None) else None,
            effective_user_types=effective_roles(request),
        )
        if allowed:
            request.authorized_work_submodule = submodule
            request.authorized_work_action = action
        return allowed
