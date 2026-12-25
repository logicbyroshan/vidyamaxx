from datetime import timedelta

import pytest
from django.utils import timezone

from core.campuses.models import Branch
from modules.students.models import AlumniRecord, Student
from platform_services.audit.models import AuditEvent


JOBS = "/api/v1/students/alumni/jobs/"


@pytest.mark.django_db
def test_alumni_job_application_lifecycle(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school = fixture["school_a"]
    branch = fixture["branch_a1"]
    annex = Branch.objects.create(school=school, code="ANNEX", name="Annex", city="Example")
    today = timezone.localdate()
    for campus, number in [(branch, "MAIN-GRAD"), (branch, "MAIN-OTHER"), (annex, "ANNEX-GRAD")]:
        student = Student.objects.create(
            school=school, branch=campus, admission_number=number,
            full_name="Example Graduate", status=Student.Status.GRADUATED,
        )
        AlumniRecord.objects.create(school=school, branch=campus, student=student, graduated_on=today)

    api_client.force_authenticate(fixture["school_admin_a"])
    scope = {"HTTP_X_SCHOOL_ID": str(school.pk), "HTTP_X_BRANCH_ID": str(branch.pk)}
    annex_scope = dict(scope, HTTP_X_BRANCH_ID=str(annex.pk))
    job_data = {"title": "Example internship", "organization": "Example employer"}
    expired = dict(job_data, closes_on=(today - timedelta(days=1)).isoformat())
    assert api_client.post(JOBS, expired, format="json", **scope).status_code == 400
    job = api_client.post(JOBS, job_data, format="json", **scope)
    assert job.status_code == 201
    assert api_client.get(JOBS, **scope).data["results"][0]["is_open"]
    assert api_client.get(JOBS, **annex_scope).data["results"] == []
    job_url = f"{JOBS}{job.data['id']}/"
    applications_url = f"{job_url}applications/"
    record = {"admission_number": "MAIN-GRAD", "notes": "Example interview"}
    assert api_client.post(applications_url, record, format="json", **annex_scope).status_code == 404
    assert api_client.post(
        applications_url, {"admission_number": "ANNEX-GRAD"}, format="json", **scope,
    ).status_code == 404
    application = api_client.post(applications_url, record, format="json", **scope)
    assert application.status_code == 201
    assert api_client.post(applications_url, record, format="json", **scope).status_code == 400
    application_url = f"{applications_url}{application.data['id']}/"
    assert api_client.patch(application_url, {"status": "accepted"}, format="json", **scope).status_code == 400
    assert api_client.patch(application_url, {"status": "shortlisted"}, format="json", **scope).status_code == 200
    assert api_client.post(f"{job_url}close/", **scope).data["is_open"] is False
    assert api_client.post(
        applications_url, {"admission_number": "MAIN-OTHER"}, format="json", **scope,
    ).status_code == 400
    assert api_client.patch(application_url, {"status": "accepted"}, format="json", **scope).status_code == 200
    assert api_client.get(applications_url, **scope).data["results"][0]["status"] == "accepted"
    assert AuditEvent.objects.filter(school_id=school.pk, action="ALUMNI_JOB_CLOSED").count() == 1

    api_client.force_authenticate(fixture["staff_a"])
    assert api_client.get(JOBS, **scope).status_code == 403
    api_client.force_authenticate(fixture["school_admin_b"])
    other_scope = {"HTTP_X_SCHOOL_ID": str(fixture["school_b"].id)}
    assert api_client.get(applications_url, **other_scope).status_code == 404

    subscription = fixture["subscription"]
    subscription.plan.features_json = {"modules": ["students"]}
    subscription.plan.save(update_fields=["features_json"])
    subscription.license_activated_at = timezone.now()
    subscription.save(update_fields=["license_activated_at"])
    api_client.force_authenticate(fixture["school_admin_a"])
    denied = api_client.get(JOBS, **scope)
    assert denied.status_code == 403
    assert denied.data["code"] == "MODULE_UNAVAILABLE"
