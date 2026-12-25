from datetime import timedelta

import pytest
from django.utils import timezone

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType
from modules.students.models import AlumniJob, AlumniJobApplication, AlumniRecord, Student
from platform_services.audit.models import AuditEvent


ALUMNI = "/api/v1/students/alumni/"
ME = "/api/v1/students/alumni/me/"
ME_JOBS = "/api/v1/students/alumni/me/jobs/"
ME_APPS = "/api/v1/students/alumni/me/applications/"


def _make_user(tenant, school, branch, email, full_name="Graduate", user_type=UserType.STUDENT):
    user = User.objects.create(full_name=full_name, email=email)
    Membership.objects.create(
        user=user,
        tenant=tenant,
        school=school,
        default_branch=branch,
        user_type=user_type,
        is_active=True,
    )
    return user


def _make_alumnus(school, branch, admission_number, full_name="Graduate", graduated_on=None):
    student = Student.objects.create(
        school=school,
        branch=branch,
        admission_number=admission_number,
        full_name=full_name,
        status=Student.Status.GRADUATED,
    )
    return AlumniRecord.objects.create(
        school=school,
        branch=branch,
        student=student,
        graduated_on=graduated_on or timezone.localdate(),
        final_class="12-A",
    )


@pytest.mark.django_db
def test_verify_revoke_and_role_branch_tenant_denials(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school_a = fixture["school_a"]
    tenant_a = school_a.tenant
    branch_a1 = fixture["branch_a1"]
    branch_a2 = Branch.objects.create(school=school_a, code="A2", name="Annex", city="Example")
    school_b = fixture["school_b"]
    branch_b1 = fixture["branch_b1"]

    alum_a1 = _make_alumnus(school_a, branch_a1, "ADM-A1", "Alice Graduate")
    alum_a2 = _make_alumnus(school_a, branch_a1, "ADM-A2", "Bob Graduate")
    grad_user_a1 = _make_user(tenant_a, school_a, branch_a1, "alice@schoola.invalid", "Alice Graduate")
    outsider_b = _make_user(school_b.tenant, school_b, branch_b1, "outsider@schoolb.invalid", "Outsider")

    admin_scope = {"HTTP_X_SCHOOL_ID": str(school_a.pk), "HTTP_X_BRANCH_ID": str(branch_a1.pk)}
    wrong_branch_scope = {"HTTP_X_SCHOOL_ID": str(school_a.pk), "HTTP_X_BRANCH_ID": str(branch_a2.pk)}
    verify_url = f"{ALUMNI}{alum_a1.pk}/verify-identity/"
    revoke_url = f"{ALUMNI}{alum_a1.pk}/revoke-identity/"

    # Non-admin staff cannot verify or revoke
    api_client.force_authenticate(fixture["staff_a"])
    assert api_client.post(verify_url, {"email": grad_user_a1.email}, format="json", **admin_scope).status_code == 403
    assert api_client.post(revoke_url, **admin_scope).status_code == 403

    # Wrong branch admin cannot verify/revoke
    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.post(verify_url, {"email": grad_user_a1.email}, format="json", **wrong_branch_scope).status_code == 404

    # Cross-school admin cannot verify/revoke
    api_client.force_authenticate(fixture["school_admin_b"])
    other_scope = {"HTTP_X_SCHOOL_ID": str(school_b.pk), "HTTP_X_BRANCH_ID": str(branch_b1.pk)}
    assert api_client.post(verify_url, {"email": grad_user_a1.email}, format="json", **other_scope).status_code == 404

    # Cannot link user without membership in this school
    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.post(verify_url, {"email": outsider_b.email}, format="json", **admin_scope).status_code == 400

    # Valid verification succeeds and audits
    resp = api_client.post(verify_url, {"email": grad_user_a1.email}, format="json", **admin_scope)
    assert resp.status_code == 200
    assert resp.data["is_verified"] is True
    assert resp.data["verified_user_email"] == grad_user_a1.email
    assert AuditEvent.objects.filter(school_id=school_a.pk, action="ALUMNI_IDENTITY_VERIFIED").count() == 1

    # Same user cannot be verified as two different alumni in the same school
    dup_verify = api_client.post(
        f"{ALUMNI}{alum_a2.pk}/verify-identity/",
        {"user_id": str(grad_user_a1.pk)},
        format="json",
        **admin_scope,
    )
    assert dup_verify.status_code == 400

    # Revoke succeeds via DELETE and audits
    revoke_resp = api_client.delete(revoke_url, **admin_scope)
    assert revoke_resp.status_code == 200
    assert revoke_resp.data["is_verified"] is False
    assert revoke_resp.data["verified_user_email"] is None
    assert AuditEvent.objects.filter(school_id=school_a.pk, action="ALUMNI_IDENTITY_REVOKED").count() == 1


@pytest.mark.django_db
def test_self_service_unverified_isolation_privacy_and_withdraw(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    school_a = fixture["school_a"]
    tenant_a = school_a.tenant
    branch_a1 = fixture["branch_a1"]
    school_b = fixture["school_b"]
    branch_b1 = fixture["branch_b1"]
    today = timezone.localdate()

    alum_a = _make_alumnus(school_a, branch_a1, "GRAD-A", "Alice A")
    alum_b = _make_alumnus(school_a, branch_a1, "GRAD-B", "Bob A")
    user_a = _make_user(tenant_a, school_a, branch_a1, "alice.a@example.invalid", "Alice A")
    user_b = _make_user(tenant_a, school_a, branch_a1, "bob.a@example.invalid", "Bob A")
    unverified_user = _make_user(tenant_a, school_a, branch_a1, "unverified@example.invalid", "Unverified")

    job_a_open = AlumniJob.objects.create(
        school=school_a,
        branch=branch_a1,
        title="School A Open Job",
        organization="Employer A",
        closes_on=today + timedelta(days=10),
    )
    job_a_closed = AlumniJob.objects.create(
        school=school_a,
        branch=branch_a1,
        title="School A Closed Job",
        organization="Employer A",
        closed_at=timezone.now(),
    )
    job_b_open = AlumniJob.objects.create(
        school=school_b,
        branch=branch_b1,
        title="School B Secret Job",
        organization="Employer B",
        closes_on=today + timedelta(days=10),
    )

    scope_a = {"HTTP_X_SCHOOL_ID": str(school_a.pk)}
    admin_scope_a = {"HTTP_X_SCHOOL_ID": str(school_a.pk), "HTTP_X_BRANCH_ID": str(branch_a1.pk)}

    # Unverified user sees is_verified=False on /me/, denied on /me/jobs/, /apply/, /me/applications/
    api_client.force_authenticate(unverified_user)
    me_resp = api_client.get(ME, **scope_a)
    assert me_resp.status_code == 200
    assert me_resp.data == {"is_verified": False, "profile": None}
    assert api_client.get(ME_JOBS, **scope_a).status_code == 403
    assert api_client.post(f"{ME_JOBS}{job_a_open.pk}/apply/", **scope_a).status_code == 403
    assert api_client.get(ME_APPS, **scope_a).status_code == 403

    # Verify both Alice and Bob
    api_client.force_authenticate(fixture["school_admin_a"])
    assert api_client.post(f"{ALUMNI}{alum_a.pk}/verify-identity/", {"email": user_a.email}, format="json", **admin_scope_a).status_code == 200
    assert api_client.post(f"{ALUMNI}{alum_b.pk}/verify-identity/", {"email": user_b.email}, format="json", **admin_scope_a).status_code == 200

    # Admin creates an application for Bob with internal admin notes
    bob_app = AlumniJobApplication.objects.create(
        school=school_a,
        branch=branch_a1,
        job=job_a_open,
        alumnus=alum_b,
        status=AlumniJobApplication.Status.SUBMITTED,
        notes="INTERNAL ADMIN NOTE: strong candidate",
    )

    # Alice checks /me/
    api_client.force_authenticate(user_a)
    alice_me = api_client.get(ME, **scope_a)
    assert alice_me.status_code == 200
    assert alice_me.data["is_verified"] is True
    assert alice_me.data["profile"]["admission_number"] == "GRAD-A"

    # Alice sees ONLY open jobs from school A (not closed, not school B)
    jobs_resp = api_client.get(ME_JOBS, **scope_a)
    assert jobs_resp.status_code == 200
    returned_ids = {j["id"] for j in jobs_resp.data["results"]}
    assert str(job_a_open.pk) in returned_ids
    assert str(job_a_closed.pk) not in returned_ids
    assert str(job_b_open.pk) not in returned_ids

    # Alice cannot apply to school B job or closed job
    assert api_client.post(f"{ME_JOBS}{job_b_open.pk}/apply/", **scope_a).status_code == 404
    assert api_client.post(f"{ME_JOBS}{job_a_closed.pk}/apply/", **scope_a).status_code == 400

    # Alice applies to open job in school A
    apply_resp = api_client.post(f"{ME_JOBS}{job_a_open.pk}/apply/", **scope_a)
    assert apply_resp.status_code == 201
    assert apply_resp.data["status"] == "submitted"
    assert "notes" not in apply_resp.data
    alice_app_id = apply_resp.data["id"]

    # Duplicate application rejected
    assert api_client.post(f"{ME_JOBS}{job_a_open.pk}/apply/", **scope_a).status_code == 400

    # Alice sees ONLY her own application, never Bob's and never internal notes
    apps_resp = api_client.get(ME_APPS, **scope_a)
    assert apps_resp.status_code == 200
    assert len(apps_resp.data["results"]) == 1
    assert apps_resp.data["results"][0]["id"] == alice_app_id
    assert "notes" not in apps_resp.data["results"][0]

    # Alice cannot withdraw Bob's application
    assert api_client.post(f"{ME_APPS}{bob_app.pk}/withdraw/", **scope_a).status_code == 404
    bob_app.refresh_from_db()
    assert bob_app.status == AlumniJobApplication.Status.SUBMITTED

    # Alice withdraws her own application and it persists
    withdraw_resp = api_client.post(f"{ME_APPS}{alice_app_id}/withdraw/", **scope_a)
    assert withdraw_resp.status_code == 200
    assert withdraw_resp.data["status"] == "withdrawn"
    assert withdraw_resp.data["can_withdraw"] is False
    assert AlumniJobApplication.objects.get(pk=alice_app_id).status == AlumniJobApplication.Status.WITHDRAWN

    # Cannot withdraw an already-withdrawn application
    assert api_client.post(f"{ME_APPS}{alice_app_id}/withdraw/", **scope_a).status_code == 400

    # Module license denial blocks /me/* endpoints
    subscription = fixture["subscription"]
    subscription.plan.features_json = {"modules": ["students"]}
    subscription.plan.save(update_fields=["features_json"])
    subscription.license_activated_at = timezone.now()
    subscription.save(update_fields=["license_activated_at"])
    denied = api_client.get(ME_JOBS, **scope_a)
    assert denied.status_code == 403
    assert denied.data["code"] == "MODULE_UNAVAILABLE"
    assert api_client.get(ME, **scope_a).status_code == 403
