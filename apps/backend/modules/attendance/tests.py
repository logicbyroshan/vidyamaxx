"""
Tests for Track C: Attendance Submission, Roster Submission Metadata,
Auto In-App & WhatsApp Parent Alerts (with Idempotency), and Targeted Parent Notifications.
"""

from datetime import date, timedelta
from decimal import Decimal
import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from core.accounts.models import User
from core.campuses.models import Branch
from core.organizations.models import (
    CustomerSubscription,
    CustomerTenant,
    School,
    SubscriptionPlan,
)
from core.permissions.models import WorkDivision
from core.permissions.services import assign_staff_responsibility
from core.users.models import Membership, UserType
from modules.attendance.models import AttendanceSubmission
from modules.students.models import Guardian, Student, StudentGuardianLink
from platform_services.notifications.models import (
    InAppNotification,
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)
from platform_services.notifications.services import dispatch_student_alert_to_guardians


@pytest.fixture
def attendance_submit_env(db):
    owner = User.objects.create_user(
        email="owner.att@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Tenant Owner",
        is_verified=True,
    )
    school_admin_a = User.objects.create_user(
        email="admin.att@springfield.edu.in",
        password="StrongPassword!123",
        full_name="School Admin A",
        is_verified=True,
    )
    staff_a = User.objects.create_user(
        email="teacher.att@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Anita Verma",
        is_verified=True,
    )
    tenant = CustomerTenant.objects.create(
        name="Springfield Education Trust",
        slug="springfield-att-trust",
        owner_user=owner,
        contact_email="billing@springfield.edu.in",
    )
    plan = SubscriptionPlan.objects.create(
        code="ENT_ATT_TEST",
        name="Enterprise K-12",
        max_schools=10,
        max_students=10000,
        price_monthly_inr=Decimal("24999.00"),
        price_annual_inr=Decimal("249999.00"),
        features_json={"modules": ["attendance", "students", "teachers", "notifications"]},
    )
    sub = CustomerSubscription.objects.create(
        tenant=tenant,
        plan=plan,
        license_key_prefix="VF-ATT-TEST",
        license_key_hash="sha256-placeholder",
        status=CustomerSubscription.Status.ACTIVE,
        current_period_end=timezone.localdate() + timedelta(days=365),
        license_activated_at=timezone.now(),
    )
    school_a = School.objects.create(
        tenant=tenant,
        name="Springfield Academy",
        short_code="CBSE-ATT-401",
        city="New Delhi",
    )
    branch_a1 = Branch.objects.create(
        school=school_a,
        code="CMP-01",
        name="Springfield Main Campus",
        city="New Delhi",
        is_primary=True,
    )
    m_admin_a = Membership.objects.create(
        user=school_admin_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.SCHOOL_ADMIN,
    )
    m_staff_a = Membership.objects.create(
        user=staff_a,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.TEACHER,
    )

    # Two parents: Parent 1 (default consent: in_app=True, whatsapp=False),
    # Parent 2 (explicit opt-in: in_app=True, whatsapp=True, sms=True)
    parent1_user = User.objects.create_user(
        email="parent1.att@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Suresh Sharma",
        phone="+919876543210",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent1_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )

    parent2_user = User.objects.create_user(
        email="parent2.att@springfield.edu.in",
        password="StrongPassword!123",
        full_name="Kavita Patel",
        phone="+919876543211",
        is_verified=True,
    )
    Membership.objects.create(
        user=parent2_user,
        tenant=tenant,
        school=school_a,
        default_branch=branch_a1,
        user_type=UserType.PARENT,
    )
    NotificationConsentPreference.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent2_user,
        in_app_enabled=True,
        email_enabled=True,
        sms_enabled=True,
        whatsapp_enabled=True,
        push_enabled=False,
        reminders_enabled=True,
    )

    s1 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="SUB-101",
        full_name="Aarav Sharma",
        current_roll_number="1",
        class_section_label="10-A",
        attendance_pct=Decimal("100.00"),
    )
    s2 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="SUB-102",
        full_name="Diya Patel",
        current_roll_number="2",
        class_section_label="10-A",
        attendance_pct=Decimal("100.00"),
    )
    s3 = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="SUB-103",
        full_name="Rohan Verma",
        current_roll_number="3",
        class_section_label="10-A",
        attendance_pct=Decimal("100.00"),
    )
    s_other_class = Student.objects.create(
        school=school_a,
        branch=branch_a1,
        admission_number="SUB-201",
        full_name="Kabir Singh",
        current_roll_number="1",
        class_section_label="10-B",
        attendance_pct=Decimal("100.00"),
    )

    g1 = Guardian.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent1_user,
        full_name="Suresh Sharma",
        phone="9876543210",
    )
    g2 = Guardian.objects.create(
        school=school_a,
        branch=branch_a1,
        user=parent2_user,
        full_name="Kavita Patel",
        phone="9876543211",
    )
    StudentGuardianLink.objects.create(school=school_a, branch=branch_a1, student=s1, guardian=g1, is_primary_contact=True)
    StudentGuardianLink.objects.create(school=school_a, branch=branch_a1, student=s2, guardian=g2, is_primary_contact=True)
    StudentGuardianLink.objects.create(school=school_a, branch=branch_a1, student=s3, guardian=g2, is_primary_contact=True)

    # Teacher A scoped strictly to 10-A students
    assign_staff_responsibility(
        school=school_a,
        actor_membership=m_admin_a,
        target_membership=m_staff_a,
        work_division=WorkDivision.ATTENDANCE,
        actions=["view", "create", "edit"],
        student_ids=[str(s1.id), str(s2.id), str(s3.id)],
    )

    def _client(user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    return {
        "school_a": school_a,
        "branch_a1": branch_a1,
        "school_admin_a": school_admin_a,
        "staff_a": staff_a,
        "parent1_user": parent1_user,
        "parent2_user": parent2_user,
        "s1": s1,
        "s2": s2,
        "s3": s3,
        "s_other_class": s_other_class,
        "c_admin": _client(school_admin_a),
        "c_teacher": _client(staff_a),
        "c_parent": _client(parent1_user),
        "hdr": {
            "HTTP_X_SCHOOL_ID": str(school_a.id),
            "HTTP_X_BRANCH_ID": str(branch_a1.id),
        },
    }


@pytest.mark.django_db
def test_submit_attendance_dispatches_alerts_and_prevents_duplicates(attendance_submit_env):
    env = attendance_submit_env
    hdr = env["hdr"]
    target_date = date(2026, 12, 20)

    # Before submission, roster returns submission=None
    roster_before = env["c_teacher"].get(
        "/api/v1/attendance/roster/",
        {"date": target_date.isoformat(), "class_section": "10-A"},
        **hdr,
    )
    assert roster_before.status_code == 200
    assert roster_before.json()["submission"] is None

    # Submit 10-A: s1 absent (parent1: in_app OK, whatsapp blocked), s2 absent (parent2: both OK), s3 present
    submit_payload = {
        "attendance_date": target_date.isoformat(),
        "class_section_label": "10-A",
        "correction_reason": "Morning roll call",
        "entries": [
            {"admission_number": "SUB-101", "status": "absent"},
            {"admission_number": "SUB-102", "status": "absent"},
            {"admission_number": "SUB-103", "status": "present"},
        ],
    }
    res1 = env["c_teacher"].post("/api/v1/attendance/submit/", submit_payload, format="json", **hdr)
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["success"] is True
    assert len(body1["records"]) == 3
    assert len(body1["data"]) == 3

    sub1 = body1["submission"]
    assert sub1["is_submitted"] is True
    assert sub1["total_students"] == 3
    assert sub1["present_count"] == 1
    assert sub1["absent_count"] == 2
    assert sub1["late_count"] == 0
    assert sub1["half_day_count"] == 0
    assert sub1["leave_count"] == 0
    assert sub1["in_app_sent_count"] == 2
    assert sub1["whatsapp_sent_count"] == 1
    assert sub1["blocked_count"] == 1
    assert sub1["notifications_dispatched_at"] is not None
    assert sub1["submitted_by_name"] != ""

    ns1 = body1["notification_summary"]
    assert ns1 == {
        "in_app_sent": 2,
        "whatsapp_sent": 1,
        "blocked": 1,
        "recipients_targeted": 2,
    }

    assert InAppNotification.objects.filter(school=env["school_a"]).count() == 2
    assert NotificationDeliveryAttempt.objects.filter(
        school=env["school_a"],
        category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
    ).count() == 4
    # Bilingual content includes student name, class, date, and status
    s1_notif = InAppNotification.objects.get(school=env["school_a"], recipient_user_id=env["parent1_user"].id)
    assert "Aarav Sharma" in s1_notif.description
    assert "10-A" in s1_notif.description
    assert target_date.isoformat() in s1_notif.description
    assert "Absent" in s1_notif.description

    # Roster now includes submission metadata
    roster_after = env["c_teacher"].get(
        "/api/v1/attendance/roster/",
        {"date": target_date.isoformat(), "class_section": "10-A"},
        **hdr,
    )
    assert roster_after.status_code == 200
    r_sub = roster_after.json()["submission"]
    assert r_sub is not None
    assert r_sub["is_submitted"] is True
    assert r_sub["absent_count"] == 2
    assert r_sub["in_app_sent_count"] == 2
    assert r_sub["whatsapp_sent_count"] == 1
    assert r_sub["blocked_count"] == 1

    # Re-submit same register (change s3 to late, keep s1 & s2 absent) -> NO duplicate alerts for s1/s2!
    resubmit_payload = {
        "attendance_date": target_date.isoformat(),
        "class_section_label": "10-A",
        "correction_reason": "Updated roll call",
        "entries": [
            {"admission_number": "SUB-101", "status": "absent"},
            {"admission_number": "SUB-102", "status": "absent"},
            {"admission_number": "SUB-103", "status": "late"},
        ],
    }
    res2 = env["c_teacher"].post("/api/v1/attendance/submit/", resubmit_payload, format="json", **hdr)
    assert res2.status_code == 200
    body2 = res2.json()
    assert body2["notification_summary"]["in_app_sent"] == 0
    assert body2["notification_summary"]["whatsapp_sent"] == 0
    assert body2["notification_summary"]["blocked"] == 0
    assert body2["submission"]["late_count"] == 1
    assert body2["submission"]["present_count"] == 0
    assert body2["submission"]["in_app_sent_count"] == 2
    assert body2["submission"]["whatsapp_sent_count"] == 1
    assert body2["submission"]["blocked_count"] == 1
    assert InAppNotification.objects.filter(school=env["school_a"]).count() == 2
    assert NotificationDeliveryAttempt.objects.filter(school=env["school_a"]).count() == 4
    assert AttendanceSubmission.objects.filter(school=env["school_a"]).count() == 1


@pytest.mark.django_db
def test_submit_custom_notify_statuses_and_empty_channels(attendance_submit_env):
    env = attendance_submit_env
    hdr = env["hdr"]
    target_date = date(2026, 12, 21)

    # Empty notify_channels disables auto-dispatch
    res_silent = env["c_teacher"].post(
        "/api/v1/attendance/submit/",
        {
            "attendance_date": target_date.isoformat(),
            "class_section_label": "10-A",
            "notify_channels": [],
            "entries": [{"admission_number": "SUB-102", "status": "absent"}],
        },
        format="json",
        **hdr,
    )
    assert res_silent.status_code == 200
    assert res_silent.json()["notification_summary"] == {
        "in_app_sent": 0,
        "whatsapp_sent": 0,
        "blocked": 0,
        "recipients_targeted": 0,
    }
    assert NotificationDeliveryAttempt.objects.filter(school=env["school_a"]).count() == 0

    # Submit with notify_statuses=["absent", "late"] on next day
    next_day = date(2026, 12, 22)
    res_late = env["c_teacher"].post(
        "/api/v1/attendance/submit/",
        {
            "attendance_date": next_day.isoformat(),
            "class_section_label": "10-A",
            "notify_statuses": ["absent", "late"],
            "entries": [
                {"admission_number": "SUB-102", "status": "absent"},
                {"admission_number": "SUB-103", "status": "late"},
            ],
        },
        format="json",
        **hdr,
    )
    assert res_late.status_code == 200
    assert res_late.json()["notification_summary"] == {
        "in_app_sent": 2,
        "whatsapp_sent": 2,
        "blocked": 0,
        "recipients_targeted": 1,
    }


@pytest.mark.django_db
def test_submit_and_notify_parents_enforce_scope_and_validation(attendance_submit_env):
    env = attendance_submit_env
    hdr = env["hdr"]

    # Parent cannot call submit or notify-parents
    assert env["c_parent"].post(
        "/api/v1/attendance/submit/",
        {
            "attendance_date": "2026-12-23",
            "class_section_label": "10-A",
            "entries": [{"admission_number": "SUB-101", "status": "present"}],
        },
        format="json",
        **hdr,
    ).status_code == 403
    assert env["c_parent"].post(
        "/api/v1/attendance/notify-parents/",
        {"channel": "in_app", "student_ids": [str(env["s1"].id)]},
        format="json",
        **hdr,
    ).status_code == 403

    # Teacher cannot submit or notify for out-of-scope 10-B student
    assert env["c_teacher"].post(
        "/api/v1/attendance/submit/",
        {
            "attendance_date": "2026-12-23",
            "class_section_label": "10-B",
            "entries": [{"admission_number": "SUB-201", "status": "absent"}],
        },
        format="json",
        **hdr,
    ).status_code == 403
    assert env["c_teacher"].post(
        "/api/v1/attendance/notify-parents/",
        {"channel": "in_app", "student_ids": [str(env["s_other_class"].id)]},
        format="json",
        **hdr,
    ).status_code == 403

    # Missing both student_ids and admission_numbers -> 400
    assert env["c_admin"].post(
        "/api/v1/attendance/notify-parents/",
        {"channel": "in_app"},
        format="json",
        **hdr,
    ).status_code == 400

    # SMS is disallowed for attendance alerts (only in_app, whatsapp, both)
    res_sms_rejected = env["c_teacher"].post(
        "/api/v1/attendance/notify-parents/",
        {
            "attendance_date": "2026-12-23",
            "class_section_label": "10-A",
            "channel": "sms",
            "student_ids": [str(env["s2"].id)],
            "title": "Early Dismissal Notice",
            "message_body": "School closes at 1 PM today.",
        },
        format="json",
        **hdr,
    )
    assert res_sms_rejected.status_code == 400

    # Valid targeted notify-parents via combined "both" (In-App + WhatsApp)
    res_both = env["c_teacher"].post(
        "/api/v1/attendance/notify-parents/",
        {
            "attendance_date": "2026-12-23",
            "class_section_label": "10-A",
            "channel": "both",
            "student_ids": [str(env["s2"].id)],
            "title": "Early Dismissal Notice",
            "message_body": "School closes at 1 PM today.",
        },
        format="json",
        **hdr,
    )
    assert res_both.status_code == 200
    assert res_both.json()["success"] is True
    assert res_both.json()["summary"]["channel"] == "both"
    assert res_both.json()["summary"]["students_targeted"] == 1
    assert res_both.json()["summary"]["recipients_targeted"] == 1
    assert res_both.json()["summary"]["in_app_sent"] == 1
    assert res_both.json()["summary"]["whatsapp_sent"] == 1
    assert res_both.json()["summary"]["blocked"] == 0

    res_wa_blocked = env["c_teacher"].post(
        "/api/v1/attendance/notify-parents/",
        {
            "channel": "whatsapp",
            "admission_numbers": ["SUB-101"],
            "message_body": "Custom follow-up message.",
        },
        format="json",
        **hdr,
    )
    assert res_wa_blocked.status_code == 200
    assert res_wa_blocked.json()["summary"]["whatsapp_sent"] == 0
    assert res_wa_blocked.json()["summary"]["blocked"] == 1


@pytest.mark.django_db
def test_attendance_submission_null_branch_uniqueness_and_long_idempotency_key(attendance_submit_env):
    env = attendance_submit_env
    day = date(2026, 12, 24)

    AttendanceSubmission.objects.create(
        school=env["school_a"],
        branch=None,
        class_section_label="10-A",
        attendance_date=day,
        total_students=3,
    )
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            AttendanceSubmission.objects.create(
                school=env["school_a"],
                branch=None,
                class_section_label="10-A",
                attendance_date=day,
                total_students=3,
            )

    long_key = "att:" + ("x" * 130)
    first = dispatch_student_alert_to_guardians(
        school=env["school_a"],
        branch=env["branch_a1"],
        student_id=env["s2"].id,
        channel="in_app",
        category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
        subject="Long Key Test",
        message_body="Body",
        idempotency_key=long_key,
    )
    second = dispatch_student_alert_to_guardians(
        school=env["school_a"],
        branch=env["branch_a1"],
        student_id=env["s2"].id,
        channel="in_app",
        category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
        subject="Long Key Test",
        message_body="Body",
        idempotency_key=long_key,
    )
    assert len(first) == 1
    assert len(second) == 0
    assert len(first[0].idempotency_key) <= 120
