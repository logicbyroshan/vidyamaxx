from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess, effective_roles, resolve_user_tenant_context
from core.users.models import Membership, UserType
from modules.academics.models import GradeClass
from .models import ResponsibilityAssignmentHistory, SecurityPolicy, StaffResponsibilityAssignment, WorkDivision
from .serializers import (
    CreateResponsibilitySerializer,
    ResponsibilityHistorySerializer,
    SecurityPolicySerializer,
    StaffResponsibilitySerializer,
)
from .services import (
    ASSIGNABLE_TEACHER_MODULE_IDS,
    assign_staff_responsibility,
    extract_policy_matrix,
    get_active_class_scope,
    get_active_teacher_modules,
    revoke_staff_responsibility,
    set_delegated_class_scope,
    set_delegated_teacher_modules,
    set_teacher_executive_access,
    update_security_policy,
)


class ResponsibilityListCreateView(APIView):
    """Manage scoped Staff work responsibilities (30 divisions)."""

    work_division = WorkDivision.SECURITY_AUDIT
    permission_classes = [HasWorkDivisionAccess]

    @extend_schema(responses={200: StaffResponsibilitySerializer(many=True)})
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = StaffResponsibilityAssignment.objects.select_related("membership__user").for_school(request.school.id)
        membership_id = request.query_params.get("membership_id")
        if membership_id:
            qs = qs.filter(membership_id=membership_id)
        division = request.query_params.get("work_division")
        if division:
            qs = qs.filter(work_division=division)
        return Response({"success": True, "results": StaffResponsibilitySerializer(qs, many=True).data})

    @extend_schema(request=CreateResponsibilitySerializer, responses={201: StaffResponsibilitySerializer})
    def post(self, request):
        actor_membership = resolve_user_tenant_context(request, require_school=True)
        serializer = CreateResponsibilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        target = get_object_or_404(Membership, id=d["membership_id"])
        assignment = assign_staff_responsibility(
            school=request.school,
            actor_membership=actor_membership,
            target_membership=target,
            work_division=d["work_division"],
            submodule_code=d.get("submodule_code", "*"),
            actions=d["actions"],
            branch_ids=d.get("branch_ids"),
            grade_class_ids=d.get("grade_class_ids"),
            section_ids=d.get("section_ids"),
            subject_ids=d.get("subject_ids"),
            student_ids=d.get("student_ids"),
            valid_from=d.get("valid_from"),
            valid_until=d.get("valid_until"),
            notes=d.get("notes", ""),
        )
        return Response(
            {"success": True, "assignment": StaffResponsibilitySerializer(assignment).data},
            status=status.HTTP_201_CREATED,
        )


class ResponsibilityRevokeView(APIView):
    work_division = WorkDivision.SECURITY_AUDIT
    required_action = "delete"
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = StaffResponsibilitySerializer

    def delete(self, request, pk):
        actor_membership = resolve_user_tenant_context(request, require_school=True)
        assignment = get_object_or_404(StaffResponsibilityAssignment, id=pk, school=request.school)
        revoked = revoke_staff_responsibility(assignment=assignment, actor_membership=actor_membership)
        return Response({"success": True, "assignment": StaffResponsibilitySerializer(revoked).data})


class ResponsibilityHistoryView(APIView):
    work_division = WorkDivision.SECURITY_AUDIT
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = ResponsibilityHistorySerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        history = ResponsibilityAssignmentHistory.objects.filter(school_id=request.school.id)[:100]
        return Response({"success": True, "results": ResponsibilityHistorySerializer(history, many=True).data})


def _serialize_policy(policy: SecurityPolicy) -> dict:
    payload = dict(SecurityPolicySerializer(policy).data)
    cidrs, matrix = extract_policy_matrix(policy)
    payload["ip_whitelist_cidrs"] = cidrs
    payload["role_matrix"] = matrix
    return payload


class SecurityPolicyView(APIView):
    work_division = WorkDivision.SECURITY_AUDIT
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = SecurityPolicySerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        policy, _ = SecurityPolicy.objects.get_or_create(school=request.school)
        return Response({"success": True, "policy": _serialize_policy(policy)})

    def _update(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        policy, _ = SecurityPolicy.objects.get_or_create(school=request.school)
        serializer = SecurityPolicySerializer(policy, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        validated = dict(serializer.validated_data)
        if "role_matrix" in request.data:
            raw_matrix = request.data.get("role_matrix")
            if not isinstance(raw_matrix, (dict, list)):
                raise serializers.ValidationError({"role_matrix": "Role matrix must be a JSON object or list."})
            validated["role_matrix"] = raw_matrix
        updated = update_security_policy(
            school=request.school,
            actor_membership=membership,
            validated_data=validated,
        )
        return Response({"success": True, "policy": _serialize_policy(updated)})

    def patch(self, request):
        return self._update(request)

    def put(self, request):
        return self._update(request)


# ─── Class-Scope & Teacher Module Delegation (Admin + Executive) ─────────────


class IsSchoolAdminOrExecutive(BasePermission):
    message = "Only School Admins or School Executives can manage class and module delegation."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return bool(membership and (effective_roles(request) & {UserType.SCHOOL_ADMIN, UserType.SCHOOL_EXECUTIVE, UserType.PRINCIPAL, UserType.PLATFORM_ADMIN}))


class DelegationUpdateSerializer(serializers.Serializer):
    all_classes = serializers.BooleanField(required=False)
    grade_class_ids = serializers.ListField(child=serializers.UUIDField(), required=False)
    section_ids = serializers.ListField(child=serializers.UUIDField(), required=False)
    teacher_modules = serializers.ListField(
        child=serializers.CharField(max_length=40),
        required=False,
        allow_null=True,
    )
    also_school_executive = serializers.BooleanField(required=False)


class DelegationTargetsView(APIView):
    """
    Lists delegatable memberships + assignable classes/sections scoped to what the actor can see.
    - SCHOOL_ADMIN: sees School Executives & Teachers + all school classes/sections.
    - SCHOOL_EXECUTIVE: sees Teachers only + ONLY classes/sections the Executive can view.
    """

    permission_classes = [IsSchoolAdminOrExecutive]

    def get(self, request):
        actor = resolve_user_tenant_context(request, require_school=True)
        roles = effective_roles(request)
        is_admin = bool(roles & {UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.PLATFORM_ADMIN})

        target_types = [UserType.SCHOOL_EXECUTIVE, UserType.TEACHER] if is_admin else [UserType.TEACHER]
        memberships_qs = (
            Membership.objects.select_related("user")
            .filter(school=request.school, user_type__in=target_types, is_active=True)
            .order_by("user_type", "user__full_name")
        )
        exec_user_ids = set(
            Membership.objects.filter(
                school=request.school, user_type=UserType.SCHOOL_EXECUTIVE, is_active=True
            ).values_list("user_id", flat=True)
        )

        actor_scope = None if is_admin else get_active_class_scope(request.school.id, actor)
        allowed_grade_set = set(actor_scope["grade_class_ids"]) if actor_scope is not None else None
        allowed_sec_set = set(actor_scope["section_ids"]) if actor_scope is not None else None

        from django.db.models import Prefetch
        from modules.academics.models import Section

        classes_qs = (
            GradeClass.objects.filter(school=request.school)
            .prefetch_related(Prefetch("sections", queryset=Section.objects.order_by("name")))
            .order_by("display_order", "numeric_grade", "name")
        )
        assignable_classes = []
        for gc in classes_qs:
            gid = str(gc.id)
            grade_visible = allowed_grade_set is None or gid in allowed_grade_set
            sections_payload = []
            for sec in gc.sections.all():
                sid = str(sec.id)
                sec_visible = grade_visible or (allowed_sec_set is not None and sid in allowed_sec_set)
                if sec_visible:
                    sections_payload.append({"id": sid, "name": sec.name, "code": sec.code})
            if grade_visible or sections_payload:
                assignable_classes.append(
                    {
                        "id": gid,
                        "name": gc.name,
                        "code": gc.code,
                        "can_assign_whole_class": grade_visible,
                        "sections": sections_payload,
                    }
                )

        targets = []
        for m in memberships_qs:
            scope = get_active_class_scope(request.school.id, m)
            teacher_mods = (
                get_active_teacher_modules(request.school.id, m)
                if m.user_type == UserType.TEACHER
                else None
            )
            targets.append(
                {
                    "membership_id": str(m.id),
                    "user_id": str(m.user_id),
                    "full_name": m.user.full_name,
                    "email": m.user.email,
                    "user_type": m.user_type,
                    "is_school_executive": m.user_id in exec_user_ids,
                    "class_scope": (
                        {
                            "restricted": False,
                            "grade_class_ids": [],
                            "section_ids": [],
                        }
                        if scope is None and m.user_type == UserType.SCHOOL_EXECUTIVE
                        else (
                            {
                                "restricted": True,
                                "grade_class_ids": [],
                                "section_ids": [],
                            }
                            if scope is None
                            else {
                                "restricted": True,
                                "grade_class_ids": scope["grade_class_ids"],
                                "section_ids": scope["section_ids"],
                            }
                        )
                    ),
                    "teacher_modules": teacher_mods,
                }
            )

        return Response(
            {
                "success": True,
                "actor_role": UserType.SCHOOL_ADMIN if is_admin else actor.user_type,
                "actor_restricted": actor_scope is not None,
                "targets": targets,
                "assignable_classes": assignable_classes,
                "assignable_teacher_modules": list(ASSIGNABLE_TEACHER_MODULE_IDS),
            }
        )


class DelegationUpdateView(APIView):
    permission_classes = [IsSchoolAdminOrExecutive]
    serializer_class = DelegationUpdateSerializer

    def put(self, request, membership_id):
        from django.db import transaction

        actor = resolve_user_tenant_context(request, require_school=True)
        roles = effective_roles(request)
        target = get_object_or_404(Membership, id=membership_id, school=request.school, is_active=True)
        serializer = DelegationUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            updated_scope = None
            if any(k in data for k in ("all_classes", "grade_class_ids", "section_ids")):
                updated_scope = set_delegated_class_scope(
                    school=request.school,
                    actor_membership=actor,
                    target_membership=target,
                    all_classes=bool(data.get("all_classes", False)),
                    grade_class_ids=[str(x) for x in data.get("grade_class_ids", [])],
                    section_ids=[str(x) for x in data.get("section_ids", [])],
                    actor_roles=roles,
                )

            updated_modules = None
            if "teacher_modules" in data:
                updated_modules = set_delegated_teacher_modules(
                    school=request.school,
                    actor_membership=actor,
                    target_membership=target,
                    allowed_modules=data.get("teacher_modules"),
                    actor_roles=roles,
                )

            is_exec_result = Membership.objects.filter(
                user=target.user, school=request.school, user_type=UserType.SCHOOL_EXECUTIVE, is_active=True
            ).exists()
            if "also_school_executive" in data:
                is_exec_result = set_teacher_executive_access(
                    school=request.school,
                    actor_membership=actor,
                    target_membership=target,
                    grant_executive=bool(data["also_school_executive"]),
                    actor_roles=roles,
                )

        return Response(
            {
                "success": True,
                "membership_id": str(target.id),
                "is_school_executive": is_exec_result,
                "class_scope": updated_scope
                if updated_scope is not None
                else get_active_class_scope(request.school.id, target),
                "teacher_modules": updated_modules
                if "teacher_modules" in data
                else get_active_teacher_modules(request.school.id, target),
            }
        )
