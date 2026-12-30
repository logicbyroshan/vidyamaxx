from collections import defaultdict
import math

from django.db import transaction
from django.db.models import Q
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.users.models import UserType
from modules.academics.models import ClassSubjectMapping, GradeClass, Section, Subject
from modules.hr.models import StaffProfile
from platform_services.audit.services import record_audit_event
from .models import PeriodSlotDefinition, SchoolRoom, TimetableEntry
from .services import assign_timetable_entry

EXEMPT_ROOMS = {"ground", "sports ground", "online", "tba"}


class Principal(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL)


class Requirement(serializers.Serializer):
    subject_name = serializers.CharField(max_length=120)
    teacher_name = serializers.CharField(max_length=150)
    room_label = serializers.CharField(max_length=60)
    count = serializers.IntegerField(min_value=1, max_value=42)
    entry_type = serializers.ChoiceField(
        choices=TimetableEntry.EntryType.choices,
        default=TimetableEntry.EntryType.CORE,
        required=False,
    )


class Plan(serializers.Serializer):
    class_section_label = serializers.CharField(max_length=40)
    days = serializers.ListField(
        child=serializers.ChoiceField(choices=TimetableEntry.DayOfWeek.choices),
        min_length=1,
        max_length=6,
    )
    lessons = Requirement(many=True, allow_empty=False, max_length=42)
    replace_existing = serializers.BooleanField(default=False, required=False)
    expected = serializers.ListField(child=serializers.DictField(), min_length=1, max_length=42, required=False)


def _branch_q(request):
    branch = getattr(request, "branch", None)
    if branch is None:
        return Q(branch__isnull=True)
    return Q(branch=branch) | Q(branch__isnull=True)


def _normalize_class_label(grade_name: str, section_name: str) -> str:
    clean_grade = grade_name.strip()
    if clean_grade.lower().startswith("class "):
        clean_grade = clean_grade[6:].strip()
    clean_sec = section_name.strip()
    return f"{clean_grade}-{clean_sec}" if clean_sec else clean_grade


def teachers(request):
    return (
        StaffProfile.objects.for_school(request.school.pk)
        .for_branch(getattr(request.branch, "pk", None))
        .filter(employment_status=StaffProfile.EmploymentStatus.ACTIVE)
        .order_by("full_name")
        .values_list("full_name", flat=True)
        .distinct()
    )


def periods(request):
    definitions = list(
        PeriodSlotDefinition.objects.for_school(request.school.pk).for_branch(
            getattr(request.branch, "pk", None)
        )
    )
    if definitions:
        return {
            s.period_number: f"{s.start_time} - {s.end_time}"
            for s in definitions
            if s.slot_type == PeriodSlotDefinition.SlotType.LECTURE
        }
    return dict(
        enumerate(
            (
                "08:00 - 08:45",
                "08:45 - 09:30",
                "09:30 - 10:15",
                "10:30 - 11:15",
                "11:15 - 12:00",
                "12:45 - 13:30",
                "13:30 - 14:15",
            ),
            start=1,
        )
    )


def _planner_metadata(request):
    school_id = request.school.pk
    branch_id = getattr(request.branch, "pk", None)
    branch_scope = _branch_q(request)

    teacher_list = list(teachers(request))
    hours = periods(request)
    period_list = [{"period_number": n, "time_label": lbl} for n, lbl in sorted(hours.items())]

    subject_names = list(
        Subject.objects.for_school(school_id)
        .for_branch(branch_id)
        .order_by("name")
        .values_list("name", flat=True)
        .distinct()
    )

    rooms = set(
        SchoolRoom.objects.for_school(school_id)
        .for_branch(branch_id)
        .values_list("name", flat=True)
    )

    existing_qs = TimetableEntry.objects.filter(Q(school=request.school) & branch_scope)
    existing_counts = defaultdict(int)
    for row in existing_qs.values("class_section_label", "room_label", "subject_name"):
        existing_counts[row["class_section_label"]] += 1
        if row["room_label"]:
            rooms.add(row["room_label"])
        if row["subject_name"] and row["subject_name"] not in subject_names:
            subject_names.append(row["subject_name"])

    mappings_by_grade = defaultdict(list)
    for mapping in (
        ClassSubjectMapping.objects.for_school(school_id)
        .for_branch(branch_id)
        .select_related("grade_class", "subject")
        .order_by("subject__name")
    ):
        mappings_by_grade[mapping.grade_class_id].append(
            {
                "subject_name": mapping.subject.name,
                "teacher_name": mapping.teacher_in_charge or "",
                "room_label": mapping.grade_class.room_number or "Room 101",
                "count": max(1, min(42, int(mapping.weekly_periods or 1))),
                "entry_type": TimetableEntry.EntryType.CORE,
            }
        )

    classes = []
    seen_labels = set()
    sections = (
        Section.objects.for_school(school_id)
        .for_branch(branch_id)
        .select_related("grade_class")
        .order_by("grade_class__display_order", "grade_class__numeric_grade", "name")
    )
    for sec in sections:
        label = _normalize_class_label(sec.grade_class.name, sec.name)
        seen_labels.add(label.casefold())
        room = sec.room_number or sec.grade_class.room_number or "Room 101"
        if room:
            rooms.add(room)
        classes.append(
            {
                "label": label,
                "grade_class_name": sec.grade_class.name,
                "section_name": sec.name,
                "room_number": room,
                "existing_count": existing_counts.get(label, 0),
                "default_lessons": [
                    {
                        **item,
                        "room_label": room if room else item["room_label"],
                    }
                    for item in mappings_by_grade.get(sec.grade_class_id, [])
                ],
            }
        )

    for label, cnt in sorted(existing_counts.items()):
        if label.casefold() not in seen_labels:
            classes.append(
                {
                    "label": label,
                    "grade_class_name": label,
                    "section_name": "",
                    "room_number": "Room 101",
                    "existing_count": cnt,
                    "default_lessons": [],
                }
            )

    return {
        "teachers": teacher_list,
        "subjects": sorted(set(subject_names), key=str.casefold),
        "rooms": sorted({r.strip() for r in rooms if r and r.strip()}, key=str.casefold),
        "periods": period_list,
        "classes": classes,
        "existing_counts": dict(existing_counts),
    }


def generate(request, class_section_label, days, lessons, replace_existing=False):
    class_section_label = class_section_label.strip()
    days = list(dict.fromkeys(days))
    hours = periods(request)
    if not hours:
        raise serializers.ValidationError("Configure at least one lecture period before generating a schedule.")

    staff_map = {name.strip().casefold(): name.strip() for name in teachers(request)}
    normalized_lessons = []
    for item in lessons:
        t_key = item["teacher_name"].strip().casefold()
        if t_key not in staff_map:
            raise serializers.ValidationError(
                f"Teacher '{item['teacher_name']}' is not an active staff member in this branch."
            )
        normalized_lessons.append(
            {
                "subject_name": item["subject_name"].strip(),
                "teacher_name": staff_map[t_key],
                "room_label": item["room_label"].strip() or "Room 101",
                "count": int(item["count"]),
                "entry_type": item.get("entry_type", TimetableEntry.EntryType.CORE),
            }
        )

    busy = defaultdict(set)
    branch_scope = _branch_q(request)
    existing_qs = TimetableEntry.objects.filter(
        Q(school=request.school) & branch_scope & Q(day_of_week__in=days)
    )
    class_cf = class_section_label.casefold()
    for row in existing_qs:
        if replace_existing and row.class_section_label.casefold() == class_cf:
            continue
        slot_tokens = [
            ("class", row.class_section_label.casefold()),
            ("teacher", row.teacher_name.casefold()),
        ]
        room_cf = row.room_label.strip().casefold()
        if room_cf and room_cf not in EXEMPT_ROOMS:
            slot_tokens.append(("room", room_cf))
        busy[row.day_of_week, row.period_number].update(slot_tokens)

    period_numbers = sorted(hours.keys())
    slots = [(day, n) for n in period_numbers for day in days]
    total_requested = sum(item["count"] for item in normalized_lessons)
    if total_requested > min(len(slots), 42):
        raise serializers.ValidationError(
            f"Requested {total_requested} periods, exceeding the {min(len(slots), 42)} available weekly slots."
        )

    class_free_slots = [slot for slot in slots if ("class", class_cf) not in busy[slot]]
    if total_requested > len(class_free_slots):
        raise ConflictError(
            message=(
                f"Class '{class_section_label}' only has {len(class_free_slots)} free periods "
                f"across the selected days (requested {total_requested}). "
                "Enable 'Replace existing schedule' or reduce period counts."
            ),
            code="NO_SCHEDULE",
        )

    day_index = {d: idx for idx, d in enumerate(days)}
    period_index = {n: idx for idx, n in enumerate(period_numbers)}

    unit_specs = []
    for req_idx, item in enumerate(normalized_lessons):
        room_cf = item["room_label"].casefold()
        resources = {("class", class_cf), ("teacher", item["teacher_name"].casefold())}
        if room_cf not in EXEMPT_ROOMS:
            resources.add(("room", room_cf))
        available = [slot for slot in slots if busy[slot].isdisjoint(resources)]
        if len(available) < item["count"]:
            raise ConflictError(
                message=(
                    f"'{item['subject_name']}' ({item['teacher_name']} / {item['room_label']}) needs "
                    f"{item['count']} slots, but only {len(available)} conflict-free slots exist."
                ),
                code="NO_SCHEDULE",
            )
        max_per_day = max(1, math.ceil(item["count"] / len(days)))
        unit_specs.append((len(available), req_idx, item, available, max_per_day))

    # Schedule most constrained requirements first and rotate day/period preference
    # so subjects spread evenly across weekdays instead of clustering on Monday / Period 1.
    unit_specs.sort(key=lambda entry: (entry[0], entry[1]))
    expanded = []
    choices = []
    for _, req_idx, item, available, max_per_day in unit_specs:
        for k in range(item["count"]):
            day_offset = (req_idx + k) % len(days)
            period_offset = (req_idx + k // len(days)) % len(period_numbers)
            ordered = sorted(
                available,
                key=lambda slot: (
                    (day_index[slot[0]] - day_offset) % len(days),
                    (period_index[slot[1]] - period_offset) % len(period_numbers),
                ),
            )
            expanded.append((req_idx, item, max_per_day))
            choices.append(ordered)

    def solve(enforce_daily_cap: bool):
        assigned = {}
        subject_day_counts = defaultdict(int)

        def place(index, seen):
            req_idx, item, max_per_day = expanded[index]
            subj_key = (req_idx, item["subject_name"].casefold())
            for slot in choices[index]:
                if slot in seen:
                    continue
                if enforce_daily_cap and slot not in assigned:
                    if subject_day_counts[(subj_key, slot[0])] >= max_per_day:
                        continue
                seen.add(slot)
                if slot not in assigned:
                    assigned[slot] = index
                    subject_day_counts[(subj_key, slot[0])] += 1
                    return True
                prev_idx = assigned[slot]
                prev_req, prev_item, _ = expanded[prev_idx]
                prev_key = (prev_req, prev_item["subject_name"].casefold())
                if enforce_daily_cap and subject_day_counts[(subj_key, slot[0])] >= max_per_day and prev_key != subj_key:
                    continue
                if place(prev_idx, seen):
                    subject_day_counts[(prev_key, slot[0])] -= 1
                    assigned[slot] = index
                    subject_day_counts[(subj_key, slot[0])] += 1
                    return True
            return False

        if all(place(i, set()) for i in range(len(expanded))):
            return assigned
        return None

    assigned = solve(enforce_daily_cap=True)
    if assigned is None:
        assigned = solve(enforce_daily_cap=False)
    if assigned is None:
        raise ConflictError(
            message="No complete conflict-free schedule fits all teacher and room constraints.",
            code="NO_SCHEDULE",
        )

    return [
        {
            "class_section_label": class_section_label,
            "day_of_week": day,
            "period_number": n,
            "time_label": hours[n],
            "subject_name": expanded[assigned[day, n]][1]["subject_name"],
            "teacher_name": expanded[assigned[day, n]][1]["teacher_name"],
            "room_label": expanded[assigned[day, n]][1]["room_label"],
            "entry_type": expanded[assigned[day, n]][1]["entry_type"],
        }
        for day in days
        for n in period_numbers
        if (day, n) in assigned
    ]


def _slot_signature(rows):
    return [
        (
            row.get("day_of_week"),
            int(row.get("period_number", 0)),
            (row.get("subject_name") or "").strip(),
            (row.get("teacher_name") or "").strip(),
            (row.get("room_label") or "").strip(),
        )
        for row in rows
    ]


@transaction.atomic
def apply_plan(request, expected, **spec):
    school = request.school
    type(school).objects.select_for_update().get(pk=school.pk)
    rows = generate(request, **spec)
    if _slot_signature(rows) != _slot_signature(expected):
        raise ConflictError(message="Preview has changed.", code="STALE_SCHEDULE")

    if spec.get("replace_existing"):
        TimetableEntry.objects.filter(
            Q(school=school)
            & _branch_q(request)
            & Q(
                class_section_label__iexact=spec["class_section_label"].strip(),
                day_of_week__in=list(dict.fromkeys(spec["days"])),
            )
        ).delete()

    for row in rows:
        assign_timetable_entry(
            school=school,
            branch=request.branch,
            actor_membership=request.membership,
            validated_data=row,
        )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=request.membership.user_id,
        actor_name=request.membership.user.full_name,
        actor_role_label=request.membership.user_type,
        category="Academics",
        action="TIMETABLE_AUTO_GENERATED",
        target_type="TimetableEntry",
        target_id=spec["class_section_label"].strip(),
        metadata={
            "class_section": spec["class_section_label"].strip(),
            "days": list(dict.fromkeys(spec["days"])),
            "slots_count": len(rows),
            "replace_existing": bool(spec.get("replace_existing")),
        },
    )
    return rows


class ScheduleGenerator(APIView):
    permission_classes = [Principal]
    serializer_class = Plan

    def get(self, request):
        meta = _planner_metadata(request)
        class_sec = request.query_params.get("class_section", "").strip()
        if class_sec:
            entries = TimetableEntry.objects.filter(
                Q(school=request.school) & _branch_q(request) & Q(class_section_label__iexact=class_sec)
            ).order_by("day_of_week", "period_number")
            meta["existing_entries"] = [
                {
                    "id": str(e.id),
                    "day_of_week": e.day_of_week,
                    "period_number": e.period_number,
                    "subject_name": e.subject_name,
                    "teacher_name": e.teacher_name,
                    "room_label": e.room_label,
                }
                for e in entries
            ]
        return Response(meta)

    def post(self, request):
        payload = Plan(data=request.data)
        payload.is_valid(raise_exception=True)
        spec = payload.validated_data
        apply = "expected" in spec
        rows = apply_plan(request, **spec) if apply else generate(request, **spec)
        return Response({"results": rows, "applied": apply})
