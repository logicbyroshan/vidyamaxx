"""
AdarshFlow Campus Life Modules Models

Covers:
1. Celebrations & Birthday Wishes (`CelebrationWishTemplate`, `CelebrationWishLog`)
2. PTM Scheduler (`PTMSession`, `PTMAppointment`)
3. Lost & Found Desk (`LostFoundItem`)
4. Achievements & Awards (`SchoolAchievement`)
5. Canteen & Meal Menu (`CanteenMenuItem`)
"""

import secrets
import string
from decimal import Decimal
from django.db import models
from django.utils import timezone
from common.models import TenantScopedModel


def generate_google_meet_link() -> str:
    """Generate a Google Meet-style room URL (https://meet.google.com/xxx-xxxx-xxx)."""
    alphabet = string.ascii_lowercase
    p1 = "".join(secrets.choice(alphabet) for _ in range(3))
    p2 = "".join(secrets.choice(alphabet) for _ in range(4))
    p3 = "".join(secrets.choice(alphabet) for _ in range(3))
    return f"https://meet.google.com/{p1}-{p2}-{p3}"


class CelebrationWishTemplate(TenantScopedModel):
    class Occasion(models.TextChoices):
        STUDENT_BIRTHDAY = "student_birthday", "Student Birthday"
        STAFF_BIRTHDAY = "staff_birthday", "Staff Birthday"
        WORK_ANNIVERSARY = "work_anniversary", "Work Anniversary"

    class Channel(models.TextChoices):
        IN_APP = "in_app", "In-App"
        WHATSAPP = "whatsapp", "WhatsApp"
        EMAIL = "email", "Email"

    title = models.CharField(max_length=120)
    occasion = models.CharField(max_length=32, choices=Occasion.choices, default=Occasion.STUDENT_BIRTHDAY)
    channel = models.CharField(max_length=20, choices=Channel.choices, default=Channel.IN_APP)
    body_en = models.TextField()
    body_hi = models.TextField(blank=True, default="")
    is_default = models.BooleanField(default=False)

    class Meta:
        db_table = "campus_life_celebration_template"
        ordering = ["occasion", "-is_default", "title"]


class CelebrationWishLog(TenantScopedModel):
    class Occasion(models.TextChoices):
        STUDENT_BIRTHDAY = "student_birthday", "Student Birthday"
        STAFF_BIRTHDAY = "staff_birthday", "Staff Birthday"
        WORK_ANNIVERSARY = "work_anniversary", "Work Anniversary"

    class RecipientType(models.TextChoices):
        STUDENT = "student", "Student"
        STAFF = "staff", "Staff"

    class Channel(models.TextChoices):
        IN_APP = "in_app", "In-App"
        WHATSAPP = "whatsapp", "WhatsApp"
        EMAIL = "email", "Email"

    class DeliveryStatus(models.TextChoices):
        SENT = "sent", "Sent"
        QUEUED = "queued", "Queued"

    occasion = models.CharField(max_length=32, choices=Occasion.choices, db_index=True)
    recipient_type = models.CharField(max_length=16, choices=RecipientType.choices, db_index=True)
    recipient_id = models.CharField(max_length=64, db_index=True)
    recipient_name = models.CharField(max_length=150)
    recipient_code = models.CharField(max_length=50, blank=True, default="")
    class_or_dept = models.CharField(max_length=80, blank=True, default="")
    event_date = models.DateField(default=timezone.localdate, db_index=True)
    channel = models.CharField(max_length=20, choices=Channel.choices, default=Channel.IN_APP)
    message_text = models.TextField()
    status = models.CharField(max_length=20, choices=DeliveryStatus.choices, default=DeliveryStatus.SENT)
    sent_by_name = models.CharField(max_length=120, blank=True, default="")

    class Meta:
        db_table = "campus_life_celebration_wish_log"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["school", "event_date", "occasion"], name="idx_cl_wish_sch_dt_occ"),
        ]


class PTMSession(TenantScopedModel):
    class Status(models.TextChoices):
        UPCOMING = "upcoming", "Upcoming"
        ACTIVE = "active", "Active"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    class MeetingMode(models.TextChoices):
        IN_PERSON = "in_person", "In-Person"
        GOOGLE_MEET = "google_meet", "Google Meet"
        HYBRID = "hybrid", "Hybrid"

    class LiveStatus(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        LIVE = "live", "Live"
        ENDED = "ended", "Ended"

    title = models.CharField(max_length=160)
    ptm_date = models.DateField(db_index=True)
    start_time = models.CharField(max_length=20, default="09:00 AM")
    end_time = models.CharField(max_length=20, default="01:00 PM")
    slot_duration_minutes = models.PositiveSmallIntegerField(default=15)
    venue = models.CharField(max_length=120, default="School Auditorium")
    classes_label = models.CharField(max_length=120, default="All Classes")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.UPCOMING, db_index=True)
    meeting_mode = models.CharField(
        max_length=20,
        choices=MeetingMode.choices,
        default=MeetingMode.GOOGLE_MEET,
        db_index=True,
    )
    meeting_link = models.CharField(max_length=255, blank=True, default="")
    live_status = models.CharField(
        max_length=20,
        choices=LiveStatus.choices,
        default=LiveStatus.SCHEDULED,
        db_index=True,
    )
    notes = models.TextField(blank=True, default="")

    def save(self, *args, **kwargs):
        if self.meeting_mode in (self.MeetingMode.GOOGLE_MEET, self.MeetingMode.HYBRID) and not self.meeting_link.strip():
            self.meeting_link = generate_google_meet_link()
        super().save(*args, **kwargs)

    class Meta:
        db_table = "campus_life_ptm_session"
        ordering = ["-ptm_date", "-created_at"]


class PTMAppointment(TenantScopedModel):
    class Status(models.TextChoices):
        BOOKED = "booked", "Booked"
        COMPLETED = "completed", "Completed"
        NO_SHOW = "no_show", "No Show"
        CANCELLED = "cancelled", "Cancelled"

    session = models.ForeignKey(PTMSession, on_delete=models.CASCADE, related_name="appointments")
    student_name = models.CharField(max_length=150)
    admission_number = models.CharField(max_length=50, blank=True, default="")
    class_section_label = models.CharField(max_length=40, blank=True, default="")
    parent_name = models.CharField(max_length=150)
    parent_phone = models.CharField(max_length=30, blank=True, default="")
    teacher_name = models.CharField(max_length=150)
    slot_time = models.CharField(max_length=25, default="09:15 AM")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.BOOKED, db_index=True)
    meeting_mode = models.CharField(
        max_length=20,
        choices=PTMSession.MeetingMode.choices,
        default=PTMSession.MeetingMode.GOOGLE_MEET,
        db_index=True,
    )
    meeting_link = models.CharField(max_length=255, blank=True, default="")
    live_status = models.CharField(
        max_length=20,
        choices=PTMSession.LiveStatus.choices,
        default=PTMSession.LiveStatus.SCHEDULED,
        db_index=True,
    )
    teacher_remarks = models.TextField(blank=True, default="")
    follow_up_action = models.CharField(max_length=255, blank=True, default="")

    def save(self, *args, **kwargs):
        if (
            self.meeting_mode in (PTMSession.MeetingMode.GOOGLE_MEET, PTMSession.MeetingMode.HYBRID)
            and not self.meeting_link.strip()
        ):
            session_link = self.session.meeting_link.strip() if self.session_id and self.session.meeting_link else ""
            self.meeting_link = session_link or generate_google_meet_link()
        super().save(*args, **kwargs)

    class Meta:
        db_table = "campus_life_ptm_appointment"
        ordering = ["slot_time", "-created_at"]


class LostFoundItem(TenantScopedModel):
    class ReportType(models.TextChoices):
        LOST = "lost", "Lost"
        FOUND = "found", "Found"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CLAIMED = "claimed", "Claimed"
        RETURNED = "returned", "Returned"
        ARCHIVED = "archived", "Archived"

    item_code = models.CharField(max_length=40, db_index=True)
    item_name = models.CharField(max_length=150)
    report_type = models.CharField(max_length=12, choices=ReportType.choices, default=ReportType.FOUND, db_index=True)
    category = models.CharField(max_length=60, default="Other")
    location = models.CharField(max_length=120, default="Main Campus")
    reported_date = models.DateField(default=timezone.localdate, db_index=True)
    reported_by = models.CharField(max_length=120)
    contact_phone = models.CharField(max_length=30, blank=True, default="")
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN, db_index=True)
    claimed_by = models.CharField(max_length=120, blank=True, default="")
    handover_date = models.DateField(null=True, blank=True)
    handover_remarks = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "campus_life_lost_found"
        ordering = ["-reported_date", "-created_at"]


class SchoolAchievement(TenantScopedModel):
    class RecipientType(models.TextChoices):
        STUDENT = "student", "Student"
        STAFF = "staff", "Staff"
        TEAM = "team", "Team"

    class Level(models.TextChoices):
        SCHOOL = "school", "School"
        DISTRICT = "district", "District"
        STATE = "state", "State"
        NATIONAL = "national", "National"
        INTERNATIONAL = "international", "International"

    title = models.CharField(max_length=180)
    recipient_type = models.CharField(max_length=16, choices=RecipientType.choices, default=RecipientType.STUDENT, db_index=True)
    recipient_name = models.CharField(max_length=150)
    recipient_code = models.CharField(max_length=50, blank=True, default="")
    class_or_dept = models.CharField(max_length=80, blank=True, default="")
    category = models.CharField(max_length=60, default="Academic", db_index=True)
    level = models.CharField(max_length=20, choices=Level.choices, default=Level.SCHOOL, db_index=True)
    award_rank = models.CharField(max_length=80, default="1st Place")
    event_name = models.CharField(max_length=160, blank=True, default="")
    achieved_date = models.DateField(default=timezone.localdate, db_index=True)
    certificate_ref = models.CharField(max_length=80, blank=True, default="")
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "campus_life_achievement"
        ordering = ["-achieved_date", "-created_at"]


class CanteenMenuItem(TenantScopedModel):
    class MealType(models.TextChoices):
        BREAKFAST = "breakfast", "Breakfast"
        LUNCH = "lunch", "Lunch"
        SNACK = "snack", "Evening Snack"

    day_of_week = models.CharField(max_length=16, default="Monday", db_index=True)
    meal_type = models.CharField(max_length=16, choices=MealType.choices, default=MealType.LUNCH, db_index=True)
    item_name = models.CharField(max_length=150)
    description = models.CharField(max_length=255, blank=True, default="")
    price_inr = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    is_veg = models.BooleanField(default=True)
    allergens = models.CharField(max_length=120, blank=True, default="")
    is_available = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "campus_life_canteen_menu"
        ordering = ["day_of_week", "meal_type", "item_name"]
