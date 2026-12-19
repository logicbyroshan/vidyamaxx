from test_phase5_school_operations import phase5_env  # noqa: F401

from core.organizations.models import School
from modules.students.models import Student

URL = "/api/v1/operations/hostel/beds/"


def test_bed_occupancy(phase5_env):
    env = phase5_env
    client, school, headers = env["client"], env["school"], env["headers"]
    other = School.objects.create(name="Other", short_code="OTHER", tenant=school.tenant)
    Student.objects.create(school=other, full_name="Other student", admission_number="OTHER")
    Student.objects.create(school=school, full_name="Student", admission_number="LOCAL")

    def post(path="", **fields):
        return client.post(URL + path, fields, format="json", **headers)

    first = post(block="A", room="1", label="1")
    assert first.status_code == 201
    assert post(block="a", room="1", label="1").status_code == 409
    second = post(block="A", room="1", label="2")
    assign = f"{first.data['id']}/assign/"
    release = f"{first.data['id']}/release/"
    assert post(assign, admission_number="OTHER").status_code == 404
    stay = post(assign, admission_number="LOCAL")
    assert stay.status_code == 201
    assert post(assign, admission_number="LOCAL").status_code == 409
    assert post(f"{second.data['id']}/assign/", admission_number="LOCAL").status_code == 409
    assert client.get(URL, **headers).data["results"][0]["occupant"]["name"] == "Student"
    assert post(release, stay=stay.data["stay"]).status_code == 204
    assert post(assign, admission_number="LOCAL").status_code == 201
    assert post(release, stay=stay.data["stay"]).status_code == 404

    client.force_authenticate(user=env["staff_user"])
    assert client.get(URL, **headers).status_code == 403
    assert post(assign, admission_number="LOCAL").status_code == 403
