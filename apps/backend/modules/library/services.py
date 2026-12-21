from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from modules.students.models import Student
from platform_services.audit.models import AuditEvent
from platform_services.audit.services import record_audit_event
from .models import BookHold, BookLoan, LibraryBookSummary, LibraryFine

MAX_LOAN_RENEWALS = 2
DEFAULT_LOAN_DAYS = 14
DEFAULT_DAILY_FINE_INR = Decimal("5.00")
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


def _calculate_overdue_days(loan, as_of_date=None) -> int:
    if loan.returned_at:
        effective_date = timezone.localtime(loan.returned_at).date()
    else:
        effective_date = as_of_date or timezone.localdate()
    return max((effective_date - loan.due_date).days, 0)


def _upsert_fine_for_loan(
    *,
    loan,
    actor,
    daily_rate_inr=DEFAULT_DAILY_FINE_INR,
    notes="",
    fail_if_settled=False,
):
    overdue_days = _calculate_overdue_days(loan)
    if overdue_days <= 0:
        return None
    rate = Decimal(daily_rate_inr)
    if rate <= Decimal("0.00"):
        raise ValidationError({"daily_rate_inr": "Daily fine rate must be greater than zero."})
    amount = (Decimal(overdue_days) * rate).quantize(Decimal("0.01"))
    cleaned_notes = (notes or "").strip()[:255]

    existing = LibraryFine.objects.select_for_update().filter(loan=loan).first()
    if existing:
        if existing.status != LibraryFine.Status.UNPAID:
            if fail_if_settled:
                raise ValidationError("Fine for this loan has already been settled.")
            return existing
        existing.overdue_days = overdue_days
        existing.daily_rate_inr = rate
        existing.amount_inr = amount
        if cleaned_notes:
            existing.notes = cleaned_notes
        existing.updated_by_id = actor
        existing.save(
            update_fields=[
                "overdue_days",
                "daily_rate_inr",
                "amount_inr",
                "notes",
                "updated_by_id",
                "updated_at",
            ]
        )
        return existing

    return LibraryFine.objects.create(
        school=loan.school,
        branch=loan.branch,
        created_by_id=actor,
        loan=loan,
        student=loan.student,
        overdue_days=overdue_days,
        daily_rate_inr=rate,
        amount_inr=amount,
        status=LibraryFine.Status.UNPAID,
        notes=cleaned_notes,
    )


@transaction.atomic
def return_book(*, school, branch, actor, pk, daily_rate_inr=DEFAULT_DAILY_FINE_INR):
    branch_id = getattr(branch, "id", None)
    loans = BookLoan.objects.for_school(school.id).for_branch(branch_id)
    loan = get_object_or_404(loans.select_related("student", "book").select_for_update(), pk=pk)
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
    _upsert_fine_for_loan(
        loan=loan,
        actor=actor,
        daily_rate_inr=daily_rate_inr,
        fail_if_settled=False,
    )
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


@transaction.atomic
def assess_fine(
    *,
    school,
    branch,
    actor,
    loan_id,
    daily_rate_inr=DEFAULT_DAILY_FINE_INR,
    notes="",
):
    branch_id = getattr(branch, "id", None)
    loans = BookLoan.objects.for_school(school.id).for_branch(branch_id)
    loan = get_object_or_404(loans.select_related("student", "book").select_for_update(), pk=loan_id)
    fine = _upsert_fine_for_loan(
        loan=loan,
        actor=actor,
        daily_rate_inr=daily_rate_inr,
        notes=notes,
        fail_if_settled=True,
    )
    if fine is None:
        raise ValidationError("Loan is not overdue; no fine can be assessed.")
    return fine


@transaction.atomic
def pay_fine(
    *,
    school,
    branch,
    actor,
    pk,
    receipt_reference="",
    notes="",
    actor_name="System",
    actor_role_label="",
    ip_address=None,
):
    branch_id = getattr(branch, "id", None)
    fines = LibraryFine.objects.for_school(school.id).for_branch(branch_id)
    fine = get_object_or_404(fines.select_related("loan", "loan__book", "student").select_for_update(), pk=pk)
    if fine.status != LibraryFine.Status.UNPAID:
        raise ValidationError("Only unpaid fines can be collected.")

    ref = (receipt_reference or "").strip()[:80] or f"LIB-{str(fine.id)[:8].upper()}"
    cleaned_notes = (notes or "").strip()[:255]

    fine.status = LibraryFine.Status.PAID
    fine.paid_amount_inr = fine.amount_inr
    fine.receipt_reference = ref
    fine.settled_at = timezone.now()
    if cleaned_notes:
        fine.notes = cleaned_notes
    fine.updated_by_id = actor
    fine.save(
        update_fields=[
            "status",
            "paid_amount_inr",
            "receipt_reference",
            "settled_at",
            "notes",
            "updated_by_id",
            "updated_at",
        ]
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=getattr(school, "tenant_id", None),
        actor_user_id=actor,
        actor_name=actor_name or "System",
        actor_role_label=actor_role_label,
        category=AuditEvent.Category.FINANCE,
        action="LIBRARY_FINE_PAID",
        target_type="LibraryFine",
        target_id=str(fine.id),
        ip_address=ip_address,
        status=AuditEvent.Status.SUCCESS,
        metadata={
            "loan_id": str(fine.loan_id),
            "student_id": str(fine.student_id),
            "amount_inr": str(fine.amount_inr),
            "receipt_reference": fine.receipt_reference,
        },
    )
    return fine


@transaction.atomic
def waive_fine(
    *,
    school,
    branch,
    actor,
    pk,
    waiver_reason,
    notes="",
    actor_name="System",
    actor_role_label="",
    ip_address=None,
):
    reason = (waiver_reason or "").strip()[:255]
    if not reason:
        raise ValidationError({"waiver_reason": "Waiver reason is required."})

    branch_id = getattr(branch, "id", None)
    fines = LibraryFine.objects.for_school(school.id).for_branch(branch_id)
    fine = get_object_or_404(fines.select_related("loan", "loan__book", "student").select_for_update(), pk=pk)
    if fine.status != LibraryFine.Status.UNPAID:
        raise ValidationError("Only unpaid fines can be waived.")

    cleaned_notes = (notes or "").strip()[:255]
    fine.status = LibraryFine.Status.WAIVED
    fine.paid_amount_inr = Decimal("0.00")
    fine.waiver_reason = reason
    fine.settled_at = timezone.now()
    if cleaned_notes:
        fine.notes = cleaned_notes
    fine.updated_by_id = actor
    fine.save(
        update_fields=[
            "status",
            "paid_amount_inr",
            "waiver_reason",
            "settled_at",
            "notes",
            "updated_by_id",
            "updated_at",
        ]
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=getattr(school, "tenant_id", None),
        actor_user_id=actor,
        actor_name=actor_name or "System",
        actor_role_label=actor_role_label,
        category=AuditEvent.Category.FINANCE,
        action="LIBRARY_FINE_WAIVED",
        target_type="LibraryFine",
        target_id=str(fine.id),
        ip_address=ip_address,
        status=AuditEvent.Status.SUCCESS,
        metadata={
            "loan_id": str(fine.loan_id),
            "student_id": str(fine.student_id),
            "amount_inr": str(fine.amount_inr),
            "waiver_reason": fine.waiver_reason,
        },
    )
    return fine


@transaction.atomic
def scan_barcode(
    *,
    school,
    branch,
    actor,
    code,
    mode="lookup",
    admission_number="",
    due_date=None,
    loan_id=None,
    daily_rate_inr=DEFAULT_DAILY_FINE_INR,
):
    cleaned_code = (code or "").strip()
    if not cleaned_code:
        raise ValidationError({"code": "Barcode or ISBN is required."})

    branch_id = getattr(branch, "id", None)
    books = LibraryBookSummary.objects.for_school(school.id).for_branch(branch_id)
    book = books.filter(isbn_or_code__iexact=cleaned_code).order_by("created_at").first()
    if not book:
        raise ValidationError({"code": "No book found matching this barcode or ISBN."})

    loan = None
    fine = None

    if mode == "issue":
        adm = (admission_number or "").strip()
        if not adm:
            raise ValidationError({"admission_number": "Admission number is required to issue by barcode."})
        today = timezone.localdate()
        target_due = due_date or (today + timedelta(days=DEFAULT_LOAN_DAYS))
        if target_due < today:
            raise ValidationError({"due_date": "Due date cannot be in the past."})
        loan = issue_book(
            school=school,
            branch=branch,
            actor=actor,
            book=book.pk,
            admission_number=adm,
            due_date=target_due,
        )
        book.refresh_from_db()

    elif mode == "return":
        active_book_loans = (
            BookLoan.objects.for_school(school.id)
            .for_branch(branch_id)
            .filter(book=book, returned_at__isnull=True)
            .select_related("student", "book")
        )
        if loan_id:
            target_loan = active_book_loans.filter(pk=loan_id).first()
            if not target_loan:
                raise ValidationError({"loan_id": "Active loan not found for this barcode."})
        elif (admission_number or "").strip():
            adm = admission_number.strip()
            target_loan = active_book_loans.filter(student__admission_number__iexact=adm).first()
            if not target_loan:
                raise ValidationError(
                    {"admission_number": "No active loan found for this student and barcode."}
                )
        else:
            matches = list(active_book_loans[:2])
            if not matches:
                raise ValidationError("No active loan found for this barcode.")
            if len(matches) > 1:
                raise ValidationError(
                    {"admission_number": "Multiple active loans exist for this book. Provide admission_number or loan_id."}
                )
            target_loan = matches[0]

        loan = return_book(
            school=school,
            branch=branch,
            actor=actor,
            pk=target_loan.pk,
            daily_rate_inr=daily_rate_inr,
        )
        book.refresh_from_db()
        fine = LibraryFine.objects.select_related("loan", "loan__book", "student").filter(loan=loan).first()

    elif mode != "lookup":
        raise ValidationError({"mode": "Unsupported scan mode."})

    active_loans = list(
        BookLoan.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(book=book, returned_at__isnull=True)
        .select_related("student", "book", "fine")
        .order_by("due_date")
    )
    active_holds = list(
        BookHold.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(book=book, status__in=ACTIVE_HOLD_STATUSES)
        .select_related("student", "book")
        .order_by("created_at")
    )
    return {
        "mode": mode,
        "book": book,
        "loan": loan,
        "fine": fine,
        "active_loans": active_loans,
        "active_holds": active_holds,
    }
