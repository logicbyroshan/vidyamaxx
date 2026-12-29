from test_phase5_school_operations import phase5_env  # noqa: F401
from core.users.models import UserType


def test_family_form(phase5_env):
    client, headers = phase5_env["client"], phase5_env["headers"]
    url = "/api/v1/forms/"

    def post(path="", **data):
        return client.post(url + path, data, format="json", **headers)

    body = {"title": "Feedback", "audience": "PARENT"}
    assert post(**body, questions=[]).status_code == 400
    created = post(**body, questions=[
        {"label": "Attend?", "options": ["Yes", "No"]}, {"label": "Notes", "required": False}
    ])
    assert created.status_code == 201
    path = str(created.data["id"]) + "/"
    staff = phase5_env["m_staff"]
    client.force_authenticate(user=staff.user)
    assert client.get(url, **headers).status_code == 200
    assert client.get(url, **headers).data["results"] == []
    assert post(title="Blocked").status_code == 403
    staff.user_type = UserType.STUDENT
    staff.save()
    assert client.get(url, **headers).data["results"] == []
    assert post(path + "respond/", answers=["Yes", ""]).status_code == 404
    staff.user_type = UserType.PARENT
    staff.save()
    assert post(path + "respond/", answers=["invalid", ""]).status_code == 400
    assert post(path + "respond/", answers=["Yes", "=1"]).status_code == 201
    assert post(path + "respond/", answers=["No", ""]).status_code == 400
    assert client.get(url, **headers).data["results"][0]["submitted"]
    assert client.get(url + path + "results/", **headers).status_code == 403
    assert post(path + "close/").status_code == 403
    client.force_authenticate(user=phase5_env["m_admin"].user)
    results = url + path + "results/"
    assert client.get(results, **headers).data["results"] == [["Yes", "=1"]]
    assert b"'=1" in client.get(results + "?download=csv", **headers).content
    assert post(path + "close/").status_code == 204
    client.force_authenticate(user=staff.user)
    assert post(path + "respond/", answers=["No", ""]).status_code == 404
