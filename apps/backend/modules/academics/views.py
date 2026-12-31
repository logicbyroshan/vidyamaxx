from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import HasWorkDivisionAccess, IsAuthenticatedTenantMember, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from .models import AcademicMilestone, AcademicSession, ClassSubjectMapping, GradeClass, Section, Subject
from .serializers import (
    AcademicMilestoneSerializer,
    AcademicSessionSerializer,
    ClassSubjectMappingSerializer,
    GradeClassSerializer,
    SectionSerializer,
)
from .services import activate_academic_session, create_or_update_class_subject


def _grade_class_qs(school_id, branch_id):
    return (
        GradeClass.objects.for_school(school_id)
        .for_branch(branch_id)
        .prefetch_related(
            Prefetch("sections", queryset=Section.objects.for_school(school_id).for_branch(branch_id)),
            Prefetch(
                "subject_mappings",
                queryset=ClassSubjectMapping.objects.for_school(school_id)
                .for_branch(branch_id)
                .select_related("subject"),
            ),
        )
    )


class AcademicSessionListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = AcademicSessionSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = AcademicSession.objects.for_school(request.school.id).for_branch(branch_id)
        payload = AcademicSessionSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        serializer = AcademicSessionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code = serializer.validated_data["code"].strip()
        if AcademicSession.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(
                message=f"Academic session with code '{code}' already exists.",
                code="DUPLICATE_ACADEMIC_SESSION",
            )
        session = serializer.save(school=request.school, branch=branch, created_by_id=membership.user_id)
        if session.is_current:
            activate_academic_session(session=session, actor_membership=membership)
        payload = AcademicSessionSerializer(session).data
        return Response(
            {"success": True, "data": payload, "session": payload},
            status=status.HTTP_201_CREATED,
        )


def _teacher_name_map(school_id):
    from modules.hr.models import StaffProfile

    return {
        str(row["id"]): row["full_name"]
        for row in StaffProfile.objects.for_school(school_id).values("id", "full_name")
    }


def _student_count_context(school_id, branch_id):
    from django.db.models import Count
    from modules.students.models import Student

    qs = Student.objects.for_school(school_id).for_branch(branch_id).filter(status="active")
    cls_counts = {
        str(row["current_grade_class_id"]): row["cnt"]
        for row in qs.values("current_grade_class_id").annotate(cnt=Count("id"))
        if row["current_grade_class_id"]
    }
    sec_counts = {
        str(row["current_section_id"]): row["cnt"]
        for row in qs.values("current_section_id").annotate(cnt=Count("id"))
        if row["current_section_id"]
    }
    return {
        "teacher_names": _teacher_name_map(school_id),
        "class_student_counts": cls_counts,
        "section_student_counts": sec_counts,
    }


class GradeClassListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = GradeClassSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        from django.db.models import Q
        from common.permissions import effective_roles
        from core.users.models import UserType

        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = _grade_class_qs(request.school.id, branch_id)
        roles = effective_roles(request)
        is_privileged = bool(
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
        if not is_privileged and UserType.TEACHER in roles:
            from modules.hr.models import StaffProfile
            from modules.timetable.models import TimetableEntry

            profiles = list(
                StaffProfile.objects.for_school(request.school.id).filter(
                    Q(user_id=membership.user_id) | Q(membership_id=membership.id)
                )
            )
            profile_ids = [p.id for p in profiles]
            profile_names = [p.full_name for p in profiles if p.full_name]
            ct_section_qs = Section.objects.for_school(request.school.id).filter(
                class_teacher_id__in=profile_ids + [membership.user_id]
            )
            allowed_section_ids = set(ct_section_qs.values_list("id", flat=True))
            allowed_gids = set(ct_section_qs.values_list("grade_class_id", flat=True))

            tt_rows = list(
                TimetableEntry.objects.for_school(request.school.id)
                .filter(staff_id__in=profile_ids)
                .values("grade_class_id", "section_id", "subject_code")
            )
            tt_subject_pairs = set()
            for row in tt_rows:
                if row["grade_class_id"]:
                    allowed_gids.add(row["grade_class_id"])
                if row["section_id"]:
                    allowed_section_ids.add(row["section_id"])
                if row["grade_class_id"] and row["subject_code"]:
                    tt_subject_pairs.add((row["grade_class_id"], row["subject_code"].casefold()))

            own_mapping_ids = set()
            if profile_names:
                name_q = Q()
                for nm in profile_names:
                    name_q |= Q(teacher_in_charge__iexact=nm)
                for mid, gid in (
                    ClassSubjectMapping.objects.for_school(request.school.id)
                    .filter(name_q)
                    .values_list("id", "grade_class_id")
                ):
                    own_mapping_ids.add(mid)
                    allowed_gids.add(gid)

            if tt_subject_pairs:
                for m in (
                    ClassSubjectMapping.objects.for_school(request.school.id)
                    .filter(grade_class_id__in=allowed_gids)
                    .select_related("subject")
                ):
                    if (m.grade_class_id, m.subject.code.casefold()) in tt_subject_pairs:
                        own_mapping_ids.add(m.id)

            qs = (
                GradeClass.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(id__in=allowed_gids)
                .prefetch_related(
                    Prefetch(
                        "sections",
                        queryset=Section.objects.for_school(request.school.id)
                        .for_branch(branch_id)
                        .filter(id__in=allowed_section_ids),
                    ),
                    Prefetch(
                        "subject_mappings",
                        queryset=ClassSubjectMapping.objects.for_school(request.school.id)
                        .for_branch(branch_id)
                        .filter(id__in=own_mapping_ids)
                        .select_related("subject"),
                    ),
                )
            )
        payload = GradeClassSerializer(
            qs, many=True, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        from django.db import transaction

        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        serializer = GradeClassSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code = serializer.validated_data["code"].strip()
        if GradeClass.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(
                message=f"Class with code '{code}' already exists in this school.",
                code="DUPLICATE_CLASS_CODE",
            )
        raw_sections = request.data.get("section_names", ["A", "B"])
        if not isinstance(raw_sections, list):
            raw_sections = ["A", "B"]
        section_names = [str(s).strip()[:20] for s in raw_sections if str(s).strip()]

        with transaction.atomic():
            grade_class = serializer.save(
                school=request.school,
                branch=branch,
                created_by_id=membership.user_id,
            )
            for sec_name in section_names:
                Section.objects.get_or_create(
                    school=request.school,
                    grade_class=grade_class,
                    name=sec_name,
                    defaults={
                        "code": f"{grade_class.numeric_grade}-{sec_name}",
                        "branch": branch,
                        "created_by_id": membership.user_id,
                    },
                )
        grade_class = _grade_class_qs(request.school.id, branch_id).get(id=grade_class.id)
        payload = GradeClassSerializer(
            grade_class, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response(
            {"success": True, "data": payload, "grade_class": payload},
            status=status.HTTP_201_CREATED,
        )


class GradeClassDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = GradeClassSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        grade_class = get_object_or_404(_grade_class_qs(request.school.id, branch_id), id=pk)
        payload = GradeClassSerializer(
            grade_class, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response({"success": True, "data": payload, "grade_class": payload})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        grade_class = get_object_or_404(
            GradeClass.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        serializer = GradeClassSerializer(grade_class, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        grade_class = serializer.save(updated_by_id=membership.user_id)
        grade_class = _grade_class_qs(request.school.id, branch_id).get(id=grade_class.id)
        payload = GradeClassSerializer(
            grade_class, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response({"success": True, "data": payload, "grade_class": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        grade_class = get_object_or_404(
            GradeClass.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        grade_class.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class SectionListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = SectionSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        section_qs = Section.objects.for_school(request.school.id).for_branch(branch_id).select_related("grade_class")
        grade_class_id = request.query_params.get("grade_class")
        if grade_class_id:
            section_qs = section_qs.filter(grade_class_id=grade_class_id)
        payload = SectionSerializer(
            section_qs, many=True, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        serializer = SectionSerializer(data=request.data)
        serializer.fields["grade_class"].queryset = GradeClass.objects.for_school(request.school.id).for_branch(
            branch_id
        )
        serializer.is_valid(raise_exception=True)
        teacher_id = serializer.validated_data.get("class_teacher_id")
        if teacher_id is not None:
            from modules.hr.models import StaffProfile
            from core.organizations.models import SchoolMembership

            valid_teacher = (
                StaffProfile.objects.for_school(request.school.id).filter(id=teacher_id).exists()
                or SchoolMembership.objects.filter(school_id=request.school.id, user_id=teacher_id).exists()
            )
            if not valid_teacher:
                raise ValidationError({"class_teacher_id": "Selected teacher does not belong to this school."})
        grade_class = serializer.validated_data["grade_class"]
        name = serializer.validated_data["name"].strip()
        if Section.objects.filter(grade_class=grade_class, name=name).exists():
            raise ConflictError(
                message=f"Section '{name}' already exists for {grade_class.name}.",
                code="DUPLICATE_SECTION",
            )
        section = serializer.save(
            school=request.school,
            branch=branch,
            created_by_id=membership.user_id,
        )
        payload = SectionSerializer(
            section, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response(
            {"success": True, "data": payload, "section": payload},
            status=status.HTTP_201_CREATED,
        )


class SectionDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = SectionSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        section = get_object_or_404(
            Section.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        payload = SectionSerializer(
            section, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response({"success": True, "data": payload, "section": payload})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        section = get_object_or_404(
            Section.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        data = dict(request.data)
        if data.get("class_teacher_id") == "":
            data["class_teacher_id"] = None
        serializer = SectionSerializer(section, data=data, partial=True)
        serializer.fields["grade_class"].queryset = GradeClass.objects.for_school(request.school.id).for_branch(
            branch_id
        )
        serializer.is_valid(raise_exception=True)
        teacher_id = serializer.validated_data.get("class_teacher_id")
        if teacher_id is not None:
            from modules.hr.models import StaffProfile
            from core.organizations.models import SchoolMembership

            valid_teacher = (
                StaffProfile.objects.for_school(request.school.id).filter(id=teacher_id).exists()
                or SchoolMembership.objects.filter(school_id=request.school.id, user_id=teacher_id).exists()
            )
            if not valid_teacher:
                raise ValidationError({"class_teacher_id": "Selected teacher does not belong to this school."})
        target_gc = serializer.validated_data.get("grade_class", section.grade_class)
        target_name = serializer.validated_data.get("name", section.name).strip()
        if Section.objects.filter(grade_class=target_gc, name=target_name).exclude(id=section.id).exists():
            raise ConflictError(
                message=f"Section '{target_name}' already exists for {target_gc.name}.",
                code="DUPLICATE_SECTION",
            )
        section = serializer.save(updated_by_id=membership.user_id)
        payload = SectionSerializer(
            section, context=_student_count_context(request.school.id, branch_id)
        ).data
        return Response({"success": True, "data": payload, "section": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        section = get_object_or_404(
            Section.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        section.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class ClassSubjectUpsertView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = ClassSubjectMappingSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        class_id = request.data.get("grade_class_id")
        class_code = request.data.get("class_code")
        gc_qs = GradeClass.objects.for_school(request.school.id).for_branch(branch_id)
        if class_id:
            grade_class = get_object_or_404(gc_qs, id=class_id)
        else:
            grade_class = get_object_or_404(gc_qs, code=class_code)

        subj_code = str(request.data.get("subject_code") or request.data.get("code") or "").strip()
        subj_name = str(request.data.get("subject_name") or request.data.get("name") or "").strip()
        if not subj_code:
            raise ValidationError({"subject_code": "Subject code is required."})
        if not subj_name:
            raise ValidationError({"subject_name": "Subject name is required."})
        tier = str(
            request.data.get("curriculum_tier")
            or request.data.get("type")
            or Subject.Tier.CORE_COMPULSORY
        )

        def _parse_int(key, default, minimum=0):
            raw = request.data.get(key, default)
            if raw in (None, ""):
                return default
            try:
                val = int(raw)
            except (TypeError, ValueError):
                raise ValidationError({key: f"Must be a valid integer."})
            if val < minimum:
                raise ValidationError({key: f"Must be at least {minimum}."})
            return val

        mapping = create_or_update_class_subject(
            school=request.school,
            actor_membership=membership,
            grade_class=grade_class,
            subject_code=subj_code,
            subject_name=subj_name,
            curriculum_tier=tier,
            weekly_periods=_parse_int("weekly_periods", 6, minimum=1),
            theory_marks=_parse_int("theory_marks", 80, minimum=0),
            internal_marks=_parse_int("internal_marks", 20, minimum=0),
            teacher_in_charge=str(request.data.get("teacher_in_charge", "")).strip(),
            syllabus_chapters=_parse_int("syllabus_chapters", 12, minimum=0),
            prescribed_book=request.data.get("prescribed_book_json") or {},
            status_val=str(request.data.get("status", "Active")),
        )
        if branch is not None and mapping.branch_id is None:
            mapping.branch = branch
            mapping.save(update_fields=["branch", "updated_at"])
        payload = ClassSubjectMappingSerializer(mapping).data
        return Response(
            {"success": True, "data": payload, "mapping": payload},
            status=status.HTTP_200_OK,
        )


class ClassSubjectDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = ClassSubjectMappingSerializer
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        mapping = get_object_or_404(
            ClassSubjectMapping.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("subject"),
            id=pk,
        )
        allowed_fields = (
            "teacher_in_charge",
            "weekly_periods",
            "theory_marks",
            "internal_marks",
            "syllabus_chapters",
            "status",
        )
        data = {k: v for k, v in request.data.items() if k in allowed_fields}
        serializer = ClassSubjectMappingSerializer(mapping, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        mapping = serializer.save(updated_by_id=membership.user_id)
        payload = ClassSubjectMappingSerializer(mapping).data
        return Response({"success": True, "data": payload, "mapping": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        mapping = get_object_or_404(
            ClassSubjectMapping.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        mapping.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class AcademicMilestoneListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = AcademicMilestoneSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            AcademicMilestone.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("grade_class")
        )
        class_code = request.query_params.get("class_code")
        if class_code:
            qs = qs.filter(grade_class__code=class_code)
        payload = AcademicMilestoneSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        data = dict(request.data)
        gc_qs = GradeClass.objects.for_school(request.school.id).for_branch(branch_id)
        if "grade_class" not in data and "class_code" in data:
            gc = get_object_or_404(gc_qs, code=data["class_code"])
            data["grade_class"] = str(gc.id)
        serializer = AcademicMilestoneSerializer(data=data)
        serializer.fields["grade_class"].queryset = gc_qs
        serializer.fields["academic_session"].queryset = AcademicSession.objects.for_school(
            request.school.id
        ).for_branch(branch_id)
        serializer.is_valid(raise_exception=True)
        sd = serializer.validated_data.get("start_date")
        ed = serializer.validated_data.get("end_date")
        if sd and ed and ed < sd:
            raise ValidationError({"end_date": "End date cannot be earlier than start date."})
        milestone = serializer.save(
            school=request.school,
            branch=branch,
            created_by_id=membership.user_id,
        )
        payload = AcademicMilestoneSerializer(milestone).data
        return Response(
            {"success": True, "data": payload, "milestone": payload},
            status=status.HTTP_201_CREATED,
        )


class AcademicMilestoneDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = AcademicMilestoneSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        milestone = get_object_or_404(
            AcademicMilestone.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("grade_class"),
            id=pk,
        )
        payload = AcademicMilestoneSerializer(milestone).data
        return Response({"success": True, "data": payload, "milestone": payload})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        milestone = get_object_or_404(
            AcademicMilestone.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        gc_qs = GradeClass.objects.for_school(request.school.id).for_branch(branch_id)
        data = dict(request.data)
        if "grade_class" not in data and "class_code" in data:
            gc = get_object_or_404(gc_qs, code=data["class_code"])
            data["grade_class"] = str(gc.id)
        serializer = AcademicMilestoneSerializer(milestone, data=data, partial=True)
        serializer.fields["grade_class"].queryset = gc_qs
        serializer.fields["academic_session"].queryset = AcademicSession.objects.for_school(
            request.school.id
        ).for_branch(branch_id)
        serializer.is_valid(raise_exception=True)
        sd = serializer.validated_data.get("start_date", milestone.start_date)
        ed = serializer.validated_data.get("end_date", milestone.end_date)
        if sd and ed and ed < sd:
            raise ValidationError({"end_date": "End date cannot be earlier than start date."})
        milestone = serializer.save(updated_by_id=membership.user_id)
        payload = AcademicMilestoneSerializer(milestone).data
        return Response({"success": True, "data": payload, "milestone": payload})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        milestone = get_object_or_404(
            AcademicMilestone.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        milestone.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})
