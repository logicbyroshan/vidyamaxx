from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from .models import Submission
from .selectors import visible_forms
from .serializers import Answers


@transaction.atomic
def submit(request, pk):
    form = get_object_or_404(visible_forms(request).select_for_update(), pk=pk)
    serializer = Answers(data=request.data, context={"form": form})
    serializer.is_valid(raise_exception=True)
    _, created = Submission.objects.get_or_create(
        form=form, respondent=request.membership,
        defaults=dict(school=request.school, branch=request.branch, **serializer.validated_data),
    )
    if not created:
        raise ValidationError("Already submitted.")


@transaction.atomic
def close(request, pk):
    form = get_object_or_404(visible_forms(request).select_for_update(), pk=pk)
    form.closed = True
    form.updated_by_id = request.user.pk
    form.save()
