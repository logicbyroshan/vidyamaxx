"""
VidyaFloww Bulk Attendance Marking & Correction Audit Services
"""

from datetime import date, timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from common.exceptions import ConflictError
from modules.students.models import Student
from platform_services.audit.services import record_audit_event
from .models import AttendanceCorrectionLog, LeaveApplication, StudentAttendanceRecord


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
