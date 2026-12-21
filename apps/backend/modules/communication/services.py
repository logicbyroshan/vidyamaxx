from django.db import transaction
from django.shortcuts import get_object_or_404
from .models import FamilyThread, ThreadMessage
from .selectors import inbox


@transaction.atomic
def send(request, body, subject=None, pk=None):
    scope = dict(school=request.school, branch=request.branch)
    if pk is None:
        thread = FamilyThread.objects.create(**scope, family=request.membership, subject=subject)
    else:
        thread = get_object_or_404(inbox(request).select_for_update(), pk=pk)
        thread.save(update_fields=["updated_at"])
    ThreadMessage.objects.create(**scope, thread=thread, author=request.membership, body=body)
    return thread
