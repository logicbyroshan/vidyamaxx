from django.db.models import Prefetch

from .models import HostelBed, HostelStay


def scoped_beds(request):
    return HostelBed.objects.filter(school=request.school, branch=request.branch)


def list_beds(request):
    current = HostelStay.objects.filter(
        school=request.school, branch=request.branch, student__school=request.school, released_at=None
    ).select_related("student")
    return scoped_beds(request).prefetch_related(Prefetch("stays", current, to_attr="current"))
