from django.db.models import Count, Q
from rest_framework.exceptions import PermissionDenied, ValidationError

from common.permissions import request_has_role
from core.users.models import UserType
from modules.students.models import Student

from .models import ExamSeat, ExamSeatingPlan, ExaminationCycle


def seating_scope(request):
    if request.branch is None:
        raise ValidationError({"branch": "Select a branch before opening the seating register."})
    return {"school": request.school, "branch": request.branch}


def seating_cycles(scope):
    return ExaminationCycle.objects.for_school(scope["school"].pk).for_branch(scope["branch"].pk)


def seating_plans(scope, search=""):
    plans = ExamSeatingPlan.objects.filter(**scope).select_related("examination").annotate(
        assigned_count=Count("seats")
    )
    if search:
        plans = plans.filter(
            Q(room__icontains=search)
            | Q(examination__name__icontains=search)
            | Q(examination__code__icontains=search)
        )
    return plans


def seating_students(scope, cycle):
    students = Student.objects.filter(**scope, status=Student.Status.ACTIVE)
    if cycle.academic_session_id:
        students = students.filter(current_academic_session_id=cycle.academic_session_id)
    return students


def family_exam_seats(request):
    if not request_has_role(request, UserType.STUDENT, UserType.PARENT):
        raise PermissionDenied("Only student and parent accounts can access family exam seats.")

    school = request.school
    branch = getattr(request, "branch", None)

    if request_has_role(request, UserType.STUDENT):
        students = Student.objects.for_school(school.pk).filter(
            user=request.user,
            status=Student.Status.ACTIVE,
        )
    else:
        students = Student.objects.for_school(school.pk).filter(
            status=Student.Status.ACTIVE,
            guardian_links__school=school,
            guardian_links__guardian__user=request.user,
        ).distinct()
    if branch is not None:
        students = students.filter(branch=branch)
    student_ids = list(students.values_list("id", flat=True))

    if not student_ids:
        return ExamSeat.objects.none()

    qs = ExamSeat.objects.filter(
        school=school,
        student_id__in=student_ids,
        plan__is_published=True,
    ).select_related("plan", "plan__examination", "student")
    if branch is not None:
        qs = qs.filter(branch=branch, plan__branch=branch)

    return qs.order_by("plan__exam_date", "plan__sitting", "plan__room", "number")
