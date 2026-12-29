from datetime import date, timedelta
import pytest
from django.utils import timezone

from modules.campus_life.models import (
    CanteenMenuItem,
    CelebrationWishLog,
    LostFoundItem,
    PTMSession,
    SchoolAchievement,
)
from modules.hr.models import StaffProfile
from modules.students.models import Student


@pytest.mark.django_db
def test_celebrations_upcoming_wish_and_history_pagination(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school = fixture["school_a"]
    today = timezone.localdate()

    # Student with birthday today
    student = Student.objects.create(
        school=school,
        admission_number="CL-STU-001",
        full_name="Aarav Birthday",
        date_of_birth=date(today.year - 12, today.month, today.day),
        class_section_label="7-A",
        status=Student.Status.ACTIVE,
    )
    # Staff with work anniversary in 2 days (guard Feb 29 only)
    anniv_date = today + timedelta(days=2)
    joining_day = min(anniv_date.day, 28) if anniv_date.month == 2 else anniv_date.day
    joining = date(today.year - 3, anniv_date.month, joining_day)
    StaffProfile.objects.create(
        school=school,
        employee_code="CL-EMP-001",
        full_name="Meera Staff",
        joining_date=joining,
        department_name="Mathematics",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
    )

    api_client.force_authenticate(fixture["school_admin_a"])
    res = api_client.get("/api/v1/campus-life/celebrations/upcoming/?days=30")
    assert res.status_code == 200
    body = res.json()
    assert body["summary"]["today_count"] >= 1
    assert any(r["name"] == "Aarav Birthday" and r["is_today"] for r in body["results"])
    assert any(r["name"] == "Meera Staff" and r["occasion"] == "work_anniversary" for r in body["results"])

    # Send a birthday wish
    wish_res = api_client.post(
        "/api/v1/campus-life/celebrations/wish/",
        {
            "wishes": [
                {
                    "occasion": "student_birthday",
                    "recipient_type": "student",
                    "recipient_id": str(student.id),
                    "recipient_name": student.full_name,
                    "recipient_code": student.admission_number,
                    "class_or_dept": student.class_section_label,
                    "channel": "in_app",
                    "message_text": "Happy Birthday Aarav!",
                }
            ]
        },
        format="json",
    )
    assert wish_res.status_code == 201
    assert wish_res.json()["sent_count"] == 1
    assert CelebrationWishLog.objects.filter(school=school, recipient_id=str(student.id)).count() == 1

    # Paginated history
    hist_res = api_client.get("/api/v1/campus-life/celebrations/history/?page=1&page_size=10")
    assert hist_res.status_code == 200
    assert hist_res.json()["count"] == 1


@pytest.mark.django_db
def test_campus_life_crud_and_tenant_isolation(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    api_client.force_authenticate(fixture["school_admin_a"])

    # PTM session + appointment
    sess = api_client.post(
        "/api/v1/campus-life/ptm/sessions/",
        {"title": "Term 1 PTM", "ptm_date": str(timezone.localdate()), "venue": "Hall A"},
        format="json",
    )
    assert sess.status_code == 201
    sess_id = sess.json()["id"]

    appt = api_client.post(
        "/api/v1/campus-life/ptm/appointments/",
        {
            "session": sess_id,
            "student_name": "Riya Verma",
            "class_section_label": "8-B",
            "parent_name": "Sunita Verma",
            "teacher_name": "Ms. Rao",
            "slot_time": "10:00 AM",
        },
        format="json",
    )
    assert appt.status_code == 201

    # Lost & Found auto item code
    lf = api_client.post(
        "/api/v1/campus-life/lost-found/",
        {"item_name": "Steel Bottle", "report_type": "found", "reported_by": "Gate Desk"},
        format="json",
    )
    assert lf.status_code == 201
    assert lf.json()["item_code"].startswith("LF-")

    # Achievement
    ach = api_client.post(
        "/api/v1/campus-life/achievements/",
        {
            "title": "Math Olympiad Gold",
            "recipient_type": "student",
            "recipient_name": "Kabir Sen",
            "class_or_dept": "9-A",
            "category": "Olympiad",
            "level": "state",
            "award_rank": "1st Place",
        },
        format="json",
    )
    assert ach.status_code == 201

    # Canteen menu item
    menu = api_client.post(
        "/api/v1/campus-life/canteen/",
        {"day_of_week": "Monday", "meal_type": "lunch", "item_name": "Rajma Chawal", "price_inr": 45},
        format="json",
    )
    assert menu.status_code == 201

    # Tenant isolation: School B admin cannot see School A items
    api_client.force_authenticate(fixture["school_admin_b"])
    assert api_client.get("/api/v1/campus-life/ptm/sessions/?page=1").json()["count"] == 0
    assert api_client.get("/api/v1/campus-life/lost-found/?page=1").json()["count"] == 0
    assert api_client.get("/api/v1/campus-life/achievements/?page=1").json()["count"] == 0
    assert api_client.get("/api/v1/campus-life/canteen/?page=1").json()["count"] == 0

    assert PTMSession.objects.filter(school=fixture["school_a"]).count() == 1
    assert LostFoundItem.objects.filter(school=fixture["school_a"]).count() == 1
    assert SchoolAchievement.objects.filter(school=fixture["school_a"]).count() == 1
    assert CanteenMenuItem.objects.filter(school=fixture["school_a"]).count() == 1
