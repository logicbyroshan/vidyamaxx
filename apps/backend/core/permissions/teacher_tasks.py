"""Branch-bound operational task grants for teacher memberships."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import MethodNotAllowed, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import effective_roles, evaluate_staff_responsibility, resolve_user_tenant_context
from core.users.models import Membership, UserType
from .models import StaffResponsibilityAssignment, WorkDivision
from .services import assign_staff_responsibility, get_active_class_scope, revoke_staff_responsibility

TASKS = {
    "fees.collection": (WorkDivision.FEES_FINANCE, ("view", "create")),
    "fees.history": (WorkDivision.FEES_FINANCE, ("view",)),
    "admissions.enquiries": (WorkDivision.ADMISSIONS, ("view", "create", "edit")),
    "academics.calendar": (WorkDivision.EVENTS_CALENDAR, ("view", "create", "edit")),
    "timetable.substitutions": (WorkDivision.TIMETABLE, ("view", "create", "edit")),
}
GRANT_NOTE = "Branch operational task"


class TaskSelectionSerializer(serializers.Serializer):
    tasks = serializers.DictField(
        child=serializers.ListField(
            child=serializers.ChoiceField(choices=("view", "create", "edit")),
            min_length=1, max_length=3,
        ),
        allow_empty=True,
    )

    def validate_tasks(self, tasks):
        for key, actions in tasks.items():
            if key not in TASKS or not set(actions).issubset(TASKS[key][1]):
                raise serializers.ValidationError(f"Unsupported operational task or action: {key}.")
            if "view" not in actions:
                raise serializers.ValidationError(f"Viewing {key} is required to use its actions.")
        return tasks


def _branch_assignments(school, branch, teacher):
    return StaffResponsibilityAssignment.objects.filter(
        school=school, membership=teacher, notes=GRANT_NOTE,
        submodule_code__in=TASKS, revoked_at__isnull=True,
    ).filter(branch_ids=[str(branch.id)])


def has_branch_task(request, membership):
    branch = getattr(request, "branch", None)
    key = getattr(request, "authorized_work_submodule", None)
    action = getattr(request, "authorized_work_action", None)
    if not branch or key not in TASKS or action not in TASKS[key][1]:
        return False
    now = timezone.now()
    return any(
        action in row.actions and row.valid_from <= now and (not row.valid_until or row.valid_until > now)
        for row in _branch_assignments(request.school, branch, membership).filter(submodule_code=key)
    )


def _available_tasks(actor, branch, roles):
    if UserType.DEMO in roles:
        return {}
    if roles & {UserType.PRINCIPAL}:
        allowed = True
    elif UserType.SCHOOL_EXECUTIVE in roles:
        executive = Membership.objects.filter(
            user_id=actor.user_id, school_id=branch.school_id, is_active=True,
            user_type=UserType.SCHOOL_EXECUTIVE,
        ).first()
        # These tasks operate at branch scope. A class-limited executive cannot broaden that scope.
        allowed = bool(executive and get_active_class_scope(branch.school_id, executive) is None)
    else:
        allowed = False
    if not allowed:
        return {}
    result = {}
    for key, (division, actions) in TASKS.items():
        authorized = [
            action for action in actions if evaluate_staff_responsibility(
                actor, work_division=division, action=action, submodule=key,
                branch_id=str(branch.id), effective_user_types=roles,
            )
        ]
        if "view" in authorized:
            result[key] = authorized
    return result


class TeacherTaskView(APIView):
    serializer_class = TaskSelectionSerializer

    def get(self, request, membership_id=None):
        actor = resolve_user_tenant_context(request, require_school=True)
        branch = request.branch
        if not actor or not branch:
            raise PermissionDenied("Select a school branch.")
        roles = effective_roles(request)
        available = _available_tasks(actor, branch, roles)
        if membership_id is None:
            teacher = Membership.objects.filter(
                user=request.user, school=request.school, user_type=UserType.TEACHER, is_active=True,
            ).first()
        else:
            if not available:
                raise PermissionDenied("You cannot delegate branch tasks.")
            teacher = get_object_or_404(
                Membership, pk=membership_id, school=request.school,
                user_type=UserType.TEACHER, is_active=True,
            )
        assignments = _branch_assignments(request.school, branch, teacher) if teacher else []
        tasks = {
            row.submodule_code: [
                action for action in row.actions if evaluate_staff_responsibility(
                    teacher, work_division=row.work_division, action=action,
                    submodule=row.submodule_code, branch_id=str(branch.id),
                )
            ] for row in assignments
        }
        return Response({"tasks": {key: value for key, value in tasks.items() if value}, "available": available})

    @transaction.atomic
    def put(self, request, membership_id=None):
        if membership_id is None:
            raise MethodNotAllowed(request.method)
        actor = resolve_user_tenant_context(request, require_school=True)
        if not actor or not request.branch:
            raise PermissionDenied("Select a school branch.")
        available = _available_tasks(actor, request.branch, effective_roles(request))
        if not available:
            raise PermissionDenied("You cannot delegate branch tasks.")
        target = get_object_or_404(
            Membership.objects.select_for_update(), pk=membership_id, school=request.school,
            user_type=UserType.TEACHER, is_active=True,
        )
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        tasks = serializer.validated_data["tasks"]
        current = {row.submodule_code: row for row in _branch_assignments(request.school, request.branch, target)}
        for key, actions in tasks.items():
            if not set(actions).issubset(available.get(key, ())):
                raise PermissionDenied("A task exceeds your own authority.")
        for key, row in current.items():
            if set(row.actions) == set(tasks.get(key, ())):
                continue
            if not set(row.actions).issubset(available.get(key, ())):
                raise PermissionDenied("A task you cannot administer must be left unchanged.")
            revoke_staff_responsibility(assignment=row, actor_membership=actor)
        for key, actions in tasks.items():
            if key in current and set(current[key].actions) == set(actions):
                continue
            assign_staff_responsibility(
                school=request.school, actor_membership=actor, target_membership=target,
                work_division=TASKS[key][0], submodule_code=key, actions=actions,
                branch_ids=[request.branch.id], notes=GRANT_NOTE,
            )
        return self.get(request, membership_id)
