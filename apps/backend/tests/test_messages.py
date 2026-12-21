from test_phase5_school_operations import phase5_env  # noqa: F401

from core.accounts.models import User
from core.users.models import Membership, UserType


def test_private_family_thread(phase5_env):
    client, headers = phase5_env["client"], phase5_env["headers"]
    url = "/api/v1/messages/"
    family = phase5_env["m_staff"]
    client.force_authenticate(user=family.user)
    assert client.get(url, **headers).status_code == 403
    family.user_type = UserType.PARENT
    family.save()
    assert client.post(url, {"subject": "Help", "body": " "}, **headers).status_code == 400
    created = client.post(url, {"subject": "Help", "body": "Question"}, **headers)
    assert created.status_code == 201
    detail = f"{url}{created.data['id']}/"
    other = User.objects.create(full_name="Test student", email="messages@example.invalid")
    Membership.objects.create(user=other, school=family.school, tenant=family.tenant, user_type=UserType.STUDENT)
    client.force_authenticate(user=other)
    assert client.get(url, **headers).data["results"] == []
    assert client.get(detail, **headers).status_code == 404
    assert client.post(detail, {"body": "Not allowed"}, **headers).status_code == 404
    client.force_authenticate(user=phase5_env["m_admin"].user)
    assert client.get(url, **headers).data["results"][0]["subject"] == "Help"
    assert client.post(detail, {"body": "Answer"}, **headers).status_code == 201
    client.force_authenticate(user=family.user)
    history = client.get(detail, **headers).data["results"]
    assert [(m["from_family"], m["body"]) for m in history] == [(True, "Question"), (False, "Answer")]
    assert client.post(detail, {"body": "Thanks"}, **headers).status_code == 201
