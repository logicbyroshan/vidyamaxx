from datetime import timedelta
from decimal import Decimal
import re

from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from modules.hr.models import StaffProfile
from modules.students.models import Student
from platform_services.audit.models import AuditEvent
from platform_services.audit.services import record_audit_event
from .models import (
    BookHold,
    BookLoan,
    BookVerificationItem,
    BookVerificationSession,
    LibraryAccession,
    LibraryAccessionSeries,
    LibraryAuthor,
    LibraryBarcodeSetup,
    LibraryBookSummary,
    LibraryClassification,
    LibraryDistributor,
    LibraryFine,
    LibraryLanguage,
    LibraryMemberPolicy,
    LibraryPublisher,
    LibraryRackShelf,
)

MAX_LOAN_RENEWALS = 2
DEFAULT_LOAN_DAYS = 14
DEFAULT_DAILY_FINE_INR = Decimal("5.00")
ACTIVE_HOLD_STATUSES = (BookHold.Status.WAITING, BookHold.Status.READY)

BOOK_SCALAR_FIELDS = (
    "title",
    "isbn_or_code",
    "author",
    "category",
    "accession_number",
    "edition",
    "publication_year",
    "pages",
    "price_inr",
)

BOOK_MASTER_REF_MODELS = {
    "author_ref": LibraryAuthor,
    "publisher_ref": LibraryPublisher,
    "distributor_ref": LibraryDistributor,
    "classification_ref": LibraryClassification,
    "language_ref": LibraryLanguage,
    "rack_shelf_ref": LibraryRackShelf,
}


def _resolve_master_ref(model_cls, value, *, school, branch, field_name):
    """Validate and resolve a nullable master FK strictly within school/branch scope."""
    if value is None or value == "":
        return None
    pk = value.pk if isinstance(value, model_cls) else value
    qs = model_cls.objects.filter(school=school, branch=branch)
    obj = qs.filter(pk=pk).first()
    if obj is None:
        raise ValidationError({field_name: "Selected master record does not exist in this school/branch."})
    return obj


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
def save_catalogue_book(*, school, branch, actor, data, book_id=None):
    books = LibraryBookSummary.objects.filter(school=school, branch=branch)
    book = (
        get_object_or_404(books.select_for_update(), pk=book_id)
        if book_id
        else LibraryBookSummary(school=school, branch=branch, created_by_id=actor)
    )
    total = data.get("total_copies", book.total_copies)
    available = data.get("available_copies", book.available_copies if book_id else total)
    on_loan = book.loans.filter(returned_at__isnull=True).count() if book_id else 0
    ready_holds = book.holds.filter(status=BookHold.Status.READY).count() if book_id else 0
    if not ready_holds <= available <= total - on_loan:
        raise ValidationError({
            "available_copies": "Available copies must cover ready reservations and exclude copies on loan.",
        })

    for field in BOOK_SCALAR_FIELDS:
        if field in data:
            setattr(book, field, data[field])

    for ref_field, model_cls in BOOK_MASTER_REF_MODELS.items():
        if ref_field in data:
            resolved = _resolve_master_ref(
                model_cls,
                data[ref_field],
                school=school,
                branch=branch,
                field_name=ref_field,
            )
            setattr(book, ref_field, resolved)
            # Keep legacy text fields in sync when master ref is set and text wasn't explicitly overridden
            if ref_field == "author_ref" and resolved is not None and "author" not in data:
                book.author = resolved.name
            if ref_field == "classification_ref" and resolved is not None and "category" not in data:
                book.category = resolved.name

    book.total_copies = total
    book.available_copies = available
    book.updated_by_id = actor
    book.save()
    while _promote_next_hold(school_id=school.id, branch_id=None, book=book, actor=actor):
        pass
    return book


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
    return qs.select_related(
        "author_ref",
        "publisher_ref",
        "distributor_ref",
        "classification_ref",
        "language_ref",
        "rack_shelf_ref",
    ).order_by("title")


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


# ---------------------------------------------------------------------------
# Parity Services: Barcode Setup, Accession Sequence, Bulk Update, Verification, Reports
# ---------------------------------------------------------------------------

def _clean_code_segment(raw: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "", raw or "").upper()


def format_barcode_preview(*, setup: LibraryBarcodeSetup, school, branch=None, sequence=None) -> str:
    seq_num = setup.next_sequence if sequence is None else sequence
    seq_str = str(max(1, int(seq_num))).zfill(max(1, min(12, setup.padding)))
    school_code = _clean_code_segment(getattr(school, "short_code", "")) if setup.include_school_code else ""
    branch_code = _clean_code_segment(getattr(branch, "code", "")) if setup.include_branch_code and branch else ""
    prefix = (setup.prefix or "LIB").strip()
    pattern = (setup.format_pattern or "{PREFIX}-{SCHOOL}-{SEQ}").strip()
    rendered = (
        pattern.replace("{PREFIX}", prefix)
        .replace("{SCHOOL}", school_code)
        .replace("{BRANCH}", branch_code)
        .replace("{SEQ}", seq_str)
    )
    # Collapse duplicate separators created when optional tokens are empty
    rendered = re.sub(r"-{2,}", "-", rendered).strip("-")
    return rendered or f"{prefix}-{seq_str}"


def get_or_create_barcode_setup(*, school, branch, actor=None) -> LibraryBarcodeSetup:
    setup, _ = LibraryBarcodeSetup.objects.get_or_create(
        school=school,
        branch=branch,
        defaults={
            "prefix": "LIB",
            "format_pattern": "{PREFIX}-{SCHOOL}-{SEQ}",
            "padding": 5,
            "next_sequence": 1,
            "include_school_code": True,
            "include_branch_code": bool(branch),
            "created_by_id": actor,
            "updated_by_id": actor,
        },
    )
    return setup


@transaction.atomic
def allocate_next_barcode(*, school, branch, actor, commit=True) -> dict:
    setup = get_or_create_barcode_setup(school=school, branch=branch, actor=actor)
    setup = LibraryBarcodeSetup.objects.select_for_update().get(pk=setup.pk)
    seq = setup.next_sequence
    code = format_barcode_preview(setup=setup, school=school, branch=branch, sequence=seq)
    if commit:
        setup.next_sequence = seq + 1
        setup.updated_by_id = actor
        setup.save(update_fields=["next_sequence", "updated_by_id", "updated_at"])
    return {"barcode": code, "sequence_number": seq, "next_sequence": setup.next_sequence}


@transaction.atomic
def generate_next_accession_number(*, school, branch, actor, series_id=None, commit=True) -> dict:
    series_qs = LibraryAccessionSeries.objects.filter(school=school, branch=branch)
    if series_id:
        series = get_object_or_404(series_qs.select_for_update(), pk=series_id)
    else:
        series = series_qs.select_for_update().order_by("created_at").first()
        if series is None:
            series = LibraryAccessionSeries.objects.create(
                school=school,
                branch=branch,
                name="Main Register",
                prefix="ACC-",
                padding=5,
                next_sequence=1,
                created_by_id=actor,
                updated_by_id=actor,
            )
    seq = series.next_sequence
    accession_number = f"{series.prefix}{str(seq).zfill(max(1, min(12, series.padding)))}"
    if commit:
        series.next_sequence = seq + 1
        series.updated_by_id = actor
        series.save(update_fields=["next_sequence", "updated_by_id", "updated_at"])
    return {
        "series_id": str(series.id),
        "prefix": series.prefix,
        "sequence_number": seq,
        "accession_number": accession_number,
        "next_sequence": series.next_sequence,
    }


def _build_bulk_book_payload(book: LibraryBookSummary, updates: dict, adjust_available_by_delta: bool) -> dict:
    payload = {}
    for field in (
        "author",
        "category",
        "edition",
        "publication_year",
        "pages",
        "price_inr",
        "accession_number",
        "author_ref",
        "publisher_ref",
        "distributor_ref",
        "classification_ref",
        "language_ref",
        "rack_shelf_ref",
    ):
        if field in updates:
            payload[field] = updates[field]

    if "total_copies" in updates and updates["total_copies"] is not None:
        new_total = int(updates["total_copies"])
        payload["total_copies"] = new_total
        if "available_copies" in updates and updates["available_copies"] is not None:
            payload["available_copies"] = int(updates["available_copies"])
        elif adjust_available_by_delta:
            delta = new_total - int(book.total_copies)
            payload["available_copies"] = int(book.available_copies) + delta
    elif "available_copies" in updates and updates["available_copies"] is not None:
        payload["available_copies"] = int(updates["available_copies"])
    return payload


_BULK_FIELD_LABELS = {
    "author": "Author",
    "category": "Category",
    "edition": "Edition",
    "publication_year": "Publication Year",
    "pages": "Pages",
    "price_inr": "Price (INR)",
    "accession_number": "Accession No.",
    "total_copies": "Total Copies",
    "available_copies": "Available Copies",
    "author_ref": "Author Master",
    "publisher_ref": "Publisher Master",
    "distributor_ref": "Distributor Master",
    "classification_ref": "Classification",
    "language_ref": "Language",
    "rack_shelf_ref": "Rack / Shelf",
}


def _format_bulk_val(value) -> str:
    if value is None or value == "":
        return "—"
    if isinstance(value, LibraryRackShelf):
        return f"{value.rack_code}/{value.shelf_code}"
    if isinstance(value, LibraryClassification):
        return f"{value.code} - {value.name}"
    if hasattr(value, "name"):
        return str(value.name)
    return str(value)


def _build_bulk_field_diffs(book: LibraryBookSummary, payload: dict) -> list[dict]:
    diffs = []
    for field, proposed_val in payload.items():
        current_val = getattr(book, field, None)
        current_str = _format_bulk_val(current_val)
        proposed_str = _format_bulk_val(proposed_val)
        diffs.append({
            "field": field,
            "label": _BULK_FIELD_LABELS.get(field, field.replace("_", " ").title()),
            "current": current_str,
            "proposed": proposed_str,
        })
    return diffs


def _validate_book_stock_error(book: LibraryBookSummary, payload: dict) -> str | None:
    total = payload.get("total_copies", book.total_copies)
    available = payload.get("available_copies", book.available_copies)
    if total < 0 or available < 0:
        return "Copy counts cannot be negative."
    on_loan = book.loans.filter(returned_at__isnull=True).count()
    ready_holds = book.holds.filter(status=BookHold.Status.READY).count()
    if available < ready_holds:
        return f"Available copies ({available}) cannot be less than ready reservations ({ready_holds})."
    if available > total - on_loan:
        return (
            f"Available copies ({available}) cannot exceed total minus active loans ({total - on_loan})."
        )
    return None


@transaction.atomic
def bulk_update_books(
    *,
    school,
    branch,
    actor,
    book_ids,
    updates,
    dry_run=True,
    adjust_available_by_delta=True,
    actor_name="System",
    actor_role_label="",
    ip_address=None,
):
    if not book_ids:
        raise ValidationError({"book_ids": "Select at least one book to update."})
    if not updates:
        raise ValidationError({"updates": "Provide at least one field to update."})

    # Pre-validate all master FKs exist in this school/branch
    resolved_refs = {}
    for ref_field, model_cls in BOOK_MASTER_REF_MODELS.items():
        if ref_field in updates:
            resolved_refs[ref_field] = _resolve_master_ref(
                model_cls,
                updates[ref_field],
                school=school,
                branch=branch,
                field_name=ref_field,
            )

    unique_ids = list(dict.fromkeys(book_ids))
    books_qs = (
        LibraryBookSummary.objects.filter(school=school, branch=branch, pk__in=unique_ids)
        .select_related(
            "author_ref",
            "publisher_ref",
            "distributor_ref",
            "classification_ref",
            "language_ref",
            "rack_shelf_ref",
        )
    )
    if not dry_run:
        books_qs = books_qs.select_for_update()
    books_by_id = {b.id: b for b in books_qs}

    rows = []
    errors = {}
    updated_count = 0

    for bid in unique_ids:
        book = books_by_id.get(bid)
        if book is None:
            msg = "Book not found in this school/branch."
            errors[str(bid)] = msg
            rows.append({
                "book_id": str(bid),
                "isbn_or_code": "",
                "title": "",
                "status": "error",
                "changes": {},
                "field_diffs": [],
                "error": msg,
            })
            continue

        payload = _build_bulk_book_payload(book, updates, adjust_available_by_delta)
        for ref_field, resolved in resolved_refs.items():
            payload[ref_field] = resolved

        on_loan_count = book.loans.filter(returned_at__isnull=True).count()
        ready_holds_count = book.holds.filter(status=BookHold.Status.READY).count()
        field_diffs = _build_bulk_field_diffs(book, payload)

        stock_err = _validate_book_stock_error(book, payload)
        if stock_err:
            errors[str(bid)] = stock_err
            rows.append({
                "book_id": str(book.id),
                "isbn_or_code": book.isbn_or_code,
                "title": book.title,
                "status": "error",
                "before_total": book.total_copies,
                "before_available": book.available_copies,
                "after_total": payload.get("total_copies", book.total_copies),
                "after_available": payload.get("available_copies", book.available_copies),
                "on_loan_count": on_loan_count,
                "ready_holds_count": ready_holds_count,
                "changes": {k: (str(v) if v is not None else None) for k, v in payload.items()},
                "field_diffs": field_diffs,
                "error": stock_err,
            })
            continue

        change_preview = {}
        for k, v in payload.items():
            if k in BOOK_MASTER_REF_MODELS:
                change_preview[k] = str(v) if v is not None else None
            else:
                change_preview[k] = v

        rows.append({
            "book_id": str(book.id),
            "isbn_or_code": book.isbn_or_code,
            "title": book.title,
            "status": "ok",
            "before_total": book.total_copies,
            "before_available": book.available_copies,
            "after_total": payload.get("total_copies", book.total_copies),
            "after_available": payload.get("available_copies", book.available_copies),
            "on_loan_count": on_loan_count,
            "ready_holds_count": ready_holds_count,
            "changes": change_preview,
            "field_diffs": field_diffs,
            "error": None,
        })

    if not dry_run:
        if errors:
            raise ValidationError({
                "detail": "Bulk update aborted because one or more books failed validation.",
                "row_errors": errors,
                "rows": rows,
            })
        for bid in unique_ids:
            book = books_by_id[bid]
            payload = _build_bulk_book_payload(book, updates, adjust_available_by_delta)
            for ref_field, resolved in resolved_refs.items():
                payload[ref_field] = resolved
            save_catalogue_book(
                school=school,
                branch=branch,
                actor=actor,
                data=payload,
                book_id=book.id,
            )
            updated_count += 1

        record_audit_event(
            school_id=school.id,
            tenant_id=getattr(school, "tenant_id", None),
            actor_user_id=actor,
            actor_name=actor_name or "System",
            actor_role_label=actor_role_label,
            category=AuditEvent.Category.SETTINGS,
            action="LIBRARY_BOOKS_BULK_UPDATED",
            target_type="LibraryBookSummary",
            target_id=str(unique_ids[0]),
            ip_address=ip_address,
            status=AuditEvent.Status.SUCCESS,
            metadata={
                "updated_count": updated_count,
                "fields": sorted(updates.keys()),
            },
        )

    valid_count = sum(1 for r in rows if r["status"] == "ok")
    invalid_count = len(rows) - valid_count
    return {
        "dry_run": dry_run,
        "total_count": len(rows),
        "valid_count": valid_count,
        "invalid_count": invalid_count,
        "updated_count": updated_count,
        "rows": rows,
    }


def _recompute_verification_totals(session: BookVerificationSession):
    agg = session.items.aggregate(
        expected_titles=Count("id"),
        expected_copies=Sum("expected_copies"),
        counted_copies=Sum("counted_copies"),
        missing_copies=Sum("missing_copies"),
        damaged_copies=Sum("damaged_copies"),
    )
    session.expected_titles = agg["expected_titles"] or 0
    session.expected_copies = agg["expected_copies"] or 0
    session.counted_copies = agg["counted_copies"] or 0
    session.missing_copies = agg["missing_copies"] or 0
    session.damaged_copies = agg["damaged_copies"] or 0
    session.save(
        update_fields=[
            "expected_titles",
            "expected_copies",
            "counted_copies",
            "missing_copies",
            "damaged_copies",
            "updated_at",
        ]
    )


@transaction.atomic
def create_verification_session(*, school, branch, actor, title, session_code="", notes=""):
    cleaned_code = (session_code or "").strip()
    if not cleaned_code:
        count = BookVerificationSession.objects.filter(school=school, branch=branch).count() + 1
        cleaned_code = f"VER-{timezone.localdate().strftime('%Y%m%d')}-{count:03d}"

    if BookVerificationSession.objects.filter(school=school, branch=branch, session_code=cleaned_code).exists():
        raise ValidationError({"session_code": "A verification session with this code already exists."})

    session = BookVerificationSession.objects.create(
        school=school,
        branch=branch,
        session_code=cleaned_code,
        title=(title or "Physical Stock Verification").strip()[:160],
        notes=(notes or "").strip()[:255],
        status=BookVerificationSession.Status.IN_PROGRESS,
        created_by_id=actor,
        updated_by_id=actor,
    )
    books = list(LibraryBookSummary.objects.filter(school=school, branch=branch).order_by("title"))
    items = [
        BookVerificationItem(
            school=school,
            branch=branch,
            session=session,
            book=book,
            expected_copies=book.total_copies,
            counted_copies=0,
            missing_copies=0,
            damaged_copies=0,
            status=BookVerificationItem.Status.PENDING,
            created_by_id=actor,
            updated_by_id=actor,
        )
        for book in books
    ]
    if items:
        BookVerificationItem.objects.bulk_create(items)
    _recompute_verification_totals(session)
    return session


@transaction.atomic
def record_verification_item(
    *,
    school,
    branch,
    actor,
    session_id,
    book_id=None,
    isbn_or_code="",
    counted_copies=None,
    missing_copies=0,
    damaged_copies=0,
    status=None,
    notes="",
):
    session = get_object_or_404(
        BookVerificationSession.objects.filter(school=school, branch=branch).select_for_update(),
        pk=session_id,
    )
    if session.status == BookVerificationSession.Status.COMPLETED:
        raise ValidationError("Completed verification sessions are locked and cannot be modified.")

    items_qs = BookVerificationItem.objects.filter(session=session, school=school, branch=branch).select_related("book")
    if book_id:
        item = get_object_or_404(items_qs.select_for_update(), book_id=book_id)
    elif (isbn_or_code or "").strip():
        item = items_qs.select_for_update().filter(book__isbn_or_code__iexact=isbn_or_code.strip()).first()
        if not item:
            raise ValidationError({"isbn_or_code": "No book in this verification session matches that barcode/ISBN."})
    else:
        raise ValidationError({"book_id": "Provide either book_id or isbn_or_code."})

    expected = item.expected_copies
    counted = expected if counted_copies is None else max(0, int(counted_copies))
    missing = max(0, int(missing_copies or 0))
    damaged = max(0, int(damaged_copies or 0))

    if status is None or status == "":
        if damaged > 0:
            resolved_status = BookVerificationItem.Status.DAMAGED
        elif counted == 0 and missing >= expected and expected > 0:
            resolved_status = BookVerificationItem.Status.MISSING
        elif counted == expected and missing == 0:
            resolved_status = BookVerificationItem.Status.VERIFIED
        else:
            resolved_status = BookVerificationItem.Status.DISCREPANCY
    else:
        resolved_status = status

    item.counted_copies = counted
    item.missing_copies = missing
    item.damaged_copies = damaged
    item.status = resolved_status
    item.notes = (notes or "").strip()[:255]
    item.scanned_at = timezone.now()
    item.verified_by_id = actor
    item.updated_by_id = actor
    item.save(
        update_fields=[
            "counted_copies",
            "missing_copies",
            "damaged_copies",
            "status",
            "notes",
            "scanned_at",
            "verified_by_id",
            "updated_by_id",
            "updated_at",
        ]
    )
    _recompute_verification_totals(session)
    return session, item


@transaction.atomic
def complete_verification_session(
    *,
    school,
    branch,
    actor,
    session_id,
    actor_name="System",
    actor_role_label="",
    ip_address=None,
):
    session = get_object_or_404(
        BookVerificationSession.objects.filter(school=school, branch=branch).select_for_update(),
        pk=session_id,
    )
    if session.status == BookVerificationSession.Status.COMPLETED:
        raise ValidationError("Verification session is already completed.")
    _recompute_verification_totals(session)
    session.status = BookVerificationSession.Status.COMPLETED
    session.completed_at = timezone.now()
    session.updated_by_id = actor
    session.save(update_fields=["status", "completed_at", "updated_by_id", "updated_at"])

    record_audit_event(
        school_id=school.id,
        tenant_id=getattr(school, "tenant_id", None),
        actor_user_id=actor,
        actor_name=actor_name or "System",
        actor_role_label=actor_role_label,
        category=AuditEvent.Category.SETTINGS,
        action="LIBRARY_VERIFICATION_COMPLETED",
        target_type="BookVerificationSession",
        target_id=str(session.id),
        ip_address=ip_address,
        status=AuditEvent.Status.SUCCESS,
        metadata={
            "session_code": session.session_code,
            "expected_copies": session.expected_copies,
            "counted_copies": session.counted_copies,
            "missing_copies": session.missing_copies,
            "damaged_copies": session.damaged_copies,
        },
    )
    return session


# ---------------------------------------------------------------------------
# Reports & Members List
# ---------------------------------------------------------------------------

def _apply_book_filters(qs, params, prefix=""):
    """Apply shared multi-filter combination params to a book or loan queryset."""
    p = f"{prefix}__" if prefix else ""
    q = (params.get("q") or "").strip()
    if q:
        q_filter = (
            Q(**{f"{p}title__icontains": q})
            | Q(**{f"{p}isbn_or_code__icontains": q})
            | Q(**{f"{p}author__icontains": q})
            | Q(**{f"{p}accession_number__icontains": q})
        )
        if prefix:
            q_filter |= Q(student__full_name__icontains=q) | Q(student__admission_number__icontains=q)
        qs = qs.filter(q_filter)

    category = (params.get("category") or "").strip()
    if category:
        qs = qs.filter(**{f"{p}category__iexact": category})

    author_text = (params.get("author") or "").strip()
    if author_text:
        qs = qs.filter(**{f"{p}author__icontains": author_text})

    for ref_param in (
        "author_ref",
        "publisher_ref",
        "distributor_ref",
        "classification_ref",
        "language_ref",
        "rack_shelf_ref",
    ):
        val = (params.get(ref_param) or "").strip()
        if val:
            qs = qs.filter(**{f"{p}{ref_param}_id": val})
    return qs


def _serialize_book_report_row(book: LibraryBookSummary) -> dict:
    on_loan = getattr(book, "on_loan_count", 0) or 0
    ready_holds = getattr(book, "ready_holds_count", 0) or 0
    waiting_holds = getattr(book, "waiting_holds_count", 0) or 0
    if book.available_copies == 0:
        stock_status = "out_of_stock"
    elif book.available_copies <= 2:
        stock_status = "low_stock"
    elif ready_holds > 0:
        stock_status = "reserved"
    else:
        stock_status = "available"
    rack_label = (
        f"{book.rack_shelf_ref.rack_code}/{book.rack_shelf_ref.shelf_code}"
        if book.rack_shelf_ref_id
        else ""
    )
    return {
        "id": str(book.id),
        "isbn_or_code": book.isbn_or_code,
        "accession_number": book.accession_number,
        "title": book.title,
        "author": book.author_ref.name if book.author_ref_id else book.author,
        "category": book.category,
        "publisher": book.publisher_ref.name if book.publisher_ref_id else "",
        "distributor": book.distributor_ref.name if book.distributor_ref_id else "",
        "classification": (
            f"{book.classification_ref.code} - {book.classification_ref.name}"
            if book.classification_ref_id
            else ""
        ),
        "language": book.language_ref.name if book.language_ref_id else "",
        "rack_shelf": rack_label,
        "edition": book.edition,
        "publication_year": book.publication_year,
        "total_copies": book.total_copies,
        "available_copies": book.available_copies,
        "on_loan_count": on_loan,
        "ready_holds_count": ready_holds,
        "waiting_holds_count": waiting_holds,
        "stock_status": stock_status,
        "created_at": book.created_at.isoformat() if book.created_at else None,
    }


def build_book_status_report(*, school, branch, params) -> dict:
    branch_id = getattr(branch, "id", None)
    qs = (
        LibraryBookSummary.objects.for_school(school.id)
        .for_branch(branch_id)
        .select_related(
            "author_ref",
            "publisher_ref",
            "distributor_ref",
            "classification_ref",
            "language_ref",
            "rack_shelf_ref",
        )
        .annotate(
            on_loan_count=Count("loans", filter=Q(loans__returned_at__isnull=True), distinct=True),
            ready_holds_count=Count("holds", filter=Q(holds__status=BookHold.Status.READY), distinct=True),
            waiting_holds_count=Count("holds", filter=Q(holds__status=BookHold.Status.WAITING), distinct=True),
        )
    )
    qs = _apply_book_filters(qs, params)
    availability = (params.get("availability") or "").strip().lower()
    if availability == "available":
        qs = qs.filter(available_copies__gt=0)
    elif availability == "out":
        qs = qs.filter(available_copies=0)
    elif availability == "low":
        qs = qs.filter(available_copies__gt=0, available_copies__lte=2)
    elif availability == "reserved":
        qs = qs.filter(Q(ready_holds_count__gt=0) | Q(waiting_holds_count__gt=0))

    rows = [_serialize_book_report_row(b) for b in qs.order_by("title")]
    summary = {
        "titles": len(rows),
        "total_copies": sum(r["total_copies"] for r in rows),
        "available_copies": sum(r["available_copies"] for r in rows),
        "on_loan_count": sum(r["on_loan_count"] for r in rows),
        "ready_holds_count": sum(r["ready_holds_count"] for r in rows),
        "waiting_holds_count": sum(r["waiting_holds_count"] for r in rows),
        "out_of_stock_titles": sum(1 for r in rows if r["available_copies"] == 0),
    }
    return {"results": rows, "summary": summary}


def build_book_combination_report(*, school, branch, params) -> dict:
    branch_id = getattr(branch, "id", None)
    qs = (
        LibraryBookSummary.objects.for_school(school.id)
        .for_branch(branch_id)
        .select_related(
            "author_ref",
            "publisher_ref",
            "distributor_ref",
            "classification_ref",
            "language_ref",
            "rack_shelf_ref",
        )
        .annotate(
            on_loan_count=Count("loans", filter=Q(loans__returned_at__isnull=True), distinct=True),
            ready_holds_count=Count("holds", filter=Q(holds__status=BookHold.Status.READY), distinct=True),
            waiting_holds_count=Count("holds", filter=Q(holds__status=BookHold.Status.WAITING), distinct=True),
        )
    )
    qs = _apply_book_filters(qs, params)
    date_from = (params.get("date_from") or "").strip()
    date_to = (params.get("date_to") or "").strip()
    if date_from:
        qs = qs.filter(created_at__date__gte=date_from)
    if date_to:
        qs = qs.filter(created_at__date__lte=date_to)
    min_copies = (params.get("min_copies") or "").strip()
    max_copies = (params.get("max_copies") or "").strip()
    if min_copies.isdigit():
        qs = qs.filter(total_copies__gte=int(min_copies))
    if max_copies.isdigit():
        qs = qs.filter(total_copies__lte=int(max_copies))

    rows = [_serialize_book_report_row(b) for b in qs.order_by("title")]
    summary = {
        "titles": len(rows),
        "total_copies": sum(r["total_copies"] for r in rows),
        "available_copies": sum(r["available_copies"] for r in rows),
        "on_loan_count": sum(r["on_loan_count"] for r in rows),
    }
    return {"results": rows, "summary": summary}


def _serialize_loan_report_row(loan: BookLoan, today) -> dict:
    book = loan.book
    fine = None
    try:
        fine = loan.fine
    except LibraryFine.DoesNotExist:
        fine = None
    is_overdue = loan.returned_at is None and loan.due_date < today
    if loan.returned_at:
        loan_status = "returned"
    elif is_overdue:
        loan_status = "overdue"
    else:
        loan_status = "active"
    return {
        "id": str(loan.id),
        "book_id": str(book.id),
        "isbn_or_code": book.isbn_or_code,
        "title": book.title,
        "author": book.author_ref.name if book.author_ref_id else book.author,
        "category": book.category,
        "publisher": book.publisher_ref.name if book.publisher_ref_id else "",
        "classification": (
            f"{book.classification_ref.code} - {book.classification_ref.name}"
            if book.classification_ref_id
            else ""
        ),
        "language": book.language_ref.name if book.language_ref_id else "",
        "rack_shelf": (
            f"{book.rack_shelf_ref.rack_code}/{book.rack_shelf_ref.shelf_code}"
            if book.rack_shelf_ref_id
            else ""
        ),
        "admission_number": loan.student.admission_number,
        "student_name": loan.student.full_name,
        "issued_on": loan.issued_on.isoformat() if loan.issued_on else None,
        "due_date": loan.due_date.isoformat() if loan.due_date else None,
        "returned_at": loan.returned_at.isoformat() if loan.returned_at else None,
        "renewals_count": loan.renewals_count,
        "status": loan_status,
        "fine_amount_inr": str(fine.amount_inr) if fine else "0.00",
        "fine_status": fine.status if fine else "none",
        "overdue_days": fine.overdue_days if fine else (max((today - loan.due_date).days, 0) if is_overdue else 0),
    }


def build_issue_combination_report(*, school, branch, params) -> dict:
    branch_id = getattr(branch, "id", None)
    today = timezone.localdate()
    qs = (
        BookLoan.objects.for_school(school.id)
        .for_branch(branch_id)
        .select_related(
            "student",
            "book",
            "book__author_ref",
            "book__publisher_ref",
            "book__classification_ref",
            "book__language_ref",
            "book__rack_shelf_ref",
            "fine",
        )
    )
    qs = _apply_book_filters(qs, params, prefix="book")
    borrower = (params.get("borrower") or "").strip()
    if borrower:
        qs = qs.filter(Q(student__full_name__icontains=borrower) | Q(student__admission_number__icontains=borrower))
    date_from = (params.get("date_from") or "").strip()
    date_to = (params.get("date_to") or "").strip()
    if date_from:
        qs = qs.filter(issued_on__gte=date_from)
    if date_to:
        qs = qs.filter(issued_on__lte=date_to)
    status = (params.get("status") or "").strip().lower()
    if status == "active":
        qs = qs.filter(returned_at__isnull=True)
    elif status == "overdue":
        qs = qs.filter(returned_at__isnull=True, due_date__lt=today)
    elif status == "returned":
        qs = qs.filter(returned_at__isnull=False)

    rows = [_serialize_loan_report_row(l, today) for l in qs.order_by("-issued_on", "-created_at")]
    summary = {
        "total_issues": len(rows),
        "active_count": sum(1 for r in rows if r["status"] in ("active", "overdue")),
        "overdue_count": sum(1 for r in rows if r["status"] == "overdue"),
        "returned_count": sum(1 for r in rows if r["status"] == "returned"),
    }
    return {"results": rows, "summary": summary}


def build_return_combination_report(*, school, branch, params) -> dict:
    branch_id = getattr(branch, "id", None)
    today = timezone.localdate()
    qs = (
        BookLoan.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(returned_at__isnull=False)
        .select_related(
            "student",
            "book",
            "book__author_ref",
            "book__publisher_ref",
            "book__classification_ref",
            "book__language_ref",
            "book__rack_shelf_ref",
            "fine",
        )
    )
    qs = _apply_book_filters(qs, params, prefix="book")
    borrower = (params.get("borrower") or "").strip()
    if borrower:
        qs = qs.filter(Q(student__full_name__icontains=borrower) | Q(student__admission_number__icontains=borrower))
    date_from = (params.get("date_from") or "").strip()
    date_to = (params.get("date_to") or "").strip()
    if date_from:
        qs = qs.filter(returned_at__date__gte=date_from)
    if date_to:
        qs = qs.filter(returned_at__date__lte=date_to)
    has_fine = (params.get("has_fine") or "").strip().lower()
    if has_fine == "yes":
        qs = qs.filter(fine__isnull=False)
    elif has_fine == "no":
        qs = qs.filter(fine__isnull=True)
    fine_status = (params.get("fine_status") or "").strip().lower()
    if fine_status in {c[0] for c in LibraryFine.Status.choices}:
        qs = qs.filter(fine__status=fine_status)

    rows = [_serialize_loan_report_row(l, today) for l in qs.order_by("-returned_at")]
    total_fines = sum((Decimal(r["fine_amount_inr"]) for r in rows), Decimal("0.00"))
    summary = {
        "total_returns": len(rows),
        "with_fine_count": sum(1 for r in rows if r["fine_status"] != "none"),
        "on_time_count": sum(1 for r in rows if r["fine_status"] == "none"),
        "total_fine_amount_inr": f"{total_fines:.2f}",
    }
    return {"results": rows, "summary": summary}


def build_library_members_list(*, school, branch, params) -> dict:
    branch_id = getattr(branch, "id", None)
    today = timezone.localdate()
    member_type = (params.get("member_type") or "all").strip().lower()
    q = (params.get("q") or "").strip()
    has_overdue_filter = (params.get("has_overdue") or "").strip().lower()
    has_fines_filter = (params.get("has_fines") or "").strip().lower()

    policies = {
        p.borrower_type: p
        for p in LibraryMemberPolicy.objects.filter(school=school, branch=branch, is_active=True)
    }
    stu_policy = policies.get(LibraryMemberPolicy.BorrowerType.STUDENT)
    staff_policy = policies.get(LibraryMemberPolicy.BorrowerType.STAFF)

    def _policy_dict(pol, default_max):
        if pol:
            return {
                "policy_max_books": pol.max_books,
                "policy_loan_days": pol.loan_days,
                "policy_max_renewals": pol.max_renewals,
                "policy_fine_per_day_inr": f"{pol.fine_per_day_inr:.2f}",
                "policy_grace_days": pol.grace_days,
            }
        return {
            "policy_max_books": default_max,
            "policy_loan_days": DEFAULT_LOAN_DAYS,
            "policy_max_renewals": MAX_LOAN_RENEWALS,
            "policy_fine_per_day_inr": f"{DEFAULT_DAILY_FINE_INR:.2f}",
            "policy_grace_days": 0,
        }

    stu_pol_data = _policy_dict(stu_policy, 3)
    staff_pol_data = _policy_dict(staff_policy, 5)
    rows = []

    if member_type in ("all", "student", ""):
        loan_agg = {
            row["student_id"]: row
            for row in BookLoan.objects.for_school(school.id)
            .for_branch(branch_id)
            .filter(returned_at__isnull=True)
            .values("student_id")
            .annotate(
                active_loans=Count("id"),
                overdue_loans=Count("id", filter=Q(due_date__lt=today)),
            )
        }
        fine_agg = {
            row["student_id"]: row
            for row in LibraryFine.objects.for_school(school.id)
            .for_branch(branch_id)
            .filter(status=LibraryFine.Status.UNPAID)
            .values("student_id")
            .annotate(
                unpaid_count=Count("id"),
                unpaid_sum=Sum("amount_inr"),
            )
        }
        stu_qs = Student.objects.for_school(school.id).for_branch(branch_id).filter(
            status=Student.Status.ACTIVE, deleted_at__isnull=True
        )
        if q:
            stu_qs = stu_qs.filter(
                Q(full_name__icontains=q)
                | Q(admission_number__icontains=q)
                | Q(class_section_label__icontains=q)
            )
        for s in stu_qs.order_by("full_name"):
            l_info = loan_agg.get(s.id, {})
            f_info = fine_agg.get(s.id, {})
            active_c = l_info.get("active_loans", 0) or 0
            overdue_c = l_info.get("overdue_loans", 0) or 0
            unpaid_c = f_info.get("unpaid_count", 0) or 0
            unpaid_sum = f_info.get("unpaid_sum") or Decimal("0.00")
            rows.append({
                "member_id": str(s.id),
                "member_type": "student",
                "code": s.admission_number,
                "full_name": s.full_name,
                "group_label": s.class_section_label or "Student",
                "active_loans_count": active_c,
                "overdue_count": overdue_c,
                "unpaid_fines_count": unpaid_c,
                "unpaid_fines_inr": f"{unpaid_sum:.2f}",
                **stu_pol_data,
            })

    if member_type in ("all", "staff", ""):
        staff_qs = StaffProfile.objects.for_school(school.id).for_branch(branch_id).filter(
            deleted_at__isnull=True,
            employment_status__in=[
                StaffProfile.EmploymentStatus.ACTIVE,
                StaffProfile.EmploymentStatus.PROBATION,
                StaffProfile.EmploymentStatus.ON_LEAVE,
            ],
        )
        if q:
            staff_qs = staff_qs.filter(
                Q(full_name__icontains=q)
                | Q(employee_code__icontains=q)
                | Q(department_name__icontains=q)
            )
        for st in staff_qs.order_by("full_name"):
            rows.append({
                "member_id": str(st.id),
                "member_type": "staff",
                "code": st.employee_code,
                "full_name": st.full_name,
                "group_label": st.department_name or st.designation_title or "Staff",
                "active_loans_count": 0,
                "overdue_count": 0,
                "unpaid_fines_count": 0,
                "unpaid_fines_inr": "0.00",
                **staff_pol_data,
            })

    if has_overdue_filter == "true":
        rows = [r for r in rows if r["overdue_count"] > 0]
    elif has_overdue_filter == "false":
        rows = [r for r in rows if r["overdue_count"] == 0]

    if has_fines_filter == "true":
        rows = [r for r in rows if r["unpaid_fines_count"] > 0]
    elif has_fines_filter == "false":
        rows = [r for r in rows if r["unpaid_fines_count"] == 0]

    summary = {
        "total_members": len(rows),
        "students_count": sum(1 for r in rows if r["member_type"] == "student"),
        "staff_count": sum(1 for r in rows if r["member_type"] == "staff"),
        "with_active_loans": sum(1 for r in rows if r["active_loans_count"] > 0),
        "with_overdue": sum(1 for r in rows if r["overdue_count"] > 0),
        "total_unpaid_fines_inr": f"{sum((Decimal(r['unpaid_fines_inr']) for r in rows), Decimal('0.00')):.2f}",
    }
    return {"results": rows, "summary": summary}
