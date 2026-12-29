import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from platform_services.audit.models import AuditEvent
from platform_services.support.models import SupportAccessGrant, SupportTicket

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def _client(user, school=None):
    client = APIClient()
    client.force_authenticate(user=user)
    if school is not None:
        client.credentials(HTTP_X_SCHOOL_ID=str(school.id))
    return client


@pytest.fixture(autouse=True)
def _media(settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)


@pytest.mark.django_db
def test_ticket_with_screenshot_and_staff_reply(saas_ecosystem):
    eco = saas_ecosystem
    owner = _client(eco["school_admin_a"], eco["school_a"])
    res = owner.post(
        "/api/v1/support/tickets/",
        {
            "subject": "Fee receipt will not print",
            "description": "Clicking print on a receipt shows a blank page.",
            "category": "bug",
            "priority": "high",
            "files": [SimpleUploadedFile("shot.png", PNG, content_type="image/png")],
        },
        format="multipart",
    )
    assert res.status_code == 201, res.content
    body = res.json()
    assert body["school_name"] == "Springfield Academy"
    assert len(body["attachments"]) == 1
    ticket_id = body["id"]

    # Another school's admin cannot see it.
    other = _client(eco["school_admin_b"], eco["school_b"])
    assert other.get("/api/v1/support/tickets/").json()["results"] == []
    assert other.get(f"/api/v1/support/tickets/{ticket_id}/").status_code == 404

    staff = _client(eco["super_admin"])
    listing = staff.get("/api/v1/support/tickets/").json()
    assert listing["is_staff"] is True and len(listing["results"]) == 1

    assert staff.post(
        f"/api/v1/support/tickets/{ticket_id}/messages/",
        {"body": "Internal: reproduce on staging", "is_internal": True},
        format="json",
    ).status_code == 201
    assert staff.post(
        f"/api/v1/support/tickets/{ticket_id}/messages/", {"body": "We are on it."}, format="json"
    ).status_code == 201

    detail = owner.get(f"/api/v1/support/tickets/{ticket_id}/").json()
    assert [m["body"] for m in detail["messages"]] == ["We are on it."]
    assert detail["status"] == "in_progress"

    att_url = detail["attachments"][0]["url"]
    assert owner.get(att_url).status_code == 200
    assert other.get(att_url).status_code == 404

    assert staff.patch(f"/api/v1/support/tickets/{ticket_id}/", {"status": "resolved"}, format="json").status_code == 200
    # Owner reply reopens.
    owner.post(f"/api/v1/support/tickets/{ticket_id}/messages/", {"body": "Still broken for me."}, format="json")
    assert SupportTicket.objects.get(pk=ticket_id).status == "open"


@pytest.mark.django_db
def test_ticket_rejects_bad_file_and_short_text(saas_ecosystem):
    owner = _client(saas_ecosystem["school_admin_a"], saas_ecosystem["school_a"])
    assert owner.post("/api/v1/support/tickets/", {"subject": "x", "description": "short"}, format="json").status_code == 400
    res = owner.post(
        "/api/v1/support/tickets/",
        {
            "subject": "Bad upload",
            "description": "Trying to upload an executable file.",
            "files": [SimpleUploadedFile("evil.exe", b"MZ" + b"\x00" * 50, content_type="application/octet-stream")],
        },
        format="multipart",
    )
    assert res.status_code == 400


@pytest.mark.django_db
def test_support_access_full_lifecycle(saas_ecosystem):
    eco = saas_ecosystem
    owner = _client(eco["school_admin_a"], eco["school_a"])
    staff = _client(eco["super_admin"])

    created = owner.post("/api/v1/support/access/grants/", {"duration_minutes": 60}, format="json")
    assert created.status_code == 201, created.content
    grant = created.json()
    code, erp_id = grant["code"], grant["user_id"]
    assert len(code) == 8 and erp_id == eco["school_admin_a"].erp_id
    stored = SupportAccessGrant.objects.get(pk=grant["id"])
    assert code not in stored.code_hash  # only a hash is stored

    bad = staff.post("/api/v1/support/access/redeem/", {"user_id": erp_id, "code": "00000000"}, format="json")
    assert bad.status_code == 400
    # Non-support users cannot redeem.
    assert owner.post("/api/v1/support/access/redeem/", {"user_id": erp_id, "code": code}, format="json").status_code in (400, 403)

    ok = staff.post("/api/v1/support/access/redeem/", {"user_id": erp_id, "code": code}, format="json")
    assert ok.status_code == 200, ok.content
    session = ok.json()
    assert session["target"]["erp_id"] == erp_id

    # The one-time code cannot be reused.
    again = staff.post("/api/v1/support/access/redeem/", {"user_id": erp_id, "code": code}, format="json")
    assert again.status_code == 400

    token_client = APIClient()
    token_client.credentials(HTTP_AUTHORIZATION=f"Bearer {session['access_token']}")
    me = token_client.get("/api/v1/auth/me/")
    assert me.status_code == 200, me.content

    # Account-takeover surfaces are blocked during a support session.
    blocked = token_client.post("/api/v1/auth/password/change/", {}, format="json")
    assert blocked.status_code == 403
    assert token_client.post("/api/v1/support/access/grants/", {"duration_minutes": 30}, format="json").status_code == 403

    # The owner can revoke instantly and the token stops working.
    assert owner.post(f"/api/v1/support/access/grants/{grant['id']}/revoke/").status_code == 200
    assert token_client.get("/api/v1/auth/me/").status_code == 401

    actions = list(
        AuditEvent.objects.filter(target_type="SupportAccessGrant", target_id=grant["id"])
        .order_by("created_at")
        .values_list("action", flat=True)
    )
    for expected in (
        "SUPPORT_ACCESS_GRANTED",
        "SUPPORT_ACCESS_CODE_FAILED",
        "SUPPORT_ACCESS_STARTED",
        "SUPPORT_ACTION_BLOCKED",
        "SUPPORT_ACCESS_REVOKED",
    ):
        assert expected in actions, actions
    timeline = owner.get(f"/api/v1/support/access/grants/{grant['id']}/activity/").json()
    assert len(timeline["events"]) >= 5


@pytest.mark.django_db
def test_support_session_ends_and_expires(saas_ecosystem):
    from datetime import timedelta
    from django.utils import timezone

    eco = saas_ecosystem
    owner = _client(eco["school_admin_a"], eco["school_a"])
    staff = _client(eco["super_exec"])
    grant = owner.post("/api/v1/support/access/grants/", {"duration_minutes": 30}, format="json").json()
    session = staff.post(
        "/api/v1/support/access/redeem/", {"user_id": grant["user_id"], "code": grant["code"]}, format="json"
    ).json()
    token_client = APIClient()
    token_client.credentials(HTTP_AUTHORIZATION=f"Bearer {session['access_token']}")

    SupportAccessGrant.objects.filter(pk=grant["id"]).update(access_ends_at=timezone.now() - timedelta(seconds=1))
    assert token_client.get("/api/v1/auth/me/").status_code == 401
    assert SupportAccessGrant.objects.get(pk=grant["id"]).status == "expired"


@pytest.mark.django_db
def test_platform_staff_cannot_issue_codes_and_bad_duration(saas_ecosystem):
    staff = _client(saas_ecosystem["super_admin"])
    assert staff.post("/api/v1/support/access/grants/", {"duration_minutes": 60}, format="json").status_code == 403
    owner = _client(saas_ecosystem["school_admin_a"], saas_ecosystem["school_a"])
    assert owner.post("/api/v1/support/access/grants/", {"duration_minutes": 7}, format="json").status_code == 400


@pytest.mark.django_db
def test_five_wrong_codes_lock_the_grant(saas_ecosystem):
    eco = saas_ecosystem
    owner = _client(eco["school_admin_a"], eco["school_a"])
    staff = _client(eco["super_admin"])
    grant = owner.post("/api/v1/support/access/grants/", {"duration_minutes": 30}, format="json").json()
    for _ in range(5):
        assert staff.post(
            "/api/v1/support/access/redeem/", {"user_id": grant["user_id"], "code": "11111111"}, format="json"
        ).status_code == 400
    assert staff.post(
        "/api/v1/support/access/redeem/", {"user_id": grant["user_id"], "code": grant["code"]}, format="json"
    ).status_code == 400
    assert SupportAccessGrant.objects.get(pk=grant["id"]).status == "revoked"
