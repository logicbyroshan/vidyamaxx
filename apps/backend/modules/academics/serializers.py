from rest_framework import serializers
from .models import (
    AcademicMilestone,
    AcademicSession,
    ClassSubjectMapping,
    Department,
    GradeClass,
    House,
    Section,
    Subject,
)


class AcademicSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicSession
        fields = ["id", "name", "code", "start_date", "end_date", "is_current", "created_at"]
        read_only_fields = ["id", "created_at"]


class SectionSerializer(serializers.ModelSerializer):
    class_teacher_name = serializers.SerializerMethodField()
    student_count = serializers.SerializerMethodField()

    def get_class_teacher_name(self, obj):
        if not obj.class_teacher_id:
            return ""
        teacher_names = self.context.get("teacher_names") or {}
        return teacher_names.get(str(obj.class_teacher_id), "")

    def get_student_count(self, obj):
        counts = self.context.get("section_student_counts") or {}
        return int(counts.get(str(obj.id), 0))

    class Meta:
        model = Section
        fields = [
            "id",
            "grade_class",
            "name",
            "code",
            "capacity",
            "room_number",
            "class_teacher_id",
            "class_teacher_name",
            "student_count",
        ]
        read_only_fields = ["id", "class_teacher_name", "student_count"]


class ClassSubjectMappingSerializer(serializers.ModelSerializer):
    code = serializers.CharField(source="subject.code", read_only=True)
    name = serializers.CharField(source="subject.name", read_only=True)
    type = serializers.CharField(source="subject.curriculum_tier", read_only=True)
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    curriculum_tier = serializers.CharField(source="subject.curriculum_tier", read_only=True)

    class Meta:
        model = ClassSubjectMapping
        fields = [
            "id",
            "grade_class",
            "subject",
            "code",
            "name",
            "type",
            "subject_code",
            "subject_name",
            "curriculum_tier",
            "weekly_periods",
            "theory_marks",
            "internal_marks",
            "teacher_in_charge",
            "syllabus_chapters",
            "prescribed_book_json",
            "status",
        ]
        read_only_fields = ["id"]


class GradeClassSerializer(serializers.ModelSerializer):
    sections = SectionSerializer(many=True, read_only=True)
    subjects = ClassSubjectMappingSerializer(source="subject_mappings", many=True, read_only=True)
    subject_mappings = ClassSubjectMappingSerializer(many=True, read_only=True)
    student_count = serializers.SerializerMethodField()

    def get_student_count(self, obj):
        counts = self.context.get("class_student_counts") or {}
        return int(counts.get(str(obj.id), 0))

    class Meta:
        model = GradeClass
        fields = [
            "id",
            "code",
            "name",
            "hindi_name",
            "numeric_grade",
            "stage",
            "class_mentor_name",
            "room_number",
            "display_order",
            "student_count",
            "sections",
            "subjects",
            "subject_mappings",
        ]
        read_only_fields = ["id", "student_count"]


class AcademicMilestoneSerializer(serializers.ModelSerializer):
    class_code = serializers.CharField(source="grade_class.code", read_only=True)

    class Meta:
        model = AcademicMilestone
        fields = [
            "id",
            "grade_class",
            "class_code",
            "academic_session",
            "title",
            "term",
            "start_date",
            "end_date",
            "target_syllabus_coverage",
            "assessment_type",
            "status",
            "notes",
        ]
        read_only_fields = ["id"]


class DepartmentSerializer(serializers.ModelSerializer):
    head_name = serializers.SerializerMethodField()
    staff_count = serializers.IntegerField(read_only=True, default=0)
    subject_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Department
        fields = [
            "id",
            "code",
            "name",
            "head_staff_name",
            "head_name",
            "staff_count",
            "subject_count",
            "created_at",
        ]
        read_only_fields = ["id", "head_name", "staff_count", "subject_count", "created_at"]

    def get_head_name(self, obj):
        return obj.head_staff_name or ""


class HouseSerializer(serializers.ModelSerializer):
    class Meta:
        model = House
        fields = ["id", "code", "name", "color_hex", "motto"]
        read_only_fields = ["id"]


class SubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = ["id", "code", "name", "department", "curriculum_tier", "is_elective"]
        read_only_fields = ["id"]


class SyllabusChapterSerializer(serializers.Serializer):
    id = serializers.CharField(max_length=80)
    title = serializers.CharField(max_length=250)
    completed = serializers.BooleanField()


class SyllabusProgressSerializer(serializers.Serializer):
    chapters = SyllabusChapterSerializer(many=True, max_length=250)

    def validate_chapters(self, chapters):
        ids = {chapter["id"] for chapter in chapters}
        if len(ids) != len(chapters):
            raise serializers.ValidationError("Chapter IDs must be unique.")
        return chapters


class ClassTeacherNoteSerializer(serializers.Serializer):
    monitors = serializers.CharField(max_length=1000, allow_blank=True)
    roomNote = serializers.CharField(max_length=1000, allow_blank=True)
    ptmNote = serializers.CharField(max_length=2000, allow_blank=True)
    remarks = serializers.CharField(max_length=4000, allow_blank=True)
