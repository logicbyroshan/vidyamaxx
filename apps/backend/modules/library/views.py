from decimal import Decimal
import uuid

from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import serializers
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
from .models import BookHold, BookLoan, LibraryBookSummary, LibraryFine
from .services import (
    ACTIVE_HOLD_STATUSES,
    DEFAULT_DAILY_FINE_INR,
    assess_fine,
    cancel_hold,
    fulfill_hold,
    issue_book,
    pay_fine,
    place_hold,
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
        ]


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
