"""
VidyaFloww Library Catalog & Circulation Summary Models (Work Division #13)
"""

from decimal import Decimal

from django.db import models
from common.models import TenantScopedModel


class LibraryBookSummary(TenantScopedModel):
    isbn_or_code = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    author = models.CharField(max_length=150, default="NCERT")
    category = models.CharField(max_length=80, default="Academic Textbook")
    total_copies = models.PositiveSmallIntegerField(default=10)
    available_copies = models.PositiveSmallIntegerField(default=8)

    class Meta:
        db_table = "library_book_summary"
        ordering = ["title"]


class BookLoan(TenantScopedModel):
    book = models.ForeignKey(LibraryBookSummary, on_delete=models.PROTECT, related_name="loans")
    student = models.ForeignKey("students.Student", on_delete=models.PROTECT)
    issued_on = models.DateField(auto_now_add=True)
    due_date = models.DateField()
    returned_at = models.DateTimeField(null=True, blank=True)
    renewals_count = models.PositiveSmallIntegerField(default=0)
    last_renewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["book", "student"], condition=models.Q(returned_at__isnull=True),
                name="one_active_loan_per_student_book",
            )
        ]


class BookHold(TenantScopedModel):
    class Status(models.TextChoices):
        WAITING = "waiting", "Waiting"
        READY = "ready", "Ready"
        FULFILLED = "fulfilled", "Fulfilled"
        CANCELLED = "cancelled", "Cancelled"

    book = models.ForeignKey(LibraryBookSummary, on_delete=models.PROTECT, related_name="holds")
    student = models.ForeignKey("students.Student", on_delete=models.PROTECT, related_name="book_holds")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.WAITING, db_index=True)
    ready_at = models.DateTimeField(null=True, blank=True)
    fulfilled_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["book", "student"],
                condition=models.Q(status__in=["waiting", "ready"]),
                name="one_active_hold_per_student_book",
            )
        ]


class LibraryFine(TenantScopedModel):
    class Status(models.TextChoices):
        UNPAID = "unpaid", "Unpaid"
        PAID = "paid", "Paid"
        WAIVED = "waived", "Waived"

    loan = models.OneToOneField(
        BookLoan,
        on_delete=models.PROTECT,
        related_name="fine",
    )
    student = models.ForeignKey(
        "students.Student",
        on_delete=models.PROTECT,
        related_name="library_fines",
    )
    overdue_days = models.PositiveIntegerField(default=0)
    daily_rate_inr = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=Decimal("5.00"),
    )
    amount_inr = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.UNPAID,
        db_index=True,
    )
    paid_amount_inr = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    receipt_reference = models.CharField(max_length=80, blank=True, default="")
    settled_at = models.DateTimeField(null=True, blank=True)
    waiver_reason = models.CharField(max_length=255, blank=True, default="")
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "library_fine"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount_inr__gte=Decimal("0.00")),
                name="library_fine_amount_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(paid_amount_inr__gte=Decimal("0.00")),
                name="library_fine_paid_non_negative",
            ),
        ]
