from common.permissions import request_has_role
from core.users.models import UserType
from .models import FamilyThread, ThreadMessage


def inbox(request, *, with_related: bool = True):
    school = getattr(request, "school", None)
    membership = getattr(request, "membership", None)
    if school is None or membership is None:
        return FamilyThread.objects.none()

    threads = FamilyThread.objects.filter(
        school=school,
        branch=getattr(request, "branch", None),
        family__school=school,
    )
    if with_related:
        threads = threads.select_related("family__user")
    if request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL):
        return threads
    return threads.filter(family=membership)


def thread_messages(request, thread: FamilyThread):
    school = getattr(request, "school", None)
    if school is None:
        return ThreadMessage.objects.none()
    return thread.messages.filter(
        school=school,
        branch=getattr(request, "branch", None),
    )
