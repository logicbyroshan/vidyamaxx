from django.db.models import Q
from rest_framework.exceptions import PermissionDenied

from common.permissions import evaluate_staff_responsibility
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.hr.models import StaffAcademicAssignment, StaffProfile
from modules.timetable.models import TimetableEntry

from .models import ClassSubjectMapping, ClassTeacherNote, GradeClass, Section, SyllabusProgress


class CurriculumSelector:
    def __init__(self, school, branch, membership, effective_user_types=None):
        self.school = school
        self.branch = branch
        self.membership = membership
        roles = effective_user_types if effective_user_types is not None else {membership.user_type}
        self.effective_user_types = roles
        self.is_teacher = UserType.TEACHER in roles and not bool(
            roles
            & {
                UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
                UserType.SCHOOL_EXECUTIVE,
                UserType.PLATFORM_ADMIN,
                UserType.PLATFORM_EXECUTIVE,
            }
        )
        branch_id = getattr(branch, "id", None)
        if self.is_teacher and membership.default_branch_id not in (None, branch_id):
            raise PermissionDenied("Academic records are restricted to your assigned branch.")
        if branch is not None:
            self.classes = GradeClass.objects.for_school(school.id).filter(Q(branch=branch) | Q(branch__isnull=True))
            self.mappings = ClassSubjectMapping.objects.for_school(school.id).filter(
                Q(branch=branch) | Q(branch__isnull=True), grade_class__in=self.classes
            )
        else:
            self.classes = GradeClass.objects.for_school(school.id)
            self.mappings = ClassSubjectMapping.objects.for_school(school.id).filter(grade_class__in=self.classes)
        self.allowed_subjects = set()
        self.timetable_subjects = set()
        self.mapping_subject_ids = set()
        self.class_teacher_grades = set()
        if UserType.TEACHER in roles:
            profiles = list(
                StaffProfile.objects.filter(
                    Q(branch=branch) | Q(branch__isnull=True),
                    Q(membership=membership) | Q(user_id=membership.user_id),
                    school=school,
                ).exclude(employment_status=StaffProfile.EmploymentStatus.RESIGNED)
            )
            profile_ids = [p.id for p in profiles]
            profile_names = [p.full_name for p in profiles if p.full_name]

            assignment_scope = StaffAcademicAssignment.objects.filter(
                Q(branch=branch) | Q(branch__isnull=True),
                Q(academic_session__is_current=True) | Q(academic_session__isnull=True),
                school=school, staff_id__in=profile_ids, grade_class__in=self.classes,
            )
            self.allowed_subjects = set(assignment_scope.values_list("grade_class_id", "subject_id"))
            pairs = TimetableEntry.objects.filter(
                Q(branch=branch) | Q(branch__isnull=True),
                Q(academic_session__is_current=True) | Q(academic_session__isnull=True),
                school=school, staff_id__in=profile_ids, grade_class__in=self.classes,
            ).values_list("grade_class_id", "subject_code")
            self.timetable_subjects = {(grade_id, code.casefold()) for grade_id, code in pairs if code}

            if profile_names:
                name_q = Q()
                for nm in profile_names:
                    name_q |= Q(teacher_in_charge__iexact=nm)
                mapped_rows = self.mappings.filter(name_q)
                self.mapping_subject_ids = set(mapped_rows.values_list("id", flat=True))
                mapping_grade_ids = set(mapped_rows.values_list("grade_class_id", flat=True))
            else:
                mapping_grade_ids = set()

            self.class_teacher_grades = set(assignment_scope.filter(is_class_mentor=True).values_list("grade_class_id", flat=True))
            ct_ids = list(profile_ids) + [membership.user_id]
            self.class_teacher_grades.update(
                Section.objects.filter(
                    Q(branch=branch) | Q(branch__isnull=True),
                    school=school, grade_class__in=self.classes, class_teacher_id__in=ct_ids,
                ).values_list("grade_class_id", flat=True)
            )

            # Restrict teacher's Classes & Syllabus strictly to their assigned classes & ONLY their own subjects
            if self.is_teacher:
                teacher_grade_ids = (
                    set(self.class_teacher_grades)
                    | {gid for gid, _ in self.allowed_subjects}
                    | {gid for gid, _ in self.timetable_subjects}
                    | mapping_grade_ids
                )
                own_mapping_ids = set(self.mapping_subject_ids)
                if self.allowed_subjects or self.timetable_subjects:
                    for m in self.mappings.filter(grade_class_id__in=teacher_grade_ids).select_related("subject"):
                        if (
                            (m.grade_class_id, m.subject_id) in self.allowed_subjects
                            or (m.grade_class_id, m.subject.code.casefold()) in self.timetable_subjects
                        ):
                            own_mapping_ids.add(m.id)
                self.classes = self.classes.filter(id__in=teacher_grade_ids)
                self.mappings = self.mappings.filter(id__in=own_mapping_ids)

    def can_edit_syllabus(self, mapping):
        if evaluate_staff_responsibility(
            self.membership,
            work_division=WorkDivision.ACADEMICS,
            action="edit",
            branch_id=getattr(self.branch, "id", None),
            grade_class_id=mapping.grade_class_id,
            subject_id=mapping.subject_id,
            effective_user_types=self.effective_user_types,
        ):
            return True
        if not self.is_teacher:
            return False
        return (
            mapping.id in self.mapping_subject_ids
            or (mapping.grade_class_id, mapping.subject_id) in self.allowed_subjects
            or (mapping.grade_class_id, mapping.subject.code.casefold()) in self.timetable_subjects
        )

    def snapshot(self):
        syllabus = SyllabusProgress.objects.filter(school=self.school, mapping__in=self.mappings)
        if self.branch is not None:
            syllabus = syllabus.filter(Q(branch=self.branch) | Q(branch__isnull=True))
        notes = ClassTeacherNote.objects.filter(
            school=self.school, owner=self.membership, grade_class_id__in=self.class_teacher_grades
        )
        if self.branch is not None:
            notes = notes.filter(Q(branch=self.branch) | Q(branch__isnull=True))
        return {
            "chapters": {str(row.mapping_id): row.chapters for row in syllabus},
            "notes": {str(row.grade_class_id): row.content for row in notes},
            "editable_subjects": [str(mapping.pk) for mapping in self.mappings.select_related("subject") if self.can_edit_syllabus(mapping)],
            "class_teacher_grades": sorted(str(grade_id) for grade_id in self.class_teacher_grades),
        }
