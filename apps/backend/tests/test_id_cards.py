from test_phase5_school_operations import phase5_env  # noqa: F401

from core.campuses.models import Branch
from modules.students.models import Student


def test_card_scope_and_minimal_fields(phase5_env):
    env = phase5_env
    school, client = env["school"], env["client"]
    url = "/api/v1/students/id-cards/"
    other = Branch.objects.create(school=school, name="Other", code="OTHER", city="Test")
    for number, branch, state in [
        ("A", env["m_admin"].default_branch, "active"),
        ("B", other, "active"),
        ("C", env["m_admin"].default_branch, "inactive"),
    ]:
        Student.objects.create(school=school, branch=branch, status=state, admission_number=number,
                               full_name="Test pupil", class_section_label="8-B")
    response = client.get(url, {"search": "8-B"}, **env["headers"])
    assert response.status_code == 200
    assert response.data["count"] == 1
    assert response.data["results"][0]["admission_number"] == "A"
    assert "guardian_phone" not in response.data["results"][0]
    client.force_authenticate(user=env["staff_user"])
    assert client.get(url, **env["headers"]).status_code == 403
