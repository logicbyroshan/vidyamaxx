from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, IsInstitutionalStaffOrAdmin, effective_roles
from core.users.models import UserType
from modules.students.models import Student

from .curriculum_selectors import CurriculumSelector
from .models import ClassSubjectMapping, GradeClass, SyllabusProgress
from .serializers import ClassTeacherNoteSerializer, SyllabusProgressSerializer
from .services import save_class_teacher_note, save_syllabus_progress


class CurriculumView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        selector = CurriculumSelector(
            request.school, request.branch, request.membership, effective_user_types=effective_roles(request)
        )
        return Response(selector.snapshot())


class SyllabusProgressView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = SyllabusProgressSerializer

    def put(self, request, pk):
        selector = CurriculumSelector(
            request.school, request.branch, request.membership, effective_user_types=effective_roles(request)
        )
        mapping = get_object_or_404(selector.mappings.select_related("subject"), id=pk)
        if not selector.can_edit_syllabus(mapping):
            raise PermissionDenied("You can only edit syllabus progress for assigned subjects.")
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        progress = save_syllabus_progress(
            school=request.school, branch=request.branch, mapping=mapping,
            actor=request.membership, chapters=serializer.validated_data["chapters"],
        )
        return Response({"chapters": progress.chapters})


class ClassTeacherNoteView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = ClassTeacherNoteSerializer

    def put(self, request, pk):
        selector = CurriculumSelector(
            request.school, request.branch, request.membership, effective_user_types=effective_roles(request)
        )
        grade_class = get_object_or_404(selector.classes, id=pk)
        if grade_class.id not in selector.class_teacher_grades:
            raise PermissionDenied("You can only save notes for your assigned classes.")
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        record = save_class_teacher_note(
            school=request.school, branch=request.branch, grade_class=grade_class,
            actor=request.membership, content=serializer.validated_data,
        )
        return Response(record.content)


class StudentSyllabusView(APIView):
    """Read-only syllabus strictly scoped to the signed-in student's own class."""

    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        roles = effective_roles(request)
        is_student = UserType.STUDENT in roles
        is_parent = UserType.PARENT in roles
        if not (is_student or is_parent):
            raise PermissionDenied("Only students or parents can access personal syllabus.")

        branch_id = getattr(request.branch, "id", None)
        stu_qs = Student.objects.for_school(request.school.id).for_branch(branch_id)
        if is_student and not is_parent:
            student = stu_qs.select_related("current_grade_class").filter(user=request.user).first()
        else:
            student = (
                stu_qs.select_related("current_grade_class")
                .filter(
                    Q(user=request.user)
                    | Q(
                        guardian_links__school=request.school,
                        guardian_links__guardian__school=request.school,
                        guardian_links__guardian__user=request.user,
                    )
                )
                .distinct()
                .first()
            )

        if not student:
            return Response({"subjects": []})

        grade_class = student.current_grade_class
        if not grade_class and student.class_section_label:
            label = student.class_section_label.strip()
            grade_prefix = label.split("-")[0].strip()
            grade_class = (
                GradeClass.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(Q(name__iexact=label) | Q(name__iexact=grade_prefix) | Q(name__iexact=f"Class {grade_prefix}"))
                .first()
            )

        if not grade_class:
            return Response({"subjects": []})

        mappings = list(
            ClassSubjectMapping.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(grade_class=grade_class)
            .select_related("subject")
            .order_by("subject__name")
        )
        mapping_ids = [m.id for m in mappings]
        progress_rows = SyllabusProgress.objects.for_school(request.school.id).filter(mapping_id__in=mapping_ids)
        if branch_id:
            progress_rows = progress_rows.filter(Q(branch_id=branch_id) | Q(branch__isnull=True))
        else:
            progress_rows = progress_rows.filter(branch__isnull=True)
        progress_map = {}
        for p in progress_rows:
            if p.mapping_id not in progress_map or p.branch_id == branch_id:
                progress_map[p.mapping_id] = p.chapters or []

        subjects = []
        for m in mappings:
            saved_chapters = progress_map.get(m.id)
            if saved_chapters:
                chapters = [
                    {
                        "id": str(ch.get("id") or f"ch-{idx}"),
                        "title": str(ch.get("title") or f"Chapter {idx + 1}"),
                        "completed": bool(ch.get("completed", False)),
                    }
                    for idx, ch in enumerate(saved_chapters)
                    if isinstance(ch, dict)
                ]
            else:
                book_chapters = (m.prescribed_book_json or {}).get("chapters") or []
                if book_chapters:
                    chapters = [
                        {"id": f"ch-{idx}", "title": str(title), "completed": False}
                        for idx, title in enumerate(book_chapters)
                    ]
                else:
                    count = min(int(m.syllabus_chapters or 0), 20)
                    chapters = [
                        {"id": f"ch-{idx}", "title": f"Chapter {idx + 1}", "completed": False}
                        for idx in range(count)
                    ]
            total_ch = len(chapters)
            completed_ch = sum(1 for ch in chapters if ch["completed"])
            pct = round((completed_ch / total_ch) * 100) if total_ch > 0 else 0
            subjects.append(
                {
                    "id": str(m.id),
                    "code": m.subject.code,
                    "name": m.subject.name,
                    "type": getattr(m.subject, "curriculum_tier", "") or "Core",
                    "weekly_periods": m.weekly_periods,
                    "theory_marks": m.theory_marks,
                    "internal_marks": m.internal_marks,
                    "teacher_in_charge": m.teacher_in_charge or "",
                    "book_title": (m.prescribed_book_json or {}).get("title") or "",
                    "total_chapters": total_ch,
                    "completed_chapters": completed_ch,
                    "progress_pct": pct,
                    "chapters": chapters,
                }
            )

        return Response({"subjects": subjects})
