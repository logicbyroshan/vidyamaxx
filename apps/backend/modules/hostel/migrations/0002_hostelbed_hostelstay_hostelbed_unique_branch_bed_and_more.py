import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('campuses', '0001_initial'),
        ('hostel', '0001_initial'),
        ('organizations', '0001_initial'),
        ('students', '0001_initial'),
    ]

    operations = [
        migrations.CreateModel(
            name='HostelBed',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True, db_index=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('created_by_id', models.UUIDField(blank=True, null=True)),
                ('updated_by_id', models.UUIDField(blank=True, null=True)),
                ('block', models.CharField(max_length=80)),
                ('room', models.CharField(max_length=30)),
                ('label', models.CharField(max_length=30)),
                ('branch', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='%(app_label)s_%(class)s_set', to='campuses.branch')),
                ('school', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='%(app_label)s_%(class)s_set', to='organizations.school')),
            ],
            options={
                'ordering': ['block', 'room', 'label'],
            },
        ),
        migrations.CreateModel(
            name='HostelStay',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True, db_index=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('created_by_id', models.UUIDField(blank=True, null=True)),
                ('updated_by_id', models.UUIDField(blank=True, null=True)),
                ('released_at', models.DateTimeField(blank=True, null=True)),
                ('bed', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='stays', to='hostel.hostelbed')),
                ('branch', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='%(app_label)s_%(class)s_set', to='campuses.branch')),
                ('school', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='%(app_label)s_%(class)s_set', to='organizations.school')),
                ('student', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to='students.student')),
            ],
        ),
        migrations.AddConstraint(
            model_name='hostelbed',
            constraint=models.UniqueConstraint(fields=('school', 'branch', 'block', 'room', 'label'), name='unique_branch_bed'),
        ),
        migrations.AddConstraint(
            model_name='hostelbed',
            constraint=models.UniqueConstraint(condition=models.Q(('branch__isnull', True)), fields=('school', 'block', 'room', 'label'), name='unique_school_bed'),
        ),
        migrations.AddConstraint(
            model_name='hostelstay',
            constraint=models.UniqueConstraint(condition=models.Q(('released_at__isnull', True)), fields=('bed',), name='unique_active_hostel_bed'),
        ),
        migrations.AddConstraint(
            model_name='hostelstay',
            constraint=models.UniqueConstraint(condition=models.Q(('released_at__isnull', True)), fields=('student',), name='unique_active_hostel_student'),
        ),
    ]
