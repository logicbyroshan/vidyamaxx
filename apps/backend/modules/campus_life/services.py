"""Services for campus life celebrations calendar calculations."""

from datetime import date
from django.utils import timezone
from modules.hr.models import StaffProfile
from modules.students.models import Student
from .models import CelebrationWishLog


def _next_occurrence(origin: date, today: date) -> date:
    """Compute next annual occurrence of origin date on or after today, handling Feb 29."""
    for year in (today.year, today.year + 1):
        try:
            candidate = date(year, origin.month, origin.day)
        except ValueError:
            candidate = date(year, 2, 28)
        if candidate >= today:
            return candidate
    return date(today.year + 1, origin.month, min(origin.day, 28))


def _parse_optional_dob(raw_value) -> date | None:
    if not raw_value:
        return None
    if isinstance(raw_value, date):
        return raw_value
    text = str(raw_value).strip()[:10]
    try:
        return date.fromisoformat(text)
    except ValueError:
        return None


def compute_upcoming_celebrations(school, *, days: int = 30, occasion_filter: str | None = None):
    today = timezone.localdate()
    days = max(1, min(int(days or 30), 365))

    recent_wishes = set(
        CelebrationWishLog.objects.filter(
            school=school,
            event_date__year=today.year,
        ).values_list("recipient_type", "recipient_id", "occasion")
    )

    items = []

    if not occasion_filter or occasion_filter == "student_birthday":
        students = Student.objects.filter(
            school=school,
            status=Student.Status.ACTIVE,
            date_of_birth__isnull=False,
        ).only(
            "id",
            "full_name",
            "admission_number",
            "class_section_label",
            "date_of_birth",
            "guardian_phone",
            "guardian_email",
            "primary_guardian_name",
        )
        for s in students:
            next_dt = _next_occurrence(s.date_of_birth, today)
            delta = (next_dt - today).days
            if delta <= days:
                items.append(
                    {
                        "id": f"student_birthday:{s.id}",
                        "recipient_id": str(s.id),
                        "recipient_type": "student",
                        "occasion": "student_birthday",
                        "name": s.full_name,
                        "code": s.admission_number,
                        "class_or_dept": s.class_section_label or "—",
                        "contact_phone": s.guardian_phone or "",
                        "contact_email": s.guardian_email or "",
                        "event_date": next_dt.isoformat(),
                        "original_date": s.date_of_birth.isoformat(),
                        "days_until": delta,
                        "is_today": delta == 0,
                        "years_count": max(0, next_dt.year - s.date_of_birth.year),
                        "wished": ("student", str(s.id), "student_birthday") in recent_wishes,
                    }
                )

    staff_qs = StaffProfile.objects.filter(
        school=school,
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
    ).only(
        "id",
        "full_name",
        "employee_code",
        "department_name",
        "designation_title",
        "joining_date",
        "phone",
        "email",
        "custom_fields_json",
    )

    for st in staff_qs:
        if not occasion_filter or occasion_filter == "work_anniversary":
            if st.joining_date and st.joining_date < today:
                next_anniv = _next_occurrence(st.joining_date, today)
                delta = (next_anniv - today).days
                years = next_anniv.year - st.joining_date.year
                if years >= 1 and delta <= days:
                    items.append(
                        {
                            "id": f"work_anniversary:{st.id}",
                            "recipient_id": str(st.id),
                            "recipient_type": "staff",
                            "occasion": "work_anniversary",
                            "name": st.full_name,
                            "code": st.employee_code,
                            "class_or_dept": st.department_name or st.designation_title or "Staff",
                            "contact_phone": st.phone or "",
                            "contact_email": st.email or "",
                            "event_date": next_anniv.isoformat(),
                            "original_date": st.joining_date.isoformat(),
                            "days_until": delta,
                            "is_today": delta == 0,
                            "years_count": years,
                            "wished": ("staff", str(st.id), "work_anniversary") in recent_wishes,
                        }
                    )

        if not occasion_filter or occasion_filter == "staff_birthday":
            raw_dob = (st.custom_fields_json or {}).get("date_of_birth")
            dob = _parse_optional_dob(raw_dob)
            if dob:
                next_bday = _next_occurrence(dob, today)
                delta = (next_bday - today).days
                if delta <= days:
                    items.append(
                        {
                            "id": f"staff_birthday:{st.id}",
                            "recipient_id": str(st.id),
                            "recipient_type": "staff",
                            "occasion": "staff_birthday",
                            "name": st.full_name,
                            "code": st.employee_code,
                            "class_or_dept": st.department_name or st.designation_title or "Staff",
                            "contact_phone": st.phone or "",
                            "contact_email": st.email or "",
                            "event_date": next_bday.isoformat(),
                            "original_date": dob.isoformat(),
                            "days_until": delta,
                            "is_today": delta == 0,
                            "years_count": max(0, next_bday.year - dob.year),
                            "wished": ("staff", str(st.id), "staff_birthday") in recent_wishes,
                        }
                    )

    items.sort(key=lambda row: (row["days_until"], row["name"].lower()))

    month_sent = CelebrationWishLog.objects.filter(
        school=school,
        created_at__year=today.year,
        created_at__month=today.month,
    ).count()

    today_count = sum(1 for r in items if r["is_today"])
    upcoming_7_count = sum(1 for r in items if r["days_until"] <= 7)
    anniv_count = sum(1 for r in items if r["occasion"] == "work_anniversary")

    return {
        "results": items,
        "summary": {
            "today_count": today_count,
            "upcoming_7_days": upcoming_7_count,
            "work_anniversaries": anniv_count,
            "wishes_sent_this_month": month_sent,
            "total_in_window": len(items),
        },
    }
