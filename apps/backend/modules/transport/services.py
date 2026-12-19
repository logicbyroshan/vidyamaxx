from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from modules.students.models import Student
from .models import TransportPass
from .selectors import passes, routes


@transaction.atomic
def assign(request, route, admission_number, stop):
    bus = get_object_or_404(routes(request).select_for_update(), pk=route)
    students = Student.objects.for_school(request.school.pk).for_branch(
        getattr(request.branch, "pk", None)
    ).for_branch(bus.branch_id)
    student = get_object_or_404(
        students.select_for_update(), admission_number=admission_number, status=Student.Status.ACTIVE
    )
    if TransportPass.objects.filter(student=student).exists():
        raise ValidationError({"admission_number": "Already assigned."})
    if bus.assigned_students_count + bus.passes.count() >= bus.capacity:
        raise ValidationError({"route": "No seats available."})
    return TransportPass.objects.create(
        school=request.school, branch_id=bus.branch_id or student.branch_id or getattr(request.branch, "pk", None),
        route=bus, student=student, stop=stop, created_by_id=request.user.pk,
    )


@transaction.atomic
def release(request, pk):
    item = get_object_or_404(passes(request), pk=pk)
    get_object_or_404(routes(request).select_for_update(), pk=item.route_id)
    get_object_or_404(passes(request), pk=pk).delete()
