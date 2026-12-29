import csv

from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.users.models import UserType
from . import services
from .selectors import ADMIN_ROLES, visible_forms
from .serializers import Answers, FormSerializer, FormUpdateSerializer

RESPONDENT_ROLES = (
    UserType.TEACHER,
    UserType.STUDENT,
    UserType.PARENT,
    UserType.DEMO,
)


class FormAccess(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if isinstance(view, Forms) and request.method == "GET":
            return request_has_role(request, *ADMIN_ROLES, *RESPONDENT_ROLES)
        if isinstance(view, Respond):
            return request_has_role(request, *RESPONDENT_ROLES)
        return request_has_role(request, *ADMIN_ROLES)


class Forms(APIView):
    permission_classes = [FormAccess]
    serializer_class = FormSerializer

    def get(self, request):
        return Response({"results": FormSerializer(visible_forms(request), many=True).data})

    def post(self, request):
        form = FormSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        instance = form.save(school=request.school, branch=request.branch, created_by_id=request.user.pk)
        instance.submitted = False
        instance.responses_count = 0
        return Response(FormSerializer(instance).data, status=201)


class FormDetail(APIView):
    permission_classes = [FormAccess]
    serializer_class = FormUpdateSerializer

    def patch(self, request, pk):
        form_obj = get_object_or_404(visible_forms(request), pk=pk)
        serializer = FormUpdateSerializer(form_obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=request.user.pk)
        updated = get_object_or_404(visible_forms(request), pk=updated.pk)
        return Response(FormSerializer(updated).data)

    def delete(self, request, pk):
        form_obj = get_object_or_404(visible_forms(request), pk=pk)
        form_obj.delete()
        return Response(status=204)


class Respond(APIView):
    permission_classes = [FormAccess]
    serializer_class = Answers

    def post(self, request, pk):
        services.submit(request, pk)
        return Response(status=201)


class Close(APIView):
    permission_classes = [FormAccess]

    def post(self, request, pk):
        services.close(request, pk)
        return Response(status=204)


def csv_cell(value):
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value


class Results(APIView):
    permission_classes = [FormAccess]

    def get(self, request, pk):
        form = get_object_or_404(visible_forms(request), pk=pk)
        answers = form.responses.filter(
            school=request.school, branch=request.branch
        ).order_by("created_at").values_list("answers", flat=True)
        if request.query_params.get("download") == "csv":
            response = HttpResponse(content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = 'attachment; filename="responses.csv"'
            response["Cache-Control"] = "private, no-store"
            response.write("\ufeff")
            writer = csv.writer(response, quoting=csv.QUOTE_ALL)
            writer.writerow([csv_cell(q["label"]) for q in form.questions])
            for row in answers.iterator():
                writer.writerow([csv_cell(value) for value in row])
            return response
        return Response({"results": list(answers)}, headers={"Cache-Control": "private, no-store"})
