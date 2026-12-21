# Generated manually for VidyaFloww Examination Question Bank (Django 5.1/5.2 compatible)

import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("campuses", "0001_initial"),
        ("examinations", "0002_onlineexam_examattempt"),
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="QuestionBankItem",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("created_by_id", models.UUIDField(blank=True, null=True)),
                ("updated_by_id", models.UUIDField(blank=True, null=True)),
                ("subject", models.CharField(db_index=True, max_length=120)),
                ("class_section", models.CharField(db_index=True, max_length=40)),
                ("topic", models.CharField(blank=True, default="", max_length=150)),
                (
                    "learning_outcome",
                    models.CharField(blank=True, default="", max_length=200),
                ),
                (
                    "difficulty",
                    models.CharField(
                        choices=[
                            ("easy", "Easy"),
                            ("medium", "Medium"),
                            ("hard", "Hard"),
                        ],
                        default="medium",
                        max_length=16,
                    ),
                ),
                (
                    "bloom_level",
                    models.CharField(
                        choices=[
                            ("remember", "Remember"),
                            ("understand", "Understand"),
                            ("apply", "Apply"),
                            ("analyze", "Analyze"),
                            ("evaluate", "Evaluate"),
                            ("create", "Create"),
                        ],
                        default="understand",
                        max_length=20,
                    ),
                ),
                ("prompt", models.TextField(max_length=1200)),
                ("choices", models.JSONField()),
                ("correct", models.PositiveSmallIntegerField()),
                ("marks", models.PositiveSmallIntegerField(default=1)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                (
                    "branch",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="%(app_label)s_%(class)s_set",
                        to="campuses.branch",
                    ),
                ),
                (
                    "school",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="%(app_label)s_%(class)s_set",
                        to="organizations.school",
                    ),
                ),
            ],
            options={
                "db_table": "exams_question_bank_item",
                "ordering": ["-created_at"],
            },
        ),
    ]
