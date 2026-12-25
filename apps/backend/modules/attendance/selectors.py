"""Attendance data scope for daily and historical registers."""

from django.db.models import Q
from django.utils import timezone

from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.permissions.services import get_active_class_scope
from core.users.models import UserType
from modules.students.models import Student


ATTENDANCE_SCOPES = {
    "branch_ids": "branch_id",
    "grade_class_ids": "current_grade_class_id",
    "section_ids": "current_section_id",
    "student_ids": "id",
}


def attendance_students(request, action):
    membership = request.membership
    students = Student.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
    if membership.user_type in (UserType.STAFF, UserType.SCHOOL_EXECUTIVE):
        delegated = get_active_class_scope(request.school.id, membership)
        if delegated is not None:
            grades = Q(current_grade_class_id__in=delegated["grade_class_ids"])
            sections = Q(current_section_id__in=delegated["section_ids"])
            students = students.filter(grades | sections)
    if membership.user_type != UserType.STAFF:
        return students

    now = timezone.now()
    grants = StaffResponsibilityAssignment.objects.filter(
        school=request.school, membership=membership, work_division=WorkDivision.ATTENDANCE,
        submodule_code="*", revoked_at__isnull=True, valid_from__lte=now,
    ).filter(Q(valid_until__isnull=True) | Q(valid_until__gt=now))
    scope = Q(pk__in=[])
    for grant in grants:
        # A subject-only assignment cannot authorize a whole-day attendance register.
        if grant.subject_ids or not ({action, "manage"} & set(grant.actions or [])):
            continue
        conditions = {}
        for attribute, field in ATTENDANCE_SCOPES.items():
            values = getattr(grant, attribute)
            if values:
                conditions[f"{field}__in"] = values
        if not conditions:
            return students
        scope |= Q(**conditions)
    return students.filter(scope)


def records_for_students(records, students):
    """Use student identity, including legacy rows that predate the student FK."""
    return records.filter(
        Q(student_id__in=students.values("id"))
        | Q(student__isnull=True, admission_number__in=students.values("admission_number"))
    )
