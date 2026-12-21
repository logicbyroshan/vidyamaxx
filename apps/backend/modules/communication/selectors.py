from core.users.models import UserType
from .models import FamilyThread


def inbox(request):
    threads = FamilyThread.objects.filter(
        school=request.school, branch=request.branch, family__school=request.school,
    ).select_related("family__user")
    if request.membership.user_type == UserType.SCHOOL_ADMIN:
        return threads
    return threads.filter(family=request.membership)
