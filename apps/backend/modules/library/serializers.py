"""
Serializers for Library Masters, Setup, Bulk Book Update, Stock Verification & Reports.
"""

from decimal import Decimal
from rest_framework import serializers

from .models import (
    BookVerificationItem,
    BookVerificationSession,
    LibraryAccession,
    LibraryAccessionSeries,
    LibraryAuthor,
    LibraryBarcodeSetup,
    LibraryClassification,
    LibraryDistributor,
    LibraryLanguage,
    LibraryMemberPolicy,
    LibraryPublisher,
    LibraryRackShelf,
)


class LibraryAuthorSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryAuthor
        fields = ["id", "code", "name", "nationality", "notes", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class LibraryPublisherSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryPublisher
        fields = ["id", "code", "name", "city", "website", "contact_email", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class LibraryDistributorSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryDistributor
        fields = ["id", "code", "name", "contact_person", "phone", "email", "city", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class LibraryClassificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryClassification
        fields = ["id", "code", "name", "description", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class LibraryLanguageSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryLanguage
        fields = ["id", "code", "name", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class LibraryRackShelfSerializer(serializers.ModelSerializer):
    label = serializers.SerializerMethodField()

    class Meta:
        model = LibraryRackShelf
        fields = [
            "id",
            "rack_code",
            "shelf_code",
            "label",
            "wing_or_floor",
            "capacity",
            "notes",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "label", "created_at", "updated_at"]

    def get_label(self, obj):
        return f"{obj.rack_code}/{obj.shelf_code}"


class LibraryAccessionSeriesSerializer(serializers.ModelSerializer):
    next_preview = serializers.SerializerMethodField()

    class Meta:
        model = LibraryAccessionSeries
        fields = [
            "id",
            "name",
            "prefix",
            "padding",
            "next_sequence",
            "next_preview",
            "description",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "next_preview", "created_at", "updated_at"]

    def get_next_preview(self, obj):
        return f"{obj.prefix}{str(obj.next_sequence).zfill(max(1, min(12, obj.padding)))}"


class LibraryAccessionSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="book.title", read_only=True, default="")
    book_isbn = serializers.CharField(source="book.isbn_or_code", read_only=True, default="")
    series_name = serializers.CharField(source="series.name", read_only=True, default="")

    class Meta:
        model = LibraryAccession
        fields = [
            "id",
            "series",
            "series_name",
            "prefix",
            "sequence_number",
            "accession_number",
            "book",
            "book_title",
            "book_isbn",
            "title_note",
            "acquired_on",
            "source",
            "cost_inr",
            "condition",
            "status",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "book_title", "book_isbn", "series_name", "created_at", "updated_at"]


class LibraryMemberPolicySerializer(serializers.ModelSerializer):
    borrower_type_label = serializers.CharField(source="get_borrower_type_display", read_only=True)

    class Meta:
        model = LibraryMemberPolicy
        fields = [
            "id",
            "borrower_type",
            "borrower_type_label",
            "max_books",
            "loan_days",
            "max_renewals",
            "fine_per_day_inr",
            "grace_days",
            "is_active",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "borrower_type_label", "created_at", "updated_at"]


class LibraryBarcodeSetupSerializer(serializers.ModelSerializer):
    preview = serializers.SerializerMethodField()

    class Meta:
        model = LibraryBarcodeSetup
        fields = [
            "id",
            "prefix",
            "format_pattern",
            "padding",
            "next_sequence",
            "include_school_code",
            "include_branch_code",
            "preview",
            "updated_at",
        ]
        read_only_fields = ["id", "preview", "updated_at"]

    def validate_padding(self, value):
        if value < 1 or value > 12:
            raise serializers.ValidationError("Padding must be between 1 and 12.")
        return value

    def validate_next_sequence(self, value):
        if value < 1:
            raise serializers.ValidationError("Next sequence must be at least 1.")
        return value

    def get_preview(self, obj):
        from .services import format_barcode_preview

        return format_barcode_preview(setup=obj, school=obj.school, branch=obj.branch)


class BulkBookUpdateFieldsSerializer(serializers.Serializer):
    author = serializers.CharField(max_length=150, required=False, allow_blank=True)
    category = serializers.CharField(max_length=80, required=False, allow_blank=True)
    edition = serializers.CharField(max_length=60, required=False, allow_blank=True)
    accession_number = serializers.CharField(max_length=60, required=False, allow_blank=True)
    publication_year = serializers.IntegerField(min_value=1400, max_value=2200, required=False, allow_null=True)
    pages = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    price_inr = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.00"), required=False, allow_null=True
    )
    total_copies = serializers.IntegerField(min_value=0, required=False)
    available_copies = serializers.IntegerField(min_value=0, required=False)
    author_ref = serializers.UUIDField(required=False, allow_null=True)
    publisher_ref = serializers.UUIDField(required=False, allow_null=True)
    distributor_ref = serializers.UUIDField(required=False, allow_null=True)
    classification_ref = serializers.UUIDField(required=False, allow_null=True)
    language_ref = serializers.UUIDField(required=False, allow_null=True)
    rack_shelf_ref = serializers.UUIDField(required=False, allow_null=True)


class BulkBookUpdateSerializer(serializers.Serializer):
    book_ids = serializers.ListField(
        child=serializers.UUIDField(),
        allow_empty=False,
        max_length=250,
    )
    updates = BulkBookUpdateFieldsSerializer()
    dry_run = serializers.BooleanField(default=True)
    adjust_available_by_delta = serializers.BooleanField(default=True)


class BookVerificationItemSerializer(serializers.ModelSerializer):
    title = serializers.CharField(source="book.title", read_only=True)
    isbn_or_code = serializers.CharField(source="book.isbn_or_code", read_only=True)
    category = serializers.CharField(source="book.category", read_only=True)
    author = serializers.CharField(source="book.author", read_only=True)
    rack_shelf = serializers.SerializerMethodField()
    variance = serializers.SerializerMethodField()

    class Meta:
        model = BookVerificationItem
        fields = [
            "id",
            "book",
            "isbn_or_code",
            "title",
            "author",
            "category",
            "rack_shelf",
            "expected_copies",
            "counted_copies",
            "missing_copies",
            "damaged_copies",
            "variance",
            "status",
            "scanned_at",
            "verified_by_id",
            "notes",
        ]

    def get_rack_shelf(self, obj):
        if obj.book.rack_shelf_ref_id:
            return f"{obj.book.rack_shelf_ref.rack_code}/{obj.book.rack_shelf_ref.shelf_code}"
        return ""

    def get_variance(self, obj):
        return obj.counted_copies - obj.expected_copies


class BookVerificationSessionSerializer(serializers.ModelSerializer):
    variance_copies = serializers.SerializerMethodField()
    verified_titles = serializers.SerializerMethodField()
    pending_titles = serializers.SerializerMethodField()

    class Meta:
        model = BookVerificationSession
        fields = [
            "id",
            "session_code",
            "title",
            "started_on",
            "completed_at",
            "status",
            "notes",
            "expected_titles",
            "verified_titles",
            "pending_titles",
            "expected_copies",
            "counted_copies",
            "missing_copies",
            "damaged_copies",
            "variance_copies",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "completed_at",
            "expected_titles",
            "verified_titles",
            "pending_titles",
            "expected_copies",
            "counted_copies",
            "missing_copies",
            "damaged_copies",
            "variance_copies",
            "created_at",
            "updated_at",
        ]

    def get_variance_copies(self, obj):
        return obj.counted_copies - obj.expected_copies

    def get_verified_titles(self, obj):
        return getattr(obj, "_verified_titles", None) if hasattr(obj, "_verified_titles") else obj.items.exclude(status=BookVerificationItem.Status.PENDING).count()

    def get_pending_titles(self, obj):
        return getattr(obj, "_pending_titles", None) if hasattr(obj, "_pending_titles") else obj.items.filter(status=BookVerificationItem.Status.PENDING).count()


class BookVerificationCreateSerializer(serializers.Serializer):
    session_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    title = serializers.CharField(max_length=160, default="Physical Stock Verification")
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class BookVerificationRecordSerializer(serializers.Serializer):
    book_id = serializers.UUIDField(required=False, allow_null=True)
    isbn_or_code = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    counted_copies = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    missing_copies = serializers.IntegerField(min_value=0, required=False, default=0)
    damaged_copies = serializers.IntegerField(min_value=0, required=False, default=0)
    status = serializers.ChoiceField(
        choices=[c[0] for c in BookVerificationItem.Status.choices],
        required=False,
        allow_blank=True,
    )
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
