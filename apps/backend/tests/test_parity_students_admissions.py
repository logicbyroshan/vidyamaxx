from datetime import date

import pytest
from test_phase5_school_operations import phase5_env  # noqa: F401

from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.admissions.models import AdmissionEnquiry
from modules.students.models import (
    Student,
    StudentLifecycleEvent,
    StudentReferenceValue,
    StudentTypeMaster,
)


def _create_student(
    school,
    branch,
    adm_no: str,
    full_name: str,
    *,
    grade_class=None,
    section=None,
    session=None,
    house_name="Ashoka",
    guardian_name="Parent One",
    guardian_phone="9876543210",
    gender="male",
    status="active",
):
    return Student.objects.create(
        school=school,
        branch=branch,
        admission_number=adm_no,
        full_name=full_name,
        gender=gender,
        status=status,
        current_academic_session=session,
        current_grade_class=grade_class,
        current_section=section,
        class_section_label=(
            f"{grade_class.name}-{section.name}"
            if grade_class and section
            else (grade_class.name if grade_class else "10-A")
        ),
        house_name=house_name,
        primary_guardian_name=guardian_name,
        guardian_phone=guardian_phone,
    )


def test_student_masters_crud_duplicate_and_isolation(phase5_env):
    env = phase5_env
    school, branch, client, headers = env["school"], env["m_admin"].default_branch, env["client"], env["headers"]

    # 1. Student Type Master CRUD
    res = client.post(
        "/api/v1/students/masters/types/",
        {"code": "DAYSCHOLAR", "name": "Day Scholar", "sort_order": 1, "is_active": True},
        format="json",
        **headers,
    )
    assert res.status_code == 201
    type_id = res.data["data"]["id"]

    # Duplicate code prevented
    dup = client.post(
        "/api/v1/students/masters/types/",
        {"code": "DAYSCHOLAR", "name": "Day Scholar Duplicate"},
        format="json",
        **headers,
    )
    assert dup.status_code in (400, 409)

    # Toggle active & sort_order
    patch_res = client.patch(
        f"/api/v1/students/masters/types/{type_id}/",
        {"is_active": False, "sort_order": 5},
        format="json",
        **headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.data["data"]["is_active"] is False
    assert patch_res.data["data"]["sort_order"] == 5

    # In-use delete protection (409)
    st_type = StudentTypeMaster.objects.get(id=type_id)
    stu = _create_student(school, branch, "ADM-M1", "Aarav Master")
    stu.student_type = st_type
    stu.save(update_fields=["student_type"])

    del_in_use = client.delete(f"/api/v1/students/masters/types/{type_id}/", **headers)
    assert del_in_use.status_code == 409

    # 2. Reference-Value Masters across all 4 categories
    categories = [
        ("religion", "HINDU", "Hindu"),
        ("subcategory", "OBC-NCL", "OBC-NCL"),
        ("guardian_qualification", "POSTGRAD", "Post Graduate"),
        ("guardian_occupation", "ENGINEER", "Software Engineer"),
    ]
    created_ids = []
    for cat, code, label in categories:
        r = client.post(
            "/api/v1/students/masters/references/",
            {"category": cat, "code": code, "label": label, "sort_order": 2},
            format="json",
            **headers,
        )
        assert r.status_code == 201
        created_ids.append(r.data["data"]["id"])

        # Filter by category
        lst = client.get(f"/api/v1/students/masters/references/?category={cat}", **headers)
        assert lst.status_code == 200
        assert lst.data["count"] == 1
        assert lst.data["results"][0]["label"] == label

    # School isolation check
    other_tenant = CustomerTenant.objects.create(name="Other Trust", slug="other-trust", owner_user=env["m_admin"].user)
    other_school = School.objects.create(tenant=other_tenant, name="Other School", short_code="OTH-1", city="Delhi")
    Membership.objects.create(
        user=env["m_admin"].user,
        tenant=other_tenant,
        school=other_school,
        user_type=UserType.SCHOOL_ADMIN,
        is_active=True,
    )
    other_headers = {"HTTP_X_SCHOOL_ID": str(other_school.id)}
    other_list = client.get("/api/v1/students/masters/types/", **other_headers)
    assert other_list.status_code == 200
    assert other_list.data["count"] == 0


def test_admissions_registration_and_enquiry_conversion(phase5_env):
    env = phase5_env
    school, branch, client, headers = env["school"], env["m_admin"].default_branch, env["client"], env["headers"]

    # Create enquiry
    enq_res = client.post(
        "/api/v1/admissions/enquiries/",
        {
            "enquiry_number": "ENQ-PAR-01",
            "candidate_name": "Kavya Sharma",
            "applied_grade_label": "Class 5",
            "guardian_name": "Rajesh Sharma",
            "phone": "9811223344",
            "source": "Walk-In",
        },
        format="json",
        **headers,
    )
    assert enq_res.status_code == 201
    enq_id = enq_res.data["enquiry"]["id"]

    # Convert enquiry to application
    conv_res = client.post(
        "/api/v1/admissions/applications/",
        {
            "application_number": "APP-PAR-01",
            "applied_grade_label": "Class 5",
            "candidate_name": "Kavya Sharma",
            "primary_guardian_name": "Rajesh Sharma",
            "guardian_phone": "9811223344",
            "source_enquiry_id": enq_id,
        },
        format="json",
        **headers,
    )
    assert conv_res.status_code == 201
    assert AdmissionEnquiry.objects.get(id=enq_id).status == AdmissionEnquiry.Status.CONVERTED

    # Direct student registration via /api/v1/students/
    reg_res = client.post(
        "/api/v1/students/",
        {
            "admission_number": "ADM-REG-01",
            "full_name": "Kavya Sharma",
            "gender": "female",
            "primary_guardian_name": "Rajesh Sharma",
            "guardian_phone": "9811223344",
            "religion": "Hindu",
            "subcategory": "General",
        },
        format="json",
        **headers,
    )
    assert reg_res.status_code == 201
    assert Student.objects.filter(school=school, branch=branch, admission_number="ADM-REG-01").exists()


def test_bulk_student_update_preview_validation_and_commit(phase5_env):
    env = phase5_env
    school, branch, client, headers = env["school"], env["m_admin"].default_branch, env["client"], env["headers"]

    s_type = StudentTypeMaster.objects.create(school=school, code="RTE", name="RTE Scholar", is_active=True)
    s1 = _create_student(school, branch, "ADM-B1", "Rohan Verma", house_name="Ashoka")
    s2 = _create_student(school, branch, "ADM-B2", "Meera Nair", house_name="Tagore")

    # Dry-run preview
    preview = client.post(
        "/api/v1/students/bulk-update/",
        {
            "student_ids": [str(s1.id), str(s2.id)],
            "updates": {
                "house_name": "Nalanda",
                "student_type_id": str(s_type.id),
                "religion": "Hindu",
                "subcategory": "General",
                "transport_opted": True,
                "transport_route_label": "Route-7",
            },
            "dry_run": True,
        },
        format="json",
        **headers,
    )
    assert preview.status_code == 200
    assert preview.data["data"]["changed_count"] == 2
    assert preview.data["data"]["error_count"] == 0
    s1.refresh_from_db()
    assert s1.house_name == "Ashoka"  # Not mutated on dry_run

    # Row-level validation with unknown student_id
    bad_preview = client.post(
        "/api/v1/students/bulk-update/",
        {
            "rows": [
                {"student_id": str(s1.id), "house_name": "Nalanda"},
                {"student_id": "00000000-0000-0000-0000-000000000000", "house_name": "Nalanda"},
            ],
            "dry_run": True,
        },
        format="json",
        **headers,
    )
    assert bad_preview.status_code == 200
    assert bad_preview.data["data"]["changed_count"] == 1
    assert bad_preview.data["data"]["error_count"] == 1

    # Commit update
    commit = client.post(
        "/api/v1/students/bulk-update/",
        {
            "student_ids": [str(s1.id), str(s2.id)],
            "updates": {
                "house_name": "Nalanda",
                "student_type_id": str(s_type.id),
                "religion": "Hindu",
                "transport_opted": True,
                "transport_route_label": "Route-7",
            },
            "dry_run": False,
            "reason": "Annual house & transport sync",
        },
        format="json",
        **headers,
    )
    assert commit.status_code == 200
    s1.refresh_from_db()
    s2.refresh_from_db()
    assert s1.house_name == "Nalanda"
    assert s2.house_name == "Nalanda"
    assert s1.student_type_id == s_type.id
    assert s1.transport_opted is True
    assert s1.transport_route_label == "Route-7"


def test_roll_number_generation_preview_and_commit(phase5_env):
    env = phase5_env
    school, branch, client, headers = env["school"], env["m_admin"].default_branch, env["client"], env["headers"]

    session = AcademicSession.objects.create(
        school=school,
        branch=branch,
        name="2026-27",
        start_date=date(2026, 4, 1),
        end_date=date(2027, 3, 31),
        is_current=True,
    )
    gclass = GradeClass.objects.create(school=school, branch=branch, name="Class 8", code="8")
    sec = Section.objects.create(school=school, branch=branch, grade_class=gclass, name="A")

    s_b = _create_student(school, branch, "ADM-R2", "Bina Patel", grade_class=gclass, section=sec, session=session)
    s_a = _create_student(school, branch, "ADM-R1", "Aman Gupta", grade_class=gclass, section=sec, session=session)

    # Dry-run
    dry = client.post(
        "/api/v1/students/roll-numbers/generate/",
        {
            "academic_session_id": str(session.id),
            "grade_class_id": str(gclass.id),
            "section_id": str(sec.id),
            "sort_by": "name",
            "prefix": "8A-",
            "start": 1,
            "padding": 2,
            "dry_run": True,
        },
        format="json",
        **headers,
    )
    assert dry.status_code == 200
    items = dry.data["data"]["items"]
    assert len(items) == 2
    assert items[0]["full_name"] == "Aman Gupta"
    assert items[0]["new_roll_number"] == "8A-01"
    assert items[1]["new_roll_number"] == "8A-02"
    s_a.refresh_from_db()
    assert s_a.current_roll_number == ""

    # Commit
    commit = client.post(
        "/api/v1/students/roll-numbers/generate/",
        {
            "academic_session_id": str(session.id),
            "grade_class_id": str(gclass.id),
            "section_id": str(sec.id),
            "sort_by": "name",
            "prefix": "8A-",
            "start": 1,
            "padding": 2,
            "dry_run": False,
        },
        format="json",
        **headers,
    )
    assert commit.status_code == 200
    s_a.refresh_from_db()
    s_b.refresh_from_db()
    assert s_a.current_roll_number == "8A-01"
    assert s_b.current_roll_number == "8A-02"


def test_student_gate_pass_lifecycle_and_report(phase5_env):
    env = phase5_env
    school, branch, client, headers = env["school"], env["m_admin"].default_branch, env["client"], env["headers"]

    stu = _create_student(school, branch, "ADM-GP1", "Ishaan Malhotra")

    # Issue
    issue = client.post(
        "/api/v1/students/gate-passes/",
        {
            "student_id": str(stu.id),
            "pass_type": "early_exit",
            "reason": "Dental appointment",
            "pickup_person_name": "Vikram Malhotra",
            "pickup_relation": "Father",
            "pickup_phone": "9988776655",
        },
        format="json",
        **headers,
    )
    assert issue.status_code == 201
    gp_id = issue.data["data"]["id"]
    assert issue.data["data"]["status"] == "issued"

    # Mark exit
    exited = client.post(
        f"/api/v1/students/gate-passes/{gp_id}/",
        {"action": "exit"},
        format="json",
        **headers,
    )
    assert exited.status_code == 200
    assert exited.data["data"]["status"] == "exited"
    assert exited.data["data"]["actual_exit_at"] is not None

    # Mark return
    returned = client.post(
        f"/api/v1/students/gate-passes/{gp_id}/",
        {"action": "return"},
        format="json",
        **headers,
    )
    assert returned.status_code == 200
    assert returned.data["data"]["status"] == "returned"
    assert returned.data["data"]["actual_return_at"] is not None

    # Report + CSV
    rep = client.get("/api/v1/students/reports/gate-passes/", **headers)
    assert rep.status_code == 200
    assert rep.data["summary"]["returned"] == 1

    csv_rep = client.get("/api/v1/students/reports/gate-passes/?export=csv", **headers)
    assert csv_rep.status_code == 200
    assert "text/csv" in csv_rep["Content-Type"]
    assert b"Ishaan Malhotra" in csv_rep.content


def test_suspension_letter_preset_issue_and_lift(phase5_env):
    env = phase5_env
    school, branch, client, headers = env["school"], env["m_admin"].default_branch, env["client"], env["headers"]

    stu = _create_student(school, branch, "ADM-SUS1", "Kabir Joshi")

    # Preset GET & POST
    preset_get = client.get("/api/v1/students/suspension-letters/preset/", **headers)
    assert preset_get.status_code == 200
    assert preset_get.data["data"]["code"] == "TMPL-SUSPENSION-01"

    preset_post = client.post("/api/v1/students/suspension-letters/preset/", **headers)
    assert preset_post.status_code == 200

    # Issue suspension letter
    issue = client.post(
        "/api/v1/students/suspension-letters/",
        {
            "student_id": str(stu.id),
            "reason": "Disciplinary misconduct",
            "incident_summary": "Damaged lab equipment.",
            "duration_days": 3,
            "suspend_student": True,
        },
        format="json",
        **headers,
    )
    assert issue.status_code == 201
    rec_id = issue.data["data"]["id"]
    assert issue.data["data"]["status"] == "active"
    assert issue.data["data"]["certificate_id"] is not None

    stu.refresh_from_db()
    assert stu.status == Student.Status.SUSPENDED

    # Lift suspension
    lift = client.post(
        f"/api/v1/students/suspension-letters/{rec_id}/lift/",
        {"status": "lifted", "restore_student_status": True, "remarks": "Parent apology submitted"},
        format="json",
        **headers,
    )
    assert lift.status_code == 200
    assert lift.data["data"]["status"] == "lifted"
    stu.refresh_from_db()
    assert stu.status == Student.Status.ACTIVE


def test_student_parity_reports_and_csv_exports(phase5_env):
    env = phase5_env
    school, branch, client, headers = env["school"], env["m_admin"].default_branch, env["client"], env["headers"]

    # Siblings sharing guardian phone
    s1 = _create_student(
        school, branch, "ADM-SIB1", "Ananya Rao", house_name="Ashoka", guardian_name="Suresh Rao", guardian_phone="9000011111", gender="female"
    )
    _create_student(
        school, branch, "ADM-SIB2", "Arjun Rao", house_name="Ashoka", guardian_name="Suresh Rao", guardian_phone="9000011111", gender="male"
    )
    StudentLifecycleEvent.objects.create(
        school=school,
        branch=branch,
        student=s1,
        event_type=StudentLifecycleEvent.EventType.TRANSFERRED,
        from_class_label="Class 4",
        to_class_label="Transferred Out",
        reason="Relocation",
    )

    for endpoint in (
        "/api/v1/students/reports/siblings/",
        "/api/v1/students/reports/transfers/",
        "/api/v1/students/reports/houses/",
    ):
        json_res = client.get(endpoint, **headers)
        assert json_res.status_code == 200
        assert len(json_res.data["results"]) >= 1

        csv_res = client.get(f"{endpoint}?export=csv", **headers)
        assert csv_res.status_code == 200
        assert "text/csv" in csv_res["Content-Type"]
