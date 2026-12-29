from django.contrib.auth import get_user_model
from test_phase5_school_operations import phase5_env  # noqa: F401
from core.users.models import Membership, UserType

User = get_user_model()


def _make_member(school, branch, username, user_type):
    user = User.objects.create(
        email=f"{username}@test.local",
        full_name=username.replace("_", " ").title(),
        is_verified=True,
        is_active=True,
    )
    user.set_unusable_password()
    user.save()
    return Membership.objects.create(
        user=user,
        tenant=school.tenant,
        school=school,
        default_branch=branch,
        user_type=user_type,
        is_active=True,
    )


def test_forms_rbac_and_crud(phase5_env):
    client, headers = phase5_env["client"], phase5_env["headers"]
    school, branch = phase5_env["school"], phase5_env["m_admin"].default_branch
    url = "/api/v1/forms/"

    # Admin roles can create, view, edit, close, reopen, view results, and delete
    for role_idx, admin_role in enumerate(
        [
            UserType.SCHOOL_ADMIN,
            UserType.SCHOOL_EXECUTIVE,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        ]
    ):
        admin_member = _make_member(school, branch, f"form_admin_{role_idx}", admin_role)
        client.force_authenticate(user=admin_member.user)

        created = client.post(
            url,
            {
                "title": f"Form {admin_role}",
                "audience": "TEACHER",
                "questions": [
                    {"label": "Department?", "options": ["Science", "Math"]},
                    {"label": "Suggestions", "required": False},
                ],
            },
            format="json",
            **headers,
        )
        assert created.status_code == 201, created.data
        form_id = str(created.data["id"])

        listed = client.get(url, **headers)
        assert listed.status_code == 200
        assert any(str(f["id"]) == form_id for f in listed.data["results"])

        updated = client.patch(
            f"{url}{form_id}/",
            {"title": f"Updated {admin_role}"},
            format="json",
            **headers,
        )
        assert updated.status_code == 200
        assert updated.data["title"] == f"Updated {admin_role}"

        res = client.get(f"{url}{form_id}/results/", **headers)
        assert res.status_code == 200

        deleted = client.delete(f"{url}{form_id}/", **headers)
        assert deleted.status_code == 204

    # Create a form for TEACHER and verify respondent roles
    client.force_authenticate(user=phase5_env["m_admin"].user)
    teacher_form = client.post(
        url,
        {
            "title": "Teacher Feedback",
            "audience": "TEACHER",
            "questions": [{"label": "Rating", "options": ["Good", "Great"]}],
        },
        format="json",
        **headers,
    )
    assert teacher_form.status_code == 201
    tf_id = str(teacher_form.data["id"])

    # TEACHER (m_staff) can view and respond, but cannot edit/delete/results
    teacher = phase5_env["m_staff"]
    client.force_authenticate(user=teacher.user)
    assert client.get(url, **headers).status_code == 200
    assert any(str(f["id"]) == tf_id for f in client.get(url, **headers).data["results"])
    assert client.post(f"{url}{tf_id}/respond/", {"answers": ["Great"]}, format="json", **headers).status_code == 201
    assert client.get(f"{url}{tf_id}/results/", **headers).status_code == 403
    assert client.patch(f"{url}{tf_id}/", {"title": "Hack"}, format="json", **headers).status_code == 403
    assert client.delete(f"{url}{tf_id}/", **headers).status_code == 403

    # DEMO can view open forms and respond
    demo_member = _make_member(school, branch, "form_demo_user", UserType.DEMO)
    client.force_authenticate(user=demo_member.user)
    assert client.get(url, **headers).status_code == 200
    assert any(str(f["id"]) == tf_id for f in client.get(url, **headers).data["results"])
    assert client.post(f"{url}{tf_id}/respond/", {"answers": ["Good"]}, format="json", **headers).status_code == 201


def test_surveys_vote_persistence_and_lifecycle(phase5_env):
    client, headers = phase5_env["client"], phase5_env["headers"]
    school, branch = phase5_env["school"], phase5_env["m_admin"].default_branch
    url = "/api/v1/engagement/surveys/"

    client.force_authenticate(user=phase5_env["m_admin"].user)
    created = client.post(
        url,
        {
            "survey_code": "SURV-9999",
            "title": "Campus Library Feedback",
            "target_audience": "All Community",
            "category": "Facilities",
            "total_target": 100,
            "status": "Active",
            "end_date_label": "30 Dec 2026",
        },
        format="json",
        **headers,
    )
    assert created.status_code == 201, created.data
    surv_id = created.data["data"]["id"]
    assert created.data["data"]["has_voted"] is False

    # Parent votes once; has_voted persists across GETs and blocks duplicate vote
    parent = _make_member(school, branch, "survey_parent", UserType.PARENT)
    client.force_authenticate(user=parent.user)
    vote_res = client.post(
        f"{url}{surv_id}/vote/",
        {"rating": 4, "comment": "Nice"},
        format="json",
        **headers,
    )
    assert vote_res.status_code == 200, vote_res.data
    assert vote_res.data["data"]["responses_count"] == 1
    assert vote_res.data["data"]["satisfaction_score"] == "80.0%"
    assert vote_res.data["data"]["has_voted"] is True

    list_res = client.get(url, **headers)
    assert list_res.status_code == 200
    matched = [r for r in list_res.data["results"] if str(r["id"]) == str(surv_id)][0]
    assert matched["has_voted"] is True

    dup_res = client.post(f"{url}{surv_id}/vote/", {"rating": 5}, format="json", **headers)
    assert dup_res.status_code == 400
    assert dup_res.data["code"] == "ALREADY_VOTED"

    # Admin closes and reopens survey
    client.force_authenticate(user=phase5_env["m_admin"].user)
    close_res = client.patch(f"{url}{surv_id}/", {"status": "Completed"}, format="json", **headers)
    assert close_res.status_code == 200
    assert close_res.data["data"]["status"] == "Completed"

    student = _make_member(school, branch, "survey_student", UserType.STUDENT)
    client.force_authenticate(user=student.user)
    closed_vote = client.post(f"{url}{surv_id}/vote/", {"rating": 5}, format="json", **headers)
    assert closed_vote.status_code == 400
    assert closed_vote.data["code"] == "SURVEY_CLOSED"

    client.force_authenticate(user=phase5_env["m_admin"].user)
    reopen_res = client.patch(f"{url}{surv_id}/", {"status": "Active"}, format="json", **headers)
    assert reopen_res.status_code == 200
    assert reopen_res.data["data"]["status"] == "Active"

    client.force_authenticate(user=student.user)
    ok_vote = client.post(f"{url}{surv_id}/vote/", {"rating": 5}, format="json", **headers)
    assert ok_vote.status_code == 200
    assert ok_vote.data["data"]["responses_count"] == 2
    assert ok_vote.data["data"]["satisfaction_score"] == "90.0%"

    # Admin deletes survey
    client.force_authenticate(user=phase5_env["m_admin"].user)
    del_res = client.delete(f"{url}{surv_id}/", **headers)
    assert del_res.status_code == 204
