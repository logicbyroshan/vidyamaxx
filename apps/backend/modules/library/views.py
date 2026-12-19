from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess
from core.permissions.models import WorkDivision
from .models import BookLoan
from .services import issue_book, return_book


class IssueSerializer(serializers.Serializer):
    book = serializers.UUIDField()
    admission_number = serializers.CharField(max_length=50)
    due_date = serializers.DateField()

    def validate_due_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("Due date cannot be in the past.")
        return value


class LoanSerializer(serializers.ModelSerializer):
    title = serializers.CharField(source="book.title")
    admission_number = serializers.CharField(source="student.admission_number")
    student_name = serializers.CharField(source="student.full_name")

    class Meta:
        model = BookLoan
        fields = ["id", "book", "title", "admission_number", "student_name", "issued_on", "due_date", "returned_at"]


class LoansView(APIView):
    permission_classes = [HasWorkDivisionAccess]
    work_division = WorkDivision.LIBRARY
    serializer_class = IssueSerializer

    def get(self, request):
        loans = BookLoan.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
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
