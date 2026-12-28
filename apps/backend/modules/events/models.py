"""
VidyaFloww Events & Calendar (#22), Student Activities (#23), and Front Office (#26) Models
"""

from django.db import models
from django.utils import timezone
from common.models import TenantScopedModel


class PersonalTask(TenantScopedModel):
    class Status(models.TextChoices):
        TODO = "todo", "To Do"
        IN_PROGRESS = "in_progress", "In Progress"
        DONE = "done", "Completed"

    owner = models.ForeignKey("core_users.Membership", on_delete=models.CASCADE)
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True, default="")
    due_date = models.DateField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.TODO)
    done = models.BooleanField(default=False)
    labels_json = models.JSONField(default=list, blank=True)
    checklist_json = models.JSONField(default=list, blank=True)
    comments_json = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["done", "due_date", "-created_at"]


class SchoolCalendarEvent(TenantScopedModel):
    """Institutional calendar event (Work Division #22 Events & Calendar)."""

    title = models.CharField(max_length=180)
    category = models.CharField(max_length=60, default="Academic")  # Academic | Cultural | Sports | Holiday | Vacation | Exam
    start_date = models.DateField()
    end_date = models.DateField()
    venue = models.CharField(max_length=120, default="Main Auditorium")
    audience = models.CharField(max_length=80, default="All Classes")
    is_holiday = models.BooleanField(default=False, db_index=True)
    description = models.TextField(blank=True, default="")

    class Meta:
        db_table = "events_school_calendar"
        ordering = ["start_date", "title"]


class StudentActivityRecord(TenantScopedModel):
    """Co-curricular club, house competition & olympiad record (Work Division #23 Student Activities)."""

    activity_name = models.CharField(max_length=180)
    club_or_house = models.CharField(max_length=80, default="Ashoka House")
    coordinator_name = models.CharField(max_length=120, default="Faculty Coordinator")
    participant_count = models.PositiveSmallIntegerField(default=25)
    achievement_notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "events_student_activity"
        ordering = ["-created_at"]


class FrontOfficeVisitorPass(TenantScopedModel):
    """Reception visitor gate-pass & postal inward/outward desk (Work Division #26 Front Office)."""

    pass_number = models.CharField(max_length=40)
    visitor_name = models.CharField(max_length=150)
    visitor_phone = models.CharField(max_length=25)
    purpose = models.CharField(max_length=180, default="Parent-Teacher Meeting")
    person_to_meet = models.CharField(max_length=150, default="Principal Office")
    visit_date = models.DateField(default=timezone.localdate)
    check_in_time = models.CharField(max_length=25, default="10:00 AM")
    check_out_time = models.CharField(max_length=25, blank=True, default="")
    status = models.CharField(max_length=25, default="Checked In")

    class Meta:
        db_table = "front_office_visitor_pass"
        ordering = ["-visit_date", "-created_at"]
