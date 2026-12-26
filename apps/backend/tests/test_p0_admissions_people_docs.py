"""
P0 Closure Tests for Workstream B:
1. Concurrency-safe atomic admission numbering (ENQ, APP, ADM) + 409 Conflict on duplicates
2. Scoped Student & Staff documents + hardened FileDownloadView + ApplicantDocument carryover
3. Student & Staff longitudinal history + branch/class scoping on lifecycle actions
4. Guardian directory & contact permissions + bidirectional primary guardian sync
5. Staff exit records + membership deactivation + responsibility revocation
"""

from datetime import date
from unittest.mock import patch

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.permissions.services import assign_staff_responsibility, set_delegated_class_scope
from core.users.models import Membership, UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.admissions.models import AdmissionApplication, AdmissionEnquiry
from modules.admissions.services import create_admission_application, create_admission_enquiry
from modules.hr.models import StaffLifecycleEvent, StaffProfile
from modules.students.models import Guardian, Student, StudentGuardianLink, StudentLifecycleEvent
from modules.students.services import create_student_with_enrollment
from platform_services.audit.models import AuditEvent
from platform_services.storage.models import StoredFile


def _headers(school, branch=None):
    h = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        h["HTTP_X_BRANCH_ID"] = str(branch.id)
    return h


@pytest.fixture
def p0_env(db):
    tenant = CustomerTenant.objects.create(name="P0 Trust", slug="p0-trust")
    school = School.objects.create(tenant=tenant, name="P0 Academy", short_code="P0-DEL", city="Delhi")
    branch_a = Branch.objects.create(school=school, code="BR-A", name="Branch A", city="Delhi", is_primary=True)
    branch_b = Branch.objects.create(school=school, code="BR-B", name="Branch B", city="Noida", is_primary=False)

    admin_user = User.objects.create_user(email="p0.admin@example.invalid", full_name="P0 Admin", is_verified=True)
    exec_user = User.objects.create_user(email="p0.exec@example.invalid", full_name="P0 Executive", is_verified=True)
    teacher_user = User.objects.create_user(email="p0.teacher@example.invalid", full_name="P0 Teacher", is_verified=True)
    other_teacher_user = User.objects.create_user(email="p0.teacher2@example.invalid", full_name="Other Teacher", is_verified=True)
    student_user = User.objects.create_user(email="p0.student@example.invalid", full_name="P0 Student", is_verified=True)
    parent_user = User.objects.create_user(email="p0.parent@example.invalid", full_name="P0 Parent", is_verified=True)
    other_parent_user = User.objects.create_user(email="p0.otherparent@example.invalid", full_name="Other Parent", is_verified=True)

    m_admin = Membership.objects.create(user=admin_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.SCHOOL_ADMIN)
    m_exec = Membership.objects.create(user=exec_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.SCHOOL_EXECUTIVE)
    m_teacher = Membership.objects.create(user=teacher_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.TEACHER)
    m_other_teacher = Membership.objects.create(user=other_teacher_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.TEACHER)
    m_student = Membership.objects.create(user=student_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.STUDENT)
    m_parent = Membership.objects.create(user=parent_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.PARENT)
    m_other_parent = Membership.objects.create(user=other_parent_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.PARENT)

    session_1 = AcademicSession.objects.create(
        school=school, branch=branch_a, name="AY 2026-27", code="2026-27",
        start_date=date(2026, 4, 1), end_date=date(2027, 3, 31), is_current=True,
    )
    session_2 = AcademicSession.objects.create(
        school=school, branch=branch_a, name="AY 2027-28", code="2027-28",
        start_date=date(2027, 4, 1), end_date=date(2028, 3, 31), is_current=False,
    )
    cls_10 = GradeClass.objects.create(school=school, branch=branch_a, code="CLS-10", name="Class 10", numeric_grade=10)
    sec_10a = Section.objects.create(school=school, branch=branch_a, grade_class=cls_10, name="A", code="10-A")
    cls_9 = GradeClass.objects.create(school=school, branch=branch_a, code="CLS-9", name="Class 9", numeric_grade=9)
    sec_9a = Section.objects.create(school=school, branch=branch_a, grade_class=cls_9, name="A", code="9-A")

    cls_b = GradeClass.objects.create(school=school, branch=branch_b, code="CLS-10-B", name="Class 10", numeric_grade=10)
    sec_b = Section.objects.create(school=school, branch=branch_b, grade_class=cls_b, name="A", code="10-B-A")

    stu_10 = Student.objects.create(
        school=school, branch=branch_a, user=student_user,
        admission_number="ADM-SEED-10", full_name="P0 Student",
        current_academic_session=session_1, current_grade_class=cls_10, current_section=sec_10a,
        class_section_label="10-A", primary_guardian_name="P0 Parent", guardian_phone="+919800000001",
        guardian_email="p0.parent@example.invalid",
    )
    stu_9 = Student.objects.create(
        school=school, branch=branch_a,
        admission_number="ADM-SEED-09", full_name="Class 9 Student",
        current_academic_session=session_1, current_grade_class=cls_9, current_section=sec_9a,
        class_section_label="9-A", primary_guardian_name="Other Parent", guardian_phone="+919800000002",
    )
    stu_branch_b = Student.objects.create(
        school=school, branch=branch_b,
        admission_number="ADM-BRB-01", full_name="Branch B Student",
        current_academic_session=session_1, current_grade_class=cls_b, current_section=sec_b,
        class_section_label="10-A", primary_guardian_name="Branch B Parent", guardian_phone="+919800000003",
    )

    g_parent = Guardian.objects.create(
        school=school, branch=branch_a, user=parent_user,
        full_name="P0 Parent", relationship="father", phone="+919800000001",
        email="p0.parent@example.invalid",
    )
    StudentGuardianLink.objects.create(
        school=school, branch=branch_a, student=stu_10, guardian=g_parent,
        relationship="father", is_primary_contact=True,
    )
    g_other = Guardian.objects.create(
        school=school, branch=branch_a, user=other_parent_user,
        full_name="Other Parent", relationship="mother", phone="+919800000002",
    )
    StudentGuardianLink.objects.create(
        school=school, branch=branch_a, student=stu_9, guardian=g_other,
        relationship="mother", is_primary_contact=True,
    )

    staff_1 = StaffProfile.objects.create(
        school=school, branch=branch_a, user=teacher_user, membership=m_teacher,
        employee_code="EMP-P0-01", full_name="P0 Teacher", email="p0.teacher@example.invalid",
    )
    staff_branch_b = StaffProfile.objects.create(
        school=school, branch=branch_b,
        employee_code="EMP-BRB-01", full_name="Branch B Staff", email="brb.staff@example.invalid",
    )

    def client_for(u):
        c = APIClient()
        c.force_authenticate(user=u)
        return c

    return {
        "school": school,
        "branch_a": branch_a,
        "branch_b": branch_b,
        "admin_user": admin_user,
        "exec_user": exec_user,
        "teacher_user": teacher_user,
        "other_teacher_user": other_teacher_user,
        "student_user": student_user,
        "parent_user": parent_user,
        "other_parent_user": other_parent_user,
        "m_admin": m_admin,
        "m_exec": m_exec,
        "m_teacher": m_teacher,
        "m_other_teacher": m_other_teacher,
        "session_1": session_1,
        "session_2": session_2,
        "cls_10": cls_10,
        "sec_10a": sec_10a,
        "cls_9": cls_9,
        "sec_9a": sec_9a,
        "stu_10": stu_10,
        "stu_9": stu_9,
        "stu_branch_b": stu_branch_b,
        "g_parent": g_parent,
        "g_other": g_other,
        "staff_1": staff_1,
        "staff_branch_b": staff_branch_b,
        "client_for": client_for,
    }


@pytest.mark.django_db
def test_atomic_admission_numbering_skips_manual_and_returns_409_on_collision(p0_env):
    school = p0_env["school"]
    branch = p0_env["branch_a"]
    c_admin = p0_env["client_for"](p0_env["admin_user"])
    h = _headers(school, branch)
    year = date.today().year

    # Pre-seed manual numbers matching slot 0001
    manual_enq = f"ENQ-{year}-0001"
    manual_app = f"APP-{year}-0001"
    manual_adm = f"ADM-{year}-0001"

    enq_manual_res = c_admin.post(
        "/api/v1/admissions/enquiries/",
        {
            "enquiry_number": manual_enq,
            "candidate_name": "Manual Lead",
            "applied_grade_label": "Class 10",
            "guardian_name": "Lead Parent",
            "phone": "+919911001100",
        },
        format="json",
        **h,
    )
    assert enq_manual_res.status_code == 201
    assert enq_manual_res.json()["data"]["enquiry_number"] == manual_enq

    # Case-insensitive duplicate enquiry -> 409 Conflict
    enq_dup_res = c_admin.post(
        "/api/v1/admissions/enquiries/",
        {
            "enquiry_number": manual_enq.lower(),
            "candidate_name": "Dup Lead",
            "applied_grade_label": "Class 10",
            "guardian_name": "Dup Parent",
            "phone": "+919911001101",
        },
        format="json",
        **h,
    )
    assert enq_dup_res.status_code == 409
    assert enq_dup_res.json()["code"] == "DUPLICATE_ENQUIRY_NUMBER"

    # Omitting enquiry_number auto-generates ENQ-<YEAR>-0002 (cleanly skipping manual 0001)
    enq_auto_res = c_admin.post(
        "/api/v1/admissions/enquiries/",
        {
            "candidate_name": "Auto Lead",
            "applied_grade_label": "Class 10",
            "guardian_name": "Auto Parent",
            "phone": "+919911001102",
        },
        format="json",
        **h,
    )
    assert enq_auto_res.status_code == 201
    assert enq_auto_res.json()["data"]["enquiry_number"] == f"ENQ-{year}-0002"

    # Manual application 0001 + case-insensitive collision -> 409 + auto-gen skips to 0002
    app_manual = c_admin.post(
        "/api/v1/admissions/applications/",
        {
            "application_number": manual_app,
            "candidate_name": "Manual Applicant",
            "applied_grade_label": "Class 10",
            "applied_class_id": str(p0_env["cls_10"].id),
            "primary_guardian_name": "Manual Guardian",
            "guardian_phone": "+919911001103",
        },
        format="json",
        **h,
    )
    assert app_manual.status_code == 201

    app_dup = c_admin.post(
        "/api/v1/admissions/applications/",
        {
            "application_number": manual_app.lower(),
            "candidate_name": "Dup Applicant",
            "applied_grade_label": "Class 10",
            "primary_guardian_name": "Dup Guardian",
            "guardian_phone": "+919911001104",
        },
        format="json",
        **h,
    )
    assert app_dup.status_code == 409

    app_auto = c_admin.post(
        "/api/v1/admissions/applications/",
        {
            "candidate_name": "Auto Applicant",
            "applied_grade_label": "Class 10",
            "applied_class_id": str(p0_env["cls_10"].id),
            "primary_guardian_name": "Auto Guardian",
            "guardian_phone": "+919911001105",
        },
        format="json",
        **h,
    )
    assert app_auto.status_code == 201
    auto_app_id = app_auto.json()["data"]["id"]
    assert app_auto.json()["data"]["application_number"] == f"APP-{year}-0002"

    # Manual student ADM-<YEAR>-0001 + collision -> 409 + auto-enroll skips to ADM-<YEAR>-0002
    stu_manual = c_admin.post(
        "/api/v1/students/",
        {"admission_number": manual_adm, "full_name": "Manual Student"},
        format="json",
        **h,
    )
    assert stu_manual.status_code == 201

    stu_dup = c_admin.post(
        "/api/v1/students/",
        {"admission_number": manual_adm.lower(), "full_name": "Dup Student"},
        format="json",
        **h,
    )
    assert stu_dup.status_code == 409

    assert c_admin.post(f"/api/v1/admissions/applications/{auto_app_id}/approve/", {}, format="json", **h).status_code == 200
    enroll_auto = c_admin.post(
        f"/api/v1/admissions/applications/{auto_app_id}/enroll/",
        {"section_id": str(p0_env["sec_10a"].id)},
        format="json",
        **h,
    )
    assert enroll_auto.status_code == 201
    assert enroll_auto.json()["data"]["admission_number"] == f"ADM-{year}-0002"

    # Simulated DB IntegrityError on concurrent manual save returns 409 cleanly, never 500
    with patch.object(AdmissionEnquiry.objects, "create", side_effect=IntegrityError("uq_adm_enquiry_school_no")):
        with pytest.raises(Exception) as exc_info:
            create_admission_enquiry(
                school=school, branch=branch, actor_membership=p0_env["m_admin"],
                validated_data={"enquiry_number": "ENQ-RACE-1", "candidate_name": "R", "applied_grade_label": "10", "guardian_name": "G", "phone": "1234567890"},
            )
        assert getattr(exc_info.value, "status_code", None) == 409

    with patch.object(AdmissionApplication.objects, "create", side_effect=IntegrityError("uq_adm_app_school_no")):
        with pytest.raises(Exception) as exc_info:
            create_admission_application(
                school=school, branch=branch, actor_membership=p0_env["m_admin"],
                validated_data={"application_number": "APP-RACE-1", "candidate_name": "R", "applied_grade_label": "10", "primary_guardian_name": "G", "guardian_phone": "1234567890"},
            )
        assert getattr(exc_info.value, "status_code", None) == 409

    with patch.object(Student.objects, "create", side_effect=IntegrityError("uq_student_school_admno")):
        with pytest.raises(Exception) as exc_info:
            create_student_with_enrollment(
                school=school, branch=branch, actor_membership=p0_env["m_admin"],
                validated_data={"admission_number": "ADM-RACE-1", "full_name": "R"},
            )
        assert getattr(exc_info.value, "status_code", None) == 409


@pytest.mark.django_db
def test_scoped_documents_download_hardening_and_applicant_carryover(p0_env):
    school = p0_env["school"]
    branch_a = p0_env["branch_a"]
    branch_b = p0_env["branch_b"]
    h_a = _headers(school, branch_a)
    h_b = _headers(school, branch_b)

    c_admin = p0_env["client_for"](p0_env["admin_user"])
    c_exec = p0_env["client_for"](p0_env["exec_user"])
    c_teacher = p0_env["client_for"](p0_env["teacher_user"])
    c_student = p0_env["client_for"](p0_env["student_user"])
    c_parent = p0_env["client_for"](p0_env["parent_user"])
    c_other_parent = p0_env["client_for"](p0_env["other_parent_user"])

    # Restrict School Executive to Class 10 only; Teacher to Class 10 only
    set_delegated_class_scope(
        school=school, actor_membership=p0_env["m_admin"], target_membership=p0_env["m_exec"],
        all_classes=False, grade_class_ids=[str(p0_env["cls_10"].id)], section_ids=[],
    )
    set_delegated_class_scope(
        school=school, actor_membership=p0_env["m_admin"], target_membership=p0_env["m_teacher"],
        all_classes=False, grade_class_ids=[str(p0_env["cls_10"].id)], section_ids=[],
    )

    # 1. ApplicantDocument carryover on enrollment
    app_res = c_admin.post(
        "/api/v1/admissions/applications/",
        {
            "candidate_name": "Carryover Kid",
            "applied_grade_label": "Class 10",
            "applied_class_id": str(p0_env["cls_10"].id),
            "primary_guardian_name": "Carryover Guardian",
            "guardian_phone": "+919900001234",
        },
        format="json",
        **h_a,
    )
    assert app_res.status_code == 201
    app_id = app_res.json()["data"]["id"]

    birth_pdf = SimpleUploadedFile("birth.pdf", b"%PDF-1.4\n%BirthCert", content_type="application/pdf")
    app_doc_res = c_admin.post(
        f"/api/v1/admissions/applications/{app_id}/documents/",
        {"file": birth_pdf, "document_type": "Birth Certificate", "title": "Birth Certificate"},
        format="multipart",
        **h_a,
    )
    assert app_doc_res.status_code == 201
    carried_file_id = app_doc_res.json()["data"]["stored_file"]["id"]

    assert c_admin.post(f"/api/v1/admissions/applications/{app_id}/approve/", {}, format="json", **h_a).status_code == 200
    enroll_res = c_admin.post(f"/api/v1/admissions/applications/{app_id}/enroll/", {}, format="json", **h_a)
    assert enroll_res.status_code == 201
    enrolled_stu_id = enroll_res.json()["student_id"]

    carried_sf = StoredFile.objects.get(id=carried_file_id)
    assert str(carried_sf.student_id) == enrolled_stu_id

    stu_carried_docs = c_admin.get(f"/api/v1/students/{enrolled_stu_id}/documents/", **h_a)
    assert stu_carried_docs.status_code == 200
    assert any(d["id"] == carried_file_id for d in stu_carried_docs.json()["data"])

    # 2. Student documents (public/non-confidential vs confidential)
    pub_pdf = SimpleUploadedFile("report.pdf", b"%PDF-1.4\n%Report", content_type="application/pdf")
    conf_pdf = SimpleUploadedFile("psych.pdf", b"%PDF-1.4\n%Conf", content_type="application/pdf")
    other_pdf = SimpleUploadedFile("other9.pdf", b"%PDF-1.4\n%Other9", content_type="application/pdf")
    school_doc_pdf = SimpleUploadedFile("internal_memo.pdf", b"%PDF-1.4\n%Memo", content_type="application/pdf")

    up_pub = c_admin.post(
        f"/api/v1/students/{p0_env['stu_10'].id}/documents/",
        {"file": pub_pdf, "title": "Term 1 Report", "document_category": "Marksheet", "is_confidential": "false"},
        format="multipart",
        **h_a,
    )
    assert up_pub.status_code == 201
    pub_id = up_pub.json()["file"]["id"]

    up_conf = c_admin.post(
        f"/api/v1/students/{p0_env['stu_10'].id}/documents/",
        {"file": conf_pdf, "title": "Counsellor Note", "document_category": "Counselling", "is_confidential": "true"},
        format="multipart",
        **h_a,
    )
    assert up_conf.status_code == 201
    conf_id = up_conf.json()["file"]["id"]

    up_other = c_admin.post(
        f"/api/v1/students/{p0_env['stu_9'].id}/documents/",
        {"file": other_pdf, "title": "Class 9 Doc"},
        format="multipart",
        **h_a,
    )
    assert up_other.status_code == 201
    other_stu_doc_id = up_other.json()["file"]["id"]

    up_school = c_admin.post(
        "/api/v1/storage/files/",
        {"file": school_doc_pdf, "category": "report", "visibility": "SCHOOL"},
        format="multipart",
        **h_a,
    )
    assert up_school.status_code == 201
    school_file_id = up_school.json()["file"]["id"]

    # Student can see & download own non-confidential doc, NOT confidential, NOT other student, NOT arbitrary SCHOOL doc
    stu_docs_res = c_student.get(f"/api/v1/students/{p0_env['stu_10'].id}/documents/", **h_a)
    assert stu_docs_res.status_code == 200
    assert [d["id"] for d in stu_docs_res.json()["data"]] == [pub_id]
    assert c_student.get(f"/api/v1/storage/files/{pub_id}/download/", **h_a).status_code == 200
    assert c_student.get(f"/api/v1/storage/files/{conf_id}/download/", **h_a).status_code == 403
    assert c_student.get(f"/api/v1/storage/files/{other_stu_doc_id}/download/", **h_a).status_code == 403
    assert c_student.get(f"/api/v1/storage/files/{school_file_id}/download/", **h_a).status_code == 403

    # Parent can see & download linked child's non-confidential doc only; other parent blocked
    par_docs_res = c_parent.get(f"/api/v1/students/{p0_env['stu_10'].id}/documents/", **h_a)
    assert par_docs_res.status_code == 200
    assert [d["id"] for d in par_docs_res.json()["data"]] == [pub_id]
    assert c_parent.get(f"/api/v1/storage/files/{pub_id}/download/", **h_a).status_code == 200
    assert c_parent.get(f"/api/v1/storage/files/{conf_id}/download/", **h_a).status_code == 403
    assert c_parent.get(f"/api/v1/storage/files/{school_file_id}/download/", **h_a).status_code == 403
    assert c_other_parent.get(f"/api/v1/students/{p0_env['stu_10'].id}/documents/", **h_a).status_code == 403
    assert c_other_parent.get(f"/api/v1/storage/files/{pub_id}/download/", **h_a).status_code == 403

    # Teacher sees Class 10 non-confidential doc, blocked from Class 9 doc and confidential doc
    assert c_teacher.get(f"/api/v1/storage/files/{pub_id}/download/", **h_a).status_code == 200
    assert c_teacher.get(f"/api/v1/storage/files/{conf_id}/download/", **h_a).status_code == 403
    assert c_teacher.get(f"/api/v1/storage/files/{other_stu_doc_id}/download/", **h_a).status_code == 403

    # Restricted School Executive sees Class 10 doc, blocked from Class 9 doc, and Branch B admin blocked from Branch A doc
    assert c_exec.get(f"/api/v1/storage/files/{pub_id}/download/", **h_a).status_code == 200
    assert c_exec.get(f"/api/v1/storage/files/{other_stu_doc_id}/download/", **h_a).status_code == 403
    assert c_admin.get(f"/api/v1/storage/files/{pub_id}/download/", **h_b).status_code == 404

    # 3. Staff scoped documents
    staff_pub = SimpleUploadedFile("offer.pdf", b"%PDF-1.4\n%Offer", content_type="application/pdf")
    staff_conf = SimpleUploadedFile("appraisal.pdf", b"%PDF-1.4\n%ConfHR", content_type="application/pdf")
    up_sp = c_admin.post(
        f"/api/v1/staff/{p0_env['staff_1'].id}/documents/",
        {"file": staff_pub, "title": "Appointment Letter", "is_confidential": "false"},
        format="multipart",
        **h_a,
    )
    assert up_sp.status_code == 201
    sp_id = up_sp.json()["file"]["id"]

    up_sc = c_admin.post(
        f"/api/v1/staff/{p0_env['staff_1'].id}/documents/",
        {"file": staff_conf, "title": "HR Confidential Note", "is_confidential": "true"},
        format="multipart",
        **h_a,
    )
    assert up_sc.status_code == 201
    sc_id = up_sc.json()["file"]["id"]

    # Teacher can read/download own non-confidential staff doc, NOT confidential HR doc, and NOT other teacher
    t_staff_docs = c_teacher.get(f"/api/v1/staff/{p0_env['staff_1'].id}/documents/", **h_a)
    assert t_staff_docs.status_code == 200
    assert [d["id"] for d in t_staff_docs.json()["data"]] == [sp_id]
    assert c_teacher.get(f"/api/v1/storage/files/{sp_id}/download/", **h_a).status_code == 200
    assert c_teacher.get(f"/api/v1/storage/files/{sc_id}/download/", **h_a).status_code == 403
    c_other_teacher = p0_env["client_for"](p0_env["other_teacher_user"])
    assert c_other_teacher.get(f"/api/v1/staff/{p0_env['staff_1'].id}/documents/", **h_a).status_code == 403
    assert c_other_teacher.get(f"/api/v1/storage/files/{sp_id}/download/", **h_a).status_code == 403
    assert c_student.get(f"/api/v1/storage/files/{sp_id}/download/", **h_a).status_code == 403


@pytest.mark.django_db
def test_longitudinal_history_and_branch_class_scoping(p0_env):
    school = p0_env["school"]
    branch_a = p0_env["branch_a"]
    branch_b = p0_env["branch_b"]
    h_a = _headers(school, branch_a)
    h_b = _headers(school, branch_b)

    c_admin = p0_env["client_for"](p0_env["admin_user"])
    c_exec = p0_env["client_for"](p0_env["exec_user"])
    c_teacher = p0_env["client_for"](p0_env["teacher_user"])

    # Restrict School Executive to Class 10
    set_delegated_class_scope(
        school=school, actor_membership=p0_env["m_admin"], target_membership=p0_env["m_exec"],
        all_classes=False, grade_class_ids=[str(p0_env["cls_10"].id)], section_ids=[],
    )

    # Executive cannot promote/withdraw/readmit Class 9 student or Branch B student
    assert c_exec.post(
        f"/api/v1/students/{p0_env['stu_9'].id}/withdraw/", {"reason": "Out of scope"}, format="json", **h_a
    ).status_code == 404
    assert c_exec.post(
        f"/api/v1/students/{p0_env['stu_branch_b'].id}/withdraw/", {"reason": "Other branch"}, format="json", **h_a
    ).status_code == 404
    assert c_admin.post(
        f"/api/v1/students/{p0_env['stu_branch_b'].id}/withdraw/", {"reason": "Wrong branch header"}, format="json", **h_a
    ).status_code == 404
    assert c_admin.get(f"/api/v1/students/{p0_env['stu_10'].id}/", **h_b).status_code == 404

    # Create > 25 longitudinal remarks to prove /history/ is unlimited
    for i in range(28):
        r = c_admin.post(
            f"/api/v1/students/{p0_env['stu_10'].id}/history/",
            {"event_type": "REMARK" if i % 2 == 0 else "DISCIPLINE_NOTE", "reason": f"Timeline note #{i + 1}"},
            format="json",
            **h_a,
        )
        assert r.status_code == 201

    hist_res = c_admin.get(f"/api/v1/students/{p0_env['stu_10'].id}/history/", **h_a)
    assert hist_res.status_code == 200
    assert hist_res.json()["count"] >= 28
    assert len(hist_res.json()["events"]) >= 28

    # Staff history: add REMARK / PROMOTION, block unauthorized teacher from viewing other staff
    sh_post = c_admin.post(
        f"/api/v1/staff/{p0_env['staff_1'].id}/history/",
        {"event_type": "PROMOTION", "title": "Senior PGT", "remarks": "Promoted based on board results"},
        format="json",
        **h_a,
    )
    assert sh_post.status_code == 201
    sh_get = c_teacher.get(f"/api/v1/staff/{p0_env['staff_1'].id}/history/", **h_a)
    assert sh_get.status_code == 200
    assert any(e["event_type"] == "PROMOTION" for e in sh_get.json()["events"])

    c_other_teacher = p0_env["client_for"](p0_env["other_teacher_user"])
    assert c_other_teacher.get(f"/api/v1/staff/{p0_env['staff_1'].id}/history/", **h_a).status_code == 403


@pytest.mark.django_db
def test_guardian_directory_permissions_and_primary_sync(p0_env):
    school = p0_env["school"]
    branch_a = p0_env["branch_a"]
    h_a = _headers(school, branch_a)

    c_admin = p0_env["client_for"](p0_env["admin_user"])
    c_teacher = p0_env["client_for"](p0_env["teacher_user"])
    c_parent = p0_env["client_for"](p0_env["parent_user"])
    c_student = p0_env["client_for"](p0_env["student_user"])

    # Teacher without STUDENTS view -> 403 on guardians
    assert c_teacher.get("/api/v1/students/guardians/", **h_a).status_code == 403

    # Grant Teacher class scope (Class 10 only -> view-only)
    set_delegated_class_scope(
        school=school, actor_membership=p0_env["m_admin"], target_membership=p0_env["m_teacher"],
        all_classes=False, grade_class_ids=[str(p0_env["cls_10"].id)], section_ids=[],
    )
    t_list = c_teacher.get("/api/v1/students/guardians/", **h_a)
    assert t_list.status_code == 200
    assert {g["id"] for g in t_list.json()["data"]} == {str(p0_env["g_parent"].id)}

    # Teacher view-only cannot create/patch guardians without edit/create
    assert c_teacher.post(
        f"/api/v1/students/{p0_env['stu_10'].id}/guardians/",
        {"full_name": "Uncle", "phone": "+919988776655"},
        format="json",
        **h_a,
    ).status_code == 403

    # Parent sees ONLY own guardian, can PATCH own guardian (syncing Student), blocked on other family
    p_list = c_parent.get("/api/v1/students/guardians/", **h_a)
    assert p_list.status_code == 200
    assert {g["id"] for g in p_list.json()["data"]} == {str(p0_env["g_parent"].id)}

    p_patch_own = c_parent.patch(
        f"/api/v1/students/{p0_env['stu_10'].id}/guardians/",
        {"phone": "+919800009999", "occupation": "Architect"},
        format="json",
        **h_a,
    )
    assert p_patch_own.status_code == 200
    p0_env["stu_10"].refresh_from_db()
    assert p0_env["stu_10"].guardian_phone == "+919800009999"
    assert p0_env["stu_10"].guardian_occupation == "Architect"

    assert c_parent.patch(
        "/api/v1/students/guardians/",
        {"guardian_id": str(p0_env["g_other"].id), "phone": "+919999999999"},
        format="json",
        **h_a,
    ).status_code == 403
    assert c_parent.get(f"/api/v1/students/{p0_env['stu_9'].id}/guardians/", **h_a).status_code == 403

    # Student can view ONLY own linked guardians, never other families or edits
    s_list = c_student.get("/api/v1/students/guardians/", **h_a)
    assert s_list.status_code == 200
    assert {g["id"] for g in s_list.json()["data"]} == {str(p0_env["g_parent"].id)}
    assert c_student.get(f"/api/v1/students/{p0_env['stu_9'].id}/guardians/", **h_a).status_code == 403
    assert c_student.patch(
        f"/api/v1/students/{p0_env['stu_10'].id}/guardians/", {"phone": "+910000000000"}, format="json", **h_a
    ).status_code == 403

    # StudentDetailView.patch syncs primary Guardian
    detail_patch = c_admin.patch(
        f"/api/v1/students/{p0_env['stu_10'].id}/",
        {"primary_guardian_name": "P0 Parent Updated", "guardian_phone": "+919811112222", "guardian_email": "updated@example.invalid"},
        format="json",
        **h_a,
    )
    assert detail_patch.status_code == 200
    p0_env["g_parent"].refresh_from_db()
    assert p0_env["g_parent"].full_name == "P0 Parent Updated"
    assert p0_env["g_parent"].phone == "+919811112222"
    assert p0_env["g_parent"].email == "updated@example.invalid"


@pytest.mark.django_db
def test_staff_exit_record_deactivates_access_and_revokes_assignments(p0_env):
    school = p0_env["school"]
    branch_a = p0_env["branch_a"]
    branch_b = p0_env["branch_b"]
    h_a = _headers(school, branch_a)

    c_admin = p0_env["client_for"](p0_env["admin_user"])
    c_teacher = p0_env["client_for"](p0_env["teacher_user"])

    # Assign an active responsibility to teacher first
    assign_staff_responsibility(
        school=school,
        actor_membership=p0_env["m_admin"],
        target_membership=p0_env["m_teacher"],
        work_division=WorkDivision.ATTENDANCE,
        actions=["view", "create"],
    )

    # Regular teacher cannot record exit -> 403
    assert c_teacher.post(
        f"/api/v1/staff/{p0_env['staff_1'].id}/exit/",
        {"exit_type": "Resignation"},
        format="json",
        **h_a,
    ).status_code == 403

    # Branch scoping enforced on staff detail & exit -> 404 for Branch B staff under Branch A header
    assert c_admin.get(f"/api/v1/staff/{p0_env['staff_branch_b'].id}/", **h_a).status_code == 404
    assert c_admin.post(
        f"/api/v1/staff/{p0_env['staff_branch_b'].id}/exit/",
        {"exit_type": "Resignation"},
        format="json",
        **h_a,
    ).status_code == 404

    # School Admin records staff exit cleanly
    exit_res = c_admin.post(
        f"/api/v1/staff/{p0_env['staff_1'].id}/exit/",
        {
            "exit_type": "Resignation",
            "resignation_date": "2026-08-01",
            "last_working_day": "2026-08-31",
            "clearance_status": "Cleared",
            "exit_reason": "Relocating abroad",
            "exit_remarks": "All lab keys and laptop returned",
            "deactivate_access": True,
        },
        format="json",
        **h_a,
    )
    assert exit_res.status_code == 200
    data = exit_res.json()["data"]
    assert data["employment_status"] == StaffProfile.EmploymentStatus.RESIGNED
    assert data["exit_type"] == "Resignation"
    assert data["clearance_status"] == "Cleared"
    assert data["exited_at"] is not None

    p0_env["m_teacher"].refresh_from_db()
    assert p0_env["m_teacher"].is_active is False
    assert p0_env["m_teacher"].deactivated_at is not None

    assert (
        StaffResponsibilityAssignment.objects.filter(
            membership=p0_env["m_teacher"], revoked_at__isnull=True
        ).count()
        == 0
    )
    assert StaffLifecycleEvent.objects.filter(
        staff=p0_env["staff_1"], event_type=StaffLifecycleEvent.EventType.EXIT_RECORDED
    ).exists()
    assert AuditEvent.objects.filter(
        school_id=school.id, action="STAFF_EXIT_RECORDED", target_id=str(p0_env["staff_1"].id)
    ).exists()
