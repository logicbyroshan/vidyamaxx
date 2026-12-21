from test_phase5_school_operations import phase5_env  # noqa: F401
from modules.hr.models import StaffProfile
from modules.timetable.models import TimetableEntry


def test_schedule_preview_and_atomic_application(phase5_env):
    env = phase5_env
    school, client = env["school"], env["client"]
    url = "/api/v1/timetable/generate/"
    StaffProfile.objects.create(school=school, full_name="Instructor", employee_code="TEST")
    data = {"class_section_label": "6-A", "days": ["Monday", "Tuesday"], "lessons": [
        {"subject_name": "Math", "teacher_name": "Instructor", "room_label": "Hall", "count": 2}
    ]}

    def post():
        return client.post(url, data, format="json", **env["headers"])

    preview = post()
    assert preview.status_code == 200
    data["expected"] = preview.data["results"]
    assert not TimetableEntry.objects.filter(school=school).exists()
    TimetableEntry.objects.create(school=school, class_section_label="7-A", teacher_name="Instructor",
                                  day_of_week="Monday", period_number=1, subject_name="Music")
    assert post().status_code == 409
    assert not TimetableEntry.objects.filter(school=school, class_section_label="6-A").exists()
    del data["expected"]
    data["expected"] = post().data["results"]
    assert post().data["applied"]
    assert post().status_code == 409
    assert TimetableEntry.objects.filter(school=school, class_section_label="6-A").count() == 2
    client.force_authenticate(user=env["staff_user"])
    assert post().status_code == 403


def test_schedule_generation_is_isolated_by_branch(phase5_env):
    from core.campuses.models import Branch

    env = phase5_env
    school, client = env["school"], env["client"]
    first_branch = env["m_admin"].default_branch
    second_branch = Branch.objects.create(school=school, code="NORTH", name="North Campus")
    StaffProfile.objects.create(school=school, full_name="Shared Instructor", employee_code="SHARED")
    TimetableEntry.objects.create(
        school=school, branch=first_branch, class_section_label="6-A", teacher_name="Shared Instructor",
        day_of_week="Monday", period_number=1, subject_name="Math", room_label="Hall",
    )
    payload = {
        "class_section_label": "6-A",
        "days": ["Monday"],
        "lessons": [{"subject_name": "Math", "teacher_name": "Shared Instructor", "room_label": "Hall", "count": 1}],
    }
    headers = {**env["headers"], "HTTP_X_BRANCH_ID": str(second_branch.pk)}
    preview = client.post("/api/v1/timetable/generate/", payload, format="json", **headers)
    assert preview.status_code == 200
    payload["expected"] = preview.data["results"]
    applied = client.post("/api/v1/timetable/generate/", payload, format="json", **headers)
    assert applied.status_code == 200
    assert applied.data["applied"] is True
    assert TimetableEntry.objects.filter(school=school, branch=second_branch, class_section_label="6-A").exists()
