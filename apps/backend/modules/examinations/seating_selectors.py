from django.db.models import Count, Q
from rest_framework.exceptions import ValidationError

from modules.students.models import Student

from .models import ExamSeatingPlan, ExaminationCycle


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
