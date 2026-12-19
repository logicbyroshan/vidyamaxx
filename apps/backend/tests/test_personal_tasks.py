from test_phase5_school_operations import phase5_env  # noqa: F401


def test_personal_tasks_are_private(phase5_env):
    client = phase5_env["client"]
    headers = phase5_env["headers"]
    url = "/api/v1/operations/tasks/"
    payload = {"title": "Prepare timetable", "due_date": "2030-01-01"}
    created = client.post(url, payload, format="json", **headers)
    assert created.status_code == 201
    detail = f"{url}{created.data['id']}/"
    assert client.patch(detail, {"done": True}, format="json", **headers).status_code == 200
    assert client.get(url, **headers).data["results"][0]["done"]
    client.force_authenticate(user=phase5_env["staff_user"])
    assert client.get(url, **headers).data["results"] == []
    assert client.delete(detail, **headers).status_code == 404
