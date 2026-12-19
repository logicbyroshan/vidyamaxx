from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from modules.students.models import Student
from .models import HostelBed, HostelStay
from .selectors import scoped_beds


@transaction.atomic
def create_bed(request, data):
    return HostelBed.objects.create(
        school=request.school, branch=request.branch, created_by_id=request.user.pk, **data
    )


@transaction.atomic
def check_in(request, pk, admission_number):
    bed = get_object_or_404(scoped_beds(request).select_for_update(), pk=pk)
    students = Student.objects.filter(school=request.school, status=Student.Status.ACTIVE)
    if request.branch:
        students = students.for_branch(request.branch.pk)
    student = get_object_or_404(students.select_for_update(), admission_number=admission_number)
    return HostelStay.objects.create(
        bed=bed, student=student, school=request.school, branch=request.branch,
        created_by_id=request.user.pk,
    )


@transaction.atomic
def check_out(request, pk, stay):
    bed = get_object_or_404(scoped_beds(request).select_for_update(), pk=pk)
    record = get_object_or_404(
        HostelStay.objects.select_for_update(), school=request.school, branch=request.branch,
        bed=bed, pk=stay, released_at=None,
    )
    record.released_at = timezone.now()
    record.updated_by_id = request.user.pk
    record.save()
