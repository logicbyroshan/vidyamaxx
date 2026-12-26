"""
Regression tests for:
1. Upload validator hardening (0-byte FILE_EMPTY, extension/MIME mismatch, xlsx/webp magic bytes, CSV payload safety)
2. Malware scanning & quarantine lifecycle (EICAR, embedded PE/ELF/Mach-O/script, ClamAV INSTREAM fail-closed, StorageQuarantineView)
3. Private storage ACL hardening (PRIVATE defaults, FileUploadView role block, SCHOOL_EXECUTIVE unowned PRIVATE block,
   STUDENT/PARENT PUBLIC entity-leak prevention, Cache-Control/nosniff headers, ApplicantDocumentListCreateView branch & confidential filtering)
"""

import socket
import struct
import threading
from unittest.mock import patch

import pytest
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import CustomerTenant, School
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.admissions.models import AdmissionApplication
from modules.hr.models import StaffProfile
from modules.students.models import Guardian, Student, StudentGuardianLink
from platform_services.audit.models import AuditEvent
from platform_services.storage.models import StoredFile
from platform_services.storage.services import (
    EICAR_SIGNATURE,
    get_secure_download_info,
    scan_uploaded_bytes,
    store_uploaded_file,
)


def _headers(school, branch=None):
    h = {"HTTP_X_SCHOOL_ID": str(school.id)}
    if branch is not None:
        h["HTTP_X_BRANCH_ID"] = str(branch.id)
    return h


@pytest.fixture
def storage_env(db):
    tenant = CustomerTenant.objects.create(name="Sec Trust", slug="sec-trust")
    school = School.objects.create(tenant=tenant, name="Sec Academy", short_code="SEC-01", city="Delhi")
    branch_a = Branch.objects.create(school=school, code="BR-A", name="Branch A", city="Delhi", is_primary=True)
    branch_b = Branch.objects.create(school=school, code="BR-B", name="Branch B", city="Noida", is_primary=False)

    other_school = School.objects.create(tenant=tenant, name="Other School", short_code="SEC-02", city="Pune")

    plat_admin = User.objects.create_user(email="plat.admin@sec.invalid", full_name="Plat Admin", is_verified=True)
    admin_user = User.objects.create_user(email="admin@sec.invalid", full_name="School Admin", is_verified=True)
    exec_user = User.objects.create_user(email="exec@sec.invalid", full_name="School Exec", is_verified=True)
    teacher_user = User.objects.create_user(email="teacher@sec.invalid", full_name="Teacher One", is_verified=True)
    auditor_user = User.objects.create_user(email="auditor@sec.invalid", full_name="Security Auditor", is_verified=True)
    adm_view_user = User.objects.create_user(email="admview@sec.invalid", full_name="Admissions Viewer", is_verified=True)
    student_user = User.objects.create_user(email="student@sec.invalid", full_name="Student One", is_verified=True)
    other_student_user = User.objects.create_user(email="student2@sec.invalid", full_name="Student Two", is_verified=True)
    parent_user = User.objects.create_user(email="parent@sec.invalid", full_name="Parent One", is_verified=True)
    other_parent_user = User.objects.create_user(email="parent2@sec.invalid", full_name="Parent Two", is_verified=True)
    other_school_admin = User.objects.create_user(email="other.admin@sec.invalid", full_name="Other Admin", is_verified=True)

    Membership.objects.create(user=plat_admin, tenant=tenant, school=None, user_type=UserType.PLATFORM_ADMIN)
    m_admin = Membership.objects.create(user=admin_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.SCHOOL_ADMIN)
    m_exec = Membership.objects.create(user=exec_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.SCHOOL_EXECUTIVE)
    m_teacher = Membership.objects.create(user=teacher_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.TEACHER)
    m_auditor = Membership.objects.create(user=auditor_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.TEACHER)
    m_adm_view = Membership.objects.create(user=adm_view_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.TEACHER)
    Membership.objects.create(user=student_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.STUDENT)
    Membership.objects.create(user=other_student_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.STUDENT)
    Membership.objects.create(user=parent_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.PARENT)
    Membership.objects.create(user=other_parent_user, tenant=tenant, school=school, default_branch=branch_a, user_type=UserType.PARENT)
    Membership.objects.create(user=other_school_admin, tenant=tenant, school=other_school, user_type=UserType.SCHOOL_ADMIN)

    assign_staff_responsibility(
        school=school,
        actor_membership=m_admin,
        target_membership=m_auditor,
        work_division=WorkDivision.SECURITY_AUDIT,
        actions=["view", "manage"],
    )
    assign_staff_responsibility(
        school=school,
        actor_membership=m_admin,
        target_membership=m_adm_view,
        work_division=WorkDivision.ADMISSIONS,
        actions=["view"],
    )

    student = Student.objects.create(
        school=school,
        branch=branch_a,
        user=student_user,
        admission_number="ADM-SEC-01",
        full_name="Student One",
        class_section_label="10-A",
        primary_guardian_name="Parent One",
        guardian_phone="+919800001001",
    )
    other_student = Student.objects.create(
        school=school,
        branch=branch_a,
        user=other_student_user,
        admission_number="ADM-SEC-02",
        full_name="Student Two",
        class_section_label="10-A",
        primary_guardian_name="Parent Two",
        guardian_phone="+919800001002",
    )
    guardian = Guardian.objects.create(
        school=school,
        branch=branch_a,
        user=parent_user,
        full_name="Parent One",
        relationship="mother",
        phone="+919800001001",
    )
    StudentGuardianLink.objects.create(
        school=school,
        branch=branch_a,
        student=student,
        guardian=guardian,
        relationship="mother",
        is_primary_contact=True,
    )
    staff = StaffProfile.objects.create(
        school=school,
        branch=branch_a,
        user=teacher_user,
        membership=m_teacher,
        employee_code="EMP-SEC-01",
        full_name="Teacher One",
        email="teacher@sec.invalid",
    )
    applicant = AdmissionApplication.objects.create(
        school=school,
        branch=branch_a,
        application_number="APP-SEC-01",
        candidate_name="Applicant One",
        applied_grade_label="Class 10",
        primary_guardian_name="App Guardian",
        guardian_phone="+919800001003",
    )

    def client_for(u):
        c = APIClient()
        c.force_authenticate(user=u)
        return c

    return {
        "school": school,
        "other_school": other_school,
        "branch_a": branch_a,
        "branch_b": branch_b,
        "plat_admin": plat_admin,
        "admin_user": admin_user,
        "exec_user": exec_user,
        "teacher_user": teacher_user,
        "auditor_user": auditor_user,
        "adm_view_user": adm_view_user,
        "student_user": student_user,
        "other_student_user": other_student_user,
        "parent_user": parent_user,
        "other_parent_user": other_parent_user,
        "other_school_admin": other_school_admin,
        "m_admin": m_admin,
        "m_exec": m_exec,
        "m_teacher": m_teacher,
        "student": student,
        "other_student": other_student,
        "staff": staff,
        "applicant": applicant,
        "client_for": client_for,
    }


@pytest.mark.django_db
def test_validator_rejects_empty_mismatch_webp_xlsx_and_csv_payloads(storage_env):
    c_admin = storage_env["client_for"](storage_env["admin_user"])
    h = _headers(storage_env["school"], storage_env["branch_a"])

    # 1. 0-byte empty upload -> FILE_EMPTY
    empty_pdf = SimpleUploadedFile("empty.pdf", b"", content_type="application/pdf")
    r_empty = c_admin.post("/api/v1/storage/files/", {"file": empty_pdf}, format="multipart", **h)
    assert r_empty.status_code == 400
    assert r_empty.json()["code"] == "FILE_EMPTY"

    # 2. Extension <-> MIME mismatch bypass: .pdf with text/csv content_type -> blocked
    spoofed_pdf = SimpleUploadedFile("evil.pdf", b"MZ\x90\x00fake", content_type="text/csv")
    r_mismatch1 = c_admin.post("/api/v1/storage/files/", {"file": spoofed_pdf}, format="multipart", **h)
    assert r_mismatch1.status_code == 400
    assert r_mismatch1.json()["code"] == "FILE_VALIDATION_ERROR"

    # 3. .csv with application/pdf content_type -> blocked
    spoofed_csv = SimpleUploadedFile("data.csv", b"%PDF-1.4\n1,2", content_type="application/pdf")
    r_mismatch2 = c_admin.post("/api/v1/storage/files/", {"file": spoofed_csv}, format="multipart", **h)
    assert r_mismatch2.status_code == 400
    assert r_mismatch2.json()["code"] == "FILE_VALIDATION_ERROR"

    # 4. .webp magic must check RIFF....WEBP (not just RIFF)
    bad_webp = SimpleUploadedFile("fake.webp", b"RIFF\x00\x00\x00\x00WAVEfmt ", content_type="image/webp")
    r_bad_webp = c_admin.post("/api/v1/storage/files/", {"file": bad_webp, "category": "avatar"}, format="multipart", **h)
    assert r_bad_webp.status_code == 400

    good_webp = SimpleUploadedFile("ok.webp", b"RIFF\x24\x00\x00\x00WEBPVP8 ", content_type="image/webp")
    r_good_webp = c_admin.post("/api/v1/storage/files/", {"file": good_webp, "category": "avatar"}, format="multipart", **h)
    assert r_good_webp.status_code == 201

    # 5. .xlsx magic bytes (PK\x03\x04)
    bad_xlsx = SimpleUploadedFile(
        "fake.xlsx",
        b"not-a-zip-archive",
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    assert c_admin.post("/api/v1/storage/files/", {"file": bad_xlsx}, format="multipart", **h).status_code == 400

    good_xlsx = SimpleUploadedFile(
        "marks.xlsx",
        b"PK\x03\x04\x14\x00\x00\x00\x08\x00dummyxlsx",
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    assert c_admin.post("/api/v1/storage/files/", {"file": good_xlsx}, format="multipart", **h).status_code == 201

    # 6. CSV dangerous payloads rejected (null byte, MZ, #!, \x7fELF, <script)
    for idx, payload in enumerate([
        b"a,b\n1,\x002",
        b"MZ\x90\x00executable",
        b"#!/bin/sh\nrm -rf /",
        b"\x7fELF\x02\x01\x01\x00",
        b"name,bio\nalice,<script>alert(1)</script>",
    ]):
        bad_csv = SimpleUploadedFile(f"bad_{idx}.csv", payload, content_type="text/csv")
        resp = c_admin.post("/api/v1/storage/files/", {"file": bad_csv}, format="multipart", **h)
        assert resp.status_code == 400, f"CSV payload {idx} should be rejected"

    good_csv = SimpleUploadedFile("roster.csv", b"name,grade\nAarav,10\n", content_type="text/csv")
    assert c_admin.post("/api/v1/storage/files/", {"file": good_csv}, format="multipart", **h).status_code == 201


@pytest.mark.django_db
def test_malware_quarantine_download_block_and_quarantine_actions(storage_env):
    school = storage_env["school"]
    branch_a = storage_env["branch_a"]
    branch_b = storage_env["branch_b"]
    h_a = _headers(school, branch_a)
    h_b = _headers(school, branch_b)

    c_admin = storage_env["client_for"](storage_env["admin_user"])
    c_exec = storage_env["client_for"](storage_env["exec_user"])
    c_teacher = storage_env["client_for"](storage_env["teacher_user"])
    c_auditor = storage_env["client_for"](storage_env["auditor_user"])
    c_student = storage_env["client_for"](storage_env["student_user"])
    c_other_admin = storage_env["client_for"](storage_env["other_school_admin"])

    # 1. EICAR inside valid-header PDF -> 422 FILE_QUARANTINED across FileUploadView & entity endpoints
    eicar_pdf = SimpleUploadedFile(
        "eicar.pdf",
        b"%PDF-1.4\n" + EICAR_SIGNATURE,
        content_type="application/pdf",
    )
    r_q1 = c_admin.post("/api/v1/storage/files/", {"file": eicar_pdf}, format="multipart", **h_a)
    assert r_q1.status_code == 422
    assert r_q1.json()["code"] == "FILE_QUARANTINED"
    q1_id = r_q1.json()["quarantined_file_id"]

    sf_q1 = StoredFile.objects.get(id=q1_id)
    assert sf_q1.scan_status == StoredFile.ScanStatus.QUARANTINED
    assert sf_q1.quarantined_at is not None
    assert sf_q1.storage_key.startswith(f"quarantine/schools/{school.id}/")
    assert default_storage.exists(sf_q1.storage_key)
    assert AuditEvent.objects.filter(school_id=school.id, action="FILE_QUARANTINED", target_id=str(q1_id)).exists()

    # Presigned/download metadata blocked & FileDownloadView blocked (403 FILE_QUARANTINED) even for admin
    dl_info = get_secure_download_info(sf_q1)
    assert dl_info["mode"] == "blocked"
    assert dl_info["scan_status"] == StoredFile.ScanStatus.QUARANTINED
    dl_q1 = c_admin.get(f"/api/v1/storage/files/{q1_id}/download/", **h_a)
    assert dl_q1.status_code == 403
    assert dl_q1.json()["code"] == "FILE_QUARANTINED"

    # 2. EICAR inside .csv on StudentDocumentListCreateView -> persisted quarantine + 422, not in student docs
    eicar_csv = SimpleUploadedFile("eicar.csv", b"col1,col2\n" + EICAR_SIGNATURE + b"\n", content_type="text/csv")
    r_q2 = c_admin.post(
        f"/api/v1/students/{storage_env['student'].id}/documents/",
        {"file": eicar_csv, "title": "Bad CSV"},
        format="multipart",
        **h_a,
    )
    assert r_q2.status_code == 422
    assert r_q2.json()["code"] == "FILE_QUARANTINED"
    q2_id = r_q2.json()["quarantined_file_id"]
    assert StoredFile.objects.filter(id=q2_id, scan_status=StoredFile.ScanStatus.QUARANTINED, student=storage_env["student"]).exists()
    assert not any(d["id"] == q2_id for d in c_admin.get(f"/api/v1/students/{storage_env['student'].id}/documents/", **h_a).json()["data"])

    # 3. Embedded ELF/Mach-O/script inside valid PDF -> quarantined
    elf_pdf = SimpleUploadedFile("elf.pdf", b"%PDF-1.4\n\x7fELF\x02\x01", content_type="application/pdf")
    r_elf = c_admin.post("/api/v1/storage/files/", {"file": elf_pdf}, format="multipart", **h_a)
    assert r_elf.status_code == 422
    assert r_elf.json()["code"] == "FILE_QUARANTINED"

    # 4. StorageQuarantineView RBAC
    assert c_student.get("/api/v1/storage/quarantine/", **h_a).status_code == 403
    assert c_teacher.get("/api/v1/storage/quarantine/", **h_a).status_code == 403
    assert c_exec.get("/api/v1/storage/quarantine/", **h_a).status_code == 403
    assert c_other_admin.get("/api/v1/storage/quarantine/", **_headers(storage_env["other_school"])).json()["data"] == []
    assert c_admin.get("/api/v1/storage/quarantine/", **h_b).json()["data"] == []

    auditor_list = c_auditor.get("/api/v1/storage/quarantine/", **h_a)
    assert auditor_list.status_code == 200
    assert {item["id"] for item in auditor_list.json()["data"]} >= {q1_id, q2_id}

    # 5. Releasing a file that still contains malware fails rescan -> 422 FILE_QUARANTINED
    r_rel_fail = c_auditor.post(
        f"/api/v1/storage/quarantine/{q1_id}/action/",
        {"action": "release"},
        format="json",
        **h_a,
    )
    assert r_rel_fail.status_code == 422
    assert r_rel_fail.json()["code"] == "FILE_QUARANTINED"
    assert AuditEvent.objects.filter(school_id=school.id, action="FILE_QUARANTINE_RELEASE_DENIED", target_id=q1_id).exists()

    # 6. If a clean file was quarantined (e.g. false positive / external scan), rescan+release moves it to active storage
    default_storage.delete(sf_q1.storage_key)
    default_storage.save(sf_q1.storage_key, ContentFile(b"%PDF-1.4\n%CleanAfterFalsePositive"))
    r_rel_ok = c_auditor.post(
        f"/api/v1/storage/quarantine/{q1_id}/action/",
        {"action": "release"},
        format="json",
        **h_a,
    )
    assert r_rel_ok.status_code == 200
    sf_q1.refresh_from_db()
    assert sf_q1.scan_status == StoredFile.ScanStatus.CLEAN
    assert sf_q1.quarantined_at is None
    assert sf_q1.storage_key.startswith(f"schools/{school.id}/")
    assert AuditEvent.objects.filter(school_id=school.id, action="FILE_QUARANTINE_RELEASED", target_id=q1_id).exists()
    assert c_admin.get(f"/api/v1/storage/files/{q1_id}/download/", **h_a).status_code == 200

    # 7. Purge deletes binary + DB row + emits audit log
    sf_q2 = StoredFile.objects.get(id=q2_id)
    q2_key = sf_q2.storage_key
    r_purge = c_admin.post(
        f"/api/v1/storage/quarantine/{q2_id}/action/",
        {"action": "purge"},
        format="json",
        **h_a,
    )
    assert r_purge.status_code == 200
    assert not StoredFile.objects.filter(id=q2_id).exists()
    assert not default_storage.exists(q2_key)
    assert AuditEvent.objects.filter(school_id=school.id, action="FILE_QUARANTINE_PURGED", target_id=q2_id).exists()


@pytest.mark.django_db
def test_clamd_fail_closed_pending_and_instream_detection(storage_env, monkeypatch):
    school = storage_env["school"]
    branch_a = storage_env["branch_a"]
    h_a = _headers(school, branch_a)
    c_admin = storage_env["client_for"](storage_env["admin_user"])

    # 1. Unreachable CLAMD_HOST -> fails closed to PENDING, download returns 409 FILE_NOT_SCANNED
    monkeypatch.setenv("CLAMD_HOST", "127.0.0.1")
    monkeypatch.setenv("CLAMD_PORT", "1")
    clean_pdf = SimpleUploadedFile("pending.pdf", b"%PDF-1.4\n%PendingTest", content_type="application/pdf")
    r_up = c_admin.post("/api/v1/storage/files/", {"file": clean_pdf}, format="multipart", **h_a)
    assert r_up.status_code == 201
    pending_id = r_up.json()["file"]["id"]
    assert r_up.json()["file"]["scan_status"] == StoredFile.ScanStatus.PENDING
    assert r_up.json()["file"]["download"]["mode"] == "blocked"

    r_dl = c_admin.get(f"/api/v1/storage/files/{pending_id}/download/", **h_a)
    assert r_dl.status_code == 409
    assert r_dl.json()["code"] == "FILE_NOT_SCANNED"

    # 2. Mock TCP ClamAV INSTREAM server returning OK vs FOUND
    def _run_mock_clamd(reply: bytes):
        srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        srv.bind(("127.0.0.1", 0))
        srv.listen(1)
        port = srv.getsockname()[1]

        def _serve():
            conn, _ = srv.accept()
            with conn:
                buf = b""
                while True:
                    data = conn.recv(4096)
                    if not data:
                        break
                    buf += data
                    if buf.startswith(b"zINSTREAM\0") and buf.endswith(b"\x00\x00\x00\x00"):
                        break
                conn.sendall(reply)
            srv.close()

        t = threading.Thread(target=_serve, daemon=True)
        t.start()
        return port, t

    port_ok, t1 = _run_mock_clamd(b"stream: OK\0")
    monkeypatch.setenv("CLAMD_PORT", str(port_ok))
    res_ok = scan_uploaded_bytes(b"%PDF-1.4\n%Good", "good.pdf")
    t1.join(timeout=2)
    assert res_ok.scan_status == StoredFile.ScanStatus.CLEAN
    assert res_ok.scan_engine == "clamav-instream"

    port_found, t2 = _run_mock_clamd(b"stream: Win.Test.MockMalware FOUND\0")
    monkeypatch.setenv("CLAMD_PORT", str(port_found))
    res_found = scan_uploaded_bytes(b"%PDF-1.4\n%BadByClam", "bad.pdf")
    t2.join(timeout=2)
    assert res_found.scan_status == StoredFile.ScanStatus.QUARANTINED
    assert res_found.scan_engine == "clamav-instream"
    assert "FOUND" in res_found.reason


@pytest.mark.django_db
def test_private_storage_defaults_and_hardened_acls(storage_env):
    school = storage_env["school"]
    branch_a = storage_env["branch_a"]
    branch_b = storage_env["branch_b"]
    h_a = _headers(school, branch_a)
    h_b = _headers(school, branch_b)

    c_admin = storage_env["client_for"](storage_env["admin_user"])
    c_exec = storage_env["client_for"](storage_env["exec_user"])
    c_teacher = storage_env["client_for"](storage_env["teacher_user"])
    c_auditor = storage_env["client_for"](storage_env["auditor_user"])
    c_adm_view = storage_env["client_for"](storage_env["adm_view_user"])
    c_student = storage_env["client_for"](storage_env["student_user"])
    c_other_student = storage_env["client_for"](storage_env["other_student_user"])
    c_parent = storage_env["client_for"](storage_env["parent_user"])
    c_other_parent = storage_env["client_for"](storage_env["other_parent_user"])

    # 1. Sensitive categories & is_confidential=True default to PRIVATE; PUBLIC blocked when is_confidential=True
    for cat in ("document", "leave_proof", "report", "certificate"):
        pdf = SimpleUploadedFile(f"{cat}.pdf", b"%PDF-1.4\n%Test", content_type="application/pdf")
        r = c_admin.post("/api/v1/storage/files/", {"file": pdf, "category": cat}, format="multipart", **h_a)
        assert r.status_code == 201
        assert r.json()["file"]["visibility"] == StoredFile.Visibility.PRIVATE

    hw_pdf = SimpleUploadedFile("hw.pdf", b"%PDF-1.4\n%Homework", content_type="application/pdf")
    r_hw = c_teacher.post("/api/v1/storage/files/", {"file": hw_pdf, "category": "homework"}, format="multipart", **h_a)
    assert r_hw.status_code == 201
    assert r_hw.json()["file"]["visibility"] == StoredFile.Visibility.SCHOOL

    conf_pub_pdf = SimpleUploadedFile("secret.pdf", b"%PDF-1.4\n%Secret", content_type="application/pdf")
    r_conf_pub = c_admin.post(
        "/api/v1/storage/files/",
        {"file": conf_pub_pdf, "category": "homework", "is_confidential": "true", "visibility": "PUBLIC"},
        format="multipart",
        **h_a,
    )
    assert r_conf_pub.status_code == 400

    # 2. STUDENT & PARENT blocked from generic FileUploadView
    stu_up = SimpleUploadedFile("stu.pdf", b"%PDF-1.4\n%Stu", content_type="application/pdf")
    assert c_student.post("/api/v1/storage/files/", {"file": stu_up}, format="multipart", **h_a).status_code == 403
    assert c_parent.post("/api/v1/storage/files/", {"file": stu_up}, format="multipart", **h_a).status_code == 403

    # 3. SCHOOL_EXECUTIVE cannot download another user's unowned PRIVATE file (unless SECURITY_AUDIT)
    admin_priv_pdf = SimpleUploadedFile("admin_priv.pdf", b"%PDF-1.4\n%AdminPriv", content_type="application/pdf")
    r_admin_priv = c_admin.post("/api/v1/storage/files/", {"file": admin_priv_pdf}, format="multipart", **h_a)
    admin_priv_id = r_admin_priv.json()["file"]["id"]
    assert c_exec.get(f"/api/v1/storage/files/{admin_priv_id}/download/", **h_a).status_code == 403
    assert c_teacher.get(f"/api/v1/storage/files/{admin_priv_id}/download/", **h_a).status_code == 403
    assert c_auditor.get(f"/api/v1/storage/files/{admin_priv_id}/download/", **h_a).status_code == 200

    exec_priv_pdf = SimpleUploadedFile("exec_priv.pdf", b"%PDF-1.4\n%ExecPriv", content_type="application/pdf")
    exec_priv_id = c_exec.post("/api/v1/storage/files/", {"file": exec_priv_pdf}, format="multipart", **h_a).json()["file"]["id"]
    assert c_exec.get(f"/api/v1/storage/files/{exec_priv_id}/download/", **h_a).status_code == 200

    # 4. Entity-linked document marked PUBLIC must NEVER leak to other students or parents!
    stu_leaked_public = SimpleUploadedFile("stu_pub_leak.pdf", b"%PDF-1.4\n%StuPub", content_type="application/pdf")
    r_stu_pub = c_admin.post(
        f"/api/v1/students/{storage_env['student'].id}/documents/",
        {"file": stu_leaked_public, "visibility": "PUBLIC", "is_confidential": "false"},
        format="multipart",
        **h_a,
    )
    assert r_stu_pub.status_code == 201
    stu_pub_id = r_stu_pub.json()["file"]["id"]
    assert c_student.get(f"/api/v1/storage/files/{stu_pub_id}/download/", **h_a).status_code == 200
    assert c_parent.get(f"/api/v1/storage/files/{stu_pub_id}/download/", **h_a).status_code == 200
    assert c_other_student.get(f"/api/v1/storage/files/{stu_pub_id}/download/", **h_a).status_code == 403
    assert c_other_parent.get(f"/api/v1/storage/files/{stu_pub_id}/download/", **h_a).status_code == 403

    # Unlinked PUBLIC non-confidential asset IS accessible to student/parent with security headers
    logo_png = SimpleUploadedFile("logo.png", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR", content_type="image/png")
    r_logo = c_admin.post(
        "/api/v1/storage/files/",
        {"file": logo_png, "category": "school_logo", "visibility": "PUBLIC"},
        format="multipart",
        **h_a,
    )
    assert r_logo.status_code == 201
    logo_id = r_logo.json()["file"]["id"]
    dl_logo = c_student.get(f"/api/v1/storage/files/{logo_id}/download/", **h_a)
    assert dl_logo.status_code == 200
    assert dl_logo["Cache-Control"] == "private, no-store"
    assert dl_logo["X-Content-Type-Options"] == "nosniff"
    assert c_parent.get(f"/api/v1/storage/files/{logo_id}/download/", **h_a).status_code == 200

    # 5. ApplicantDocumentListCreateView branch & is_confidential filtering + PRIVATE default
    app_norm = SimpleUploadedFile("app_norm.pdf", b"%PDF-1.4\n%AppNorm", content_type="application/pdf")
    app_conf = SimpleUploadedFile("app_conf.pdf", b"%PDF-1.4\n%AppConf", content_type="application/pdf")
    r_an = c_admin.post(
        f"/api/v1/admissions/applications/{storage_env['applicant'].id}/documents/",
        {"file": app_norm, "document_type": "ID Proof", "is_confidential": "false"},
        format="multipart",
        **h_a,
    )
    assert r_an.status_code == 201
    an_file_id = r_an.json()["data"]["stored_file"]["id"]
    assert StoredFile.objects.get(id=an_file_id).visibility == StoredFile.Visibility.PRIVATE

    r_ac = c_admin.post(
        f"/api/v1/admissions/applications/{storage_env['applicant'].id}/documents/",
        {"file": app_conf, "document_type": "Medical Note", "is_confidential": "true"},
        format="multipart",
        **h_a,
    )
    assert r_ac.status_code == 201
    ac_file_id = r_ac.json()["data"]["stored_file"]["id"]

    # ADMISSIONS view-only teacher sees non-confidential applicant doc only, blocked from confidential download, branch B 404
    adm_docs_res = c_adm_view.get(f"/api/v1/admissions/applications/{storage_env['applicant'].id}/documents/", **h_a)
    assert adm_docs_res.status_code == 200
    assert [d["stored_file"]["id"] for d in adm_docs_res.json()["data"]] == [an_file_id]
    assert c_adm_view.get(f"/api/v1/storage/files/{ac_file_id}/download/", **h_a).status_code == 403
    assert c_admin.get(f"/api/v1/admissions/applications/{storage_env['applicant'].id}/documents/", **h_b).status_code == 404
