from django.db import migrations, models


ROLE_FORWARD_MAP = {
    "SUPER_ADMIN": "PLATFORM_ADMIN",
    "SUPER_EXECUTIVE": "PLATFORM_EXECUTIVE",
    "STAFF": "TEACHER",
}
ROLE_REVERSE_MAP = {v: k for k, v in ROLE_FORWARD_MAP.items()}


def migrate_roles_forward(apps, schema_editor):
    Membership = apps.get_model("core_users", "Membership")
    for old_val, new_val in ROLE_FORWARD_MAP.items():
        Membership.objects.filter(user_type=old_val).update(user_type=new_val)


def migrate_roles_backward(apps, schema_editor):
    Membership = apps.get_model("core_users", "Membership")
    for new_val, old_val in ROLE_REVERSE_MAP.items():
        Membership.objects.filter(user_type=new_val).update(user_type=old_val)


class Migration(migrations.Migration):

    dependencies = [
        ("core_users", "0002_alter_membership_user_type"),
    ]

    operations = [
        migrations.RunPython(migrate_roles_forward, reverse_code=migrate_roles_backward),
        migrations.AlterField(
            model_name="membership",
            name="user_type",
            field=models.CharField(
                choices=[
                    ("PLATFORM_ADMIN", "Platform Admin"),
                    ("PLATFORM_EXECUTIVE", "Platform Executive"),
                    ("SCHOOL_ADMIN", "School Admin"),
                    ("SCHOOL_EXECUTIVE", "School Executive"),
                    ("TEACHER", "Teacher"),
                    ("STUDENT", "Student"),
                    ("PARENT", "Parent"),
                ],
                db_index=True,
                max_length=30,
            ),
        ),
    ]
