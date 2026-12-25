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


def test_schedule_distribution_replace_exempt_rooms_and_metadata(phase5_env):
    from modules.academics.models import ClassSubjectMapping, GradeClass, Section, Subject

    env = phase5_env
    school, client = env["school"], env["client"]
    branch = env["m_admin"].default_branch
    StaffProfile.objects.create(school=school, branch=branch, full_name="Anita Rao", employee_code="T-101")
    StaffProfile.objects.create(school=school, branch=branch, full_name="Vikram Sen", employee_code="T-102")
    grade = GradeClass.objects.create(school=school, branch=branch, code="CLS-8", name="Class 8", numeric_grade=8, room_number="Room 201")
    Section.objects.create(school=school, branch=branch, grade_class=grade, name="A", code="8-A")
    math = Subject.objects.create(school=school, branch=branch, code="MAT-8", name="Mathematics")
    ClassSubjectMapping.objects.create(
        school=school, branch=branch, grade_class=grade, subject=math, weekly_periods=3, teacher_in_charge="Anita Rao"
    )

    meta = client.get("/api/v1/timetable/generate/?class_section=8-A", **env["headers"])
    assert meta.status_code == 200
    assert "Anita Rao" in meta.data["teachers"]
    assert "Mathematics" in meta.data["subjects"]
    assert "Room 201" in meta.data["rooms"]
    assert any(c["label"] == "8-A" and len(c["default_lessons"]) == 1 for c in meta.data["classes"])

    # Exempt rooms (Sports Ground) can be shared simultaneously with another class
    TimetableEntry.objects.create(
        school=school, branch=branch, class_section_label="7-B",
        day_of_week="Monday", period_number=1, subject_name="Sports",
        teacher_name="Vikram Sen", room_label="Sports Ground",
    )

    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
    req = {
        "class_section_label": "8-A",
        "days": days,
        "lessons": [
            {"subject_name": "Mathematics", "teacher_name": "Anita Rao", "room_label": "Sports Ground", "count": 3},
        ],
    }
    preview = client.post("/api/v1/timetable/generate/", req, format="json", **env["headers"])
    assert preview.status_code == 200
    # 3 Math periods across 5 days must land on 3 distinct days (evenly spread)
    math_days = [row["day_of_week"] for row in preview.data["results"]]
    assert len(set(math_days)) == 3

    req["expected"] = preview.data["results"]
    applied = client.post("/api/v1/timetable/generate/", req, format="json", **env["headers"])
    assert applied.status_code == 200
    assert TimetableEntry.objects.filter(school=school, branch=branch, class_section_label="8-A").count() == 3

    # Re-running without replace_existing conflicts when exceeding remaining slots;
    # re-running with replace_existing=True cleanly replaces the class schedule.
    regen = {
        "class_section_label": "8-A",
        "days": days,
        "replace_existing": True,
        "lessons": [
            {"subject_name": "Mathematics", "teacher_name": "Anita Rao", "room_label": "Room 201", "count": 4},
        ],
    }
    preview2 = client.post("/api/v1/timetable/generate/", regen, format="json", **env["headers"])
    assert preview2.status_code == 200
    regen["expected"] = preview2.data["results"]
    applied2 = client.post("/api/v1/timetable/generate/", regen, format="json", **env["headers"])
    assert applied2.status_code == 200
    entries = TimetableEntry.objects.filter(school=school, branch=branch, class_section_label="8-A")
    assert entries.count() == 4
    assert all(e.room_label == "Room 201" for e in entries)
