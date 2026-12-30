"""
VidyaFloww Bulk Attendance Marking & Correction Audit Services
"""

from datetime import date, timedelta
from decimal import Decimal
import logging
from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from common.exceptions import ConflictError
from modules.students.models import Student
from platform_services.audit.services import record_audit_event
from platform_services.notifications.models import NotificationDeliveryAttempt
from platform_services.notifications.services import (
    dispatch_student_alert_to_guardians,
    resolve_student_guardian_recipients,
)
from .models import (
    AttendanceCorrectionLog,
    AttendanceSubmission,
    LeaveApplication,
    StudentAttendanceRecord,
)

logger = logging.getLogger(__name__)

DEFAULT_ATTENDANCE_NOTIFY_CHANNELS = ("in_app", "whatsapp")
DEFAULT_ATTENDANCE_NOTIFY_STATUSES = ("absent",)
ALLOWED_ATTENDANCE_NOTIFY_CHANNELS = ("in_app", "whatsapp")

_STATUS_BILINGUAL_LABELS = {
    StudentAttendanceRecord.Status.PRESENT: ("Present", "Present / उपस्थित"),
    StudentAttendanceRecord.Status.ABSENT: ("Absent", "Absent / अनुपस्थित"),
    StudentAttendanceRecord.Status.LATE: ("Late", "Late / विलंबित"),
    StudentAttendanceRecord.Status.HALF_DAY: ("Half Day", "Half Day / अर्ध दिवस"),
    StudentAttendanceRecord.Status.MEDICAL_LEAVE: ("Medical Leave", "Medical Leave / चिकित्सा अवकाश"),
}


def recalculate_student_attendance_pct(school, student_obj: Student) -> Decimal:
    """
    Recalculates and persists Student.attendance_pct across all attendance records.
    `present` and `late` count as 1.0, `half_day` counts as 0.5, `absent` and `medical_leave` as 0.0.
    """
    s_qs = StudentAttendanceRecord.objects.filter(
        school=school, admission_number=student_obj.admission_number
    )
    total = s_qs.count()
    if total > 0:
        counts = {
            row["status"]: row["cnt"]
            for row in s_qs.values("status").annotate(cnt=Count("id"))
        }
        weighted_present = (
            Decimal(counts.get(StudentAttendanceRecord.Status.PRESENT, 0))
            + Decimal(counts.get(StudentAttendanceRecord.Status.LATE, 0))
            + Decimal("0.5") * Decimal(counts.get(StudentAttendanceRecord.Status.HALF_DAY, 0))
        )
        pct = (weighted_present * Decimal("100") / Decimal(total)).quantize(Decimal("0.01"))
        student_obj.attendance_pct = pct
        student_obj.save(update_fields=["attendance_pct", "updated_at"])
    return student_obj.attendance_pct


@transaction.atomic
def mark_bulk_student_attendance(
    *,
    school,
    branch,
    actor_membership,
    attendance_date: date,
    class_section_label: str,
    entries: list[dict],
    correction_reason: str = "Teacher register update",
) -> list[StudentAttendanceRecord]:
    """
    Marks or updates daily student attendance for a class-section.
    If an existing record's status changes, appends an immutable `AttendanceCorrectionLog`.
    Enforces branch isolation and recalculates live Student.attendance_pct.
    """
    saved_records: list[StudentAttendanceRecord] = []
    adm_nos = [str(item["admission_number"]).strip() for item in entries]
    existing_by_adm = {
        r.admission_number: r
        for r in StudentAttendanceRecord.objects.select_for_update().filter(
            school=school, admission_number__in=adm_nos, attendance_date=attendance_date
        )
    }
    students_by_adm = {
        s.admission_number: s
        for s in Student.objects.filter(school=school, admission_number__in=adm_nos)
    }

    for item in entries:
        adm_no = str(item["admission_number"]).strip()
        new_status = str(item.get("status", StudentAttendanceRecord.Status.PRESENT)).lower()
        existing = existing_by_adm.get(adm_no)
        student_obj = students_by_adm.get(adm_no)

        if (
            student_obj is not None
            and branch is not None
            and student_obj.branch_id is not None
            and student_obj.branch_id != branch.id
        ):
            raise ConflictError(
                message=f"Student {adm_no} belongs to another branch.",
                code="CROSS_BRANCH_FORBIDDEN",
            )

        if existing:
            if (
                branch is not None
                and existing.branch_id is not None
                and existing.branch_id != branch.id
            ):
                raise ConflictError(
                    message=f"Attendance record for {adm_no} on {attendance_date} belongs to another branch.",
                    code="CROSS_BRANCH_FORBIDDEN",
                )
            if existing.is_locked:
                raise ConflictError(
                    message=f"Attendance for {adm_no} on {attendance_date} is locked.",
                    code="ATTENDANCE_LOCKED",
                )
            old_status = existing.status
            if old_status != new_status:
                AttendanceCorrectionLog.objects.create(
                    school=school,
                    branch=branch,
                    created_by_id=actor_membership.user_id,
                    record=existing,
                    previous_status=old_status,
                    new_status=new_status,
                    reason=(item.get("remarks") or "").strip() or (correction_reason or "").strip() or "Teacher register update",
                )
            update_fields = ["status", "check_in_time", "remarks", "updated_by_id", "updated_at"]
            if existing.student_id is None and student_obj is not None:
                existing.student = student_obj
                update_fields.append("student")
            existing.status = new_status
            existing.check_in_time = item.get("check_in_time", existing.check_in_time)
            existing.remarks = item.get("remarks", existing.remarks)
            existing.updated_by_id = actor_membership.user_id
            existing.save(update_fields=update_fields)
            saved_records.append(existing)
        else:
            rec = StudentAttendanceRecord.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_membership.user_id,
                student=student_obj,
                admission_number=adm_no,
                student_name=item.get("student_name") or (student_obj.full_name if student_obj else adm_no),
                roll_number=item.get("roll_number") or (student_obj.current_roll_number if student_obj else ""),
                class_section_label=class_section_label,
                attendance_date=attendance_date,
                status=new_status,
                check_in_time=item.get("check_in_time", "07:50 AM"),
                remarks=item.get("remarks", ""),
            )
            existing_by_adm[adm_no] = rec
            saved_records.append(rec)

    # Keep linked Student.attendance_pct synchronized with live attendance records
    touched_students = {
        r.student_id: r.student
        for r in saved_records
        if r.student_id is not None and r.student is not None
    }
    for student_obj in touched_students.values():
        recalculate_student_attendance_pct(school, student_obj)

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Academics",
        action="ATTENDANCE_BULK_MARKED",
        target_type="ClassSection",
        target_id=class_section_label,
        metadata={"date": str(attendance_date), "count": len(saved_records)},
    )
    return saved_records


def _normalize_notify_channels(notify_channels: list[str] | None) -> list[str]:
    if notify_channels is None:
        return list(DEFAULT_ATTENDANCE_NOTIFY_CHANNELS)
    cleaned: list[str] = []
    for raw in notify_channels:
        ch = str(raw or "").strip().lower()
        if ch in ALLOWED_ATTENDANCE_NOTIFY_CHANNELS and ch not in cleaned:
            cleaned.append(ch)
    return cleaned


def _normalize_notify_statuses(notify_statuses: list[str] | None) -> list[str]:
    if notify_statuses is None:
        return list(DEFAULT_ATTENDANCE_NOTIFY_STATUSES)
    valid = {choice for choice, _ in StudentAttendanceRecord.Status.choices}
    cleaned: list[str] = []
    for raw in notify_statuses:
        st = str(raw or "").strip().lower()
        if st in valid and st not in cleaned:
            cleaned.append(st)
    return cleaned


def _compute_class_attendance_counts(school, branch, class_section_label: str, attendance_date: date) -> dict[str, int]:
    branch_id = branch.id if branch is not None else None
    qs = (
        StudentAttendanceRecord.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(class_section_label__iexact=class_section_label, attendance_date=attendance_date)
    )
    counts = {
        row["status"]: row["cnt"]
        for row in qs.values("status").annotate(cnt=Count("id"))
    }
    present = int(counts.get(StudentAttendanceRecord.Status.PRESENT, 0))
    absent = int(counts.get(StudentAttendanceRecord.Status.ABSENT, 0))
    late = int(counts.get(StudentAttendanceRecord.Status.LATE, 0))
    half_day = int(counts.get(StudentAttendanceRecord.Status.HALF_DAY, 0))
    leave = int(counts.get(StudentAttendanceRecord.Status.MEDICAL_LEAVE, 0))
    return {
        "total_students": present + absent + late + half_day + leave,
        "present_count": present,
        "absent_count": absent,
        "late_count": late,
        "half_day_count": half_day,
        "leave_count": leave,
    }


def submit_class_attendance(
    *,
    school,
    branch,
    actor_membership,
    attendance_date: date,
    class_section_label: str,
    entries: list[dict],
    correction_reason: str = "Register submitted",
    notify_channels: list[str] | None = None,
    notify_statuses: list[str] | None = None,
    academic_session: str = "",
) -> tuple[AttendanceSubmission, list[StudentAttendanceRecord], dict[str, int]]:
    """
    Atomically saves all class-section attendance records and upserts `AttendanceSubmission`,
    then dispatches consent-gated parent alerts (`in_app`, `whatsapp`, etc.) immediately after commit
    with per-(date, student, recipient, channel) idempotency so re-submitting never duplicates alerts.
    """
    channels = _normalize_notify_channels(notify_channels)
    target_statuses = set(_normalize_notify_statuses(notify_statuses))
    submitted_by_name = (
        getattr(actor_membership.user, "full_name", "")
        or getattr(actor_membership.user, "email", "")
        or ""
    ).strip()[:150]

    with transaction.atomic():
        saved_records = mark_bulk_student_attendance(
            school=school,
            branch=branch,
            actor_membership=actor_membership,
            attendance_date=attendance_date,
            class_section_label=class_section_label,
            entries=entries,
            correction_reason=(correction_reason or "").strip() or "Register submitted",
        )
        counts = _compute_class_attendance_counts(school, branch, class_section_label, attendance_date)
        now = timezone.now()

        submission = (
            AttendanceSubmission.objects.select_for_update()
            .filter(
                school=school,
                branch=branch,
                class_section_label=class_section_label,
                attendance_date=attendance_date,
            )
            .first()
        )
        resolved_session = (academic_session or "").strip()[:40]
        if not resolved_session:
            for rec in saved_records:
                if rec.academic_session_id is not None and rec.academic_session is not None:
                    resolved_session = str(rec.academic_session)[:40]
                    break

        if submission is None:
            submission = AttendanceSubmission.objects.create(
                school=school,
                branch=branch,
                academic_session=resolved_session,
                class_section_label=class_section_label,
                attendance_date=attendance_date,
                submitted_at=now,
                submitted_by_id=actor_membership.user_id,
                submitted_by_name=submitted_by_name,
                status=AttendanceSubmission.Status.SUBMITTED,
                created_by_id=actor_membership.user_id,
                updated_by_id=actor_membership.user_id,
                **counts,
            )
        else:
            if resolved_session:
                submission.academic_session = resolved_session
            submission.submitted_at = now
            submission.submitted_by_id = actor_membership.user_id
            submission.submitted_by_name = submitted_by_name
            submission.status = AttendanceSubmission.Status.SUBMITTED
            submission.updated_by_id = actor_membership.user_id
            for field, val in counts.items():
                setattr(submission, field, val)
            submission.save(
                update_fields=[
                    "academic_session",
                    "submitted_at",
                    "submitted_by_id",
                    "submitted_by_name",
                    "status",
                    "updated_by_id",
                    "updated_at",
                    "total_students",
                    "present_count",
                    "absent_count",
                    "late_count",
                    "half_day_count",
                    "leave_count",
                ]
            )

        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=actor_membership.user_id,
            actor_name=submitted_by_name or "Staff",
            actor_role_label=actor_membership.user_type,
            category="Academics",
            action="ATTENDANCE_REGISTER_SUBMITTED",
            target_type="AttendanceSubmission",
            target_id=str(submission.id),
            metadata={
                "class_section_label": class_section_label,
                "date": str(attendance_date),
                **counts,
            },
        )

    in_app_sent = 0
    whatsapp_sent = 0
    blocked = 0
    targeted_recipient_ids: set = set()
    dispatched_any_channel = False

    if channels and target_statuses:
        records_to_notify = [
            rec
            for rec in saved_records
            if rec.status in target_statuses and rec.student_id is not None
        ]
        for rec in records_to_notify:
            try:
                recipients = resolve_student_guardian_recipients(school, branch, rec.student_id)
                for user in recipients:
                    targeted_recipient_ids.add(user.id)
                if not recipients:
                    continue

                status_en, status_bi = _STATUS_BILINGUAL_LABELS.get(
                    rec.status, (rec.status.title(), rec.status.title())
                )
                subject = f"Attendance Alert: {rec.student_name} ({class_section_label}) — {status_en}"
                message_body = (
                    f"Dear Parent/Guardian, {rec.student_name} (Class {class_section_label}) "
                    f"has been marked {status_bi} on {attendance_date.isoformat()}. "
                    "कृपया किसी भी प्रश्न के लिए विद्यालय से संपर्क करें।"
                )
                base_key = f"att:{attendance_date.isoformat()}:{rec.student_id}"

                for channel in channels:
                    attempts = dispatch_student_alert_to_guardians(
                        school=school,
                        branch=branch,
                        student_id=rec.student_id,
                        channel=channel,
                        category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
                        subject=subject,
                        message_body=message_body,
                        actor_user_id=actor_membership.user_id,
                        idempotency_key=base_key,
                    )
                    if attempts:
                        dispatched_any_channel = True
                    for attempt in attempts:
                        if attempt.status == NotificationDeliveryAttempt.Status.DELIVERED:
                            if channel == NotificationDeliveryAttempt.Channel.IN_APP:
                                in_app_sent += 1
                            elif channel == NotificationDeliveryAttempt.Channel.WHATSAPP:
                                whatsapp_sent += 1
                        elif attempt.status == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT:
                            blocked += 1
            except Exception:
                logger.exception(
                    "Attendance alert dispatch failed for student_id=%s date=%s class=%s",
                    rec.student_id,
                    attendance_date,
                    class_section_label,
                )

    if dispatched_any_channel or (
        channels and target_statuses and submission.notifications_dispatched_at is None
    ):
        with transaction.atomic():
            locked = AttendanceSubmission.objects.select_for_update().get(pk=submission.pk)
            locked.in_app_sent_count += in_app_sent
            locked.whatsapp_sent_count += whatsapp_sent
            locked.blocked_count += blocked
            if dispatched_any_channel or locked.notifications_dispatched_at is None:
                locked.notifications_dispatched_at = timezone.now()
            locked.updated_by_id = actor_membership.user_id
            locked.save(
                update_fields=[
                    "in_app_sent_count",
                    "whatsapp_sent_count",
                    "blocked_count",
                    "notifications_dispatched_at",
                    "updated_by_id",
                    "updated_at",
                ]
            )
            submission = locked

    notification_summary = {
        "in_app_sent": in_app_sent,
        "whatsapp_sent": whatsapp_sent,
        "blocked": blocked,
        "recipients_targeted": len(targeted_recipient_ids),
    }
    return submission, saved_records, notification_summary


def notify_parents_for_attendance(
    *,
    school,
    branch,
    actor_membership,
    channel: str,
    students: list[Student],
    attendance_date: date | None = None,
    class_section_label: str = "",
    title: str = "",
    message_body: str = "",
) -> dict:
    """
    Sends consent-gated attendance alerts for an explicit list of students over `channel`
    (`in_app`, `whatsapp`, or `both` for In-App + WhatsApp combined).
    """
    target_date = attendance_date or timezone.localdate()
    norm_channel = str(channel or "").strip().lower()
    channels_to_send = (
        ("in_app", "whatsapp")
        if norm_channel == "both"
        else ((norm_channel,) if norm_channel in ALLOWED_ATTENDANCE_NOTIFY_CHANNELS else ())
    )
    in_app_sent = 0
    whatsapp_sent = 0
    sms_sent = 0
    delivered = 0
    blocked = 0
    failed = 0
    targeted_recipient_ids: set = set()

    for student in students:
        cls_label = (class_section_label or student.class_section_label or "").strip()
        recipients = resolve_student_guardian_recipients(school, branch, student.id)
        for user in recipients:
            targeted_recipient_ids.add(user.id)
        if not recipients:
            continue

        subject = (title or "").strip() or (
            f"Attendance Update: {student.full_name}" + (f" ({cls_label})" if cls_label else "")
        )
        body = (message_body or "").strip() or (
            f"Dear Parent/Guardian, this is an attendance update for {student.full_name}"
            + (f" (Class {cls_label})" if cls_label else "")
            + f" dated {target_date.isoformat()}. कृपया आवश्यकता होने पर विद्यालय से संपर्क करें।"
        )

        for ch in channels_to_send:
            attempts = dispatch_student_alert_to_guardians(
                school=school,
                branch=branch,
                student_id=student.id,
                channel=ch,
                category=NotificationDeliveryAttempt.Category.ATTENDANCE_ALERT,
                subject=subject[:200],
                message_body=body[:2000],
                actor_user_id=actor_membership.user_id,
            )
            for attempt in attempts:
                if attempt.status == NotificationDeliveryAttempt.Status.DELIVERED:
                    delivered += 1
                    if ch == NotificationDeliveryAttempt.Channel.IN_APP:
                        in_app_sent += 1
                    elif ch == NotificationDeliveryAttempt.Channel.WHATSAPP:
                        whatsapp_sent += 1
                elif attempt.status == NotificationDeliveryAttempt.Status.BLOCKED_NO_CONSENT:
                    blocked += 1
                elif attempt.status == NotificationDeliveryAttempt.Status.FAILED:
                    failed += 1

    summary = {
        "channel": norm_channel,
        "students_targeted": len(students),
        "recipients_targeted": len(targeted_recipient_ids),
        "delivered": delivered,
        "sent": delivered,
        "in_app_sent": in_app_sent,
        "whatsapp_sent": whatsapp_sent,
        "sms_sent": sms_sent,
        "blocked": blocked,
        "failed": failed,
    }

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=getattr(actor_membership.user, "full_name", "") or "Staff",
        actor_role_label=actor_membership.user_type,
        category="Academics",
        action="ATTENDANCE_PARENTS_NOTIFIED",
        target_type="ClassSection",
        target_id=class_section_label or "targeted",
        metadata={"date": str(target_date), **summary},
    )
    return summary


@transaction.atomic
def decide_leave_application(
    *,
    leave_app: LeaveApplication,
    actor_membership,
    decision: str,
    remarks: str = "",
) -> LeaveApplication:
    leave_app.status = decision
    leave_app.decided_by_id = actor_membership.user_id
    leave_app.decision_remarks = remarks
    leave_app.updated_by_id = actor_membership.user_id
    leave_app.save(update_fields=["status", "decided_by_id", "decision_remarks", "updated_by_id", "updated_at"])

    linked_dates_count = 0
    if decision == LeaveApplication.Status.APPROVED:
        if leave_app.applicant_type == LeaveApplication.ApplicantType.STUDENT:
            total_days = (leave_app.to_date - leave_app.from_date).days + 1
            if total_days > 60:
                raise ConflictError(
                    message="Approved leave duration cannot exceed 60 days for automatic register linkage.",
                    code="LEAVE_RANGE_TOO_LARGE",
                )
            student_obj = Student.objects.filter(
                school=leave_app.school, admission_number=leave_app.applicant_code
            ).first()
            leave_remark = f"Leave #{leave_app.id}: {leave_app.leave_type}"[:255]
            target_branch = leave_app.branch or (student_obj.branch if student_obj else None)

            for offset in range(max(0, total_days)):
                target_date = leave_app.from_date + timedelta(days=offset)
                existing = (
                    StudentAttendanceRecord.objects.select_for_update()
                    .filter(
                        school=leave_app.school,
                        admission_number=leave_app.applicant_code,
                        attendance_date=target_date,
                    )
                    .first()
                )
                if existing:
                    if existing.is_locked:
                        continue
                    old_status = existing.status
                    if old_status != StudentAttendanceRecord.Status.MEDICAL_LEAVE:
                        AttendanceCorrectionLog.objects.create(
                            school=leave_app.school,
                            branch=existing.branch or target_branch,
                            created_by_id=actor_membership.user_id,
                            record=existing,
                            previous_status=old_status,
                            new_status=StudentAttendanceRecord.Status.MEDICAL_LEAVE,
                            reason=leave_remark,
                        )
                    update_fields = ["status", "check_in_time", "remarks", "updated_by_id", "updated_at"]
                    if existing.student_id is None and student_obj is not None:
                        existing.student = student_obj
                        update_fields.append("student")
                    existing.status = StudentAttendanceRecord.Status.MEDICAL_LEAVE
                    existing.check_in_time = ""
                    existing.remarks = leave_remark
                    existing.updated_by_id = actor_membership.user_id
                    existing.save(update_fields=update_fields)
                    linked_dates_count += 1
                else:
                    StudentAttendanceRecord.objects.create(
                        school=leave_app.school,
                        branch=target_branch,
                        created_by_id=actor_membership.user_id,
                        student=student_obj,
                        admission_number=leave_app.applicant_code,
                        student_name=student_obj.full_name if student_obj else leave_app.applicant_name,
                        roll_number=student_obj.current_roll_number if student_obj else "",
                        class_section_label=(
                            student_obj.class_section_label
                            if student_obj and student_obj.class_section_label
                            else leave_app.class_or_dept
                        ),
                        attendance_date=target_date,
                        status=StudentAttendanceRecord.Status.MEDICAL_LEAVE,
                        check_in_time="",
                        remarks=leave_remark,
                    )
                    linked_dates_count += 1

            if student_obj is not None:
                recalculate_student_attendance_pct(leave_app.school, student_obj)
        elif leave_app.applicant_type == LeaveApplication.ApplicantType.STAFF:
            from modules.hr.models import StaffProfile

            staff_profile = (
                StaffProfile.objects.filter(
                    school=leave_app.school, employee_code=leave_app.applicant_code
                )
                .only("id", "employment_status", "updated_at")
                .first()
            )
            today = timezone.localdate()
            if staff_profile is not None and leave_app.from_date <= today <= leave_app.to_date:
                staff_profile.employment_status = StaffProfile.EmploymentStatus.ON_LEAVE
                staff_profile.save(update_fields=["employment_status", "updated_at"])

    record_audit_event(
        school_id=leave_app.school_id,
        tenant_id=leave_app.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Academics",
        action=f"LEAVE_{decision.upper()}",
        target_type="LeaveApplication",
        target_id=str(leave_app.id),
        metadata={
            "applicant": leave_app.applicant_name,
            "decision": decision,
            "linked_dates": linked_dates_count,
        },
    )
    return leave_app
