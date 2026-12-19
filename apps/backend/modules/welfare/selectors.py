from core.users.models import UserType

from .models import StaffLeave


def visible_leave(request):
    records = StaffLeave.objects.filter(school=request.school, employee__school=request.school)
    if request.membership.user_type == UserType.STAFF:
        return records.filter(employee=request.membership)
    return records.for_branch(getattr(request.branch, "pk", None))
