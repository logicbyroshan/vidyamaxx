"""
VidyaFloww Library Catalog & Circulation Summary Models (Work Division #13)
"""

from decimal import Decimal

from django.db import models
from django.utils import timezone
from common.models import TenantScopedModel


class LibraryAuthor(TenantScopedModel):
    code = models.CharField(max_length=40, blank=True, default="")
    name = models.CharField(max_length=150)
    nationality = models.CharField(max_length=80, blank=True, default="")
    notes = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_author"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "name"],
                name="uq_library_author_school_branch_name",
            )
        ]

    def __str__(self):
        return self.name


class LibraryPublisher(TenantScopedModel):
    code = models.CharField(max_length=40, blank=True, default="")
    name = models.CharField(max_length=150)
    city = models.CharField(max_length=100, blank=True, default="")
    website = models.URLField(blank=True, default="")
    contact_email = models.EmailField(blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_publisher"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "name"],
                name="uq_library_publisher_school_branch_name",
            )
        ]

    def __str__(self):
        return self.name


class LibraryDistributor(TenantScopedModel):
    code = models.CharField(max_length=40, blank=True, default="")
    name = models.CharField(max_length=150)
    contact_person = models.CharField(max_length=120, blank=True, default="")
    phone = models.CharField(max_length=30, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    city = models.CharField(max_length=100, blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_distributor"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "name"],
                name="uq_library_distributor_school_branch_name",
            )
        ]

    def __str__(self):
        return self.name


class LibraryClassification(TenantScopedModel):
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=120)
    description = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_classification"
        ordering = ["code", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "code"],
                name="uq_library_classification_school_branch_code",
            )
        ]

    def __str__(self):
        return f"{self.code} - {self.name}"


class LibraryLanguage(TenantScopedModel):
    code = models.CharField(max_length=20)
    name = models.CharField(max_length=80)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_language"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "code"],
                name="uq_library_language_school_branch_code",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


class LibraryRackShelf(TenantScopedModel):
    rack_code = models.CharField(max_length=40)
    shelf_code = models.CharField(max_length=40)
    wing_or_floor = models.CharField(max_length=80, blank=True, default="")
    capacity = models.PositiveIntegerField(default=50)
    notes = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_rack_shelf"
        ordering = ["rack_code", "shelf_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "rack_code", "shelf_code"],
                name="uq_library_rack_shelf_school_branch_codes",
            )
        ]

    def __str__(self):
        return f"{self.rack_code}/{self.shelf_code}"


class LibraryAccessionSeries(TenantScopedModel):
    name = models.CharField(max_length=100, default="Main Register")
    prefix = models.CharField(max_length=20, default="ACC-")
    padding = models.PositiveSmallIntegerField(default=5)
    next_sequence = models.PositiveIntegerField(default=1)
    description = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_accession_series"
        ordering = ["prefix", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "prefix"],
                name="uq_library_accession_series_school_branch_prefix",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.prefix})"


class LibraryBookSummary(TenantScopedModel):
    isbn_or_code = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    author = models.CharField(max_length=150, default="NCERT")
    category = models.CharField(max_length=80, default="Academic Textbook")
    total_copies = models.PositiveSmallIntegerField(default=10)
    available_copies = models.PositiveSmallIntegerField(default=8)

    # Optional normalized master links & bibliographic metadata (backward-compatible)
    author_ref = models.ForeignKey(
        LibraryAuthor, on_delete=models.SET_NULL, null=True, blank=True, related_name="books"
    )
    publisher_ref = models.ForeignKey(
        LibraryPublisher, on_delete=models.SET_NULL, null=True, blank=True, related_name="books"
    )
    distributor_ref = models.ForeignKey(
        LibraryDistributor, on_delete=models.SET_NULL, null=True, blank=True, related_name="books"
    )
    classification_ref = models.ForeignKey(
        LibraryClassification, on_delete=models.SET_NULL, null=True, blank=True, related_name="books"
    )
    language_ref = models.ForeignKey(
        LibraryLanguage, on_delete=models.SET_NULL, null=True, blank=True, related_name="books"
    )
    rack_shelf_ref = models.ForeignKey(
        LibraryRackShelf, on_delete=models.SET_NULL, null=True, blank=True, related_name="books"
    )
    accession_number = models.CharField(max_length=60, blank=True, default="")
    edition = models.CharField(max_length=60, blank=True, default="")
    publication_year = models.PositiveSmallIntegerField(null=True, blank=True)
    pages = models.PositiveIntegerField(null=True, blank=True)
    price_inr = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    class Meta:
        db_table = "library_book_summary"
        ordering = ["title"]


class LibraryAccession(TenantScopedModel):
    class Condition(models.TextChoices):
        GOOD = "good", "Good"
        FAIR = "fair", "Fair"
        DAMAGED = "damaged", "Damaged"
        LOST = "lost", "Lost"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        WITHDRAWN = "withdrawn", "Withdrawn"
        LOST = "lost", "Lost"

    series = models.ForeignKey(
        LibraryAccessionSeries, on_delete=models.SET_NULL, null=True, blank=True, related_name="entries"
    )
    prefix = models.CharField(max_length=20, blank=True, default="ACC-")
    sequence_number = models.PositiveIntegerField(null=True, blank=True)
    accession_number = models.CharField(max_length=60)
    book = models.ForeignKey(
        LibraryBookSummary, on_delete=models.SET_NULL, null=True, blank=True, related_name="accession_entries"
    )
    title_note = models.CharField(max_length=200, blank=True, default="")
    acquired_on = models.DateField(default=timezone.localdate)
    source = models.CharField(max_length=120, blank=True, default="Purchase")
    cost_inr = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    condition = models.CharField(max_length=20, choices=Condition.choices, default=Condition.GOOD)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "library_accession"
        ordering = ["-acquired_on", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "accession_number"],
                name="uq_library_accession_school_branch_number",
            )
        ]

    def __str__(self):
        return self.accession_number


class LibraryMemberPolicy(TenantScopedModel):
    class BorrowerType(models.TextChoices):
        STUDENT = "student", "Student"
        STAFF = "staff", "Staff"

    borrower_type = models.CharField(max_length=20, choices=BorrowerType.choices)
    max_books = models.PositiveSmallIntegerField(default=3)
    loan_days = models.PositiveSmallIntegerField(default=14)
    max_renewals = models.PositiveSmallIntegerField(default=2)
    fine_per_day_inr = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("5.00"))
    grace_days = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "library_member_policy"
        ordering = ["borrower_type"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "borrower_type"],
                name="uq_library_member_policy_school_branch_type",
            ),
            models.CheckConstraint(
                condition=models.Q(fine_per_day_inr__gte=Decimal("0.00")),
                name="library_member_policy_fine_non_negative",
            ),
        ]

    def __str__(self):
        return f"{self.get_borrower_type_display()} Policy"


class LibraryBarcodeSetup(TenantScopedModel):
    prefix = models.CharField(max_length=20, default="LIB")
    format_pattern = models.CharField(max_length=80, default="{PREFIX}-{SCHOOL}-{SEQ}")
    padding = models.PositiveSmallIntegerField(default=5)
    next_sequence = models.PositiveIntegerField(default=1)
    include_school_code = models.BooleanField(default=True)
    include_branch_code = models.BooleanField(default=False)

    class Meta:
        db_table = "library_barcode_setup"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch"],
                name="uq_library_barcode_setup_school_branch",
            )
        ]

    def __str__(self):
        return f"Barcode Setup ({self.prefix})"


class BookVerificationSession(TenantScopedModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        IN_PROGRESS = "in_progress", "In Progress"
        COMPLETED = "completed", "Completed"

    session_code = models.CharField(max_length=40)
    title = models.CharField(max_length=160)
    started_on = models.DateField(default=timezone.localdate)
    completed_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.IN_PROGRESS, db_index=True)
    notes = models.CharField(max_length=255, blank=True, default="")
    expected_titles = models.PositiveIntegerField(default=0)
    expected_copies = models.PositiveIntegerField(default=0)
    counted_copies = models.PositiveIntegerField(default=0)
    missing_copies = models.PositiveIntegerField(default=0)
    damaged_copies = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "library_verification_session"
        ordering = ["-started_on", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "branch", "session_code"],
                name="uq_library_verification_session_code",
            )
        ]

    def __str__(self):
        return f"{self.session_code} - {self.title}"


class BookVerificationItem(TenantScopedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        VERIFIED = "verified", "Verified"
        MISSING = "missing", "Missing"
        DAMAGED = "damaged", "Damaged"
        DISCREPANCY = "discrepancy", "Discrepancy"

    session = models.ForeignKey(
        BookVerificationSession, on_delete=models.CASCADE, related_name="items"
    )
    book = models.ForeignKey(
        LibraryBookSummary, on_delete=models.PROTECT, related_name="verification_items"
    )
    expected_copies = models.PositiveIntegerField(default=0)
    counted_copies = models.PositiveIntegerField(default=0)
    missing_copies = models.PositiveIntegerField(default=0)
    damaged_copies = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    scanned_at = models.DateTimeField(null=True, blank=True)
    verified_by_id = models.UUIDField(null=True, blank=True)
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "library_verification_item"
        ordering = ["book__title"]
        constraints = [
            models.UniqueConstraint(
                fields=["session", "book"],
                name="uq_library_verification_item_session_book",
            )
        ]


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
