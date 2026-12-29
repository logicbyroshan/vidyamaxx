import csv
from decimal import Decimal
import io
import uuid

from django.db import IntegrityError
from django.db.models import Count, Q, Sum
from django.db.models.deletion import ProtectedError
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    HasWorkDivisionAccess,
    effective_roles,
    evaluate_staff_responsibility,
    resolve_user_tenant_context,
)
from common.utils import get_client_ip
from core.permissions.models import WorkDivision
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
from .serializers import (
    BookVerificationCreateSerializer,
    BookVerificationItemSerializer,
    BookVerificationRecordSerializer,
    BookVerificationSessionSerializer,
    BulkBookUpdateSerializer,
    LibraryAccessionSerializer,
    LibraryAccessionSeriesSerializer,
    LibraryAuthorSerializer,
    LibraryBarcodeSetupSerializer,
    LibraryClassificationSerializer,
    LibraryDistributorSerializer,
    LibraryLanguageSerializer,
    LibraryMemberPolicySerializer,
    LibraryPublisherSerializer,
    LibraryRackShelfSerializer,
)
from .services import (
    ACTIVE_HOLD_STATUSES,
    DEFAULT_DAILY_FINE_INR,
    allocate_next_barcode,
    assess_fine,
    build_book_combination_report,
    build_book_status_report,
    build_issue_combination_report,
    build_library_members_list,
    build_return_combination_report,
    bulk_update_books,
    cancel_hold,
    complete_verification_session,
    create_verification_session,
    fulfill_hold,
    generate_next_accession_number,
    get_or_create_barcode_setup,
    issue_book,
    pay_fine,
    place_hold,
    record_verification_item,
    renew_loan,
    return_book,
    scan_barcode,
    search_books,
    waive_fine,
)


class IssueSerializer(serializers.Serializer):
    book = serializers.UUIDField()
    admission_number = serializers.CharField(max_length=50)
    due_date = serializers.DateField()

    def validate_due_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("Due date cannot be in the past.")
        return value


class RenewSerializer(serializers.Serializer):
    due_date = serializers.DateField(required=False, allow_null=True)


class LoanSerializer(serializers.ModelSerializer):
    title = serializers.CharField(source="book.title")
    isbn_or_code = serializers.CharField(source="book.isbn_or_code")
    admission_number = serializers.CharField(source="student.admission_number")
    student_name = serializers.CharField(source="student.full_name")
    fine_id = serializers.SerializerMethodField()
    fine_amount_inr = serializers.SerializerMethodField()
    fine_status = serializers.SerializerMethodField()
    fine_overdue_days = serializers.SerializerMethodField()

    class Meta:
        model = BookLoan
        fields = [
            "id",
            "book",
            "title",
            "isbn_or_code",
            "admission_number",
            "student_name",
            "issued_on",
            "due_date",
            "returned_at",
            "renewals_count",
            "last_renewed_at",
            "fine_id",
            "fine_amount_inr",
            "fine_status",
            "fine_overdue_days",
        ]

    @staticmethod
    def _get_fine(obj):
        try:
            return obj.fine
        except LibraryFine.DoesNotExist:
            return None

    def get_fine_id(self, obj):
        fine = self._get_fine(obj)
        return str(fine.id) if fine else None

    def get_fine_amount_inr(self, obj):
        fine = self._get_fine(obj)
        return str(fine.amount_inr) if fine else None

    def get_fine_status(self, obj):
        fine = self._get_fine(obj)
        return fine.status if fine else None

    def get_fine_overdue_days(self, obj):
        fine = self._get_fine(obj)
        return fine.overdue_days if fine else None


class ReturnSerializer(serializers.Serializer):
    daily_rate_inr = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=Decimal("0.01"),
        required=False,
        default=DEFAULT_DAILY_FINE_INR,
    )


class FineSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="loan.book.title")
    isbn_or_code = serializers.CharField(source="loan.book.isbn_or_code")
    student_name = serializers.CharField(source="student.full_name")
    admission_number = serializers.CharField(source="student.admission_number")
    due_date = serializers.DateField(source="loan.due_date")
    returned_at = serializers.DateTimeField(source="loan.returned_at")

    class Meta:
        model = LibraryFine
        fields = [
            "id",
            "loan",
            "book_title",
            "isbn_or_code",
            "student",
            "student_name",
            "admission_number",
            "due_date",
            "returned_at",
            "overdue_days",
            "daily_rate_inr",
            "amount_inr",
            "status",
            "paid_amount_inr",
            "receipt_reference",
            "settled_at",
            "waiver_reason",
            "notes",
            "created_at",
        ]


class FineAssessSerializer(serializers.Serializer):
    loan = serializers.UUIDField()
    daily_rate_inr = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=Decimal("0.01"),
        required=False,
        default=DEFAULT_DAILY_FINE_INR,
    )
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class FinePaySerializer(serializers.Serializer):
    receipt_reference = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class FineWaiveSerializer(serializers.Serializer):
    waiver_reason = serializers.CharField(max_length=255)
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    def validate_waiver_reason(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Waiver reason is required.")
        return cleaned


class BarcodeScanSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=50)
    mode = serializers.ChoiceField(choices=["lookup", "issue", "return"], default="lookup")
    admission_number = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    due_date = serializers.DateField(required=False, allow_null=True)
    loan_id = serializers.UUIDField(required=False, allow_null=True)
    daily_rate_inr = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=Decimal("0.01"),
        required=False,
        default=DEFAULT_DAILY_FINE_INR,
    )


class HoldCreateSerializer(serializers.Serializer):
    book = serializers.UUIDField()
    admission_number = serializers.CharField(max_length=50)


class HoldSerializer(serializers.ModelSerializer):
    title = serializers.CharField(source="book.title")
    isbn_or_code = serializers.CharField(source="book.isbn_or_code")
    available_copies = serializers.IntegerField(source="book.available_copies")
    admission_number = serializers.CharField(source="student.admission_number")
    student_name = serializers.CharField(source="student.full_name")
    queue_position = serializers.SerializerMethodField()

    class Meta:
        model = BookHold
        fields = [
            "id",
            "book",
            "title",
            "isbn_or_code",
            "available_copies",
            "admission_number",
            "student_name",
            "status",
            "queue_position",
            "created_at",
            "ready_at",
            "fulfilled_at",
            "cancelled_at",
        ]

    def get_queue_position(self, obj):
        if obj.status not in ACTIVE_HOLD_STATUSES:
            return None
        position_map = self.context.get("position_map")
        if position_map is not None:
            return position_map.get(obj.id)
        return (
            BookHold.objects.for_school(obj.school_id)
            .for_branch(obj.branch_id)
            .filter(book_id=obj.book_id, status__in=ACTIVE_HOLD_STATUSES, created_at__lte=obj.created_at)
            .count()
        )


class BookSearchSerializer(serializers.ModelSerializer):
    active_holds_count = serializers.IntegerField(read_only=True, default=0)
    publisher_name = serializers.CharField(source="publisher_ref.name", read_only=True, default="")
    distributor_name = serializers.CharField(source="distributor_ref.name", read_only=True, default="")
    classification_label = serializers.SerializerMethodField()
    language_name = serializers.CharField(source="language_ref.name", read_only=True, default="")
    rack_shelf_label = serializers.SerializerMethodField()

    class Meta:
        model = LibraryBookSummary
        fields = [
            "id",
            "isbn_or_code",
            "title",
            "author",
            "category",
            "total_copies",
            "available_copies",
            "active_holds_count",
            "author_ref",
            "publisher_ref",
            "publisher_name",
            "distributor_ref",
            "distributor_name",
            "classification_ref",
            "classification_label",
            "language_ref",
            "language_name",
            "rack_shelf_ref",
            "rack_shelf_label",
            "accession_number",
            "edition",
            "publication_year",
            "pages",
            "price_inr",
        ]

    def get_classification_label(self, obj):
        if obj.classification_ref_id:
            return f"{obj.classification_ref.code} - {obj.classification_ref.name}"
        return ""

    def get_rack_shelf_label(self, obj):
        if obj.rack_shelf_ref_id:
            return f"{obj.rack_shelf_ref.rack_code}/{obj.rack_shelf_ref.shelf_code}"
        return ""


class LoansView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = IssueSerializer

    def get(self, request):
        loans = BookLoan.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
        q = (request.query_params.get("q") or "").strip()
        if q:
            loans = loans.filter(
                Q(book__title__icontains=q)
                | Q(book__isbn_or_code__icontains=q)
                | Q(student__full_name__icontains=q)
                | Q(student__admission_number__icontains=q)
            )
        return Response({"results": LoanSerializer(loans.select_related("student", "book", "fine"), many=True).data})

    def post(self, request):
        serializer = IssueSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        loan = issue_book(school=request.school, branch=request.branch, actor=request.user.pk, **serializer.validated_data)
        return Response({"data": LoanSerializer(loan).data}, status=201)


class ReturnView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = ReturnSerializer

    def post(self, request, pk):
        serializer = ReturnSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        loan = return_book(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            pk=pk,
            daily_rate_inr=serializer.validated_data["daily_rate_inr"],
        )
        fine = LibraryFine.objects.select_related("loan", "loan__book", "student").filter(loan=loan).first()
        return Response(
            {
                "data": LoanSerializer(loan).data,
                "fine": FineSerializer(fine).data if fine else None,
            }
        )


class RenewView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = RenewSerializer

    def post(self, request, pk):
        serializer = RenewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        loan = renew_loan(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            pk=pk,
            due_date=serializer.validated_data.get("due_date"),
        )
        return Response({"data": LoanSerializer(loan).data})


class HoldsView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = HoldCreateSerializer

    def get(self, request):
        branch_id = getattr(request.branch, "id", None)
        holds = (
            BookHold.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("student", "book")
        )
        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter == "active":
            holds = holds.filter(status__in=ACTIVE_HOLD_STATUSES)
        elif status_filter in {c[0] for c in BookHold.Status.choices}:
            holds = holds.filter(status=status_filter)

        q = (request.query_params.get("q") or "").strip()
        if q:
            holds = holds.filter(
                Q(book__title__icontains=q)
                | Q(book__isbn_or_code__icontains=q)
                | Q(student__full_name__icontains=q)
                | Q(student__admission_number__icontains=q)
            )

        active_rows = (
            BookHold.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(status__in=ACTIVE_HOLD_STATUSES)
            .order_by("book_id", "created_at")
            .values_list("id", "book_id")
        )
        position_map = {}
        counters = {}
        for hold_id, book_id in active_rows:
            counters[book_id] = counters.get(book_id, 0) + 1
            position_map[hold_id] = counters[book_id]

        return Response(
            {"results": HoldSerializer(holds, many=True, context={"position_map": position_map}).data}
        )

    def post(self, request):
        serializer = HoldCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hold = place_hold(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            **serializer.validated_data,
        )
        return Response({"data": HoldSerializer(hold).data}, status=201)


class HoldCancelView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = HoldSerializer

    def post(self, request, pk):
        hold = cancel_hold(school=request.school, branch=request.branch, actor=request.user.pk, pk=pk)
        return Response({"data": HoldSerializer(hold).data})


class HoldFulfillView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = RenewSerializer

    def post(self, request, pk):
        serializer = RenewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hold, loan = fulfill_hold(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            pk=pk,
            due_date=serializer.validated_data.get("due_date"),
        )
        return Response({"data": HoldSerializer(hold).data, "loan": LoanSerializer(loan).data})


class BookSearchView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = BookSearchSerializer

    def get(self, request):
        q = request.query_params.get("q", "")
        books = search_books(school=request.school, branch=request.branch, query=q).annotate(
            active_holds_count=Count("holds", filter=Q(holds__status__in=ACTIVE_HOLD_STATUSES))
        )
        return Response({"results": BookSearchSerializer(books, many=True).data})


def _actor_role_label(request) -> str:
    membership = getattr(request, "membership", None)
    return str(getattr(membership, "user_type", "") or "")


def _format_inr(val) -> str:
    return f"{(val or Decimal('0.00')):.2f}"


class FinesView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = FineAssessSerializer

    def get(self, request):
        branch_id = getattr(request.branch, "id", None)
        base_qs = (
            LibraryFine.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("loan", "loan__book", "student")
        )

        totals = base_qs.aggregate(
            unpaid=Sum("amount_inr", filter=Q(status=LibraryFine.Status.UNPAID)),
            paid=Sum("paid_amount_inr", filter=Q(status=LibraryFine.Status.PAID)),
            waived=Sum("amount_inr", filter=Q(status=LibraryFine.Status.WAIVED)),
            unpaid_count=Count("id", filter=Q(status=LibraryFine.Status.UNPAID)),
            paid_count=Count("id", filter=Q(status=LibraryFine.Status.PAID)),
            waived_count=Count("id", filter=Q(status=LibraryFine.Status.WAIVED)),
        )

        qs = base_qs
        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter in {c[0] for c in LibraryFine.Status.choices}:
            qs = qs.filter(status=status_filter)

        student_param = (request.query_params.get("student") or "").strip()
        if student_param:
            try:
                student_uuid = uuid.UUID(student_param)
                qs = qs.filter(student_id=student_uuid)
            except ValueError:
                qs = qs.filter(student__admission_number__iexact=student_param)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(student__full_name__icontains=q)
                | Q(student__admission_number__icontains=q)
                | Q(loan__book__title__icontains=q)
                | Q(loan__book__isbn_or_code__icontains=q)
                | Q(receipt_reference__icontains=q)
            )

        total_unpaid = _format_inr(totals["unpaid"])
        total_paid = _format_inr(totals["paid"])
        total_waived = _format_inr(totals["waived"])
        counts = {
            "unpaid": totals["unpaid_count"] or 0,
            "paid": totals["paid_count"] or 0,
            "waived": totals["waived_count"] or 0,
        }
        counts["total"] = counts["unpaid"] + counts["paid"] + counts["waived"]

        return Response(
            {
                "results": FineSerializer(qs, many=True).data,
                "total_unpaid_inr": total_unpaid,
                "total_paid_inr": total_paid,
                "total_waived_inr": total_waived,
                "summary": {
                    "total_unpaid_inr": total_unpaid,
                    "total_paid_inr": total_paid,
                    "total_waived_inr": total_waived,
                    "counts": counts,
                },
            }
        )

    def post(self, request):
        serializer = FineAssessSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fine = assess_fine(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            loan_id=serializer.validated_data["loan"],
            daily_rate_inr=serializer.validated_data["daily_rate_inr"],
            notes=serializer.validated_data["notes"],
        )
        return Response({"data": FineSerializer(fine).data}, status=201)


class FinePayView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = FinePaySerializer

    def post(self, request, pk):
        serializer = FinePaySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fine = pay_fine(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            pk=pk,
            receipt_reference=serializer.validated_data["receipt_reference"],
            notes=serializer.validated_data["notes"],
            actor_name=getattr(request.user, "full_name", "System"),
            actor_role_label=_actor_role_label(request),
            ip_address=get_client_ip(request),
        )
        return Response({"data": FineSerializer(fine).data})


class FineWaiveView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = FineWaiveSerializer

    def post(self, request, pk):
        serializer = FineWaiveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fine = waive_fine(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            pk=pk,
            waiver_reason=serializer.validated_data["waiver_reason"],
            notes=serializer.validated_data["notes"],
            actor_name=getattr(request.user, "full_name", "System"),
            actor_role_label=_actor_role_label(request),
            ip_address=get_client_ip(request),
        )
        return Response({"data": FineSerializer(fine).data})


class LibraryScanPermission(HasWorkDivisionAccess):
    MODE_ACTION_MAP = {
        "lookup": "view",
        "issue": "create",
        "return": "edit",
    }

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership:
            return False
        raw_mode = (request.data.get("mode") if hasattr(request, "data") else None) or "lookup"
        action = self.MODE_ACTION_MAP.get(str(raw_mode).strip().lower(), "create")
        return evaluate_staff_responsibility(
            membership,
            work_division=WorkDivision.LIBRARY,
            action=action,
            branch_id=str(request.branch.id) if getattr(request, "branch", None) else None,
            effective_user_types=effective_roles(request),
        )


class BarcodeScanView(APIView):
    permission_classes = [LibraryScanPermission]
    work_division = WorkDivision.LIBRARY
    serializer_class = BarcodeScanSerializer

    def post(self, request):
        serializer = BarcodeScanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = scan_barcode(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            **serializer.validated_data,
        )
        book = result["book"]
        active_holds = result["active_holds"]
        position_map = {hold.id: idx + 1 for idx, hold in enumerate(active_holds)}
        book_data = BookSearchSerializer(book).data
        book_data["active_holds_count"] = len(active_holds)
        return Response(
            {
                "mode": result["mode"],
                "book": book_data,
                "loan": LoanSerializer(result["loan"]).data if result["loan"] else None,
                "fine": FineSerializer(result["fine"]).data if result["fine"] else None,
                "active_loans": LoanSerializer(result["active_loans"], many=True).data,
                "active_holds": HoldSerializer(
                    active_holds, many=True, context={"position_map": position_map}
                ).data,
            }
        )


# ---------------------------------------------------------------------------
# Parity Views: Masters, Policies, Barcode Setup, Bulk Update, Verification, Reports
# ---------------------------------------------------------------------------

def _safe_csv_cell(value):
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "@", "\t", "\r"):
        return "'" + text
    return text


def _csv_response(filename: str, headers: list[str], rows: list[list]):
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow([_safe_csv_cell(c) for c in row])
    response = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


def _make_library_master_views(model_cls, serializer_cls, search_fields=()):
    class MasterListCreateView(APIView):
        permission_classes = [HasWorkDivisionAccess]
        work_division = WorkDivision.LIBRARY
        serializer_class = serializer_cls

        def get(self, request):
            qs = model_cls.objects.filter(school=request.school, branch=request.branch)
            q = (request.query_params.get("q") or "").strip()
            if q and search_fields:
                q_obj = Q()
                for f in search_fields:
                    q_obj |= Q(**{f"{f}__icontains": q})
                qs = qs.filter(q_obj)
            is_active = (request.query_params.get("is_active") or "").strip().lower()
            if is_active in ("true", "false") and hasattr(model_cls, "is_active"):
                qs = qs.filter(is_active=(is_active == "true"))
            data = serializer_cls(qs, many=True).data
            return Response({"success": True, "data": data, "results": data})

        def post(self, request):
            serializer = serializer_cls(data=request.data)
            serializer.is_valid(raise_exception=True)
            # Validate nested FKs (e.g. accession.book / accession.series) stay within school/branch
            _validate_master_nested_refs(model_cls, serializer.validated_data, request.school, request.branch)
            try:
                obj = serializer.save(
                    school=request.school,
                    branch=request.branch,
                    created_by_id=request.user.pk,
                    updated_by_id=request.user.pk,
                )
            except IntegrityError:
                raise ValidationError("A record with the same unique key already exists in this branch.") from None
            data = serializer_cls(obj).data
            return Response({"success": True, "data": data}, status=status.HTTP_201_CREATED)

    class MasterDetailView(APIView):
        permission_classes = [HasWorkDivisionAccess]
        work_division = WorkDivision.LIBRARY
        serializer_class = serializer_cls

        def get(self, request, pk):
            obj = get_object_or_404(
                model_cls.objects.filter(school=request.school, branch=request.branch),
                pk=pk,
            )
            return Response({"success": True, "data": serializer_cls(obj).data})

        def patch(self, request, pk):
            obj = get_object_or_404(
                model_cls.objects.filter(school=request.school, branch=request.branch),
                pk=pk,
            )
            serializer = serializer_cls(obj, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            _validate_master_nested_refs(model_cls, serializer.validated_data, request.school, request.branch)
            try:
                obj = serializer.save(updated_by_id=request.user.pk)
            except IntegrityError:
                raise ValidationError("A record with the same unique key already exists in this branch.") from None
            return Response({"success": True, "data": serializer_cls(obj).data})

        def delete(self, request, pk):
            obj = get_object_or_404(
                model_cls.objects.filter(school=request.school, branch=request.branch),
                pk=pk,
            )
            try:
                obj.delete()
            except ProtectedError:
                raise ValidationError("Related records prevent deletion.") from None
            return Response({"success": True, "deleted": True, "id": str(pk)})

    return MasterListCreateView, MasterDetailView


def _validate_master_nested_refs(model_cls, validated_data, school, branch):
    if model_cls is LibraryAccession:
        book = validated_data.get("book")
        if book is not None and (book.school_id != school.id or book.branch_id != getattr(branch, "id", None)):
            raise ValidationError({"book": "Book does not belong to this school/branch."})
        series = validated_data.get("series")
        if series is not None and (series.school_id != school.id or series.branch_id != getattr(branch, "id", None)):
            raise ValidationError({"series": "Accession series does not belong to this school/branch."})


AuthorListCreateView, AuthorDetailView = _make_library_master_views(
    LibraryAuthor, LibraryAuthorSerializer, search_fields=("name", "code", "nationality")
)
PublisherListCreateView, PublisherDetailView = _make_library_master_views(
    LibraryPublisher, LibraryPublisherSerializer, search_fields=("name", "code", "city")
)
DistributorListCreateView, DistributorDetailView = _make_library_master_views(
    LibraryDistributor, LibraryDistributorSerializer, search_fields=("name", "code", "contact_person", "city")
)
ClassificationListCreateView, ClassificationDetailView = _make_library_master_views(
    LibraryClassification, LibraryClassificationSerializer, search_fields=("code", "name", "description")
)
LanguageListCreateView, LanguageDetailView = _make_library_master_views(
    LibraryLanguage, LibraryLanguageSerializer, search_fields=("code", "name")
)
RackShelfListCreateView, RackShelfDetailView = _make_library_master_views(
    LibraryRackShelf, LibraryRackShelfSerializer, search_fields=("rack_code", "shelf_code", "wing_or_floor")
)
AccessionSeriesListCreateView, AccessionSeriesDetailView = _make_library_master_views(
    LibraryAccessionSeries, LibraryAccessionSeriesSerializer, search_fields=("name", "prefix", "description")
)
AccessionListCreateView, AccessionDetailView = _make_library_master_views(
    LibraryAccession, LibraryAccessionSerializer, search_fields=("accession_number", "title_note", "source", "book__title")
)
MemberPolicyListCreateView, MemberPolicyDetailView = _make_library_master_views(
    LibraryMemberPolicy, LibraryMemberPolicySerializer, search_fields=("borrower_type", "notes")
)


class AccessionNextNumberView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"

    def post(self, request):
        series_id = request.data.get("series_id") or None
        commit = bool(request.data.get("commit", False))
        result = generate_next_accession_number(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            series_id=series_id,
            commit=commit,
        )
        return Response({"success": True, "data": result})


class BarcodeSetupView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = LibraryBarcodeSetupSerializer

    def get(self, request):
        setup = get_or_create_barcode_setup(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
        )
        return Response({"success": True, "data": LibraryBarcodeSetupSerializer(setup).data})

    def put(self, request):
        return self._save(request, partial=False)

    def patch(self, request):
        return self._save(request, partial=True)

    def _save(self, request, partial: bool):
        setup = get_or_create_barcode_setup(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
        )
        serializer = LibraryBarcodeSetupSerializer(setup, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        setup = serializer.save(updated_by_id=request.user.pk)
        return Response({"success": True, "data": LibraryBarcodeSetupSerializer(setup).data})


class BarcodeAllocateView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"

    def post(self, request):
        commit = bool(request.data.get("commit", True))
        result = allocate_next_barcode(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            commit=commit,
        )
        return Response({"success": True, "data": result})


class BulkBookUpdateView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = BulkBookUpdateSerializer

    def post(self, request):
        serializer = BulkBookUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = bulk_update_books(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            book_ids=serializer.validated_data["book_ids"],
            updates=serializer.validated_data["updates"],
            dry_run=serializer.validated_data["dry_run"],
            adjust_available_by_delta=serializer.validated_data["adjust_available_by_delta"],
            actor_name=getattr(request.user, "full_name", "System"),
            actor_role_label=_actor_role_label(request),
            ip_address=get_client_ip(request),
        )
        return Response({"success": True, **result})


class VerificationSessionListCreateView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = BookVerificationCreateSerializer

    def get(self, request):
        qs = (
            BookVerificationSession.objects.filter(school=request.school, branch=request.branch)
            .annotate(
                _verified_titles=Count("items", filter=~Q(items__status=BookVerificationItem.Status.PENDING)),
                _pending_titles=Count("items", filter=Q(items__status=BookVerificationItem.Status.PENDING)),
            )
        )
        data = BookVerificationSessionSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        serializer = BookVerificationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session = create_verification_session(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            **serializer.validated_data,
        )
        return Response(
            {"success": True, "data": BookVerificationSessionSerializer(session).data},
            status=status.HTTP_201_CREATED,
        )


class VerificationSessionDetailView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = BookVerificationSessionSerializer

    def get(self, request, pk):
        session = get_object_or_404(
            BookVerificationSession.objects.filter(school=request.school, branch=request.branch),
            pk=pk,
        )
        items_qs = (
            session.items.select_related("book", "book__rack_shelf_ref")
            .order_by("book__title")
        )
        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter in {c[0] for c in BookVerificationItem.Status.choices}:
            items_qs = items_qs.filter(status=status_filter)
        q = (request.query_params.get("q") or "").strip()
        if q:
            items_qs = items_qs.filter(
                Q(book__title__icontains=q) | Q(book__isbn_or_code__icontains=q)
            )
        return Response({
            "success": True,
            "data": BookVerificationSessionSerializer(session).data,
            "items": BookVerificationItemSerializer(items_qs, many=True).data,
        })

    def patch(self, request, pk):
        session = get_object_or_404(
            BookVerificationSession.objects.filter(school=request.school, branch=request.branch),
            pk=pk,
        )
        title = request.data.get("title")
        notes = request.data.get("notes")
        fields = ["updated_by_id", "updated_at"]
        if title is not None:
            session.title = str(title).strip()[:160]
            fields.append("title")
        if notes is not None:
            session.notes = str(notes).strip()[:255]
            fields.append("notes")
        session.updated_by_id = request.user.pk
        session.save(update_fields=fields)
        return Response({"success": True, "data": BookVerificationSessionSerializer(session).data})


class VerificationRecordItemView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = BookVerificationRecordSerializer

    def post(self, request, pk):
        serializer = BookVerificationRecordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session, item = record_verification_item(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            session_id=pk,
            **serializer.validated_data,
        )
        return Response({
            "success": True,
            "session": BookVerificationSessionSerializer(session).data,
            "item": BookVerificationItemSerializer(item).data,
        })


class VerificationCompleteView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"

    def post(self, request, pk):
        session = complete_verification_session(
            school=request.school,
            branch=request.branch,
            actor=request.user.pk,
            session_id=pk,
            actor_name=getattr(request.user, "full_name", "System"),
            actor_role_label=_actor_role_label(request),
            ip_address=get_client_ip(request),
        )
        return Response({"success": True, "data": BookVerificationSessionSerializer(session).data})


class BookStatusReportView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY

    def get(self, request):
        report = build_book_status_report(
            school=request.school, branch=request.branch, params=request.query_params
        )
        if request.query_params.get("export") == "csv":
            headers = [
                "ISBN/Code", "Accession No", "Title", "Author", "Category",
                "Publisher", "Classification", "Language", "Rack/Shelf",
                "Total", "Available", "On Loan", "Ready Holds", "Waiting Holds", "Status",
            ]
            rows = [
                [
                    r["isbn_or_code"], r["accession_number"], r["title"], r["author"], r["category"],
                    r["publisher"], r["classification"], r["language"], r["rack_shelf"],
                    r["total_copies"], r["available_copies"], r["on_loan_count"],
                    r["ready_holds_count"], r["waiting_holds_count"], r["stock_status"],
                ]
                for r in report["results"]
            ]
            return _csv_response("library-book-status-report.csv", headers, rows)
        return Response({"success": True, **report})


class BookCombinationReportView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY

    def get(self, request):
        report = build_book_combination_report(
            school=request.school, branch=request.branch, params=request.query_params
        )
        if request.query_params.get("export") == "csv":
            headers = [
                "ISBN/Code", "Title", "Author", "Category", "Publisher",
                "Distributor", "Classification", "Language", "Rack/Shelf",
                "Edition", "Year", "Total", "Available", "On Loan",
            ]
            rows = [
                [
                    r["isbn_or_code"], r["title"], r["author"], r["category"], r["publisher"],
                    r["distributor"], r["classification"], r["language"], r["rack_shelf"],
                    r["edition"], r["publication_year"], r["total_copies"],
                    r["available_copies"], r["on_loan_count"],
                ]
                for r in report["results"]
            ]
            return _csv_response("library-book-combination-report.csv", headers, rows)
        return Response({"success": True, **report})


class IssueCombinationReportView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY

    def get(self, request):
        report = build_issue_combination_report(
            school=request.school, branch=request.branch, params=request.query_params
        )
        if request.query_params.get("export") == "csv":
            headers = [
                "Issued On", "Due Date", "ISBN/Code", "Title", "Author", "Category",
                "Publisher", "Language", "Rack/Shelf", "Borrower", "Admission No",
                "Renewals", "Status", "Overdue Days",
            ]
            rows = [
                [
                    r["issued_on"], r["due_date"], r["isbn_or_code"], r["title"], r["author"],
                    r["category"], r["publisher"], r["language"], r["rack_shelf"],
                    r["student_name"], r["admission_number"], r["renewals_count"],
                    r["status"], r["overdue_days"],
                ]
                for r in report["results"]
            ]
            return _csv_response("library-issue-combination-report.csv", headers, rows)
        return Response({"success": True, **report})


class ReturnCombinationReportView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY

    def get(self, request):
        report = build_return_combination_report(
            school=request.school, branch=request.branch, params=request.query_params
        )
        if request.query_params.get("export") == "csv":
            headers = [
                "Issued On", "Due Date", "Returned At", "ISBN/Code", "Title", "Author",
                "Category", "Borrower", "Admission No", "Overdue Days", "Fine INR", "Fine Status",
            ]
            rows = [
                [
                    r["issued_on"], r["due_date"], r["returned_at"], r["isbn_or_code"],
                    r["title"], r["author"], r["category"], r["student_name"],
                    r["admission_number"], r["overdue_days"], r["fine_amount_inr"], r["fine_status"],
                ]
                for r in report["results"]
            ]
            return _csv_response("library-return-combination-report.csv", headers, rows)
        return Response({"success": True, **report})


class LibraryMembersListView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY

    def get(self, request):
        report = build_library_members_list(
            school=request.school, branch=request.branch, params=request.query_params
        )
        if request.query_params.get("export") == "csv":
            headers = [
                "Member Type", "Code", "Full Name", "Class / Department",
                "Active Loans", "Overdue", "Unpaid Fines Count", "Unpaid Fines INR",
                "Policy Max Books", "Loan Days", "Max Renewals", "Fine/Day INR", "Grace Days",
            ]
            rows = [
                [
                    r["member_type"], r["code"], r["full_name"], r["group_label"],
                    r["active_loans_count"], r["overdue_count"], r["unpaid_fines_count"],
                    r["unpaid_fines_inr"], r["policy_max_books"], r["policy_loan_days"],
                    r["policy_max_renewals"], r["policy_fine_per_day_inr"], r["policy_grace_days"],
                ]
                for r in report["results"]
            ]
            return _csv_response("library-members-list.csv", headers, rows)
        return Response({"success": True, **report})
