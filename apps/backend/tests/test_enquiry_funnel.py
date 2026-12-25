import pytest

from core.campuses.models import Branch
from modules.admissions.models import AdmissionEnquiry
from platform_services.audit.models import AuditEvent

ENQ_URL = "/api/v1/admissions/enquiries/"
APP_URL = "/api/v1/admissions/applications/"


@pytest.mark.django_db
def test_enquiry_funnel_steps_conversion_and_isolation(api_client, saas_ecosystem):
    fx = saas_ecosystem
    school_a = fx["school_a"]
    branch_a1 = fx["branch_a1"]
    branch_a2 = Branch.objects.create(school=school_a, code="ENQ-B2", name="North Campus")

    headers_a1 = {"HTTP_X_SCHOOL_ID": str(school_a.id), "HTTP_X_BRANCH_ID": str(branch_a1.id)}
    headers_a2 = {"HTTP_X_SCHOOL_ID": str(school_a.id), "HTTP_X_BRANCH_ID": str(branch_a2.id)}

    api_client.force_authenticate(fx["school_admin_a"])
    created = api_client.post(
        ENQ_URL,
        {
            "enquiry_number": "ENQ-FUN-01",
            "candidate_name": "Aarav Mehta",
            "applied_grade_label": "Class 6",
            "guardian_name": "Suresh Mehta",
            "phone": "9876543210",
            "source": "Walk-In",
        },
        format="json",
        **headers_a1,
    )
    assert created.status_code == 201
    enq_id = created.data["enquiry"]["id"]
    assert created.data["enquiry"]["status"] == "OPEN"

    # Advance step: OPEN -> FOLLOW_UP -> VISIT_SCHEDULED
    step1 = api_client.patch(
        f"{ENQ_URL}{enq_id}/",
        {"status": "FOLLOW_UP", "follow_up_notes": "Spoke with parent", "next_follow_up_date": "2026-04-15"},
        format="json",
        **headers_a1,
    )
    assert step1.status_code == 200
    assert step1.data["enquiry"]["status"] == "FOLLOW_UP"
    assert step1.data["enquiry"]["follow_up_notes"] == "Spoke with parent"

    step2 = api_client.patch(
        f"{ENQ_URL}{enq_id}/",
        {"status": "VISIT_SCHEDULED"},
        format="json",
        **headers_a1,
    )
    assert step2.status_code == 200
    assert step2.data["enquiry"]["status"] == "VISIT_SCHEDULED"

    # Cross-branch & unauthorized role denied
    assert api_client.patch(
        f"{ENQ_URL}{enq_id}/",
        {"status": "CLOSED"},
        format="json",
        **headers_a2,
    ).status_code == 404

    api_client.force_authenticate(fx["staff_a"])
    assert api_client.patch(
        f"{ENQ_URL}{enq_id}/",
        {"status": "CLOSED"},
        format="json",
        **headers_a1,
    ).status_code == 403

    # Converting enquiry into a formal application atomically marks enquiry CONVERTED
    api_client.force_authenticate(fx["school_admin_a"])
    app_res = api_client.post(
        APP_URL,
        {
            "application_number": "APP-FUN-01",
            "applied_grade_label": "Class 6",
            "candidate_name": "Aarav Mehta",
            "primary_guardian_name": "Suresh Mehta",
            "guardian_phone": "9876543210",
            "source_enquiry_id": enq_id,
        },
        format="json",
        **headers_a1,
    )
    assert app_res.status_code == 201
    enq = AdmissionEnquiry.objects.get(pk=enq_id)
    assert enq.status == AdmissionEnquiry.Status.CONVERTED
    assert AuditEvent.objects.filter(school_id=school_a.id, action="ENQUIRY_FUNNEL_UPDATED").exists()
