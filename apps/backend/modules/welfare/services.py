from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.users.models import Membership
from .models import StaffLeave
from .selectors import visible_leave


@transaction.atomic
def apply(request, data):
    employee = Membership.objects.select_for_update().get(pk=request.membership.pk, school=request.school)
    if StaffLeave.objects.filter(
        school=request.school, employee=employee, start__lte=data["end"], end__gte=data["start"],
        status__in=[StaffLeave.Status.PENDING, StaffLeave.Status.APPROVED],
    ).exists():
        raise ValidationError("Overlapping request.")
    return StaffLeave.objects.create(
        employee=employee, school=request.school, branch=employee.default_branch or request.branch,
        created_by_id=request.user.pk, **data
    )


@transaction.atomic
def decide(request, pk, data):
    item = get_object_or_404(visible_leave(request).select_for_update(of=("self",)), pk=pk)
    if item.status != StaffLeave.Status.PENDING or item.employee.user_id == request.user.pk:
        raise ValidationError("This request cannot be decided.")
    item.status = data["status"]
    item.remarks = data["remarks"]
    item.decided_at = timezone.now()
    item.updated_by_id = request.user.pk
    item.save()
    return item
