from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from common.exceptions import ConflictError
from core.campuses.models import Branch
from platform_services.audit.services import record_audit_event

from .models import ExamSeat, ExamSeatingPlan
from .seating_selectors import seating_cycles, seating_students


def _lock_branch(scope):
    # Room and student collision checks span multiple seating plans.
    Branch.objects.select_for_update().get(pk=scope["branch"].pk, school=scope["school"])


def _audit_plan(action, plan, actor):
    record_audit_event(
        action=action, category="Examinations", school_id=plan.school_id,
        actor_user_id=actor.pk, target_type="ExamSeatingPlan", target_id=str(plan.pk),
    )


@transaction.atomic
def save_seating_plan(scope, actor, data, pk=None):
    _lock_branch(scope)
    plan = None
    if pk is not None:
        plan = get_object_or_404(ExamSeatingPlan.objects.filter(**scope), pk=pk)
        if data.get("updated_at") != plan.updated_at:
            raise ConflictError(code="SEATING_PLAN_CHANGED", message="Reload the plan before editing.")

    cycle = get_object_or_404(seating_cycles(scope), pk=data["examination"])
    if not cycle.start_date <= data["exam_date"] <= cycle.end_date:
        raise ValidationError({"exam_date": "Select a date within the examination cycle."})

    other_plans = ExamSeatingPlan.objects.filter(
        **scope, exam_date=data["exam_date"], sitting=data["sitting"],
    )
    if plan is not None:
        other_plans = other_plans.exclude(pk=plan.pk)
    if other_plans.filter(room__iexact=data["room"]).exists():
        raise ConflictError(code="SEATING_ROOM_BOOKED", message="This room is booked for the selected sitting.")

    student_ids = data["students"]
    students = seating_students(scope, cycle).filter(pk__in=student_ids)
    if students.count() != len(student_ids):
        raise ValidationError({"students": "Each selected student must be active in this branch and exam session."})
    if ExamSeat.objects.filter(plan__in=other_plans, student_id__in=student_ids).exists():
        raise ConflictError(code="STUDENT_ALREADY_SEATED", message="A selected student already has a seat for this sitting.")

    fields = {
        "examination": cycle, "exam_date": data["exam_date"], "sitting": data["sitting"],
        "room": data["room"], "capacity": data["capacity"], "updated_by_id": actor.pk,
    }
    if plan is None:
        plan = ExamSeatingPlan.objects.create(**scope, created_by_id=actor.pk, **fields)
        action = "SEATING_PLAN_CREATED"
    else:
        for field, value in fields.items():
            setattr(plan, field, value)
        plan.save(update_fields=[*fields, "updated_at"])
        plan.seats.all().delete()
        action = "SEATING_PLAN_UPDATED"

    ExamSeat.objects.bulk_create([
        ExamSeat(
            **scope, plan=plan, student_id=student_id, number=position, created_by_id=actor.pk,
        )
        for position, student_id in enumerate(student_ids, start=1)
    ])
    _audit_plan(action, plan, actor)
    return plan


@transaction.atomic
def publish_seating_plan(scope, actor, pk):
    _lock_branch(scope)
    plan = get_object_or_404(ExamSeatingPlan.objects.select_for_update().filter(**scope), pk=pk)
    if not plan.seats.exists():
        raise ValidationError({"seats": "Cannot publish a seating plan with no assigned seats."})
    plan.is_published = True
    plan.published_at = timezone.now()
    plan.published_by = actor
    plan.updated_by_id = actor.pk
    plan.save(update_fields=["is_published", "published_at", "published_by", "updated_by_id", "updated_at"])
    _audit_plan("SEATING_PLAN_PUBLISHED", plan, actor)
    return plan


@transaction.atomic
def unpublish_seating_plan(scope, actor, pk):
    _lock_branch(scope)
    plan = get_object_or_404(ExamSeatingPlan.objects.select_for_update().filter(**scope), pk=pk)
    plan.is_published = False
    plan.published_at = None
    plan.published_by = None
    plan.updated_by_id = actor.pk
    plan.save(update_fields=["is_published", "published_at", "published_by", "updated_by_id", "updated_at"])
    _audit_plan("SEATING_PLAN_UNPUBLISHED", plan, actor)
    return plan


@transaction.atomic
def delete_seating_plan(scope, actor, pk):
    _lock_branch(scope)
    plan = get_object_or_404(ExamSeatingPlan.objects.filter(**scope), pk=pk)
    _audit_plan("SEATING_PLAN_DELETED", plan, actor)
    plan.delete()
