from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied

from common.permissions import request_has_role
from core.users.models import UserType
from .models import FamilyThread, ThreadMessage
from .selectors import inbox


@transaction.atomic
def send(request, body, subject=None, pk=None):
    scope = dict(school=request.school, branch=getattr(request, "branch", None))
    actor_id = request.user.id
    if pk is None:
        if request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL) and not request_has_role(request, UserType.DEMO):
            raise PermissionDenied("School administrators cannot initiate unsolicited family threads.")
        thread = FamilyThread.objects.create(
            **scope,
            family=request.membership,
            subject=subject,
            created_by_id=actor_id,
            updated_by_id=actor_id,
        )
    else:
        thread = get_object_or_404(inbox(request, with_related=False).select_for_update(), pk=pk)
        thread.updated_by_id = actor_id
        thread.save(update_fields=["updated_at", "updated_by_id"])
    ThreadMessage.objects.create(
        **scope,
        thread=thread,
        author=request.membership,
        body=body,
        created_by_id=actor_id,
        updated_by_id=actor_id,
    )
    return thread
