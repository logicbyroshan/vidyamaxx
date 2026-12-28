"""
VidyaFloww Examination Cycles & Lockable Student Marks Ledger Models
"""

from decimal import Decimal
from django.conf import settings
from django.db import models
from django.db.models.functions import Lower
from common.models import TenantScopedModel


class OnlineExam(TenantScopedModel):
    title = models.CharField(max_length=150)
    class_section = models.CharField(max_length=40)
    duration_minutes = models.PositiveSmallIntegerField()
    questions = models.JSONField()
    status = models.CharField(max_length=12, default="draft")

    class Meta:
        ordering = ["-created_at"]


class ExamAttempt(TenantScopedModel):
    exam = models.ForeignKey(OnlineExam, related_name="attempts", on_delete=models.PROTECT)
    student = models.ForeignKey("students.Student", on_delete=models.PROTECT)
    deadline = models.DateTimeField()
    submitted_at = models.DateTimeField(null=True)
    answers = models.JSONField(default=list)
    score = models.PositiveSmallIntegerField(null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["exam", "student"], name="one_online_attempt")]


class QuestionBankItem(TenantScopedModel):
    """Reusable examination question bank item with difficulty, Bloom's taxonomy, and outcome mapping."""

    class Difficulty(models.TextChoices):
        EASY = "easy", "Easy"
        MEDIUM = "medium", "Medium"
        HARD = "hard", "Hard"

    class BloomLevel(models.TextChoices):
        REMEMBER = "remember", "Remember"
        UNDERSTAND = "understand", "Understand"
        APPLY = "apply", "Apply"
        ANALYZE = "analyze", "Analyze"
        EVALUATE = "evaluate", "Evaluate"
        CREATE = "create", "Create"

    subject = models.CharField(max_length=120, db_index=True)
    class_section = models.CharField(max_length=40, db_index=True)
    topic = models.CharField(max_length=150, blank=True, default="")
    learning_outcome = models.CharField(max_length=200, blank=True, default="")
    difficulty = models.CharField(
        max_length=16, choices=Difficulty.choices, default=Difficulty.MEDIUM
    )
    bloom_level = models.CharField(
        max_length=20, choices=BloomLevel.choices, default=BloomLevel.UNDERSTAND
    )
    prompt = models.TextField(max_length=1200)
    choices = models.JSONField()
    correct = models.PositiveSmallIntegerField()
    marks = models.PositiveSmallIntegerField(default=1)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "exams_question_bank_item"
        ordering = ["-created_at"]


class ExaminationCycle(TenantScopedModel):
    """School examination cycle (Unit Test, Mid-Term, Pre-Board, Final Board)."""

    class Status(models.TextChoices):
        SCHEDULED = "Scheduled", "Scheduled"
        ONGOING = "Ongoing", "Ongoing"
        EVALUATION = "Evaluation", "Evaluation"
        PUBLISHED = "Published", "Published"

    academic_session = models.ForeignKey(
        "academics.AcademicSession", on_delete=models.SET_NULL, null=True, blank=True
    )
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=150)
    term_label = models.CharField(max_length=60, default="Term 1")
    start_date = models.DateField()
    end_date = models.DateField()
    weightage_pct = models.PositiveSmallIntegerField(default=50)
    is_marks_locked = models.BooleanField(default=False)
    is_published = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SCHEDULED)

    class Meta:
        db_table = "exams_cycle"
        ordering = ["-start_date"]
        constraints = [
            models.UniqueConstraint(fields=["school", "code"], name="uq_exam_cycle_school_code")
        ]


class StudentExamMark(TenantScopedModel):
    """
    Individual student subject marks entry.
    Cannot be edited once `examination.is_marks_locked` or `is_locked` is True (Master Prompt Part 10.5).
    """

    examination = models.ForeignKey(ExaminationCycle, on_delete=models.CASCADE, related_name="marks")
    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, null=True, blank=True, related_name="exam_marks"
    )
    admission_number = models.CharField(max_length=50, db_index=True)
    student_name = models.CharField(max_length=150)
    class_section_label = models.CharField(max_length=40, default="10-A")
    subject_code = models.CharField(max_length=30)
    subject_name = models.CharField(max_length=120)
    theory_marks = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    max_theory_marks = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("80.00"))
    practical_marks = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    max_practical_marks = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("20.00"))
    total_marks = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    max_total_marks = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("100.00"))
    grade = models.CharField(max_length=10, default="A1")
    is_absent = models.BooleanField(default=False)
    is_locked = models.BooleanField(default=False)
    remarks = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "exams_student_mark"
        constraints = [
            models.UniqueConstraint(
                fields=["examination", "admission_number", "subject_code"],
                name="uq_exam_mark_student_subject",
            )
        ]


class ExamSeatingPlan(TenantScopedModel):
    """Room allocation for one branch, date, and examination session."""

    class Sitting(models.TextChoices):
        MORNING = "morning", "Morning"
        AFTERNOON = "afternoon", "Afternoon"

    examination = models.ForeignKey(ExaminationCycle, on_delete=models.PROTECT)
    exam_date = models.DateField()
    sitting = models.CharField(max_length=12, choices=Sitting.choices)
    room = models.CharField(max_length=80)
    capacity = models.PositiveSmallIntegerField()
    is_published = models.BooleanField(default=False, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="published_seating_plans",
    )

    class Meta:
        db_table = "exams_seating_plan"
        ordering = ["-exam_date", "sitting", "room", "pk"]
        constraints = [
            models.UniqueConstraint(
                Lower("room"), "branch", "exam_date", "sitting", name="uq_exam_sitting_room",
            ),
            models.CheckConstraint(condition=models.Q(branch__isnull=False), name="exam_seating_has_branch"),
            models.CheckConstraint(
                condition=models.Q(capacity__gte=1, capacity__lte=250), name="exam_seating_capacity_range",
            ),
        ]


class ExamSeat(TenantScopedModel):
    """A numbered seat for an individual student in a room plan."""

    plan = models.ForeignKey(ExamSeatingPlan, on_delete=models.CASCADE, related_name="seats")
    student = models.ForeignKey("students.Student", on_delete=models.PROTECT)
    number = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "exams_seating_seat"
        ordering = ["number"]
        constraints = [
            models.UniqueConstraint(fields=["plan", "student"], name="uq_exam_room_student"),
            models.UniqueConstraint(fields=["plan", "number"], name="uq_exam_room_seat"),
            models.CheckConstraint(condition=models.Q(number__gte=1), name="exam_seat_number_positive"),
        ]


class ExamGradingScale(models.Model):
    """Per-school persisted grading scale bands (replaces vf-exam-grading-scale localStorage)."""

    school = models.OneToOneField(
        "organizations.School", on_delete=models.CASCADE, related_name="exam_grading_scale"
    )
    bands_json = models.JSONField(default=list, blank=True)
    updated_by_id = models.UUIDField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "exams_grading_scale"


class ExamDateSheetEntry(TenantScopedModel):
    """Persisted exam timetable / date-sheet entry per examination cycle."""

    examination = models.ForeignKey(
        ExaminationCycle, on_delete=models.CASCADE, related_name="date_sheet_entries"
    )
    class_section_label = models.CharField(max_length=60)
    subject_name = models.CharField(max_length=120)
    exam_date = models.DateField()
    start_time = models.CharField(max_length=20, blank=True, default="09:00 AM")
    end_time = models.CharField(max_length=20, blank=True, default="12:00 PM")
    room = models.CharField(max_length=80, blank=True, default="")

    class Meta:
        db_table = "exams_date_sheet_entry"
        ordering = ["exam_date", "start_time", "class_section_label"]


class ReportCardTemplate(models.Model):
    """Per-school persisted report card layout & styling configuration."""

    school = models.OneToOneField(
        "organizations.School", on_delete=models.CASCADE, related_name="report_card_template"
    )
    name = models.CharField(max_length=120, default="Standard CBSE Template")
    config_json = models.JSONField(default=dict, blank=True)
    updated_by_id = models.UUIDField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "exams_report_card_template"


class GeneratedReportCard(TenantScopedModel):
    """Persisted snapshot of a generated student report card."""

    examination = models.ForeignKey(
        ExaminationCycle, on_delete=models.CASCADE, related_name="report_cards"
    )
    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, related_name="generated_report_cards"
    )
    template_snapshot_json = models.JSONField(default=dict, blank=True)
    marks_snapshot_json = models.JSONField(default=list, blank=True)
    total_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    grade = models.CharField(max_length=10, blank=True, default="")
    remarks = models.TextField(blank=True, default="")
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "exams_generated_report_card"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["examination", "student"], name="uq_exam_report_card_student"
            )
        ]
