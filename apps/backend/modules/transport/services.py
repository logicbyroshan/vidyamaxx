from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from common.exceptions import ConflictError
from modules.students.models import Student
from platform_services.notifications.models import InAppNotification, NotificationDeliveryAttempt
from platform_services.notifications.services import evaluate_recipient_consent
from .models import TransportPass, TransportPickupEvent, TransportTrip, TransportTripLocation
from .selectors import linked_family_users, passes, routes, trips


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
        now = timezone.now()
        trip.ended_at = now
        if trip.live_tracking_enabled:
            trip.live_tracking_enabled = False
            trip.tracking_revoked_at = now
        trip.updated_by_id = request.user.pk
        trip.save(
            update_fields=[
                "ended_at",
                "live_tracking_enabled",
                "tracking_revoked_at",
                "updated_by_id",
                "updated_at",
            ]
        )
    return trip


@transaction.atomic
def set_trip_live_tracking(request, trip_id, live_tracking_enabled):
    trip = get_object_or_404(trips(request).select_for_update(), pk=trip_id)
    if live_tracking_enabled and trip.ended_at is not None:
        raise ValidationError({"trip": "Cannot enable live tracking on an ended trip."})

    if live_tracking_enabled:
        trip.live_tracking_enabled = True
        trip.tracking_revoked_at = None
    else:
        trip.live_tracking_enabled = False
        trip.tracking_revoked_at = timezone.now()
    trip.updated_by_id = request.user.pk
    trip.save(update_fields=["live_tracking_enabled", "tracking_revoked_at", "updated_by_id", "updated_at"])
    return trip


@transaction.atomic
def record_location(request, trip_id, latitude, longitude, source=TransportTripLocation.Source.MANUAL):
    trip = get_object_or_404(trips(request).select_for_update(), pk=trip_id)
    if trip.ended_at is not None:
        raise ValidationError({"trip": "This trip has ended."})
    return TransportTripLocation.objects.create(
        school_id=trip.school_id,
        branch_id=trip.branch_id,
        trip=trip,
        latitude=latitude,
        longitude=longitude,
        source=source,
        created_by_id=request.user.pk,
    )


def _pickup_event_label(event_type):
    labels = {
        TransportPickupEvent.EventType.ARRIVING: "arriving at stop",
        TransportPickupEvent.EventType.BOARDED: "boarded the bus",
        TransportPickupEvent.EventType.PICKED_UP: "picked up",
        TransportPickupEvent.EventType.DROPPED_OFF: "dropped off",
    }
    return labels.get(event_type, event_type.lower().replace("_", " "))


@transaction.atomic
def record_pickup_event(request, trip_id, student, event_type, stop=""):
    """
    Atomically records a deduplicated pickup/drop-off event for a student with an active
    TransportPass on the trip's route, then dispatches strictly LOCAL consent-aware
    in-app notifications ONLY to that student's linked family users.
    Never invokes external SMS, email, or WhatsApp providers.
    """
    trip = get_object_or_404(trips(request).select_for_update().select_related("route"), pk=trip_id)
    if trip.ended_at is not None:
        raise ValidationError({"trip": "This trip has ended."})

    transport_pass = (
        TransportPass.objects.for_school(trip.school_id)
        .filter(
            route=trip.route,
            student_id=student,
            branch_id=trip.branch_id,
            student__school_id=trip.school_id,
            student__status=Student.Status.ACTIVE,
        )
        .select_related("student")
        .first()
    )
    if transport_pass is None:
        raise ValidationError({"student": "Student does not have an active transport pass on this route."})

    if TransportPickupEvent.objects.filter(
        trip=trip, student_id=transport_pass.student_id, event_type=event_type
    ).exists():
        raise ConflictError(
            message="This pickup event has already been recorded for this student on this trip.",
            code="DUPLICATE_PICKUP_EVENT",
        )

    resolved_stop = (stop or transport_pass.stop or "").strip()[:120]
    try:
        with transaction.atomic():
            event = TransportPickupEvent.objects.create(
                school_id=trip.school_id,
                branch_id=trip.branch_id,
                trip=trip,
                student=transport_pass.student,
                stop=resolved_stop,
                event_type=event_type,
                triggered_by_id=request.user.pk,
                notified_count=0,
                created_by_id=request.user.pk,
                updated_by_id=request.user.pk,
            )
    except IntegrityError:
        raise ConflictError(
            message="This pickup event has already been recorded for this student on this trip.",
            code="DUPLICATE_PICKUP_EVENT",
        )

    recipients = linked_family_users(trip.school, trip.branch, transport_pass.student)
    event_phrase = _pickup_event_label(event_type)
    subject = f"Transport Alert: {transport_pass.student.full_name} {event_phrase}"
    stop_suffix = f" at {resolved_stop}" if resolved_stop else ""
    body = (
        f"[Local simulated alert] {transport_pass.student.full_name} ({transport_pass.student.admission_number}) "
        f"was marked '{event_type}' on route {trip.route.route_code} ({trip.route.route_name}){stop_suffix}."
    )[:2000]

    now = timezone.now()
    notified_count = 0
    blocked_count = 0
    for recipient in recipients:
        idempotency_key = f"transport-pickup:{event.pk}:{recipient.pk}:in_app"
        consented, block_reason = evaluate_recipient_consent(
            trip.school,
            trip.branch,
            recipient,
            channel=NotificationDeliveryAttempt.Channel.IN_APP,
            category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
        )
        if not consented:
            blocked_count += 1
            NotificationDeliveryAttempt.objects.create(
                school_id=trip.school_id,
                branch_id=trip.branch_id,
                recipient_user=recipient,
                channel=NotificationDeliveryAttempt.Channel.IN_APP,
                category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
                subject=subject[:200],
                message_body=body,
                status=NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT,
                attempt_count=0,
                max_retries=1,
                is_simulated=True,
                simulated_provider_ref="",
                last_error=block_reason[:255],
                idempotency_key=idempotency_key[:120],
                next_retry_at=None,
                delivered_at=None,
                created_by_id=request.user.pk,
                updated_by_id=request.user.pk,
            )
            continue

        sim_ref = f"SIM-TRANSPORT-{str(event.pk).replace('-', '')[:8].upper()}-{str(recipient.pk).replace('-', '')[:6].upper()}"
        NotificationDeliveryAttempt.objects.create(
            school_id=trip.school_id,
            branch_id=trip.branch_id,
            recipient_user=recipient,
            channel=NotificationDeliveryAttempt.Channel.IN_APP,
            category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
            subject=subject[:200],
            message_body=body,
            status=NotificationDeliveryAttempt.Status.DELIVERED,
            attempt_count=1,
            max_retries=1,
            is_simulated=True,
            simulated_provider_ref=sim_ref,
            last_error="",
            idempotency_key=idempotency_key[:120],
            next_retry_at=None,
            delivered_at=now,
            created_by_id=request.user.pk,
            updated_by_id=request.user.pk,
        )
        InAppNotification.objects.create(
            school_id=trip.school_id,
            branch_id=trip.branch_id,
            recipient_user_id=recipient.pk,
            title=subject[:200],
            description=body,
            notification_type=InAppNotification.Type.INFO,
            created_by_id=request.user.pk,
            updated_by_id=request.user.pk,
        )
        notified_count += 1

    if notified_count:
        event.notified_count = notified_count
        event.save(update_fields=["notified_count", "updated_at"])

    return event, {
        "recipients_found": len(recipients),
        "notified_count": notified_count,
        "blocked_no_consent_count": blocked_count,
        "is_simulated": True,
    }
