from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess
from core.permissions.models import WorkDivision
from .models import BookHold, BookLoan, LibraryBookSummary
from .services import (
    ACTIVE_HOLD_STATUSES,
    cancel_hold,
    fulfill_hold,
    issue_book,
    place_hold,
    renew_loan,
    return_book,
    search_books,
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
        ]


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
        return Response({"results": LoanSerializer(loans.select_related("student", "book"), many=True).data})

    def post(self, request):
        serializer = IssueSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        loan = issue_book(school=request.school, branch=request.branch, actor=request.user.pk, **serializer.validated_data)
        return Response({"data": LoanSerializer(loan).data}, status=201)


class ReturnView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    required_action = "edit"
    serializer_class = LoanSerializer

    def post(self, request, pk):
        loan = return_book(school=request.school, branch=request.branch, actor=request.user.pk, pk=pk)
        return Response({"data": LoanSerializer(loan).data})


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
