from collections import defaultdict

from django.db import transaction
from django.db.models import Q
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import IsAuthenticatedTenantMember
from core.users.models import UserType
from modules.hr.models import StaffProfile
from .models import PeriodSlotDefinition, TimetableEntry
from .services import assign_timetable_entry


class Principal(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.membership.user_type == UserType.SCHOOL_ADMIN


class Requirement(serializers.Serializer):
    subject_name = serializers.CharField(max_length=120)
    teacher_name = serializers.CharField(max_length=150)
    room_label = serializers.CharField(max_length=60)
    count = serializers.IntegerField(min_value=1, max_value=42)


class Plan(serializers.Serializer):
    class_section_label = serializers.CharField(max_length=40)
    days = serializers.ListField(child=serializers.ChoiceField(choices=TimetableEntry.DayOfWeek.choices),
                                 min_length=1, max_length=6)
    lessons = Requirement(many=True, allow_empty=False, max_length=42)
    expected = serializers.ListField(child=serializers.DictField(), min_length=1, max_length=42, required=False)


def teachers(request):
    return StaffProfile.objects.for_school(request.school.pk).for_branch(
        getattr(request.branch, "pk", None)
    ).filter(employment_status=StaffProfile.EmploymentStatus.ACTIVE).order_by("full_name").values_list(
        "full_name", flat=True
    ).distinct()


def periods(request):
    definitions = list(PeriodSlotDefinition.objects.for_school(request.school.pk).for_branch(
        getattr(request.branch, "pk", None)
    ))
    if definitions:
        return {s.period_number: f"{s.start_time} - {s.end_time}" for s in definitions
                if s.slot_type == PeriodSlotDefinition.SlotType.LECTURE}
    # Same numbered teaching periods as the existing timetable editor.
    return dict(enumerate(("08:00 - 08:45", "08:45 - 09:30", "09:30 - 10:15", "10:30 - 11:15",
                           "11:15 - 12:00", "12:45 - 13:30", "13:30 - 14:15"), start=1))


def generate(request, class_section_label, days, lessons):
    days = list(dict.fromkeys(days))
    hours = periods(request)
    staff = set(teachers(request))
    if any(item["teacher_name"] not in staff for item in lessons):
        raise serializers.ValidationError("Select active staff in this branch.")
    busy = defaultdict(set)
    branch_scope = Q(branch=request.branch) | Q(branch__isnull=True)
    for row in TimetableEntry.objects.filter(
        Q(school=request.school) & branch_scope & Q(day_of_week__in=days)
    ):
        busy[row.day_of_week, row.period_number].update([
            ("class", row.class_section_label.casefold()), ("teacher", row.teacher_name.casefold()),
            ("room", row.room_label.casefold()),
        ])
    # One section per plan. Augmenting paths move earlier lessons when a later
    # requirement has fewer feasible periods. Prefer spreading across weekdays.
    slots = [(day, n) for n in hours for day in days]
    if sum(item["count"] for item in lessons) > min(len(slots), 42):
        raise serializers.ValidationError("Too many periods requested.")
    choices = []
    expanded = []
    for item in lessons:
        resources = {("class", class_section_label.casefold()), ("teacher", item["teacher_name"].casefold()),
                     ("room", item["room_label"].casefold())}
        available = [slot for slot in slots if busy[slot].isdisjoint(resources)]
        choices.extend([available] * item["count"])
        expanded.extend([item] * item["count"])
    assigned = {}

    def place(index, seen):
        for slot in choices[index]:
            if slot in seen:
                continue
            seen.add(slot)
            if slot not in assigned or place(assigned[slot], seen):
                assigned[slot] = index
                return True
        return False

    if not all(place(i, set()) for i in range(len(expanded))):
        raise ConflictError(message="No complete schedule fits.", code="NO_SCHEDULE")
    return [
        dict(class_section_label=class_section_label, day_of_week=day, period_number=n, time_label=hours[n],
             **{k: v for k, v in expanded[assigned[day, n]].items() if k != "count"})
        for day in days for n in hours if (day, n) in assigned
    ]


@transaction.atomic
def apply_plan(request, expected, **spec):
    school = request.school
    type(school).objects.select_for_update().get(pk=school.pk)
    rows = generate(request, **spec)
    if rows != expected:
        raise ConflictError(message="Preview has changed.", code="STALE_SCHEDULE")
    for row in rows:
        assign_timetable_entry(school=school, branch=request.branch, actor_membership=request.membership,
                               validated_data=row)
    return rows


class ScheduleGenerator(APIView):
    permission_classes = [Principal]
    serializer_class = Plan

    def get(self, request):
        return Response({"teachers": list(teachers(request))})

    def post(self, request):
        payload = Plan(data=request.data)
        payload.is_valid(raise_exception=True)
        spec = payload.validated_data
        apply = "expected" in spec
        rows = apply_plan(request, **spec) if apply else generate(request, **spec)
        return Response({"results": rows, "applied": apply})
