"""
Verification tests for:
1. Department CRUD (/api/v1/academics/departments/ & /api/v1/staff/departments/)
   with school scoping, duplicate prevention, staff_count, subject_count, HOD selection,
   and staff department_name sync on rename.
2. Academics SectionDetailView (class_teacher_id, room_number, capacity persistence).
3. Academics ClassSubjectUpsertView & ClassSubjectDetailView (teacher_in_charge persistence).
"""

import pytest
from django.urls import resolve
from rest_framework.test import APIRequestFactory, force_authenticate

from core.permissions.models import WorkDivision
from modules.academics.models import ClassSubjectMapping, Department, GradeClass, Section, Subject
from modules.academics.parity_views import DepartmentDetailView, DepartmentListCreateView
from modules.academics.views import ClassSubjectDetailView, ClassSubjectUpsertView, SectionDetailView
from modules.hr.models import StaffProfile


def _call_view(view_fn, method, path, user, school, branch=None, data=None, **kwargs):
    factory = APIRequestFactory()
    headers = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        headers["HTTP_X_BRANCH_ID"] = str(branch.id)
    req_factory_fn = getattr(factory, method.lower())
    request = req_factory_fn(path, data or {}, format="json", **headers)
    force_authenticate(request, user=user)
    return view_fn(request, **kwargs)


def test_department_url_resolution():
    acad_list = resolve("/departments/", urlconf="modules.academics.urls")
    assert acad_list.url_name == "academics-departments"
    acad_detail = resolve("/departments/00000000-0000-0000-0000-000000000001/", urlconf="modules.academics.urls")
    assert acad_detail.url_name == "academics-department-detail"

    staff_list = resolve("/departments/", urlconf="modules.hr.urls")
    assert staff_list.url_name == "staff-departments"
    staff_detail = resolve("/departments/00000000-0000-0000-0000-000000000001/", urlconf="modules.hr.urls")
    assert staff_detail.url_name == "staff-department-detail"


def test_department_crud_counts_duplicates_and_school_isolation(saas_ecosystem):
    env = saas_ecosystem
    school_a = env["school_a"]
    branch_a1 = env["branch_a1"]
    school_b = env["school_b"]
    admin_a = env["school_admin_a"]
    admin_b = env["school_admin_b"]

    acad_list_view = DepartmentListCreateView.as_view()
    acad_detail_view = DepartmentDetailView.as_view()
    staff_list_view = DepartmentListCreateView.as_view(work_division=WorkDivision.STAFF_HR)

    # Create via academics endpoint using head_name alias
    res = _call_view(
        acad_list_view,
        "POST",
        "/api/v1/academics/departments/",
        admin_a,
        school_a,
        branch_a1,
        data={"code": "sci", "name": "Science & Math", "head_name": "Dr. Anita Verma"},
    )
    assert res.status_code == 201
    dept_data = res.data["data"]
    dept_id = dept_data["id"]
    assert dept_data["code"] == "SCI"
    assert dept_data["head_staff_name"] == "Dr. Anita Verma"
    assert dept_data["head_name"] == "Dr. Anita Verma"

    # Duplicate code rejected
    dup_code = _call_view(
        acad_list_view,
        "POST",
        "/api/v1/academics/departments/",
        admin_a,
        school_a,
        branch_a1,
        data={"code": "SCI", "name": "Other Name"},
    )
    assert dup_code.status_code == 409

    # Duplicate name (case-insensitive) rejected
    dup_name = _call_view(
        staff_list_view,
        "POST",
        "/api/v1/staff/departments/",
        admin_a,
        school_a,
        branch_a1,
        data={"code": "SCI2", "name": "science & math"},
    )
    assert dup_name.status_code == 409

    # Add a StaffProfile and Subject linked to this department
    staff = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="EMP-901",
        full_name="Dr. Anita Verma",
        department_name="Science & Math",
        primary_subject="Physics",
    )
    dept_obj = Department.objects.get(id=dept_id)
    Subject.objects.create(
        school=school_a,
        branch=branch_a1,
        code="PHY10",
        name="Physics",
        department=dept_obj,
    )

    # List via /api/v1/staff/departments/ returns accurate staff_count & subject_count
    list_res = _call_view(staff_list_view, "GET", "/api/v1/staff/departments/", admin_a, school_a, branch_a1)
    assert list_res.status_code == 200
    assert len(list_res.data["results"]) == 1
    row = list_res.data["results"][0]
    assert row["staff_count"] == 1
    assert row["subject_count"] == 1

    # School B cannot see or edit School A's department
    b_list = _call_view(acad_list_view, "GET", "/api/v1/academics/departments/", admin_b, school_b)
    assert b_list.status_code == 200
    assert len(b_list.data["results"]) == 0

    b_patch = _call_view(
        acad_detail_view,
        "PATCH",
        f"/api/v1/academics/departments/{dept_id}/",
        admin_b,
        school_b,
        data={"name": "Hijacked"},
        pk=dept_id,
    )
    assert b_patch.status_code == 404

    # Rename department syncs StaffProfile.department_name
    patch_res = _call_view(
        acad_detail_view,
        "PATCH",
        f"/api/v1/academics/departments/{dept_id}/",
        admin_a,
        school_a,
        branch_a1,
        data={"name": "STEM Sciences"},
        pk=dept_id,
    )
    assert patch_res.status_code == 200
    assert patch_res.data["data"]["name"] == "STEM Sciences"
    staff.refresh_from_db()
    assert staff.department_name == "STEM Sciences"

    # Delete department
    del_res = _call_view(
        acad_detail_view,
        "DELETE",
        f"/api/v1/academics/departments/{dept_id}/",
        admin_a,
        school_a,
        branch_a1,
        pk=dept_id,
    )
    assert del_res.status_code == 200
    assert not Department.objects.filter(id=dept_id).exists()


def test_section_class_teacher_and_class_subject_teacher_persistence(saas_ecosystem):
    env = saas_ecosystem
    school_a = env["school_a"]
    branch_a1 = env["branch_a1"]
    admin_a = env["school_admin_a"]

    staff = StaffProfile.objects.create(
        school=school_a,
        branch=branch_a1,
        employee_code="EMP-902",
        full_name="Meera Krishnan",
        department_name="Mathematics",
        primary_subject="Mathematics",
    )
    gc = GradeClass.objects.create(
        school=school_a,
        branch=branch_a1,
        code="CLS-10",
        name="Class 10",
        numeric_grade=10,
    )
    sec = Section.objects.create(
        school=school_a,
        branch=branch_a1,
        grade_class=gc,
        name="A",
        code="10-A",
        capacity=40,
    )

    # Assign class_teacher_id, room_number, capacity via SectionDetailView
    sec_view = SectionDetailView.as_view()
    sec_res = _call_view(
        sec_view,
        "PATCH",
        f"/api/v1/academics/sections/{sec.id}/",
        admin_a,
        school_a,
        branch_a1,
        data={"class_teacher_id": str(staff.id), "room_number": "Room 302", "capacity": 45},
        pk=sec.id,
    )
    assert sec_res.status_code == 200
    sec.refresh_from_db()
    assert sec.class_teacher_id == staff.id
    assert sec.room_number == "Room 302"
    assert sec.capacity == 45

    # Clear class_teacher_id with empty string -> None
    clear_res = _call_view(
        sec_view,
        "PATCH",
        f"/api/v1/academics/sections/{sec.id}/",
        admin_a,
        school_a,
        branch_a1,
        data={"class_teacher_id": ""},
        pk=sec.id,
    )
    assert clear_res.status_code == 200
    sec.refresh_from_db()
    assert sec.class_teacher_id is None

    # Upsert ClassSubjectMapping with teacher_in_charge
    upsert_view = ClassSubjectUpsertView.as_view()
    upsert_res = _call_view(
        upsert_view,
        "POST",
        "/api/v1/academics/class-subjects/",
        admin_a,
        school_a,
        branch_a1,
        data={
            "grade_class_id": str(gc.id),
            "subject_code": "MATH10",
            "subject_name": "Mathematics",
            "teacher_in_charge": "Meera Krishnan",
        },
    )
    assert upsert_res.status_code == 200
    mapping_id = upsert_res.data["data"]["id"]
    mapping = ClassSubjectMapping.objects.get(id=mapping_id)
    assert mapping.teacher_in_charge == "Meera Krishnan"

    # Update teacher_in_charge via ClassSubjectDetailView PATCH
    detail_view = ClassSubjectDetailView.as_view()
    patch_res = _call_view(
        detail_view,
        "PATCH",
        f"/api/v1/academics/class-subjects/{mapping_id}/",
        admin_a,
        school_a,
        branch_a1,
        data={"teacher_in_charge": "Rohan Deshmukh"},
        pk=mapping_id,
    )
    assert patch_res.status_code == 200
    mapping.refresh_from_db()
    assert mapping.teacher_in_charge == "Rohan Deshmukh"
    assert mapping.subject.name == "Mathematics"
