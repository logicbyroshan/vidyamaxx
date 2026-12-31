from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError, VidyaFlowError
from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    evaluate_staff_responsibility,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.permissions.services import get_active_class_scope
from core.users.models import UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from platform_services.audit.services import record_audit_event
from platform_services.storage.models import StoredFile
from platform_services.storage.services import (
    FileQuarantinedError,
    get_secure_download_info,
    quarantined_response_payload,
    raise_storage_validation_error,
    store_uploaded_file,
)
from .models import (
    Guardian,
    Student,
    StudentDossierFieldConfig,
    StudentEnrollment,
    StudentGuardianLink,
    StudentLifecycleEvent,
)
from .serializers import (
    BulkAssignSectionSerializer,
    GuardianSerializer,
    GuardianWriteSerializer,
    LifecycleActionSerializer,
    PromoteStudentSerializer,
    StudentDossierFieldSerializer,
    StudentEnrollmentSerializer,
    StudentHistoryCreateSerializer,
    StudentLifecycleEventSerializer,
    StudentSerializer,
)
from .services import (
    add_student_history_event,
    assign_students_to_section,
    change_student_lifecycle_status,
    create_student_with_enrollment,
    get_student_clearance_summary,
    promote_student_to_session_ex,
    sync_primary_guardian_for_student,
    sync_student_from_primary_guardian,
    withdraw_student_with_tc,
)


def _scope_students_for_membership(qs, request, membership):
    """
    Strict student class/section visibility:
      - SCHOOL_ADMIN / Platform: all students in school.
      - SCHOOL_EXECUTIVE: DEFAULT all students when no class_scope assignment exists;
        otherwise strictly restricted to assigned grade_class_ids / section_ids.
      - TEACHER: DEFAULT NO students when no class_scope assignment exists;
        otherwise strictly restricted to assigned grade_class_ids / section_ids.
    """
    if request_has_role(
        request,
        UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    ):
        return qs

    roles = effective_roles(request)
    if UserType.SCHOOL_EXECUTIVE in roles:
        exec_membership = membership
        if exec_membership.user_type != UserType.SCHOOL_EXECUTIVE:
            from core.users.models import Membership as MembershipModel

            exec_membership = (
                MembershipModel.objects.filter(
                    user_id=membership.user_id,
                    school_id=request.school.id,
                    user_type=UserType.SCHOOL_EXECUTIVE,
                    is_active=True,
                ).first()
                or membership
            )
        scope = get_active_class_scope(request.school.id, exec_membership)
        if scope is None:
            return qs
    elif roles == {UserType.TEACHER}:
        scope = get_active_class_scope(request.school.id, membership)
        if scope is None:
            now = timezone.now()
            student_ids: list[str] = []
            for a in (
                StaffResponsibilityAssignment.objects.filter(
                    school_id=request.school.id,
                    membership=membership,
                    work_division=WorkDivision.STUDENTS,
                    revoked_at__isnull=True,
                    valid_from__lte=now,
                )
                .filter(Q(valid_until__isnull=True) | Q(valid_until__gt=now))
            ):
                student_ids.extend(str(sid) for sid in (a.student_ids or []))

            # Also include all students in sections where this teacher is the assigned Class Teacher
            from modules.hr.models import StaffProfile

            staff_ids = list(
                StaffProfile.objects.for_school(request.school.id)
                .filter(Q(user_id=membership.user_id) | Q(membership_id=membership.id))
                .values_list("id", flat=True)
            )
            ct_section_ids = list(
                Section.objects.for_school(request.school.id)
                .filter(class_teacher_id__in=staff_ids + [membership.user_id])
                .values_list("id", flat=True)
            )

            t_q = Q()
            if student_ids:
                t_q |= Q(id__in=student_ids)
            if ct_section_ids:
                t_q |= Q(current_section_id__in=ct_section_ids)
            if not t_q:
                return qs.none()
            return qs.filter(t_q)
    else:
        return qs

    grade_ids = scope["grade_class_ids"]
    section_ids = scope["section_ids"]
    if not grade_ids and not section_ids:
        return qs.none()

    scope_q = Q()
    if grade_ids:
        scope_q |= Q(current_grade_class_id__in=grade_ids)
    if section_ids:
        scope_q |= Q(current_section_id__in=section_ids)
    return qs.filter(scope_q)


# Backwards-compatible alias used by modules.attendance.views
_scope_students_for_teacher = _scope_students_for_membership


class StudentListCreateView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = StudentSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    @extend_schema(operation_id="v1_students_list")
    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
        )

        status_param = request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        class_sec = request.query_params.get("class_section")
        if class_sec:
            qs = qs.filter(class_section_label__iexact=class_sec)
        grade_class_param = request.query_params.get("grade_class")
        if grade_class_param:
            qs = qs.filter(current_grade_class_id=grade_class_param)
        section_param = request.query_params.get("section")
        if section_param:
            qs = qs.filter(current_section_id=section_param)
        house_param = request.query_params.get("house")
        if house_param:
            if house_param.strip().lower() == "unassigned":
                qs = qs.filter(Q(house_name="") | Q(house_name__isnull=True))
            else:
                qs = qs.filter(house_name__iexact=house_param.strip())
        fee_status = request.query_params.get("fee_status")
        if fee_status:
            qs = qs.filter(fee_status__iexact=fee_status)
        search = request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(admission_number__icontains=search)
                | Q(guardian_phone__icontains=search)
                | Q(primary_guardian_name__icontains=search)
            )
        from common.pagination import paginate_api_queryset
        resp = paginate_api_queryset(
            request,
            qs,
            StudentSerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=200,
        )
        check_target_session = (request.query_params.get("check_target_session") or "").strip()
        if check_target_session:
            try:
                import uuid as _uuid

                _uuid.UUID(check_target_session)
                rows_data = resp.data.get("results") or resp.data.get("data") or []
                row_ids = [r.get("id") for r in rows_data if r.get("id")]
                enrolled_map = {}
                if row_ids:
                    enrs = (
                        StudentEnrollment.objects.for_school(request.school.id)
                        .filter(academic_session_id=check_target_session, student_id__in=row_ids)
                        .select_related("grade_class", "section")
                    )
                    for enr in enrs:
                        enrolled_map[str(enr.student_id)] = {
                            "enrollment_status": enr.enrollment_status,
                            "class_name": enr.grade_class.name if enr.grade_class else "",
                            "section_name": enr.section.name if enr.section else "",
                        }
                resp.data["target_session_enrolled_map"] = enrolled_map
            except (ValueError, TypeError):
                pass
        return resp

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        data = dict(request.data)
        if "grade_class_id" in data and "current_grade_class" not in data:
            data["current_grade_class"] = data["grade_class_id"]
        if "section_id" in data and "current_section" not in data:
            data["current_section"] = data["section_id"]
        if "roll_number" in data and "current_roll_number" not in data:
            data["current_roll_number"] = data["roll_number"]
        serializer = StudentSerializer(data=data)
        for field_name in ("current_academic_session", "current_grade_class", "current_section", "student_type"):
            rel = serializer.fields.get(field_name)
            if rel is not None and getattr(rel, "queryset", None) is not None:
                if field_name == "student_type":
                    rel.queryset = rel.queryset.for_school(request.school.id)
                else:
                    rel.queryset = rel.queryset.for_school(request.school.id).for_branch(branch_id)
        serializer.is_valid(raise_exception=True)
        student = create_student_with_enrollment(
            school=request.school,
            branch=branch,
            actor_membership=membership,
            validated_data=serializer.validated_data,
        )
        payload = StudentSerializer(student).data
        return Response(
            {"success": True, "data": payload, "student": payload},
            status=status.HTTP_201_CREATED,
        )


class StudentOverviewSummaryView(APIView):
    """Exact DB-aggregated student counts across all classes, sections, statuses, and houses."""

    work_division = WorkDivision.STUDENTS
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
        )

        status_counts = {
            row["status"].lower(): row["cnt"]
            for row in qs.values("status").annotate(cnt=Count("id"))
            if row["status"]
        }
        total = sum(status_counts.values())
        active = status_counts.get("active", 0)
        graduated = status_counts.get("graduated", 0)
        other = max(0, total - active - graduated)

        cls_totals: dict[str, dict[str, int]] = {}
        for row in qs.values("current_grade_class_id", "status").annotate(cnt=Count("id")):
            cid = str(row["current_grade_class_id"] or "")
            if not cid:
                continue
            bucket = cls_totals.setdefault(cid, {"total": 0, "active": 0})
            bucket["total"] += row["cnt"]
            if (row["status"] or "").lower() == "active":
                bucket["active"] += row["cnt"]

        sec_totals: dict[str, dict[str, int]] = {}
        for row in qs.values("current_section_id", "status").annotate(cnt=Count("id")):
            sid = str(row["current_section_id"] or "")
            if not sid:
                continue
            bucket = sec_totals.setdefault(sid, {"total": 0, "active": 0})
            bucket["total"] += row["cnt"]
            if (row["status"] or "").lower() == "active":
                bucket["active"] += row["cnt"]

        roles = effective_roles(request)
        is_teacher_only = (
            UserType.TEACHER in roles
            and not bool(
                roles
                & {
                    UserType.PLATFORM_ADMIN,
                    UserType.PLATFORM_EXECUTIVE,
                    UserType.SCHOOL_ADMIN,
                    UserType.SCHOOL_EXECUTIVE,
                    UserType.PRINCIPAL,
                    UserType.DEMO,
                }
            )
        )

        grade_classes = (
            GradeClass.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .prefetch_related(
                Prefetch("sections", queryset=Section.objects.for_school(request.school.id).for_branch(branch_id).order_by("name"))
            )
            .order_by("display_order", "numeric_grade", "name")
        )
        class_breakdown = []
        total_sections = 0
        for gc in grade_classes:
            cb = cls_totals.get(str(gc.id), {"total": 0, "active": 0})
            if is_teacher_only and cb["total"] == 0:
                continue
            sec_list = []
            for sec in gc.sections.all():
                sb = sec_totals.get(str(sec.id), {"total": 0, "active": 0})
                if is_teacher_only and sb["total"] == 0:
                    continue
                total_sections += 1
                sec_list.append({
                    "id": str(sec.id),
                    "name": sec.name,
                    "total": sb["total"],
                    "active": sb["active"],
                })
            class_breakdown.append({
                "id": str(gc.id),
                "name": gc.name,
                "stage": gc.stage,
                "numeric_grade": gc.numeric_grade,
                "total": cb["total"],
                "active": cb["active"],
                "sections": sec_list,
            })

        houses = [
            {"name": row["house_name"] or "Unassigned", "count": row["cnt"]}
            for row in qs.values("house_name").annotate(cnt=Count("id")).order_by("-cnt")
        ]

        return Response({
            "success": True,
            "total": total,
            "active": active,
            "graduated": graduated,
            "other": other,
            "total_classes": len(class_breakdown),
            "total_sections": total_sections,
            "class_breakdown": class_breakdown,
            "houses": houses,
        })


class StudentDetailView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = StudentSerializer
    permission_classes = [HasWorkDivisionAccess]

    def _get_student(self, request, pk, membership):
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
        )
        return get_object_or_404(qs, id=pk)

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        student = self._get_student(request, pk, membership)
        enrollments = student.enrollments.select_related("academic_session", "grade_class", "section").all()
        events = student.lifecycle_events.all()[:25]
        stu_data = StudentSerializer(student).data
        return Response(
            {
                "success": True,
                "data": stu_data,
                "student": stu_data,
                "enrollments": StudentEnrollmentSerializer(enrollments, many=True).data,
                "lifecycle_events": StudentLifecycleEventSerializer(events, many=True).data,
            }
        )

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        student = self._get_student(request, pk, membership)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        serializer = StudentSerializer(student, data=request.data, partial=True)
        for field_name in ("current_academic_session", "current_grade_class", "current_section", "student_type"):
            rel = serializer.fields.get(field_name)
            if rel is not None and getattr(rel, "queryset", None) is not None:
                if field_name == "student_type":
                    rel.queryset = rel.queryset.for_school(request.school.id)
                else:
                    rel.queryset = rel.queryset.for_school(request.school.id).for_branch(branch_id)
        serializer.is_valid(raise_exception=True)
        student = serializer.save(updated_by_id=membership.user_id)
        if any(
            k in serializer.validated_data
            for k in ("primary_guardian_name", "guardian_phone", "guardian_email", "guardian_occupation")
        ):
            sync_primary_guardian_for_student(student=student, actor_membership=membership)
        payload = StudentSerializer(student).data
        return Response({"success": True, "data": payload, "student": payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        student = self._get_student(request, pk, membership)
        student.soft_delete(by_user_id=membership.user_id)
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}}, status=status.HTTP_200_OK)


class StudentAssignSectionView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = BulkAssignSectionSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        serializer = BulkAssignSectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        target_class = get_object_or_404(
            GradeClass.objects.for_school(request.school.id).for_branch(branch_id),
            id=d["target_grade_class_id"],
        )
        target_sec = (
            get_object_or_404(
                Section.objects.for_school(request.school.id).for_branch(branch_id),
                id=d["target_section_id"],
            )
            if d.get("target_section_id")
            else None
        )

        unique_ids = list(dict.fromkeys(d["student_ids"]))
        qs = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            request,
            membership,
        ).filter(id__in=unique_ids)
        students = list(qs)
        if len(students) != len(unique_ids):
            raise ForbiddenActionError(
                message="One or more selected students are outside your scope or do not exist."
            )

        result = assign_students_to_section(
            students=students,
            target_grade_class=target_class,
            target_section=target_sec,
            reason=d.get("reason", ""),
            actor_membership=membership,
        )
        return Response({"success": True, "data": result}, status=status.HTTP_200_OK)


class StudentPromoteView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = PromoteStudentSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        student = get_object_or_404(
            _scope_students_for_membership(
                Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
            ),
            id=pk,
        )
        serializer = PromoteStudentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        target_session = get_object_or_404(
            AcademicSession.objects.for_school(request.school.id).for_branch(branch_id),
            id=d["target_session_id"],
        )
        target_class = get_object_or_404(
            GradeClass.objects.for_school(request.school.id).for_branch(branch_id),
            id=d["target_grade_class_id"],
        )
        target_sec = (
            get_object_or_404(
                Section.objects.for_school(request.school.id).for_branch(branch_id),
                id=d["target_section_id"],
            )
            if d.get("target_section_id")
            else None
        )

        idempotent_flag = str(request.data.get("idempotent", "false")).strip().lower() in ("1", "true", "yes")
        enrollment, already_promoted = promote_student_to_session_ex(
            student=student,
            target_session=target_session,
            target_grade_class=target_class,
            target_section=target_sec,
            new_roll_number=d.get("new_roll_number", ""),
            final_gpa=d.get("final_gpa"),
            final_attendance_pct=d.get("final_attendance_pct"),
            remarks=d.get("remarks", ""),
            actor_membership=membership,
            idempotent=idempotent_flag,
        )
        enr_payload = StudentEnrollmentSerializer(enrollment).data
        return Response(
            {
                "success": True,
                "already_promoted": already_promoted,
                "data": enr_payload,
                "student": StudentSerializer(student).data,
                "enrollment": enr_payload,
            },
            status=status.HTTP_200_OK,
        )


class _WithdrawWithTCSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="")
    remarks = serializers.CharField(required=False, allow_blank=True, default="")
    leaving_date = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    conduct = serializers.CharField(max_length=40, required=False, allow_blank=True, default="Good")
    fee_dues_cleared = serializers.CharField(max_length=10, required=False, allow_blank=True, allow_null=True, default=None)
    qualified_for_promotion = serializers.CharField(max_length=10, required=False, allow_blank=True, default="Yes")
    dob = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    issue_tc = serializers.BooleanField(required=False, default=False)


class StudentWithdrawView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = LifecycleActionSerializer
    permission_classes = [HasWorkDivisionAccess]

    def _get_student(self, request, pk, membership):
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        return get_object_or_404(
            _scope_students_for_membership(
                Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
            ),
            id=pk,
        )

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        student = self._get_student(request, pk, membership)
        clearance = get_student_clearance_summary(student)
        return Response({"success": True, "data": clearance, "clearance": clearance})

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        student = self._get_student(request, pk, membership)
        serializer = _WithdrawWithTCSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        result = withdraw_student_with_tc(
            student=student,
            reason=d.get("reason", ""),
            remarks=d.get("remarks", ""),
            leaving_date=d.get("leaving_date", ""),
            conduct=d.get("conduct", "Good") or "Good",
            fee_dues_cleared=d.get("fee_dues_cleared"),
            qualified_for_promotion=d.get("qualified_for_promotion", "Yes") or "Yes",
            dob=d.get("dob", ""),
            issue_tc=bool(d.get("issue_tc", False)),
            actor_membership=membership,
        )
        return Response(
            {
                "success": True,
                "student": StudentSerializer(result["student"]).data,
                "certificate": result["certificate"],
                "clearance": result["clearance"],
                "already_withdrawn": result["already_withdrawn"],
            }
        )


class StudentReadmitView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = LifecycleActionSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        student = get_object_or_404(
            _scope_students_for_membership(
                Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
            ),
            id=pk,
        )
        serializer = LifecycleActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = change_student_lifecycle_status(
            student=student,
            new_status=Student.Status.ACTIVE,
            event_type=StudentLifecycleEvent.EventType.READMITTED,
            reason=serializer.validated_data.get("reason", ""),
            actor_membership=membership,
        )
        return Response({"success": True, "student": StudentSerializer(updated).data})


class StudentDossierFieldListCreateView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = StudentDossierFieldSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    @extend_schema(operation_id="v1_students_dossier_fields_list")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = StudentDossierFieldConfig.objects.for_school(request.school.id)
        return Response({"success": True, "results": StudentDossierFieldSerializer(qs, many=True).data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = StudentDossierFieldSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        field_cfg = serializer.save(school=request.school, created_by_id=membership.user_id)
        return Response(
            {"success": True, "field": StudentDossierFieldSerializer(field_cfg).data},
            status=status.HTTP_201_CREATED,
        )


def _resolve_student_for_actor(request, pk, membership, *, require_write: bool = False):
    """
    Resolves a branch-scoped Student according to caller role:
      - Admin / Executive / Teacher: `_scope_students_for_membership` + `.for_branch(branch_id)`
      - STUDENT (read-only): only own `user_id == membership.user_id`
      - PARENT (read-only): only linked children via `StudentGuardianLink`
    """
    branch_id = getattr(getattr(request, "branch", None), "id", None)
    base_qs = Student.objects.for_school(request.school.id).for_branch(branch_id)
    roles = effective_roles(request)

    if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE}:
        return get_object_or_404(_scope_students_for_membership(base_qs, request, membership), id=pk)

    if UserType.TEACHER in roles:
        if require_write and not evaluate_staff_responsibility(
            membership,
            work_division=WorkDivision.STUDENTS,
            action="create",
            effective_user_types=roles,
        ):
            raise ForbiddenActionError(message="You do not have permission to modify this student.")
        return get_object_or_404(_scope_students_for_membership(base_qs, request, membership), id=pk)

    if require_write:
        raise ForbiddenActionError(message="Student and parent accounts cannot modify student records.")

    student = get_object_or_404(base_qs, id=pk)
    if UserType.STUDENT in roles and student.user_id == membership.user_id:
        return student
    if UserType.PARENT in roles and StudentGuardianLink.objects.filter(
        school=request.school, student=student, guardian__user_id=membership.user_id
    ).exists():
        return student
    raise ForbiddenActionError(message="You do not have access to this student record.")


def _serialize_stored_doc(sf: StoredFile) -> dict:
    return {
        "id": str(sf.id),
        "original_name": sf.original_name,
        "title": sf.title or sf.original_name,
        "document_category": sf.document_category or sf.category,
        "category": sf.category,
        "visibility": sf.visibility,
        "is_confidential": sf.is_confidential,
        "content_type": sf.content_type,
        "size_bytes": sf.size_bytes,
        "student_id": str(sf.student_id) if sf.student_id else None,
        "staff_profile_id": str(sf.staff_profile_id) if sf.staff_profile_id else None,
        "applicant_id": str(sf.applicant_id) if sf.applicant_id else None,
        "branch_id": str(sf.branch_id) if sf.branch_id else None,
        "uploaded_by_id": str(sf.uploaded_by_id) if sf.uploaded_by_id else None,
        "created_at": sf.created_at,
        "download": get_secure_download_info(sf),
    }


class StudentHistoryView(APIView):
    work_division = WorkDivision.STUDENTS
    serializer_class = StudentLifecycleEventSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        student = _resolve_student_for_actor(request, pk, membership, require_write=False)

        events_qs = student.lifecycle_events.all().order_by("-created_at")
        limit_param = request.query_params.get("limit")
        offset_param = request.query_params.get("offset")
        total_count = events_qs.count()
        if limit_param and str(limit_param).isdigit():
            offset = int(offset_param) if (offset_param and str(offset_param).isdigit()) else 0
            events_qs = events_qs[offset : offset + int(limit_param)]

        enrollments = student.enrollments.select_related("academic_session", "grade_class", "section").all()
        events_data = StudentLifecycleEventSerializer(events_qs, many=True).data
        enrollments_data = StudentEnrollmentSerializer(enrollments, many=True).data
        return Response(
            {
                "success": True,
                "student_id": str(student.id),
                "count": total_count,
                "data": events_data,
                "results": events_data,
                "events": events_data,
                "enrollments": enrollments_data,
            }
        )

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        student = _resolve_student_for_actor(request, pk, membership, require_write=True)
        serializer = StudentHistoryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        event = add_student_history_event(
            student=student,
            event_type=d["event_type"],
            reason=d["reason"],
            actor_membership=membership,
        )
        payload = StudentLifecycleEventSerializer(event).data
        return Response(
            {"success": True, "data": payload, "event": payload},
            status=status.HTTP_201_CREATED,
        )


class StudentDocumentListCreateView(APIView):
    work_division = WorkDivision.STUDENTS
    parser_classes = [MultiPartParser, FormParser]

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        student = _resolve_student_for_actor(request, pk, membership, require_write=False)

        docs_qs = (
            StoredFile.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(student=student)
            .exclude(scan_status=StoredFile.ScanStatus.QUARANTINED)
        )
        roles = effective_roles(request)
        is_admin_or_exec = bool(
            roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE}
        )
        if not is_admin_or_exec:
            can_view_confidential = UserType.TEACHER in roles and (
                evaluate_staff_responsibility(
                    membership,
                    work_division=WorkDivision.STUDENTS,
                    action="manage",
                    effective_user_types=roles,
                )
                or evaluate_staff_responsibility(
                    membership,
                    work_division=WorkDivision.SECURITY_AUDIT,
                    action="view",
                    effective_user_types=roles,
                )
            )
            if not can_view_confidential:
                docs_qs = docs_qs.filter(Q(is_confidential=False) | Q(uploaded_by_id=membership.user_id))

        payload = [_serialize_stored_doc(sf) for sf in docs_qs]
        return Response({"success": True, "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        student = _resolve_student_for_actor(request, pk, membership, require_write=True)

        uploaded = request.FILES.get("file")
        if not uploaded:
            raise VidyaFlowError(message="No file provided in `file` field.", code="FILE_MISSING")

        category = request.data.get("category", StoredFile.Category.DOCUMENT)
        requested_visibility = request.data.get("visibility")
        if category not in StoredFile.Category.values:
            raise VidyaFlowError(message="Invalid file category.", code="VALIDATION_ERROR")

        title = (request.data.get("title") or uploaded.name or "Student Document").strip()[:255]
        doc_category = (request.data.get("document_category") or category).strip()[:80]
        is_confidential = str(request.data.get("is_confidential", "false")).lower() in ("1", "true", "yes")

        try:
            stored = store_uploaded_file(
                uploaded_file=uploaded,
                school=request.school,
                branch=student.branch or branch,
                uploaded_by_id=membership.user_id,
                category=category,
                visibility=requested_visibility,
                is_confidential=is_confidential,
                title=title,
                document_category=doc_category,
                student=student,
            )
        except DjangoValidationError as exc:
            raise_storage_validation_error(exc)
        except FileQuarantinedError as exc:
            return Response(quarantined_response_payload(exc), status=status.HTTP_422_UNPROCESSABLE_ENTITY)

        add_student_history_event(
            student=student,
            event_type=StudentLifecycleEvent.EventType.DOCUMENT_UPLOADED,
            reason=f"Uploaded document: {title} ({doc_category})",
            actor_membership=membership,
        )

        payload = _serialize_stored_doc(stored)
        return Response({"success": True, "data": payload, "file": payload}, status=status.HTTP_201_CREATED)


def _teacher_has_student_action(membership, roles, action: str, student: Student | None = None) -> bool:
    if evaluate_staff_responsibility(
        membership,
        work_division=WorkDivision.STUDENTS,
        action=action,
        effective_user_types=roles,
    ):
        return True
    if student is not None:
        return evaluate_staff_responsibility(
            membership,
            work_division=WorkDivision.STUDENTS,
            action=action,
            grade_class_id=str(student.current_grade_class_id) if student.current_grade_class_id else None,
            section_id=str(student.current_section_id) if student.current_section_id else None,
            student_id=str(student.id),
            effective_user_types=roles,
        )
    return False


def _guardian_access_profile(request, membership):
    roles = effective_roles(request)
    if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL}:
        return {"role_kind": "admin", "can_create": True, "can_edit": True}
    if UserType.SCHOOL_EXECUTIVE in roles:
        return {"role_kind": "executive", "can_create": True, "can_edit": True}
    if UserType.TEACHER in roles:
        has_view = (
            get_active_class_scope(request.school.id, membership) is not None
            or evaluate_staff_responsibility(
                membership, work_division=WorkDivision.STUDENTS, action="view", effective_user_types=roles
            )
        )
        if not has_view:
            raise ForbiddenActionError(message="You do not have permission to view guardian contacts.")
        can_create = _teacher_has_student_action(membership, roles, "create")
        can_edit = _teacher_has_student_action(membership, roles, "edit")
        return {"role_kind": "teacher", "can_create": can_create, "can_edit": can_edit}
    if UserType.PARENT in roles:
        return {"role_kind": "parent", "can_create": False, "can_edit": True}
    if UserType.STUDENT in roles:
        return {"role_kind": "student", "can_create": False, "can_edit": False}
    raise ForbiddenActionError(message="You do not have access to guardian records.")


def _scoped_guardian_queryset(request, membership, access_profile):
    branch_id = getattr(getattr(request, "branch", None), "id", None)
    kind = access_profile["role_kind"]
    qs = Guardian.objects.for_school(request.school.id).for_branch(branch_id)
    links_prefetch = Prefetch(
        "student_links",
        queryset=StudentGuardianLink.objects.select_related("student").filter(student__deleted_at__isnull=True),
        to_attr="prefetched_student_links",
    )

    if kind == "admin":
        return qs.prefetch_related(links_prefetch).distinct()

    if kind in ("executive", "teacher"):
        visible_students = _scope_students_for_membership(
            Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
        )
        if kind == "executive" and get_active_class_scope(request.school.id, membership) is None:
            # Unrestricted executive sees all guardians in school/branch (including unlinked if any in branch)
            return qs.prefetch_related(links_prefetch).distinct()
        return qs.filter(student_links__student__in=visible_students).prefetch_related(links_prefetch).distinct()

    if kind == "parent":
        return qs.filter(user_id=membership.user_id).prefetch_related(links_prefetch).distinct()

    # student
    return qs.filter(
        student_links__student__user_id=membership.user_id,
        student_links__student__deleted_at__isnull=True,
    ).prefetch_related(links_prefetch).distinct()


class GuardianListCreateView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = GuardianSerializer

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        access = _guardian_access_profile(request, membership)
        qs = _scoped_guardian_queryset(request, membership, access)

        student_id = request.query_params.get("student_id")
        if student_id:
            qs = qs.filter(student_links__student_id=student_id)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(full_name__icontains=search) | Q(phone__icontains=search) | Q(email__icontains=search))

        payload = GuardianSerializer(qs[:200], many=True).data
        return Response({"success": True, "count": qs.count(), "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        access = _guardian_access_profile(request, membership)
        if not access["can_create"]:
            raise ForbiddenActionError(message="You do not have permission to create guardian records.")

        serializer = GuardianWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if not (d.get("full_name") or "").strip() or not (d.get("phone") or "").strip():
            raise VidyaFlowError(
                message="Guardian full_name and phone are required.",
                code="VALIDATION_ERROR",
                errors={"full_name": ["Required."], "phone": ["Required."]},
            )

        student = None
        if d.get("student_id"):
            visible_students = _scope_students_for_membership(
                Student.objects.for_school(request.school.id).for_branch(branch_id), request, membership
            )
            student = get_object_or_404(visible_students, id=d["student_id"])
        elif access["role_kind"] == "teacher":
            raise VidyaFlowError(
                message="student_id is required when creating a guardian within class scope.",
                code="VALIDATION_ERROR",
            )

        guardian = Guardian.objects.create(
            school=request.school,
            branch=student.branch if student else branch,
            created_by_id=membership.user_id,
            full_name=d["full_name"].strip(),
            relationship=d.get("relationship", "father"),
            phone=d["phone"].strip(),
            email=d.get("email", ""),
            occupation=d.get("occupation", ""),
            annual_income_inr=d.get("annual_income_inr"),
            is_emergency_contact=d.get("is_emergency_contact", True),
        )
        if student:
            is_primary = bool(d.get("is_primary_contact", False))
            if is_primary:
                StudentGuardianLink.objects.filter(student=student, is_primary_contact=True).update(
                    is_primary_contact=False
                )
            StudentGuardianLink.objects.create(
                school=request.school,
                branch=student.branch or branch,
                created_by_id=membership.user_id,
                student=student,
                guardian=guardian,
                relationship=d.get("relationship", "father"),
                is_primary_contact=is_primary,
            )
            if is_primary:
                sync_student_from_primary_guardian(guardian=guardian, actor_membership=membership)

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Students",
            action="GUARDIAN_CREATED",
            target_type="Guardian",
            target_id=str(guardian.id),
            metadata={"student_id": str(student.id) if student else None},
        )
        payload = GuardianSerializer(guardian).data
        return Response({"success": True, "data": payload, "guardian": payload}, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def patch(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        access = _guardian_access_profile(request, membership)
        if not access["can_edit"]:
            raise ForbiddenActionError(message="You do not have permission to edit guardian contacts.")

        serializer = GuardianWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        target_id = d.get("guardian_id") or d.get("id") or request.query_params.get("id")
        scoped_qs = _scoped_guardian_queryset(request, membership, access)
        if access["role_kind"] == "parent":
            if target_id:
                guardian = Guardian.objects.for_school(request.school.id).filter(id=target_id).first()
                if guardian is None:
                    raise ForbiddenActionError(message="You can only update your own guardian contact record.")
                if guardian.user_id != membership.user_id:
                    raise ForbiddenActionError(message="You can only update your own guardian contact record.")
            else:
                guardian = scoped_qs.first()
                if guardian is None:
                    raise ForbiddenActionError(message="No guardian profile is linked to your account.")
        else:
            if not target_id:
                raise VidyaFlowError(message="guardian_id is required.", code="VALIDATION_ERROR")
            guardian = get_object_or_404(scoped_qs, id=target_id)

        editable = ("full_name", "relationship", "phone", "email", "occupation", "is_emergency_contact")
        if access["role_kind"] in ("admin", "executive", "teacher"):
            editable = editable + ("annual_income_inr",)

        update_fields = ["updated_by_id", "updated_at"]
        guardian.updated_by_id = membership.user_id
        for field in editable:
            if field in request.data and field in d:
                val = d[field]
                if isinstance(val, str):
                    val = val.strip()
                setattr(guardian, field, val)
                update_fields.append(field)
        guardian.save(update_fields=update_fields)
        sync_student_from_primary_guardian(guardian=guardian, actor_membership=membership)

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Students",
            action="GUARDIAN_UPDATED",
            target_type="Guardian",
            target_id=str(guardian.id),
        )
        payload = GuardianSerializer(guardian).data
        return Response({"success": True, "data": payload, "guardian": payload})


class StudentGuardiansView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = GuardianSerializer

    def _get_student_for_guardian_access(self, request, pk, membership, access):
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        base_qs = Student.objects.for_school(request.school.id).for_branch(branch_id)
        kind = access["role_kind"]
        if kind in ("admin", "executive", "teacher"):
            return get_object_or_404(_scope_students_for_membership(base_qs, request, membership), id=pk)
        student = get_object_or_404(base_qs, id=pk)
        if kind == "parent":
            if not StudentGuardianLink.objects.filter(
                school=request.school, student=student, guardian__user_id=membership.user_id
            ).exists():
                raise ForbiddenActionError(message="You can only access guardians for your linked children.")
            return student
        # student
        if student.user_id != membership.user_id:
            raise ForbiddenActionError(message="You can only view your own guardians.")
        return student

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        access = _guardian_access_profile(request, membership)
        student = self._get_student_for_guardian_access(request, pk, membership, access)

        links_qs = StudentGuardianLink.objects.filter(school=request.school, student=student).select_related(
            "guardian"
        )
        if access["role_kind"] == "parent":
            links_qs = links_qs.filter(guardian__user_id=membership.user_id)

        payload = [
            {
                **GuardianSerializer(link.guardian).data,
                "link_id": str(link.id),
                "link_relationship": link.relationship,
                "is_primary_contact": link.is_primary_contact,
            }
            for link in links_qs
        ]
        return Response({"success": True, "student_id": str(student.id), "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        access = _guardian_access_profile(request, membership)
        student = self._get_student_for_guardian_access(request, pk, membership, access)
        if access["role_kind"] == "teacher":
            if not _teacher_has_student_action(membership, effective_roles(request), "create", student=student):
                raise ForbiddenActionError(message="You do not have permission to add guardians.")
        elif not access["can_create"]:
            raise ForbiddenActionError(message="You do not have permission to add guardians.")

        serializer = GuardianWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if not (d.get("full_name") or "").strip() or not (d.get("phone") or "").strip():
            raise VidyaFlowError(
                message="Guardian full_name and phone are required.",
                code="VALIDATION_ERROR",
                errors={"full_name": ["Required."], "phone": ["Required."]},
            )

        guardian = Guardian.objects.create(
            school=request.school,
            branch=student.branch or branch,
            created_by_id=membership.user_id,
            full_name=d["full_name"].strip(),
            relationship=d.get("relationship", "father"),
            phone=d["phone"].strip(),
            email=d.get("email", ""),
            occupation=d.get("occupation", ""),
            annual_income_inr=d.get("annual_income_inr"),
            is_emergency_contact=d.get("is_emergency_contact", True),
        )
        is_primary = bool(d.get("is_primary_contact", False))
        if is_primary:
            StudentGuardianLink.objects.filter(student=student, is_primary_contact=True).update(
                is_primary_contact=False
            )
        link = StudentGuardianLink.objects.create(
            school=request.school,
            branch=student.branch or branch,
            created_by_id=membership.user_id,
            student=student,
            guardian=guardian,
            relationship=d.get("relationship", "father"),
            is_primary_contact=is_primary,
        )
        if is_primary:
            sync_student_from_primary_guardian(guardian=guardian, actor_membership=membership)

        payload = {
            **GuardianSerializer(guardian).data,
            "link_id": str(link.id),
            "link_relationship": link.relationship,
            "is_primary_contact": link.is_primary_contact,
        }
        return Response({"success": True, "data": payload, "guardian": payload}, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        access = _guardian_access_profile(request, membership)
        student = self._get_student_for_guardian_access(request, pk, membership, access)
        if access["role_kind"] == "teacher":
            if not _teacher_has_student_action(membership, effective_roles(request), "edit", student=student):
                raise ForbiddenActionError(message="You do not have permission to update guardian contacts.")
        elif not access["can_edit"]:
            raise ForbiddenActionError(message="You do not have permission to update guardian contacts.")

        serializer = GuardianWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        target_id = d.get("guardian_id") or d.get("id")

        links_qs = StudentGuardianLink.objects.filter(school=request.school, student=student).select_related(
            "guardian"
        )
        if access["role_kind"] == "parent":
            if target_id:
                link = links_qs.filter(guardian_id=target_id).first()
                if link is None or link.guardian.user_id != membership.user_id:
                    raise ForbiddenActionError(message="You can only update your own guardian record.")
            else:
                link = links_qs.filter(guardian__user_id=membership.user_id).first()
                if link is None:
                    raise ForbiddenActionError(message="You can only update your own guardian record.")
        else:
            if target_id:
                link = get_object_or_404(links_qs, guardian_id=target_id)
            else:
                link = links_qs.filter(is_primary_contact=True).first() or links_qs.first()
                if link is None:
                    raise VidyaFlowError(message="No guardian linked to this student.", code="RESOURCE_NOT_FOUND", status_code=404)

        guardian = link.guardian
        editable = ("full_name", "relationship", "phone", "email", "occupation", "is_emergency_contact")
        if access["role_kind"] in ("admin", "executive", "teacher"):
            editable = editable + ("annual_income_inr",)
        update_fields = ["updated_by_id", "updated_at"]
        guardian.updated_by_id = membership.user_id
        for field in editable:
            if field in request.data and field in d:
                val = d[field]
                if isinstance(val, str):
                    val = val.strip()
                setattr(guardian, field, val)
                update_fields.append(field)
        guardian.save(update_fields=update_fields)

        if "relationship" in request.data and d.get("relationship"):
            link.relationship = d["relationship"]
            link.updated_by_id = membership.user_id
            link.save(update_fields=["relationship", "updated_by_id", "updated_at"])

        if access["role_kind"] in ("admin", "executive", "teacher") and "is_primary_contact" in request.data:
            new_primary = bool(d["is_primary_contact"])
            if new_primary and not link.is_primary_contact:
                StudentGuardianLink.objects.filter(student=student, is_primary_contact=True).update(
                    is_primary_contact=False
                )
                link.is_primary_contact = True
                link.save(update_fields=["is_primary_contact", "updated_at"])

        if link.is_primary_contact:
            sync_student_from_primary_guardian(guardian=guardian, actor_membership=membership)

        payload = {
            **GuardianSerializer(guardian).data,
            "link_id": str(link.id),
            "link_relationship": link.relationship,
            "is_primary_contact": link.is_primary_contact,
        }
        return Response({"success": True, "data": payload, "guardian": payload})
