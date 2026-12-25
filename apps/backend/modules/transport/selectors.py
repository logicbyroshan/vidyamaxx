from django.db.models import Count
from .models import TransportPass, TransportRouteRecord, TransportTrip


def routes(request):
    return TransportRouteRecord.objects.for_school(request.school.pk).for_branch(
        getattr(request.branch, "pk", None)
    )


def availability(request):
    return [
        {
            "id": route.pk,
            "label": f"{route.route_code} · {route.route_name}",
            "free": max(0, route.capacity - route.assigned_students_count - route.allocated),
        }
        for route in routes(request).annotate(allocated=Count("passes")).order_by("route_code")
    ]


def passes(request):
    return TransportPass.objects.for_school(request.school.pk).for_branch(
        getattr(request.branch, "pk", None)
    ).filter(route__in=routes(request), student__school=request.school)


def trips(request):
    records = TransportTrip.objects.for_school(request.school.pk).filter(route__in=routes(request))
    if request.branch is not None:
        records = records.filter(branch=request.branch)
    return records
