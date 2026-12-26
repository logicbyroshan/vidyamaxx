"""
Tests for GET /api/v1/storage/status/ reporting ClamAV & private storage readiness honestly.
"""

from types import SimpleNamespace

import pytest
from rest_framework.test import APIClient

from core.accounts.models import User
from core.organizations.models import CustomerTenant, School
from core.users.models import Membership, UserType


def _auth_client(user, school=None, role_membership=None):
    client = APIClient()
    client.force_authenticate(user=user)
    if school:
        client.credentials(HTTP_X_SCHOOL_ID=str(school.id))
    return client


@pytest.mark.django_db
def test_storage_status_rbac_and_honest_simulation_labels(monkeypatch):
    monkeypatch.delenv("CLAMD_HOST", raising=False)
    monkeypatch.delenv("AWS_STORAGE_BUCKET_NAME", raising=False)

    admin = User.objects.create_user(
        email="stg.adm@test.local", phone="+919900001001", full_name="Admin", is_verified=True
    )
    teacher = User.objects.create_user(
        email="stg.tchr@test.local", phone="+919900001002", full_name="Teacher", is_verified=True
    )
    student = User.objects.create_user(
        email="stg.stu@test.local", phone="+919900001003", full_name="Student", is_verified=True
    )
    parent = User.objects.create_user(
        email="stg.par@test.local", phone="+919900001004", full_name="Parent", is_verified=True
    )

    tenant = CustomerTenant.objects.create(name="Stg Trust", slug="stg-status-trust", owner_user=admin)
    school = School.objects.create(tenant=tenant, short_code="STG-STAT", name="Status School")
    Membership.objects.create(user=admin, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN)
    Membership.objects.create(user=teacher, tenant=tenant, school=school, user_type=UserType.TEACHER)
    Membership.objects.create(user=student, tenant=tenant, school=school, user_type=UserType.STUDENT)
    Membership.objects.create(user=parent, tenant=tenant, school=school, user_type=UserType.PARENT)

    # Students and Parents denied
    for u in (student, parent):
        res = _auth_client(u, school).get("/api/v1/storage/status/")
        assert res.status_code == 403

    # Teacher & School Admin allowed and get explicit simulation labeling
    for u in (teacher, admin):
        res = _auth_client(u, school).get("/api/v1/storage/status/")
        assert res.status_code == 200
        body = res.json()
        assert body["scan_mode"] == "local_heuristic_simulation"
        assert body["is_simulated_scanner"] is True
        assert body["clamav_configured"] is False
        assert body["clamav_reachable"] is False
        assert body["storage_mode"] == "local_rbac_stream"
        assert body["quarantine_enforced"] is True
        assert "Cache-Control: private, no-store" in body["private_download_headers"]


@pytest.mark.django_db
def test_storage_status_clamd_reachable_vs_unreachable(monkeypatch):
    admin = User.objects.create_user(
        email="clam.adm@test.local", phone="+919900001011", full_name="Admin", is_verified=True
    )
    tenant = CustomerTenant.objects.create(name="Clam Trust", slug="clam-status-trust", owner_user=admin)
    school = School.objects.create(tenant=tenant, short_code="CLM-01", name="Clam School")
    Membership.objects.create(user=admin, tenant=tenant, school=school, user_type=UserType.SCHOOL_ADMIN)

    monkeypatch.setenv("CLAMD_HOST", "clamav.internal")
    monkeypatch.setenv("CLAMD_PORT", "3310")

    class _FakeSock:
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def settimeout(self, t):
            pass
        def sendall(self, data):
            pass
        def recv(self, n):
            return b"PONG\0"

    monkeypatch.setattr("platform_services.storage.services.socket.create_connection", lambda *a, **k: _FakeSock())
    res_ok = _auth_client(admin, school).get("/api/v1/storage/status/")
    assert res_ok.status_code == 200
    assert res_ok.json()["scan_mode"] == "clamav_daemon"
    assert res_ok.json()["is_simulated_scanner"] is False
    assert res_ok.json()["clamav_reachable"] is True
    assert res_ok.json()["clamav_blocker"] == ""

    def _fail_conn(*a, **k):
        raise OSError("connection refused")

    monkeypatch.setattr("platform_services.storage.services.socket.create_connection", _fail_conn)
    res_down = _auth_client(admin, school).get("/api/v1/storage/status/")
    assert res_down.status_code == 200
    assert res_down.json()["clamav_configured"] is True
    assert res_down.json()["clamav_reachable"] is False
    assert "unreachable" in res_down.json()["clamav_blocker"].lower()
