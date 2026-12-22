from test_phase5_school_operations import phase5_env  # noqa: F401


def test_personal_tasks_are_private(phase5_env):
    client = phase5_env["client"]
    headers = phase5_env["headers"]
    url = "/api/v1/operations/tasks/"
    payload = {"title": "Prepare timetable", "due_date": "2030-01-01"}
    created = client.post(url, payload, format="json", **headers)
    assert created.status_code == 201
    assert created.data["status"] == "todo"
    assert not created.data["done"]
    detail = f"{url}{created.data['id']}/"
    # Transition todo -> in_progress -> done -> todo and persist description
    assert client.patch(detail, {"status": "in_progress", "description": "Check periods"}, format="json", **headers).status_code == 200
    row = client.get(url, **headers).data["results"][0]
    assert row["status"] == "in_progress" and not row["done"] and row["description"] == "Check periods"
    assert client.patch(detail, {"done": True}, format="json", **headers).status_code == 200
    row = client.get(url, **headers).data["results"][0]
    assert row["done"] and row["status"] == "done"
    assert client.patch(detail, {"status": "todo"}, format="json", **headers).status_code == 200
    row = client.get(url, **headers).data["results"][0]
    assert not row["done"] and row["status"] == "todo"
    client.force_authenticate(user=phase5_env["staff_user"])
    assert client.get(url, **headers).data["results"] == []
    assert client.delete(detail, **headers).status_code == 404
