import re
import pytest
from django.utils import timezone


MEET_URL_RE = re.compile(r"^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}$")


@pytest.mark.django_db
def test_ptm_session_and_appointment_live_google_meet_flow(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    api_client.force_authenticate(fixture["school_admin_a"])

    # 1. Create Google Meet PTM session without explicit link -> auto-generates Meet URL
    sess_res = api_client.post(
        "/api/v1/campus-life/ptm/sessions/",
        {
            "title": "Mid-Term Online PTM",
            "ptm_date": str(timezone.localdate()),
            "meeting_mode": "google_meet",
        },
        format="json",
    )
    assert sess_res.status_code == 201
    sess = sess_res.json()
    assert sess["meeting_mode"] == "google_meet"
    assert sess["live_status"] == "scheduled"
    assert MEET_URL_RE.match(sess["meeting_link"])

    # 2. In-person session leaves meeting_link empty
    in_person_res = api_client.post(
        "/api/v1/campus-life/ptm/sessions/",
        {
            "title": "Campus Hall PTM",
            "ptm_date": str(timezone.localdate()),
            "meeting_mode": "in_person",
        },
        format="json",
    )
    assert in_person_res.status_code == 201
    assert in_person_res.json()["meeting_link"] == ""

    # 3. Start & End live session
    start_res = api_client.post(
        f"/api/v1/campus-life/ptm/sessions/{sess['id']}/live/",
        {"action": "start"},
        format="json",
    )
    assert start_res.status_code == 200
    assert start_res.json()["live_status"] == "live"
    assert start_res.json()["status"] == "active"
    assert MEET_URL_RE.match(start_res.json()["meeting_link"])

    bad_res = api_client.post(
        f"/api/v1/campus-life/ptm/sessions/{sess['id']}/live/",
        {"action": "pause"},
        format="json",
    )
    assert bad_res.status_code == 400

    # 4. Book appointment under session -> inherits session Meet link, then start/end slot live
    appt_res = api_client.post(
        "/api/v1/campus-life/ptm/appointments/",
        {
            "session": sess["id"],
            "student_name": "Kabir Mehta",
            "admission_number": "ADM-901",
            "class_section_label": "9-B",
            "parent_name": "Anil Mehta",
            "teacher_name": "Mrs. Sharma",
            "slot_time": "10:15 AM",
            "meeting_mode": "google_meet",
        },
        format="json",
    )
    assert appt_res.status_code == 201
    appt = appt_res.json()
    assert appt["meeting_link"] == sess["meeting_link"]
    assert appt["live_status"] == "scheduled"

    appt_start = api_client.post(
        f"/api/v1/campus-life/ptm/appointments/{appt['id']}/live/",
        {"action": "start"},
        format="json",
    )
    assert appt_start.status_code == 200
    assert appt_start.json()["live_status"] == "live"

    appt_end = api_client.post(
        f"/api/v1/campus-life/ptm/appointments/{appt['id']}/live/",
        {"action": "end"},
        format="json",
    )
    assert appt_end.status_code == 200
    assert appt_end.json()["live_status"] == "ended"

    end_res = api_client.post(
        f"/api/v1/campus-life/ptm/sessions/{sess['id']}/live/",
        {"action": "end"},
        format="json",
    )
    assert end_res.status_code == 200
    assert end_res.json()["live_status"] == "ended"

    # 5. Tenant isolation: School B admin cannot control School A's live Meet
    api_client.force_authenticate(fixture["school_admin_b"])
    iso_res = api_client.post(
        f"/api/v1/campus-life/ptm/sessions/{sess['id']}/live/",
        {"action": "start"},
        format="json",
    )
    assert iso_res.status_code == 404


@pytest.mark.django_db
def test_transfer_certificate_structured_issuance(api_client, saas_ecosystem):
    fixture = saas_ecosystem
    api_client.force_authenticate(fixture["school_admin_a"])

    tc_reason = "TC|dob:2011-08-14|dol:2026-03-31|rsn:Parent Transfer|cnd:Very Good|dues:Yes|prom:Yes"
    res = api_client.post(
        "/api/v1/operations/certificates/issued/",
        {
            "serial_number": "TC-2026-4401",
            "certificate_type": "TC",
            "recipient_code": "ADM-2020-088",
            "recipient_name": "Rohan Verma",
            "class_or_dept": "10-A",
            "issue_date": str(timezone.localdate()),
            "reason": tc_reason,
            "verification_hash": "VF-TC4401",
            "status": "Issued",
        },
        format="json",
    )
    assert res.status_code == 201
    body = res.json()
    cert = body.get("data", body)
    assert cert["certificate_type"] == "TC"
    assert cert["serial_number"] == "TC-2026-4401"
    assert cert["reason"] == tc_reason

    list_res = api_client.get("/api/v1/operations/certificates/issued/")
    assert list_res.status_code == 200
    items = list_res.json().get("results", list_res.json().get("data", []))
    assert any(item["serial_number"] == "TC-2026-4401" and item["reason"] == tc_reason for item in items)
