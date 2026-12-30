from common.permissions import effective_roles, request_has_role
from core.users.models import UserType

from .models import StaffLeave


def visible_leave(request):
    records = StaffLeave.objects.filter(school=request.school, employee__school=request.school)
    if UserType.TEACHER in effective_roles(request) and not request_has_role(
        request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE
    ):
        return records.filter(employee=request.membership)
    return records.for_branch(getattr(request.branch, "pk", None))
