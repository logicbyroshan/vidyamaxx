from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from modules.students.models import Student
from .models import BookLoan, LibraryBookSummary


@transaction.atomic
def issue_book(*, school, branch, actor, book, admission_number, due_date):
    branch_id = getattr(branch, "id", None)
    books = LibraryBookSummary.objects.for_school(school.id).for_branch(branch_id)
    item = get_object_or_404(books.select_for_update(), pk=book)
    student = get_object_or_404(
        Student.objects.for_school(school.id).for_branch(branch_id),
        admission_number=admission_number, status=Student.Status.ACTIVE, deleted_at__isnull=True,
    )
    if item.branch_id and student.branch_id and item.branch_id != student.branch_id:
        raise ValidationError("Book and student belong to different branches.")
    if item.loans.filter(student=student, returned_at=None).exists():
        raise ValidationError("Student already has this book.")
    if not books.filter(pk=item.pk, available_copies__gt=0).update(available_copies=F("available_copies") - 1):
        raise ValidationError("No copies available.")
    return BookLoan.objects.create(
        school=school, branch=branch or item.branch or student.branch, created_by_id=actor,
        book=item, student=student, due_date=due_date,
    )


@transaction.atomic
def return_book(*, school, branch, actor, pk):
    loans = BookLoan.objects.for_school(school.id).for_branch(getattr(branch, "id", None))
    loan = get_object_or_404(loans.select_for_update(), pk=pk)
    if loan.returned_at:
        raise ValidationError("Already returned.")
    books = LibraryBookSummary.objects.for_school(school.id)
    if not books.filter(pk=loan.book_id, available_copies__lt=F("total_copies")).update(
        available_copies=F("available_copies") + 1
    ):
        raise ValidationError("Check catalogue stock before returning.")
    loan.returned_at = timezone.now()
    loan.updated_by_id = actor
    loan.save()
    return loan
