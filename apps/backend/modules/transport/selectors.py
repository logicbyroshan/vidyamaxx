from django.db.models import Count, Q
from common.permissions import request_has_role
from core.users.models import Membership, UserType
from modules.students.models import Student, StudentGuardianLink
from .models import TransportPass, TransportPickupEvent, TransportRouteRecord, TransportTrip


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


def trip_riders(request, trip):
    return (
        TransportPass.objects.for_school(trip.school_id)
        .filter(
            route=trip.route,
            branch_id=trip.branch_id,
            student__school_id=trip.school_id,
            student__status=Student.Status.ACTIVE,
        )
        .select_related("student")
        .order_by("stop", "student__admission_number")
    )


def family_students(request):
    membership = getattr(request, "membership", None)
    school = request.school
    branch = getattr(request, "branch", None)
    if membership is None:
        return Student.objects.none()

    is_student = request_has_role(request, UserType.STUDENT)
    is_parent = request_has_role(request, UserType.PARENT)
    if not (is_student or is_parent):
        return Student.objects.none()

    scope_q = Q()
    if is_student:
        scope_q |= Q(user=request.user)
    if is_parent:
        student_ids = StudentGuardianLink.objects.filter(
            school_id=school.pk,
            guardian__school_id=school.pk,
            guardian__user=request.user,
            student__school_id=school.pk,
        ).values_list("student_id", flat=True)
        scope_q |= Q(id__in=student_ids)
    qs = Student.objects.for_school(school.pk).filter(scope_q, status=Student.Status.ACTIVE).distinct()

    if branch is not None:
        qs = qs.filter(branch=branch)
    return qs.order_by("full_name", "admission_number")


def linked_family_users(school, branch, student):
    """
    Returns distinct active family User instances linked to `student` within `school` (and `branch` scope).
    """
    candidate_ids = set()
    if student.user_id:
        candidate_ids.add(student.user_id)
    guardian_user_ids = (
        StudentGuardianLink.objects.filter(
            school_id=school.pk,
            student=student,
            guardian__school_id=school.pk,
            guardian__user__isnull=False,
        )
        .values_list("guardian__user_id", flat=True)
    )
    candidate_ids.update(guardian_user_ids)
    if not candidate_ids:
        return []

    memberships = Membership.objects.select_related("user").filter(
        school_id=school.pk,
        user_id__in=candidate_ids,
        is_active=True,
        user__is_active=True,
        user_type__in=[UserType.STUDENT, UserType.PARENT],
    )
    if branch is not None:
        memberships = memberships.filter(Q(default_branch=branch) | Q(default_branch__isnull=True))

    seen = set()
    users = []
    for membership in memberships:
        if membership.user_id not in seen:
            seen.add(membership.user_id)
            users.append(membership.user)
    return users


def family_live_tracking_payload(request, student_id=None):
    """
    Returns active live-tracked trip info for the requesting STUDENT/PARENT's linked students ONLY.
    Trips with `live_tracking_enabled=False` or `tracking_revoked_at__isnull=False` or `ended_at__isnull=False`
    are strictly excluded.
    """
    students_qs = family_students(request)
    if student_id is not None:
        students_qs = students_qs.filter(id=student_id)
    students = list(students_qs[:20])
    if not students:
        return []

    school = request.school
    branch = getattr(request, "branch", None)
    pass_qs = (
        TransportPass.objects.for_school(school.pk)
        .filter(student__in=students)
        .select_related("route", "student")
        .order_by("route__route_code", "student__full_name")
    )
    if branch is not None:
        pass_qs = pass_qs.filter(branch=branch)

    passes_list = list(pass_qs[:50])
    if not passes_list:
        return []

    route_ids = {p.route_id for p in passes_list}
    active_trips = (
        TransportTrip.objects.for_school(school.pk)
        .filter(
            route_id__in=route_ids,
            ended_at__isnull=True,
            live_tracking_enabled=True,
            tracking_revoked_at__isnull=True,
        )
        .select_related("route")
        .order_by("-created_at")
    )
    if branch is not None:
        active_trips = active_trips.filter(branch=branch)
    trip_by_route = {}
    for t in active_trips[:50]:
        trip_by_route.setdefault(t.route_id, t)

    results = []
    for item in passes_list:
        trip = trip_by_route.get(item.route_id)
        if trip is None:
            continue
        latest_loc = (
            trip.locations.filter(school_id=trip.school_id, branch_id=trip.branch_id)
            .order_by("-created_at", "-pk")
            .first()
        )
        events = (
            TransportPickupEvent.objects.for_school(school.pk)
            .filter(trip=trip, student_id=item.student_id, branch_id=trip.branch_id)
            .order_by("-created_at", "-pk")[:20]
        )
        results.append(
            {
                "student_id": item.student_id,
                "student_name": item.student.full_name,
                "admission_number": item.student.admission_number,
                "stop": item.stop,
                "route_id": item.route_id,
                "route_code": item.route.route_code,
                "route_name": item.route.route_name,
                "route_details": item.route.route_details if isinstance(item.route.route_details, dict) else {},
                "trip_id": trip.pk,
                "direction": trip.direction,
                "vehicle_number": trip.vehicle_number,
                "driver_name": trip.driver_name,
                "started_at": trip.created_at,
                "live_tracking_enabled": trip.live_tracking_enabled,
                "latest_location": (
                    {
                        "id": latest_loc.pk,
                        "latitude": str(latest_loc.latitude),
                        "longitude": str(latest_loc.longitude),
                        "source": latest_loc.source,
                        "created_at": latest_loc.created_at,
                    }
                    if latest_loc is not None
                    else None
                ),
                "pickup_events": [
                    {
                        "id": ev.pk,
                        "event_type": ev.event_type,
                        "stop": ev.stop,
                        "created_at": ev.created_at,
                    }
                    for ev in events
                ],
            }
        )
    return results
