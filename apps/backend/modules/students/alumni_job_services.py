"""Alumni placement writes and audit trail."""

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from platform_services.audit.services import record_audit_event
from .models import AlumniJob, AlumniJobApplication


def job_is_open(job):
    return job.closed_at is None and (job.closes_on is None or job.closes_on >= timezone.localdate())


def audit(actor, record, action, metadata=None):
    record_audit_event(
        category="Students", action=action, target_type=type(record).__name__, target_id=str(record.pk),
        school_id=record.school_id, tenant_id=actor.tenant_id, actor_user_id=actor.user_id,
        actor_role_label=actor.user_type, metadata=metadata,
    )


@transaction.atomic
def post_job(*, school, branch, actor, job_data):
    if branch is None:
        raise ValidationError("Select a branch before posting a job.")
    job = AlumniJob.objects.create(school=school, branch=branch, created_by_id=actor.user_id, **job_data)
    audit(actor, job, "ALUMNI_JOB_POSTED")
    return job


@transaction.atomic
def close_job(*, jobs, job_id, actor):
    job = get_object_or_404(jobs.select_for_update(), pk=job_id)
    if not job.closed_at:
        job.closed_at = timezone.now()
        job.updated_by_id = actor.user_id
        job.save(update_fields=["closed_at", "updated_by_id", "updated_at"])
        audit(actor, job, "ALUMNI_JOB_CLOSED")
    return job


@transaction.atomic
def record_application(*, jobs, job_id, alumni, admission_number, notes, actor):
    job = get_object_or_404(jobs.select_for_update(), pk=job_id)
    if not job_is_open(job):
        raise ValidationError("This job is closed to applications.")
    alumnus = get_object_or_404(alumni, branch_id=job.branch_id, student__admission_number=admission_number)
    result, created = AlumniJobApplication.objects.get_or_create(
        job=job, alumnus=alumnus,
        defaults={
            "school_id": job.school_id, "branch_id": job.branch_id, "notes": notes,
            "created_by_id": actor.user_id,
        },
    )
    if not created:
        raise ValidationError("This graduate already has an application for this job.")
    audit(actor, result, "ALUMNI_APPLICATION_RECORDED")
    return result


@transaction.atomic
def update_status(*, applications, application_id, new_status, actor):
    application = get_object_or_404(applications.select_for_update(of=("self",)), pk=application_id)
    phase = AlumniJobApplication.Status
    transitions = {
        phase.SUBMITTED: {phase.SHORTLISTED, phase.DECLINED, phase.WITHDRAWN},
        phase.SHORTLISTED: {phase.ACCEPTED, phase.DECLINED, phase.WITHDRAWN},
    }
    if new_status != application.status:
        if new_status not in transitions.get(application.status, set()):
            raise ValidationError("Choose a valid next application status.")
        application.status = new_status
        application.updated_by_id = actor.user_id
        application.save(update_fields=["status", "updated_by_id", "updated_at"])
        audit(actor, application, "ALUMNI_APPLICATION_STATUS_UPDATED", {"status": new_status})
    return application
