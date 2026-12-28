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


def test_staff_leave_class_cover_assignment(phase5_env):
    from datetime import date
    from modules.hr.models import StaffProfile
    from modules.timetable.models import ProxySubstitution, TimetableEntry

    env = phase5_env
    client, headers = env["client"], env["headers"]
    school = env["school"]
    branch = env["m_staff"].default_branch

    # Create two staff profiles (one applying for leave, one substitute)
    absent_staff = StaffProfile.objects.create(
        school=school,
        branch=branch,
        user=env["staff_user"],
        membership=env["m_staff"],
        employee_code="T-LEAVE-01",
        full_name=env["staff_user"].full_name,
        email=env["staff_user"].email,
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
    )
    sub_staff = StaffProfile.objects.create(
        school=school,
        branch=branch,
        employee_code="T-SUB-02",
        full_name="Substitute Faculty",
        email="sub.faculty@example.edu",
        employment_status=StaffProfile.EmploymentStatus.ACTIVE,
    )
    tt_entry = TimetableEntry.objects.create(
        school=school,
        branch=branch,
        day_of_week="Monday",
        period_number=2,
        class_section_label="9-A",
        subject_name="Science",
        staff=absent_staff,
        teacher_name=absent_staff.full_name,
    )

    # Teacher applies for a Monday leave (2030-03-04 is a Monday)
    assert date(2030, 3, 4).strftime("%A") == "Monday"
    client.force_authenticate(user=env["staff_user"])
    leave_res = client.post(
        URL,
        {"start": "2030-03-04", "end": "2030-03-04", "reason": "Medical checkup"},
        format="json",
        **headers,
    )
    assert leave_res.status_code == 201
    leave_id = leave_res.data["id"]

    # Teacher cannot assign class cover (admin/executive only)
    assert client.post(
        f"{URL}{leave_id}/assign-cover/",
        {
            "assignments": [
                {
                    "date": "2030-03-04",
                    "timetable_entry_id": str(tt_entry.id),
                    "substitute_staff_id": str(sub_staff.id),
                }
            ]
        },
        format="json",
        **headers,
    ).status_code == 403

    # Principal views affected classes and candidate substitute staff
    client.force_authenticate(user=env["m_admin"].user)
    affected = client.get(f"{URL}{leave_id}/affected-classes/", **headers)
    assert affected.status_code == 200
    assert len(affected.data["slots"]) == 1
    assert affected.data["slots"][0]["class_section_label"] == "9-A"
    assert any(s["id"] == str(sub_staff.id) for s in affected.data["available_staff"])
    assert not any(s["id"] == str(absent_staff.id) for s in affected.data["available_staff"])

    # Principal approves and assigns substitute in a single atomic decision call
    decision = client.post(
        f"{URL}{leave_id}/decision/",
        {
            "status": "approved",
            "remarks": "Cover arranged",
            "substitutions": [
                {
                    "date": "2030-03-04",
                    "timetable_entry_id": str(tt_entry.id),
                    "substitute_staff_id": str(sub_staff.id),
                }
            ],
        },
        format="json",
        **headers,
    )
    assert decision.status_code == 200
    assert ProxySubstitution.objects.filter(
        school=school,
        substitution_date=date(2030, 3, 4),
        class_section_label="9-A",
        period_number=2,
        substitute_staff=sub_staff,
    ).exists()

    # Manual class cover on approved leave also works
    manual = client.post(
        f"{URL}{leave_id}/assign-cover/",
        {
            "assignments": [
                {
                    "date": "2030-03-04",
                    "class_section_label": "10-B",
                    "period_number": 5,
                    "subject_name": "Lab Cover",
                    "substitute_staff_id": str(sub_staff.id),
                }
            ]
        },
        format="json",
        **headers,
    )
    assert manual.status_code == 200
    assert manual.data["assigned_count"] == 1
    assert len(manual.data["data"]["slots"]) == 2

    # Leave list reports accurate covered/affected counts
    rows = client.get(URL, **headers).data["results"]
    matched = next(r for r in rows if r["id"] == leave_id)
    assert matched["affected_count"] == 1
    assert matched["covered_count"] == 2
