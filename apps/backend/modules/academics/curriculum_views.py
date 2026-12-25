from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsInstitutionalStaffOrAdmin, effective_roles

from .curriculum_selectors import CurriculumSelector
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
