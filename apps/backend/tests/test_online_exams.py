from datetime import timedelta

from django.utils import timezone
from test_phase5_school_operations import phase5_env  # noqa: F401

from core.users.models import UserType
from modules.examinations.models import ExamAttempt
from modules.students.models import Student


def test_exam_lifecycle(phase5_env):
    env = phase5_env
    client, headers = env["client"], env["headers"]
    membership = env["m_staff"]
    membership.user_type = UserType.STUDENT
    membership.save(update_fields=["user_type"])
    student = Student.objects.create(
        school=env["school"], user=membership.user, full_name="Test learner",
        admission_number="TEST", class_section_label="5-A",
    )
    url = "/api/v1/examinations/online/"
    paper = {"title": "Addition", "class_section": "5-A", "duration_minutes": 5,
             "questions": [{"prompt": "1+2", "choices": ["2", "3"], "correct": 1}]}

    def post(path, body=None):
        return client.post(url + path, body or {}, format="json", **headers)

    def rows():
        return client.get(url, **headers).data["results"]

    for expired in (False, True):
        client.force_authenticate(user=env["m_admin"].user)
        created = post("", paper)
        assert created.status_code == 201
        pk = created.data["id"]
        prefix = f"{pk}/"
        assert post(prefix + "publish/").status_code == 200
        client.force_authenticate(user=student.user)
        assert post("", paper).status_code == 403
        assert post(prefix + "release/").status_code == 403
        assert "questions" not in rows()[0]
        assert post(prefix + "start/").status_code == 200
        attempt = rows()[0]["attempt"]
        assert "correct" not in attempt["questions"][0]
        assert post(prefix + "start/").status_code == 200
        assert rows()[0]["attempt"]["deadline"] == attempt["deadline"]
        assert post(prefix + "save/", {"answers": [4]}).status_code == 400
        assert post(prefix + "save/", {"answers": [1]}).status_code == 200
        client.force_authenticate(user=env["m_admin"].user)
        assert post(prefix + "release/").status_code == 400
        client.force_authenticate(user=student.user)
        if expired:
            ExamAttempt.objects.filter(exam_id=pk).update(deadline=timezone.now() - timedelta(seconds=1))
        else:
            assert post(prefix + "submit/", {"answers": [1]}).status_code == 200
        assert post(prefix + "submit/", {"answers": [0]}).status_code == 400
        assert rows()[0]["attempt"]["score"] is None
        client.force_authenticate(user=env["m_admin"].user)
        assert post(prefix + "release/").status_code == 200
        client.force_authenticate(user=student.user)
        assert rows()[0]["attempt"]["score"] == 1
    student.class_section_label = "5-B"
    student.save()
    assert not rows()
