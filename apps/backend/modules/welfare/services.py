from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.users.models import Membership
from modules.hr.models import StaffProfile
from platform_services.audit.services import record_audit_event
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

    linked_staff_id = None
    if item.status == StaffLeave.Status.APPROVED:
        staff_profile = (
            StaffProfile.objects.filter(school=item.school)
            .filter(Q(membership=item.employee) | Q(user_id=item.employee.user_id))
            .only("id", "employment_status", "updated_at")
            .first()
        )
        today = timezone.localdate()
        if staff_profile is not None:
            linked_staff_id = str(staff_profile.id)
            if item.start <= today <= item.end:
                staff_profile.employment_status = StaffProfile.EmploymentStatus.ON_LEAVE
                staff_profile.save(update_fields=["employment_status", "updated_at"])

    record_audit_event(
        school_id=item.school_id,
        tenant_id=item.school.tenant_id,
        actor_user_id=request.user.pk,
        actor_name=request.user.full_name,
        actor_role_label=request.membership.user_type,
        category="Operations",
        action=f"STAFF_LEAVE_{item.status.upper()}",
        target_type="StaffLeave",
        target_id=str(item.id),
        metadata={
            "employee_id": str(item.employee_id),
            "days": (item.end - item.start).days + 1,
            "linked_staff_id": linked_staff_id,
        },
    )
    return item
