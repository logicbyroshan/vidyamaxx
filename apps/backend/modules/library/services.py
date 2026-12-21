from datetime import timedelta

from django.db import transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from modules.students.models import Student
from .models import BookHold, BookLoan, LibraryBookSummary

MAX_LOAN_RENEWALS = 2
DEFAULT_LOAN_DAYS = 14
ACTIVE_HOLD_STATUSES = (BookHold.Status.WAITING, BookHold.Status.READY)


def _promote_next_hold(*, school_id, branch_id, book, actor):
    """Promote the oldest waiting hold to READY if available copies exceed existing READY holds."""
    ready_count = (
        BookHold.objects.for_school(school_id)
        .for_branch(branch_id)
        .filter(book_id=book.pk, status=BookHold.Status.READY)
        .count()
    )
    if ready_count >= book.available_copies:
        return None
    next_hold = (
        BookHold.objects.for_school(school_id)
        .for_branch(branch_id)
        .filter(book_id=book.pk, status=BookHold.Status.WAITING)
        .select_for_update()
        .order_by("created_at")
        .first()
    )
    if not next_hold:
        return None
    next_hold.status = BookHold.Status.READY
    next_hold.ready_at = timezone.now()
    next_hold.updated_by_id = actor
    next_hold.save(update_fields=["status", "ready_at", "updated_by_id", "updated_at"])
    return next_hold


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

    active_holds = list(
        BookHold.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(book=item, status__in=ACTIVE_HOLD_STATUSES)
        .select_for_update()
        .order_by("created_at")
    )
    student_hold = next((h for h in active_holds if h.student_id == student.id), None)
    if active_holds and item.available_copies <= len(active_holds):
        if student_hold is None or active_holds.index(student_hold) >= item.available_copies:
            raise ValidationError("Book is reserved for a hold in queue.")

    if not books.filter(pk=item.pk, available_copies__gt=0).update(available_copies=F("available_copies") - 1):
        raise ValidationError("No copies available.")

    if student_hold is not None:
        student_hold.status = BookHold.Status.FULFILLED
        student_hold.fulfilled_at = timezone.now()
        student_hold.updated_by_id = actor
        student_hold.save(update_fields=["status", "fulfilled_at", "updated_by_id", "updated_at"])

    return BookLoan.objects.create(
        school=school, branch=branch or item.branch or student.branch, created_by_id=actor,
        book=item, student=student, due_date=due_date,
    )


@transaction.atomic
def return_book(*, school, branch, actor, pk):
    branch_id = getattr(branch, "id", None)
    loans = BookLoan.objects.for_school(school.id).for_branch(branch_id)
    loan = get_object_or_404(loans.select_for_update(), pk=pk)
    if loan.returned_at:
        raise ValidationError("Already returned.")
    books = LibraryBookSummary.objects.for_school(school.id)
    book = get_object_or_404(books.select_for_update(), pk=loan.book_id)
    if not books.filter(pk=loan.book_id, available_copies__lt=F("total_copies")).update(
        available_copies=F("available_copies") + 1
    ):
        raise ValidationError("Check catalogue stock before returning.")
    book.refresh_from_db(fields=["available_copies"])
    loan.returned_at = timezone.now()
    loan.updated_by_id = actor
    loan.save()
    _promote_next_hold(school_id=school.id, branch_id=branch_id, book=book, actor=actor)
    return loan


@transaction.atomic
def renew_loan(*, school, branch, actor, pk, due_date=None):
    branch_id = getattr(branch, "id", None)
    loans = BookLoan.objects.for_school(school.id).for_branch(branch_id)
    loan = get_object_or_404(loans.select_for_update(), pk=pk)
    if loan.returned_at:
        raise ValidationError("Cannot renew a returned loan.")

    get_object_or_404(
        LibraryBookSummary.objects.for_school(school.id).for_branch(branch_id).select_for_update(),
        pk=loan.book_id,
    )

    if loan.renewals_count >= MAX_LOAN_RENEWALS:
        raise ValidationError("Maximum renewals reached.")

    if (
        BookHold.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(book_id=loan.book_id, status__in=ACTIVE_HOLD_STATUSES)
        .exclude(student_id=loan.student_id)
        .exists()
    ):
        raise ValidationError("Cannot renew: another student has a hold on this book.")

    today = timezone.localdate()
    if due_date is None:
        new_due_date = max(loan.due_date, today) + timedelta(days=DEFAULT_LOAN_DAYS)
    else:
        if due_date < today:
            raise ValidationError("Due date cannot be in the past.")
        if due_date <= loan.due_date:
            raise ValidationError("New due date must be after the current due date.")
        new_due_date = due_date

    loan.due_date = new_due_date
    loan.renewals_count += 1
    loan.last_renewed_at = timezone.now()
    loan.updated_by_id = actor
    loan.save(update_fields=["due_date", "renewals_count", "last_renewed_at", "updated_by_id", "updated_at"])
    return loan


@transaction.atomic
def place_hold(*, school, branch, actor, book, admission_number):
    branch_id = getattr(branch, "id", None)
    books = LibraryBookSummary.objects.for_school(school.id).for_branch(branch_id)
    item = get_object_or_404(books.select_for_update(), pk=book)
    student = get_object_or_404(
        Student.objects.for_school(school.id).for_branch(branch_id),
        admission_number=admission_number,
        status=Student.Status.ACTIVE,
        deleted_at__isnull=True,
    )
    if item.branch_id and student.branch_id and item.branch_id != student.branch_id:
        raise ValidationError("Book and student belong to different branches.")
    if item.loans.filter(student=student, returned_at__isnull=True).exists():
        raise ValidationError("Student already has this book on loan.")
    if (
        BookHold.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(book=item, student=student, status__in=ACTIVE_HOLD_STATUSES)
        .exists()
    ):
        raise ValidationError("Student already has an active hold on this book.")

    return BookHold.objects.create(
        school=school,
        branch=branch or item.branch or student.branch,
        created_by_id=actor,
        book=item,
        student=student,
        status=BookHold.Status.WAITING,
    )


@transaction.atomic
def cancel_hold(*, school, branch, actor, pk):
    branch_id = getattr(branch, "id", None)
    holds = BookHold.objects.for_school(school.id).for_branch(branch_id)
    hold = get_object_or_404(holds.select_for_update(), pk=pk)
    if hold.status not in ACTIVE_HOLD_STATUSES:
        raise ValidationError("Hold is no longer active.")

    was_ready = hold.status == BookHold.Status.READY
    hold.status = BookHold.Status.CANCELLED
    hold.cancelled_at = timezone.now()
    hold.updated_by_id = actor
    hold.save(update_fields=["status", "cancelled_at", "updated_by_id", "updated_at"])

    if was_ready:
        book = get_object_or_404(
            LibraryBookSummary.objects.for_school(school.id).for_branch(branch_id).select_for_update(),
            pk=hold.book_id,
        )
        if book.available_copies > 0:
            _promote_next_hold(school_id=school.id, branch_id=branch_id, book=book, actor=actor)

    return hold


@transaction.atomic
def fulfill_hold(*, school, branch, actor, pk, due_date=None):
    branch_id = getattr(branch, "id", None)
    holds = BookHold.objects.for_school(school.id).for_branch(branch_id)
    hold = get_object_or_404(holds.select_related("student").select_for_update(), pk=pk)
    if hold.status not in ACTIVE_HOLD_STATUSES:
        raise ValidationError("Hold is not active.")
    today = timezone.localdate()
    target_due_date = due_date or (today + timedelta(days=DEFAULT_LOAN_DAYS))
    if target_due_date < today:
        raise ValidationError("Due date cannot be in the past.")

    loan = issue_book(
        school=school,
        branch=branch,
        actor=actor,
        book=hold.book_id,
        admission_number=hold.student.admission_number,
        due_date=target_due_date,
    )
    hold.refresh_from_db()
    return hold, loan


def search_books(*, school, branch, query=""):
    branch_id = getattr(branch, "id", None)
    qs = LibraryBookSummary.objects.for_school(school.id).for_branch(branch_id)
    term = (query or "").strip()
    if term:
        qs = qs.filter(Q(title__icontains=term) | Q(isbn_or_code__icontains=term))
    return qs.order_by("title")
