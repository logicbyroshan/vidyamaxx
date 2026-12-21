from django.db.models import Exists, OuterRef

from core.users.models import UserType
from .models import FamilyForm, Submission


def visible_forms(request):
    forms = FamilyForm.objects.filter(school=request.school, branch=request.branch)
    if request.membership.user_type != UserType.SCHOOL_ADMIN:
        forms = forms.filter(audience=request.membership.user_type, closed=False)
    return forms.annotate(submitted=Exists(
        Submission.objects.filter(form_id=OuterRef("pk"), respondent=request.membership)
    )).order_by("-created_at")
