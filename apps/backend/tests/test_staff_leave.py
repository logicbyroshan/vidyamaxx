from test_phase5_school_operations import phase5_env  # noqa: F401

from core.users.models import UserType

URL = "/api/v1/operations/leave/"


def test_staff_leave(phase5_env):
    env = phase5_env
    client, headers = env["client"], env["headers"]
    body = {"start": "2030-03-02", "end": "2030-03-04", "reason": "Personal", "status": "approved"}

    def submit(**values):
        return client.post(URL, {**body, **values}, format="json", **headers)

    assert submit().status_code == 403
    client.force_authenticate(user=env["staff_user"])
    assert submit(end="2030-03-01").status_code == 400
    first = submit()
    assert first.status_code == 201
    assert first.data["status"] == "pending"
    assert submit(start="2030-03-04").status_code == 400
    url = f"{URL}{first.data['id']}/decision/"
    assert client.post(url, {"status": "approved"}, **headers).status_code == 403
    school_admin = env["m_admin"]
    client.force_authenticate(user=school_admin.user)
    school_admin.user_type = UserType.TEACHER
    school_admin.save(update_fields=["user_type"])
    assert client.get(URL, **headers).data["results"] == []
    school_admin.user_type = UserType.SCHOOL_ADMIN
    school_admin.save(update_fields=["user_type"])
    assert len(client.get(URL, **headers).data["results"]) == 1
    assert client.post(url, {"status": "rejected"}, **headers).status_code == 200
    assert client.post(url, {"status": "approved"}, **headers).status_code == 400
    client.force_authenticate(user=env["staff_user"])
    replacement = submit()
    assert replacement.status_code == 201
    client.force_authenticate(user=school_admin.user)
    url = f"{URL}{replacement.data['id']}/decision/"
    assert client.post(url, {"status": "approved"}, **headers).status_code == 200
    client.force_authenticate(user=env["staff_user"])
    assert submit().status_code == 400
