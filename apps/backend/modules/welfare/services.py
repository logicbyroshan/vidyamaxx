from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.users.models import Membership
from modules.hr.models import StaffProfile
from modules.timetable.models import ProxySubstitution, TimetableEntry
from platform_services.audit.services import record_audit_event
from .models import StaffLeave
from .selectors import visible_leave


WEEKDAY_NAMES = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")


def _linked_staff_for_leave(item: StaffLeave):
    return (
        StaffProfile.objects.filter(school=item.school)
        .filter(Q(membership=item.employee) | Q(user_id=item.employee.user_id))
        .first()
    )


def _leave_dates(start, end, max_days=31):
    total = (end - start).days + 1
    capped = min(max(total, 0), max_days)
    return [start + timedelta(days=offset) for offset in range(capped)]


def _teacher_entries_filter(linked_staff, teacher_name: str):
    q = Q()
    if linked_staff is not None:
        q |= Q(staff_id=linked_staff.id)
    cleaned_name = (teacher_name or "").strip()
    if cleaned_name:
        q |= Q(teacher_name__iexact=cleaned_name)
    return q


def build_leave_cover_counts(school, leave_rows):
    """Batch-computes (affected_counts, covered_counts) without N+1 queries."""
    rows = list(leave_rows)
    if not rows:
        return {}, {}

    min_start = min(r.start for r in rows)
    max_end = max(r.end for r in rows)

    emp_ids = [r.employee_id for r in rows]
    user_ids = [r.employee.user_id for r in rows]
    staff_links = list(
        StaffProfile.objects.filter(school=school)
        .filter(Q(membership_id__in=emp_ids) | Q(user_id__in=user_ids))
        .values("id", "membership_id", "user_id")
    )
    staff_by_emp = {s["membership_id"]: s["id"] for s in staff_links if s["membership_id"]}
    staff_by_user = {s["user_id"]: s["id"] for s in staff_links if s["user_id"]}

    entries = list(
        TimetableEntry.objects.filter(school=school)
        .values("id", "day_of_week", "period_number", "class_section_label", "teacher_name", "staff_id")
    )
    entries_by_day = {}
    for entry in entries:
        entries_by_day.setdefault(entry["day_of_week"], []).append(entry)

    proxies = list(
        ProxySubstitution.objects.filter(
            school=school,
            substitution_date__gte=min_start,
            substitution_date__lte=max_end,
        ).values("substitution_date", "class_section_label", "period_number", "absent_teacher_name")
    )
    proxy_by_date_teacher = {}
    proxy_key_set = set()
    for p in proxies:
        dt = p["substitution_date"]
        name_key = (p["absent_teacher_name"] or "").strip().lower()
        proxy_by_date_teacher.setdefault((dt, name_key), set()).add(
            (p["class_section_label"], p["period_number"])
        )
        proxy_key_set.add((dt, p["class_section_label"], p["period_number"], name_key))

    affected_counts = {}
    covered_counts = {}
    for item in rows:
        teacher_name = (getattr(item.employee.user, "full_name", "") or "").strip()
        name_key = teacher_name.lower()
        linked_staff_id = staff_by_emp.get(item.employee_id) or staff_by_user.get(item.employee.user_id)
        dates = _leave_dates(item.start, item.end)
        matched_slots = 0
        covered_slots = set()
        for dt in dates:
            if dt.weekday() >= 6:
                continue
            weekday = WEEKDAY_NAMES[dt.weekday()]
            for entry in entries_by_day.get(weekday, []):
                matches_staff = linked_staff_id is not None and entry["staff_id"] == linked_staff_id
                matches_name = (entry["teacher_name"] or "").strip().lower() == name_key
                if matches_staff or matches_name:
                    matched_slots += 1
                    key = (dt, entry["class_section_label"], entry["period_number"], name_key)
                    if key in proxy_key_set:
                        covered_slots.add(key)
            for extra in proxy_by_date_teacher.get((dt, name_key), set()):
                covered_slots.add((dt, extra[0], extra[1], name_key))
        affected_counts[item.id] = matched_slots
        covered_counts[item.id] = len(covered_slots)
    return affected_counts, covered_counts


def get_affected_classes_payload(request, pk):
    item = get_object_or_404(
        visible_leave(request).select_related("employee__user", "school"),
        pk=pk,
    )
    teacher_name = (getattr(item.employee.user, "full_name", "") or "").strip()
    linked_staff = _linked_staff_for_leave(item)
    dates = _leave_dates(item.start, item.end)
    weekdays = {WEEKDAY_NAMES[d.weekday()] for d in dates if d.weekday() < 6}

    teacher_filter = _teacher_entries_filter(linked_staff, teacher_name)
    affected_entries = (
        list(
            TimetableEntry.objects.filter(school=item.school, day_of_week__in=weekdays)
            .filter(teacher_filter)
            .order_by("period_number", "class_section_label")
        )
        if teacher_filter and weekdays
        else []
    )
    entries_by_day = {}
    for e in affected_entries:
        entries_by_day.setdefault(e.day_of_week, []).append(e)

    existing_proxies = list(
        ProxySubstitution.objects.filter(
            school=item.school,
            substitution_date__gte=item.start,
            substitution_date__lte=item.end,
        )
    )
    proxy_by_key = {
        (p.substitution_date, p.class_section_label, p.period_number): p
        for p in existing_proxies
    }
    proxy_by_entry_date = {
        (p.substitution_date, p.timetable_entry_id): p
        for p in existing_proxies
        if p.timetable_entry_id
    }

    slots = []
    seen_slot_keys = set()
    for dt in dates:
        if dt.weekday() >= 6:
            continue
        weekday = WEEKDAY_NAMES[dt.weekday()]
        for entry in entries_by_day.get(weekday, []):
            existing = proxy_by_entry_date.get((dt, entry.id)) or proxy_by_key.get(
                (dt, entry.class_section_label, entry.period_number)
            )
            slot_key = (dt, entry.class_section_label, entry.period_number)
            seen_slot_keys.add(slot_key)
            slots.append(
                {
                    "date": dt.isoformat(),
                    "day_of_week": weekday,
                    "timetable_entry_id": str(entry.id),
                    "period_number": entry.period_number,
                    "time_label": entry.time_label,
                    "class_section_label": entry.class_section_label,
                    "subject_name": entry.subject_name,
                    "room_label": entry.room_label,
                    "assigned_substitution": (
                        {
                            "id": str(existing.id),
                            "substitute_staff_id": str(existing.substitute_staff_id) if existing.substitute_staff_id else None,
                            "substitute_teacher_name": existing.substitute_teacher_name,
                            "status": existing.status,
                        }
                        if existing
                        else None
                    ),
                }
            )

    # Include any manually added cover assignments for this teacher within the leave window.
    teacher_key = teacher_name.lower()
    for p in existing_proxies:
        slot_key = (p.substitution_date, p.class_section_label, p.period_number)
        if slot_key in seen_slot_keys:
            continue
        if (p.absent_teacher_name or "").strip().lower() == teacher_key:
            slots.append(
                {
                    "date": p.substitution_date.isoformat(),
                    "day_of_week": WEEKDAY_NAMES[p.substitution_date.weekday()],
                    "timetable_entry_id": str(p.timetable_entry_id) if p.timetable_entry_id else None,
                    "period_number": p.period_number,
                    "time_label": "",
                    "class_section_label": p.class_section_label,
                    "subject_name": p.subject_name,
                    "room_label": "",
                    "assigned_substitution": {
                        "id": str(p.id),
                        "substitute_staff_id": str(p.substitute_staff_id) if p.substitute_staff_id else None,
                        "substitute_teacher_name": p.substitute_teacher_name,
                        "status": p.status,
                    },
                }
            )

    # Compute busy periods for candidate substitute staff so admins avoid double-booking.
    staff_qs = (
        StaffProfile.objects.filter(school=item.school, employment_status=StaffProfile.EmploymentStatus.ACTIVE)
        .order_by("full_name")
    )
    all_day_entries = (
        list(
            TimetableEntry.objects.filter(school=item.school, day_of_week__in=weekdays).values(
                "day_of_week", "period_number", "staff_id", "teacher_name"
            )
        )
        if weekdays
        else []
    )
    busy_by_staff_id = {}
    busy_by_name = {}
    for dt in dates:
        if dt.weekday() >= 6:
            continue
        wd = WEEKDAY_NAMES[dt.weekday()]
        for e in all_day_entries:
            if e["day_of_week"] != wd:
                continue
            token = f"{dt.isoformat()}:{e['period_number']}"
            if e["staff_id"]:
                busy_by_staff_id.setdefault(e["staff_id"], set()).add(token)
            name_lower = (e["teacher_name"] or "").strip().lower()
            if name_lower:
                busy_by_name.setdefault(name_lower, set()).add(token)

    available_staff = []
    for sp in staff_qs:
        if linked_staff is not None and sp.id == linked_staff.id:
            continue
        if (sp.full_name or "").strip().lower() == teacher_key:
            continue
        busy = set(busy_by_staff_id.get(sp.id, set())) | set(
            busy_by_name.get((sp.full_name or "").strip().lower(), set())
        )
        available_staff.append(
            {
                "id": str(sp.id),
                "full_name": sp.full_name,
                "employee_code": sp.employee_code,
                "designation_title": sp.designation_title or "",
                "busy_slots": sorted(busy),
            }
        )

    return {
        "leave_id": str(item.id),
        "teacher_name": teacher_name,
        "start": item.start.isoformat(),
        "end": item.end.isoformat(),
        "status": item.status,
        "slots": slots,
        "available_staff": available_staff,
    }


@transaction.atomic
def assign_substitutions_for_leave(request, item: StaffLeave, assignments: list):
    """Persists ProxySubstitution cover slips for an employee's leave dates."""
    if not assignments:
        return []
    absent_name = (getattr(item.employee.user, "full_name", "") or "").strip() or "Staff Member"
    created_or_updated = []

    staff_ids = {a["substitute_staff_id"] for a in assignments}
    staff_map = {
        sp.id: sp
        for sp in StaffProfile.objects.filter(school=item.school, id__in=staff_ids)
    }
    entry_ids = {a["timetable_entry_id"] for a in assignments if a.get("timetable_entry_id")}
    entry_map = {
        e.id: e
        for e in TimetableEntry.objects.filter(school=item.school, id__in=entry_ids)
    }

    for entry_data in assignments:
        sub_date = entry_data["date"]
        if not (item.start <= sub_date <= item.end):
            raise ValidationError("Cover date must fall inside the leave period.")
        sub_staff = staff_map.get(entry_data["substitute_staff_id"])
        if sub_staff is None:
            raise ValidationError("Selected substitute teacher was not found in this school.")
        if (sub_staff.full_name or "").strip().lower() == absent_name.lower():
            raise ValidationError("Cannot assign the teacher on leave as their own substitute.")

        tt_entry = entry_map.get(entry_data.get("timetable_entry_id")) if entry_data.get("timetable_entry_id") else None
        class_label = (
            tt_entry.class_section_label
            if tt_entry is not None
            else (entry_data.get("class_section_label") or "").strip()
        )
        period_no = tt_entry.period_number if tt_entry is not None else int(entry_data.get("period_number") or 1)
        subject_name = (
            tt_entry.subject_name
            if tt_entry is not None
            else (entry_data.get("subject_name") or "").strip() or "Class Cover"
        )
        if not class_label:
            raise ValidationError("Class / section is required for manual cover assignment.")

        proxy, _ = ProxySubstitution.objects.update_or_create(
            school=item.school,
            substitution_date=sub_date,
            class_section_label=class_label,
            period_number=period_no,
            defaults={
                "branch": item.branch or getattr(request, "branch", None),
                "timetable_entry": tt_entry,
                "subject_name": subject_name,
                "absent_teacher_name": absent_name,
                "substitute_staff": sub_staff,
                "substitute_teacher_name": sub_staff.full_name,
                "reason": item.reason[:200] if item.reason else "Approved Staff Leave",
                "status": "Confirmed",
                "updated_by_id": request.user.pk,
            },
        )
        created_or_updated.append(proxy)

    record_audit_event(
        school_id=item.school_id,
        tenant_id=item.school.tenant_id,
        actor_user_id=request.user.pk,
        actor_name=request.user.full_name,
        actor_role_label=request.membership.user_type,
        category="Operations",
        action="STAFF_LEAVE_COVER_ASSIGNED",
        target_type="StaffLeave",
        target_id=str(item.id),
        metadata={
            "absent_teacher": absent_name,
            "assignments_count": len(created_or_updated),
        },
    )
    return created_or_updated


@transaction.atomic
def assign_cover(request, pk, assignments: list):
    item = get_object_or_404(
        visible_leave(request).select_related("employee__user", "school").select_for_update(of=("self",)),
        pk=pk,
    )
    if item.status == StaffLeave.Status.REJECTED:
        raise ValidationError("Cannot assign class cover for a rejected leave request.")
    return assign_substitutions_for_leave(request, item, assignments)


@transaction.atomic
def apply(request, data):
    employee = Membership.objects.select_for_update().get(pk=request.membership.pk, school=request.school)
    if StaffLeave.objects.filter(
        school=request.school, employee=employee, start__lte=data["end"], end__gte=data["start"],
        status__in=[StaffLeave.Status.PENDING, StaffLeave.Status.APPROVED],
    ).exists():
        raise ValidationError("Overlapping request.")
    return StaffLeave.objects.create(
        employee=employee, school=request.school, branch=employee.default_branch or request.branch,
        created_by_id=request.user.pk, **data
    )


@transaction.atomic
def decide(request, pk, data):
    item = get_object_or_404(
        visible_leave(request).select_related("employee__user", "school").select_for_update(of=("self",)),
        pk=pk,
    )
    if item.status != StaffLeave.Status.PENDING or item.employee.user_id == request.user.pk:
        raise ValidationError("This request cannot be decided.")
    item.status = data["status"]
    item.remarks = data["remarks"]
    item.decided_at = timezone.now()
    item.updated_by_id = request.user.pk
    item.save()

    linked_staff_id = None
    assigned_cover_count = 0
    if item.status == StaffLeave.Status.APPROVED:
        staff_profile = _linked_staff_for_leave(item)
        today = timezone.localdate()
        if staff_profile is not None:
            linked_staff_id = str(staff_profile.id)
            if item.start <= today <= item.end:
                staff_profile.employment_status = StaffProfile.EmploymentStatus.ON_LEAVE
                staff_profile.save(update_fields=["employment_status", "updated_at"])
        substitutions = data.get("substitutions") or []
        if substitutions:
            assigned_cover_count = len(assign_substitutions_for_leave(request, item, substitutions))

    record_audit_event(
        school_id=item.school_id,
        tenant_id=item.school.tenant_id,
        actor_user_id=request.user.pk,
        actor_name=request.user.full_name,
        actor_role_label=request.membership.user_type,
        category="Operations",
        action=f"STAFF_LEAVE_{item.status.upper()}",
        target_type="StaffLeave",
        target_id=str(item.id),
        metadata={
            "employee_id": str(item.employee_id),
            "days": (item.end - item.start).days + 1,
            "linked_staff_id": linked_staff_id,
            "assigned_cover_count": assigned_cover_count,
        },
    )
    return item
