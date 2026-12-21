"""
VidyaFloww Bulk Attendance Marking & Correction Audit Services
"""

from datetime import date
from decimal import Decimal
from django.db import transaction
from common.exceptions import ConflictError
from modules.students.models import Student
from platform_services.audit.services import record_audit_event
from .models import AttendanceCorrectionLog, LeaveApplication, StudentAttendanceRecord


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
                    reason=item.get("remarks") or correction_reason,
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
        s_qs = StudentAttendanceRecord.objects.filter(
            school=school, admission_number=student_obj.admission_number
        )
        total = s_qs.count()
        if total > 0:
            present = s_qs.filter(
                status__in=[
                    StudentAttendanceRecord.Status.PRESENT,
                    StudentAttendanceRecord.Status.LATE,
                ]
            ).count()
            pct = (Decimal(present) * Decimal("100") / Decimal(total)).quantize(Decimal("0.01"))
            student_obj.attendance_pct = pct
            student_obj.save(update_fields=["attendance_pct", "updated_at"])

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
        metadata={"applicant": leave_app.applicant_name, "decision": decision},
    )
    return leave_app
