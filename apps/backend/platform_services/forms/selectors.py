from django.db.models import Count, Exists, OuterRef

from common.permissions import request_has_role
from core.users.models import UserType
from .models import FamilyForm, Submission

ADMIN_ROLES = (
    UserType.PLATFORM_ADMIN,
    UserType.PLATFORM_EXECUTIVE,
    UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
    UserType.SCHOOL_EXECUTIVE,
)


def visible_forms(request):
    forms = FamilyForm.objects.filter(school=request.school, branch=request.branch)
    if not request_has_role(request, *ADMIN_ROLES):
        forms = forms.filter(closed=False)
        if not request_has_role(request, UserType.DEMO):
            forms = forms.filter(audience__in=[request.membership.user_type, "ALL"])
    return forms.annotate(
        submitted=Exists(
            Submission.objects.filter(form_id=OuterRef("pk"), respondent=request.membership)
        ),
        responses_count=Count("responses", distinct=True),
    ).order_by("-created_at")
