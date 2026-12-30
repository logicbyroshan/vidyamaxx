from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core_users", "0005_membership_idx_membership_user_act_sch"),
    ]

    operations = [
        migrations.AlterField(
            model_name="membership",
            name="user_type",
            field=models.CharField(
                choices=[
                    ("PLATFORM_ADMIN", "Platform Admin"),
                    ("PLATFORM_EXECUTIVE", "Platform Executive"),
                    ("SCHOOL_ADMIN", "School Admin"),
                    ("SCHOOL_EXECUTIVE", "School Executive"),
                    ("PRINCIPAL", "Principal"),
                    ("TEACHER", "Teacher"),
                    ("STUDENT", "Student"),
                    ("PARENT", "Parent"),
                    ("DEMO", "Demo"),
                ],
                db_index=True,
                max_length=30,
            ),
        ),
    ]
