from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("organizations", "0003_school_board_school_code_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="customertenant",
            name="enabled_admin_roles",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="customertenant",
            name="provisioning_mode",
            field=models.CharField(
                choices=[("single_school", "Single School"), ("multi_school", "Multi School")],
                default="single_school",
                max_length=24,
            ),
        ),
    ]
