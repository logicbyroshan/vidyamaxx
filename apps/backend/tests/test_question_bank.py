"""
Automated tests for Standalone Question Bank & Learning Outcome Mapping API:
- CRUD lifecycle, rich filtering, and summary metadata
- Choice/correct-index/marks validation failures
- Role & WorkDivision.EXAMINATIONS authorization (SCHOOL_ADMIN, SCHOOL_EXECUTIVE, TEACHER, STUDENT, PARENT)
- Strict two-school and two-branch isolation
"""

import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.examinations.models import QuestionBankItem


BANK_URL = "/api/v1/examinations/question-bank/"


def _sample_question(**overrides):
    payload = {
        "subject": "Physics",
        "class_section": "10-A",
        "topic": "Current Electricity",
        "learning_outcome": "LO-PHY-10.2: Apply Ohm's Law",
        "difficulty": "medium",
        "bloom_level": "apply",
        "prompt": "A 6V battery drives 2A through a resistor. What is its resistance?",
        "choices": ["2 Ohm", "3 Ohm", "4 Ohm", "12 Ohm"],
        "correct": 1,
        "marks": 2,
    }
    payload.update(overrides)
    return payload


def _headers(school, branch=None):
    hdrs = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        hdrs["HTTP_X_BRANCH_ID"] = str(branch.id)
    return hdrs


@pytest.mark.django_db
def test_question_bank_crud_filtering_and_archive(saas_ecosystem):
    env = saas_ecosystem
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    headers = _headers(env["school_a"], env["branch_a1"])

    # Create three diverse synthetic questions
    r1 = client.post(BANK_URL, _sample_question(), format="json", **headers)
    assert r1.status_code == 201
    q1_id = r1.data["id"]
    assert r1.data["subject"] == "Physics"
    assert r1.data["learning_outcome"] == "LO-PHY-10.2: Apply Ohm's Law"
    assert r1.data["difficulty"] == "medium"
    assert r1.data["bloom_level"] == "apply"
    assert r1.data["marks"] == 2
    assert r1.data["is_active"] is True

    r2 = client.post(
        BANK_URL,
        _sample_question(
            subject="Mathematics",
            class_section="10-B",
            topic="Quadratic Equations",
            learning_outcome="LO-MTH-10.4: Compute discriminant",
            difficulty="easy",
            bloom_level="remember",
            prompt="What is the discriminant of ax^2 + bx + c = 0?",
            choices=["b^2 - 4ac", "b^2 + 4ac", "4ac - b^2"],
            correct=0,
            marks=1,
        ),
        format="json",
        **headers,
    )
    assert r2.status_code == 201

    r3 = client.post(
        BANK_URL,
        _sample_question(
            subject="Physics",
            class_section="10-A",
            topic="Optics",
            learning_outcome="",
            difficulty="hard",
            bloom_level="analyze",
            prompt="Which optical phenomenon explains total internal reflection in optical fibers?",
            choices=["Diffraction", "Critical angle reflection", "Polarization", "Dispersion"],
            correct=1,
            marks=3,
        ),
        format="json",
        **headers,
    )
    assert r3.status_code == 201

    # List all active questions and verify summary metadata
    list_res = client.get(BANK_URL, **headers)
    assert list_res.status_code == 200
    assert len(list_res.data["results"]) == 3
    assert set(list_res.data["subjects"]) == {"Mathematics", "Physics"}
    assert set(list_res.data["class_sections"]) == {"10-A", "10-B"}
    assert list_res.data["difficulty_counts"] == {"easy": 1, "medium": 1, "hard": 1}
    assert list_res.data["mapped_outcomes_count"] == 2

    # Filter by subject
    by_subj = client.get(f"{BANK_URL}?subject=Physics", **headers)
    assert by_subj.status_code == 200
    assert len(by_subj.data["results"]) == 2

    # Filter by class_section
    by_cls = client.get(f"{BANK_URL}?class_section=10-B", **headers)
    assert by_cls.status_code == 200
    assert len(by_cls.data["results"]) == 1
    assert by_cls.data["results"][0]["subject"] == "Mathematics"

    # Filter by difficulty
    by_diff = client.get(f"{BANK_URL}?difficulty=hard", **headers)
    assert by_diff.status_code == 200
    assert len(by_diff.data["results"]) == 1
    assert by_diff.data["results"][0]["topic"] == "Optics"

    # Filter by bloom_level
    by_bloom = client.get(f"{BANK_URL}?bloom_level=apply", **headers)
    assert by_bloom.status_code == 200
    assert len(by_bloom.data["results"]) == 1
    assert by_bloom.data["results"][0]["id"] == q1_id

    # Filter by learning outcome substring
    by_outcome = client.get(f"{BANK_URL}?outcome=LO-PHY-10.2", **headers)
    assert by_outcome.status_code == 200
    assert len(by_outcome.data["results"]) == 1
    assert by_outcome.data["results"][0]["id"] == q1_id

    # Free-text search
    by_search = client.get(f"{BANK_URL}?search=discriminant", **headers)
    assert by_search.status_code == 200
    assert len(by_search.data["results"]) == 1
    assert by_search.data["results"][0]["subject"] == "Mathematics"

    # Retrieve single item
    detail_res = client.get(f"{BANK_URL}{q1_id}/", **headers)
    assert detail_res.status_code == 200
    assert detail_res.data["id"] == q1_id

    # Update item via PATCH
    patch_res = client.patch(
        f"{BANK_URL}{q1_id}/",
        {"difficulty": "hard", "marks": 4, "topic": "Ohm's Law Circuits"},
        format="json",
        **headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.data["difficulty"] == "hard"
    assert patch_res.data["marks"] == 4
    assert patch_res.data["topic"] == "Ohm's Law Circuits"

    # Soft-archive via DELETE
    del_res = client.delete(f"{BANK_URL}{q1_id}/", **headers)
    assert del_res.status_code == 200
    assert del_res.data["is_active"] is False

    # Hidden from default list, visible with include_archived=true
    after_archive = client.get(BANK_URL, **headers)
    assert after_archive.status_code == 200
    assert len(after_archive.data["results"]) == 2
    assert q1_id not in [item["id"] for item in after_archive.data["results"]]

    with_archived = client.get(f"{BANK_URL}?include_archived=true", **headers)
    assert with_archived.status_code == 200
    assert len(with_archived.data["results"]) == 3

    # Restore via PATCH
    restore_res = client.patch(
        f"{BANK_URL}{q1_id}/",
        {"is_active": True},
        format="json",
        **headers,
    )
    assert restore_res.status_code == 200
    assert restore_res.data["is_active"] is True
    assert len(client.get(BANK_URL, **headers).data["results"]) == 3


@pytest.mark.django_db
def test_question_bank_validation_failures(saas_ecosystem):
    env = saas_ecosystem
    client = APIClient()
    client.force_authenticate(user=env["school_admin_a"])
    headers = _headers(env["school_a"], env["branch_a1"])

    # Fewer than 2 choices
    res_few = client.post(
        BANK_URL,
        _sample_question(choices=["Only Option"], correct=0),
        format="json",
        **headers,
    )
    assert res_few.status_code == 400

    # More than 8 choices
    res_many = client.post(
        BANK_URL,
        _sample_question(choices=[f"Choice {i}" for i in range(9)], correct=0),
        format="json",
        **headers,
    )
    assert res_many.status_code == 400

    # Duplicate choices
    res_dup = client.post(
        BANK_URL,
        _sample_question(choices=["Alpha", "Alpha", "Beta"], correct=0),
        format="json",
        **headers,
    )
    assert res_dup.status_code == 400

    # Correct index out of bounds
    res_oob = client.post(
        BANK_URL,
        _sample_question(choices=["Option A", "Option B"], correct=2),
        format="json",
        **headers,
    )
    assert res_oob.status_code == 400

    # Negative correct index
    res_neg = client.post(
        BANK_URL,
        _sample_question(choices=["Option A", "Option B"], correct=-1),
        format="json",
        **headers,
    )
    assert res_neg.status_code == 400

    # Marks outside [1, 100]
    res_marks_zero = client.post(
        BANK_URL,
        _sample_question(marks=0),
        format="json",
        **headers,
    )
    assert res_marks_zero.status_code == 400

    res_marks_high = client.post(
        BANK_URL,
        _sample_question(marks=101),
        format="json",
        **headers,
    )
    assert res_marks_high.status_code == 400

    # Blank choice string
    res_blank = client.post(
        BANK_URL,
        _sample_question(choices=["Valid", "   "], correct=0),
        format="json",
        **headers,
    )
    assert res_blank.status_code == 400

    # Create a valid item, then attempt partial PATCH shrinking choices below stored correct index
    valid = client.post(
        BANK_URL,
        _sample_question(choices=["A", "B", "C", "D"], correct=3),
        format="json",
        **headers,
    )
    assert valid.status_code == 201
    pk = valid.data["id"]

    bad_patch = client.patch(
        f"{BANK_URL}{pk}/",
        {"choices": ["A", "B"]},
        format="json",
        **headers,
    )
    assert bad_patch.status_code == 400


@pytest.mark.django_db
def test_question_bank_role_and_work_division_authorization(saas_ecosystem):
    env = saas_ecosystem
    headers = _headers(env["school_a"], env["branch_a1"])

    # Create synthetic STUDENT, PARENT, and SCHOOL_EXECUTIVE users in School A
    student_user = User.objects.create_user(
        email="learner.syn@example.edu",
        full_name="Synthetic Learner",
        is_verified=True,
    )
    Membership.objects.create(
        user=student_user,
        tenant=env["tenant"],
        school=env["school_a"],
        default_branch=env["branch_a1"],
        user_type=UserType.STUDENT,
    )

    parent_user = User.objects.create_user(
        email="guardian.syn@example.edu",
        full_name="Synthetic Guardian",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent_user,
        tenant=env["tenant"],
        school=env["school_a"],
        default_branch=env["branch_a1"],
        user_type=UserType.PARENT,
    )

    exec_user = User.objects.create_user(
        email="executive.syn@example.edu",
        full_name="Synthetic Executive",
        is_verified=True,
    )
    Membership.objects.create(
        user=exec_user,
        tenant=env["tenant"],
        school=env["school_a"],
        default_branch=env["branch_a1"],
        user_type=UserType.SCHOOL_EXECUTIVE,
    )

    # STUDENT is denied
    client = APIClient()
    client.force_authenticate(user=student_user)
    assert client.get(BANK_URL, **headers).status_code == 403
    assert client.post(BANK_URL, _sample_question(), format="json", **headers).status_code == 403

    # PARENT is denied
    client.force_authenticate(user=parent_user)
    assert client.get(BANK_URL, **headers).status_code == 403
    assert client.post(BANK_URL, _sample_question(), format="json", **headers).status_code == 403

    # Unscoped TEACHER (no WorkDivision.EXAMINATIONS) is denied
    client.force_authenticate(user=env["staff_a"])
    assert client.get(BANK_URL, **headers).status_code == 403
    assert client.post(BANK_URL, _sample_question(), format="json", **headers).status_code == 403

    # SCHOOL_EXECUTIVE is authorized
    client.force_authenticate(user=exec_user)
    exec_create = client.post(BANK_URL, _sample_question(), format="json", **headers)
    assert exec_create.status_code == 201
    assert client.get(BANK_URL, **headers).status_code == 200

    # Assign EXAMINATIONS division (view, create, edit — without delete) to TEACHER
    assign_staff_responsibility(
        school=env["school_a"],
        actor_membership=env["m_admin_a"],
        target_membership=env["m_staff_a"],
        work_division=WorkDivision.EXAMINATIONS,
        actions=["view", "create", "edit"],
    )

    client.force_authenticate(user=env["staff_a"])
    staff_list = client.get(BANK_URL, **headers)
    assert staff_list.status_code == 200
    assert len(staff_list.data["results"]) == 1

    staff_create = client.post(
        BANK_URL,
        _sample_question(prompt="Synthetic staff authored question?"),
        format="json",
        **headers,
    )
    assert staff_create.status_code == 201
    staff_q_id = staff_create.data["id"]

    staff_patch = client.patch(
        f"{BANK_URL}{staff_q_id}/",
        {"marks": 5},
        format="json",
        **headers,
    )
    assert staff_patch.status_code == 200
    assert staff_patch.data["marks"] == 5

    # Delete still denied until delete action is granted
    assert client.delete(f"{BANK_URL}{staff_q_id}/", **headers).status_code == 403

    # Grant delete action and retry
    assign_staff_responsibility(
        school=env["school_a"],
        actor_membership=env["m_admin_a"],
        target_membership=env["m_staff_a"],
        work_division=WorkDivision.EXAMINATIONS,
        actions=["view", "create", "edit", "delete"],
    )
    assert client.delete(f"{BANK_URL}{staff_q_id}/", **headers).status_code == 200


@pytest.mark.django_db
def test_question_bank_two_school_and_two_branch_isolation(saas_ecosystem):
    env = saas_ecosystem

    # Create a second campus branch inside School A
    branch_a2 = Branch.objects.create(
        school=env["school_a"],
        code="CMP-02",
        name="Springfield Annex Campus",
        city="New Delhi",
        is_primary=False,
    )

    client_a = APIClient()
    client_a.force_authenticate(user=env["school_admin_a"])
    headers_a1 = _headers(env["school_a"], env["branch_a1"])
    headers_a2 = _headers(env["school_a"], branch_a2)

    client_b = APIClient()
    client_b.force_authenticate(user=env["school_admin_b"])
    headers_b1 = _headers(env["school_b"], env["branch_b1"])

    # Create question in School A / Branch A1
    res_a1 = client_a.post(
        BANK_URL,
        _sample_question(prompt="Branch A1 synthetic question?"),
        format="json",
        **headers_a1,
    )
    assert res_a1.status_code == 201
    q_a1_id = res_a1.data["id"]

    # Create question in School A / Branch A2
    res_a2 = client_a.post(
        BANK_URL,
        _sample_question(prompt="Branch A2 synthetic question?"),
        format="json",
        **headers_a2,
    )
    assert res_a2.status_code == 201
    q_a2_id = res_a2.data["id"]

    # Create question in School B / Branch B1
    res_b1 = client_b.post(
        BANK_URL,
        _sample_question(prompt="School B synthetic question?"),
        format="json",
        **headers_b1,
    )
    assert res_b1.status_code == 201
    q_b1_id = res_b1.data["id"]

    # Verify strict two-branch isolation within School A
    list_a1 = client_a.get(BANK_URL, **headers_a1)
    assert list_a1.status_code == 200
    assert [row["id"] for row in list_a1.data["results"]] == [q_a1_id]
    assert client_a.get(f"{BANK_URL}{q_a2_id}/", **headers_a1).status_code == 404
    assert (
        client_a.patch(f"{BANK_URL}{q_a2_id}/", {"marks": 9}, format="json", **headers_a1).status_code
        == 404
    )
    assert client_a.delete(f"{BANK_URL}{q_a2_id}/", **headers_a1).status_code == 404

    list_a2 = client_a.get(BANK_URL, **headers_a2)
    assert list_a2.status_code == 200
    assert [row["id"] for row in list_a2.data["results"]] == [q_a2_id]
    assert client_a.get(f"{BANK_URL}{q_a1_id}/", **headers_a2).status_code == 404

    # Verify strict two-school isolation between School A and School B
    list_b1 = client_b.get(BANK_URL, **headers_b1)
    assert list_b1.status_code == 200
    assert [row["id"] for row in list_b1.data["results"]] == [q_b1_id]
    assert client_b.get(f"{BANK_URL}{q_a1_id}/", **headers_b1).status_code == 404
    assert (
        client_b.patch(f"{BANK_URL}{q_a1_id}/", {"marks": 9}, format="json", **headers_b1).status_code
        == 404
    )
    assert client_b.delete(f"{BANK_URL}{q_a1_id}/", **headers_b1).status_code == 404

    # Cross-school header spoofing by School B admin targeting School A is blocked
    assert client_b.get(BANK_URL, **headers_a1).status_code == 403

    # Confirm DB persistence integrity
    assert QuestionBankItem.objects.count() == 3
