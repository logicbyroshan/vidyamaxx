from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from modules.students.models import Student
from .models import TransportPass, TransportTrip, TransportTripLocation
from .selectors import passes, routes, trips


@transaction.atomic
def assign(request, route, admission_number, stop):
    bus = get_object_or_404(routes(request).select_for_update(), pk=route)
    students = Student.objects.for_school(request.school.pk).for_branch(
        getattr(request.branch, "pk", None)
    ).for_branch(bus.branch_id)
    student = get_object_or_404(
        students.select_for_update(), admission_number=admission_number, status=Student.Status.ACTIVE
    )
    if TransportPass.objects.filter(student=student).exists():
        raise ValidationError({"admission_number": "Already assigned."})
    if bus.assigned_students_count + bus.passes.count() >= bus.capacity:
        raise ValidationError({"route": "No seats available."})
    return TransportPass.objects.create(
        school=request.school, branch_id=bus.branch_id or student.branch_id or getattr(request.branch, "pk", None),
        route=bus, student=student, stop=stop, created_by_id=request.user.pk,
    )


@transaction.atomic
def release(request, pk):
    item = get_object_or_404(passes(request), pk=pk)
    get_object_or_404(routes(request).select_for_update(), pk=item.route_id)
    get_object_or_404(passes(request), pk=pk).delete()


@transaction.atomic
def start_trip(request, route, direction):
    bus = get_object_or_404(routes(request).select_for_update(), pk=route)
    if bus.trips.filter(ended_at__isnull=True).exists():
        raise ValidationError({"route": "This route already has an open trip."})
    return TransportTrip.objects.create(
        school=request.school,
        branch_id=bus.branch_id or getattr(request.branch, "pk", None),
        route=bus,
        direction=direction,
        vehicle_number=bus.vehicle_number,
        driver_name=bus.driver_name,
        created_by_id=request.user.pk,
    )


@transaction.atomic
def finish_trip(request, trip_id):
    trip = get_object_or_404(trips(request).select_for_update(), pk=trip_id)
    if trip.ended_at is None:
        trip.ended_at = timezone.now()
        trip.updated_by_id = request.user.pk
        trip.save(update_fields=["ended_at", "updated_by_id", "updated_at"])
    return trip


@transaction.atomic
def record_location(request, trip_id, latitude, longitude):
    trip = get_object_or_404(trips(request).select_for_update(), pk=trip_id)
    if trip.ended_at is not None:
        raise ValidationError({"trip": "This trip has ended."})
    return TransportTripLocation.objects.create(
        school_id=trip.school_id,
        branch_id=trip.branch_id,
        trip=trip,
        latitude=latitude,
        longitude=longitude,
        created_by_id=request.user.pk,
    )
