import secrets
from string import ascii_uppercase, digits

from django.db import migrations, models


def assign_login_identifiers(apps, schema_editor):
    users = apps.get_model("accounts", "User").objects.using(schema_editor.connection.alias)
    used = set()
    batch = []
    for user in users.only("id").iterator(chunk_size=1000):
        while True:
            suffix = "".join(secrets.choice(ascii_uppercase + digits) for _ in range(4))
            if suffix not in used:
                used.add(suffix)
                break
        user.erp_id = f"ERP2026{suffix}"
        user.username = f"erpuser{suffix.lower()}"
        batch.append(user)
        if len(batch) == 1000:
            users.bulk_update(batch, ["erp_id", "username"])
            batch.clear()
    if batch:
        users.bulk_update(batch, ["erp_id", "username"])


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="user",
            name="erp_id",
            field=models.CharField(editable=False, max_length=11, null=True),
        ),
        migrations.AddField(
            model_name="user",
            name="username",
            field=models.CharField(editable=False, max_length=11, null=True),
        ),
        migrations.RunPython(assign_login_identifiers, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="user",
            name="erp_id",
            field=models.CharField(editable=False, max_length=11, unique=True),
        ),
        migrations.AlterField(
            model_name="user",
            name="username",
            field=models.CharField(editable=False, max_length=11, unique=True),
        ),
        migrations.RemoveConstraint(
            model_name="user",
            name="chk_user_email_or_phone_present",
        ),
    ]
