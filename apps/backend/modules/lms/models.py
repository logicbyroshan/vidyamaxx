"""
VidyaFloww Teaching Workspace, Lesson Plans, Learning Resources & Online Classes Models
"""

from django.db import models
from django.utils import timezone
from common.models import ActiveTenantManager, SoftDeleteMixin, TenantScopedModel


class DiscussionEntry(TenantScopedModel):
    class State(models.TextChoices):
        PENDING = "pending", "Pending"
        PUBLISHED = "published", "Published"
        HIDDEN = "hidden", "Hidden"

    thread = models.ForeignKey("self", on_delete=models.CASCADE, null=True, related_name="comments")
    author = models.ForeignKey("core_users.Membership", on_delete=models.PROTECT)
    title = models.CharField(max_length=150, blank=True)
    body = models.TextField(max_length=4000)
    state = models.CharField(max_length=12, choices=State.choices, default=State.PENDING)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class LessonPlan(SoftDeleteMixin, TenantScopedModel):
    """Structured lesson plan & syllabus unit tracker (backs /teaching)."""

    class Status(models.TextChoices):
        COMPLETED = "Completed", "Completed"
        IN_PROGRESS = "In Progress", "In Progress"
        UPCOMING = "Upcoming", "Upcoming"
        PENDING_REVIEW = "Pending Review", "Pending Review"

    plan_code = models.CharField(max_length=50)
    class_section_label = models.CharField(max_length=40, default="Class 10-A")
    subject_name = models.CharField(max_length=120)
    teacher_name = models.CharField(max_length=150)
    unit_title = models.CharField(max_length=180)
    topic_title = models.CharField(max_length=200)
    scheduled_date = models.DateField(default=timezone.localdate)
    duration_minutes = models.PositiveSmallIntegerField(default=45)
    pedagogy_method = models.CharField(max_length=100, default="Interactive Lecture & Lab Demo")
    learning_objectives = models.TextField(blank=True, default="")
    completion_pct = models.PositiveSmallIntegerField(default=0)
    status = models.CharField(max_length=25, choices=Status.choices, default=Status.IN_PROGRESS)
    hod_remarks = models.CharField(max_length=255, blank=True, default="")
    custom_fields_json = models.JSONField(default=dict, blank=True)
    objects = ActiveTenantManager()

    class Meta:
        db_table = "teaching_lesson_plan"
        ordering = ["-scheduled_date", "-created_at"]


class TeachingDiaryEntry(SoftDeleteMixin, TenantScopedModel):
    """Daily classroom teaching log."""

    entry_date = models.DateField(default=timezone.localdate, db_index=True)
    period_label = models.CharField(max_length=40, default="Period 1")
    class_section_label = models.CharField(max_length=40, default="Class 10-A")
    subject_name = models.CharField(max_length=120)
    teacher_name = models.CharField(max_length=150)
    topic_covered = models.CharField(max_length=250)
    homework_assigned = models.CharField(max_length=250, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    objects = ActiveTenantManager()

    class Meta:
        db_table = "teaching_diary_entry"
        ordering = ["-entry_date", "-created_at"]


class LearningResource(SoftDeleteMixin, TenantScopedModel):
    """Digital study material & repository item (Work Division #9 Learning Resources)."""

    resource_code = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    subject_name = models.CharField(max_length=120)
    class_label = models.CharField(max_length=60, default="Class 10")
    resource_type = models.CharField(max_length=40, default="PDF Notes")  # PDF Notes | Video | Worksheet
    file_url = models.URLField(blank=True, default="")
    uploaded_by_name = models.CharField(max_length=150, default="Faculty")
    note_body = models.TextField(blank=True, default="")
    pdf_name = models.CharField(max_length=200, blank=True, default="")
    pdf_bytes = models.BinaryField(null=True, blank=True)
    objects = ActiveTenantManager()

    class Meta:
        db_table = "lms_learning_resource"
        ordering = ["-created_at"]


class OnlineClassSession(SoftDeleteMixin, TenantScopedModel):
    """Live virtual classroom session & E-Class bridge (Work Division #10 Online Classes)."""

    session_code = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    class_section_label = models.CharField(max_length=40, default="Class 10-A")
    subject_name = models.CharField(max_length=120)
    teacher_name = models.CharField(max_length=150)
    scheduled_start = models.DateTimeField()
    duration_minutes = models.PositiveSmallIntegerField(default=45)
    meeting_url = models.URLField(blank=True, default="https://eclass.vidyafloww.edu.in/live")
    status = models.CharField(max_length=25, default="Scheduled")
    objects = ActiveTenantManager()

    class Meta:
        db_table = "lms_online_class_session"
        ordering = ["-scheduled_start"]


class DailyClassWorkEntry(TenantScopedModel):
    """Dedicated Daily Class-Work Register entry (class/section/subject/date/status)."""

    class CompletionStatus(models.TextChoices):
        COMPLETED = "Completed", "Completed"
        IN_PROGRESS = "In Progress", "In Progress"
        PENDING = "Pending", "Pending"
        DEFERRED = "Deferred", "Deferred"

    entry_date = models.DateField(default=timezone.localdate, db_index=True)
    period_label = models.CharField(max_length=40, blank=True, default="Period 1")
    grade_class = models.ForeignKey(
        "academics.GradeClass", on_delete=models.SET_NULL, null=True, blank=True, related_name="classwork_entries"
    )
    section = models.ForeignKey(
        "academics.Section", on_delete=models.SET_NULL, null=True, blank=True, related_name="classwork_entries"
    )
    class_section_label = models.CharField(max_length=60, db_index=True, default="10-A")
    subject_name = models.CharField(max_length=120, db_index=True)
    teacher_name = models.CharField(max_length=150)
    topic_covered = models.CharField(max_length=255)
    classwork_summary = models.TextField(blank=True, default="")
    homework_note = models.CharField(max_length=255, blank=True, default="")
    completion_status = models.CharField(
        max_length=20, choices=CompletionStatus.choices, default=CompletionStatus.COMPLETED, db_index=True
    )
    remarks = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "teaching_daily_classwork"
        ordering = ["-entry_date", "class_section_label", "period_label", "-created_at"]


class LessonPlanFieldDefinition(TenantScopedModel):
    """School-scoped configurable Lesson Plan Field Master."""

    class FieldType(models.TextChoices):
        TEXT = "text", "Short Text"
        TEXTAREA = "textarea", "Long Text"
        NUMBER = "number", "Number"
        DATE = "date", "Date"
        SELECT = "select", "Dropdown"
        CHECKBOX = "checkbox", "Checkbox"

    code = models.CharField(max_length=40)
    label = models.CharField(max_length=120)
    field_type = models.CharField(max_length=20, choices=FieldType.choices, default=FieldType.TEXT)
    options_json = models.JSONField(default=list, blank=True)
    is_required = models.BooleanField(default=False)
    sort_order = models.PositiveSmallIntegerField(default=1)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "teaching_lesson_plan_field_def"
        ordering = ["sort_order", "label"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "code"], name="uq_lp_field_def_school_code"
            )
        ]
