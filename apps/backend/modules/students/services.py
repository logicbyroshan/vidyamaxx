"""
VidyaFloww Student Enrollment, Promotion & Lifecycle Services
"""

import hashlib
from decimal import Decimal
from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import status

from common.exceptions import ConflictError, VidyaFlowError
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.certificates.models import IssuedCertificate
from platform_services.audit.services import record_audit_event
from .models import (
    Guardian,
    Student,
    StudentEnrollment,
    StudentGatePass,
    StudentGuardianLink,
    StudentLifecycleEvent,
)


@transaction.atomic
def create_student_with_enrollment(
    *,
    school,
    branch,
    actor_membership,
    validated_data: dict,
    academic_session: AcademicSession | None = None,
    grade_class: GradeClass | None = None,
    section: Section | None = None,
) -> Student:
    data = dict(validated_data)
    raw_adm = (data.get("admission_number") or "").strip()
    if not raw_adm:
        from modules.admissions.models import AdmissionSequenceCounter
        from modules.admissions.services import generate_next_admission_sequence

        adm_no = generate_next_admission_sequence(
            school=school,
            sequence_type=AdmissionSequenceCounter.SequenceType.ADMISSION,
        )
    else:
        adm_no = raw_adm
        if Student.all_objects.filter(school=school, admission_number__iexact=adm_no).exists():
            raise ConflictError(
                message=f"Student with admission number '{adm_no}' already exists in this school.",
                code="DUPLICATE_ADMISSION_NUMBER",
                errors={"admission_number": ["This admission number already exists."]},
            )
    data["admission_number"] = adm_no

    session = academic_session or AcademicSession.objects.filter(school=school, is_current=True).first()
    g_class = grade_class or data.get("current_grade_class")
    sec = section or data.get("current_section")

    class_sec_label = data.get("class_section_label") or (
        f"{g_class.numeric_grade}-{sec.name}" if g_class and sec else (g_class.name if g_class else "10-A")
    )

    try:
        with transaction.atomic():
            student = Student.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_membership.user_id if actor_membership else None,
                current_academic_session=session,
                current_grade_class=g_class,
                current_section=sec,
                class_section_label=class_sec_label,
                **{
                    k: v
                    for k, v in data.items()
                    if k not in {"current_academic_session", "current_grade_class", "current_section", "class_section_label"}
                },
            )
    except IntegrityError as exc:
        raise ConflictError(
            message=f"Student with admission number '{adm_no}' already exists in this school.",
            code="DUPLICATE_ADMISSION_NUMBER",
            errors={"admission_number": ["This admission number already exists."]},
        ) from exc

    if session and g_class:
        StudentEnrollment.objects.create(
            school=school,
            branch=branch,
            created_by_id=actor_membership.user_id if actor_membership else None,
            student=student,
            academic_session=session,
            grade_class=g_class,
            section=sec,
            roll_number=student.current_roll_number,
            house_name=student.house_name,
            enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE,
        )

    if student.primary_guardian_name and student.guardian_phone:
        guardian = Guardian.objects.create(
            school=school,
            branch=branch,
            full_name=student.primary_guardian_name,
            phone=student.guardian_phone,
            email=student.guardian_email,
            occupation=student.guardian_occupation,
        )
        StudentGuardianLink.objects.create(
            school=school,
            branch=branch,
            student=student,
            guardian=guardian,
            relationship="father",
            is_primary_contact=True,
        )

    StudentLifecycleEvent.objects.create(
        school=school,
        branch=branch,
        created_by_id=actor_membership.user_id if actor_membership else None,
        student=student,
        event_type=StudentLifecycleEvent.EventType.ENROLLED,
        to_session_label=session.name if session else "",
        to_class_label=class_sec_label,
        reason="Initial student enrollment",
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id if actor_membership else None,
        actor_name=actor_membership.user.full_name if actor_membership else "System",
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action="STUDENT_ENROLLED",
        target_type="Student",
        target_id=str(student.id),
        metadata={"admission_number": student.admission_number, "class_section": class_sec_label},
    )
    return student


@transaction.atomic
def promote_student_to_session(
    *,
    student: Student,
    target_session: AcademicSession,
    target_grade_class: GradeClass,
    target_section: Section | None,
    new_roll_number: str = "",
    final_gpa=None,
    final_attendance_pct=None,
    remarks: str = "",
    actor_membership=None,
    idempotent: bool = False,
) -> tuple[StudentEnrollment, bool]:
    """
    Promotes a student to a new AcademicSession without overwriting prior session enrollment rows.
    Returns the resulting `StudentEnrollment` instance.
    """
    enrollment, _already = promote_student_to_session_ex(
        student=student,
        target_session=target_session,
        target_grade_class=target_grade_class,
        target_section=target_section,
        new_roll_number=new_roll_number,
        final_gpa=final_gpa,
        final_attendance_pct=final_attendance_pct,
        remarks=remarks,
        actor_membership=actor_membership,
        idempotent=idempotent,
    )
    return enrollment


@transaction.atomic
def promote_student_to_session_ex(
    *,
    student: Student,
    target_session: AcademicSession,
    target_grade_class: GradeClass,
    target_section: Section | None,
    new_roll_number: str = "",
    final_gpa=None,
    final_attendance_pct=None,
    remarks: str = "",
    actor_membership=None,
    idempotent: bool = False,
) -> tuple[StudentEnrollment, bool]:
    """
    Promotes a student to a new AcademicSession without overwriting prior session enrollment rows.
    Returns `(enrollment, already_promoted)`.
    """
    if target_session.school_id != student.school_id or target_grade_class.school_id != student.school_id:
        raise VidyaFlowError(
            message="Target session or class belongs to a different school.",
            code="CROSS_SCHOOL_PROMOTION_FORBIDDEN",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if target_section is not None and target_section.grade_class_id != target_grade_class.id:
        raise VidyaFlowError(
            message=f"Section '{target_section.name}' does not belong to {target_grade_class.name}.",
            code="SECTION_CLASS_MISMATCH",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if student.branch_id and target_session.branch_id and target_session.branch_id != student.branch_id:
        raise VidyaFlowError(
            message="Target session belongs to a different branch.",
            code="CROSS_BRANCH_PROMOTION_FORBIDDEN",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if student.status in (Student.Status.WITHDRAWN, Student.Status.GRADUATED, Student.Status.SUSPENDED):
        raise VidyaFlowError(
            message=f"Cannot promote student with status '{student.status}'.",
            code="INELIGIBLE_STUDENT_STATUS",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    existing_enrollment = StudentEnrollment.objects.filter(
        student=student, academic_session=target_session
    ).first()
    if existing_enrollment is not None:
        same_class = existing_enrollment.grade_class_id == target_grade_class.id
        same_section = target_section is None or existing_enrollment.section_id == target_section.id
        if idempotent and same_class and same_section:
            return existing_enrollment, True
        raise ConflictError(
            message=f"Student is already enrolled in session '{target_session.name}'.",
            code="ALREADY_ENROLLED_IN_SESSION",
        )

    prior_enrollment = (
        StudentEnrollment.objects.filter(student=student, enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE)
        .exclude(academic_session=target_session)
        .order_by("-created_at")
        .first()
    )
    old_session_label = prior_enrollment.academic_session.name if prior_enrollment else ""
    old_class_label = student.class_section_label

    if prior_enrollment:
        prior_enrollment.enrollment_status = StudentEnrollment.EnrollmentStatus.PROMOTED
        prior_enrollment.final_gpa = final_gpa if final_gpa is not None else student.gpa
        prior_enrollment.final_attendance_pct = (
            final_attendance_pct if final_attendance_pct is not None else student.attendance_pct
        )
        prior_enrollment.save(
            update_fields=["enrollment_status", "final_gpa", "final_attendance_pct", "updated_at"]
        )

    new_enrollment = StudentEnrollment.objects.create(
        school=student.school,
        branch=student.branch,
        created_by_id=actor_membership.user_id if actor_membership else None,
        student=student,
        academic_session=target_session,
        grade_class=target_grade_class,
        section=target_section,
        roll_number=new_roll_number or student.current_roll_number,
        house_name=student.house_name,
        enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE,
        promoted_from=prior_enrollment,
        remarks=remarks,
    )

    new_class_label = (
        f"{target_grade_class.numeric_grade}-{target_section.name}"
        if target_section
        else target_grade_class.name
    )
    student.current_academic_session = target_session
    student.current_grade_class = target_grade_class
    student.current_section = target_section
    if new_roll_number:
        student.current_roll_number = new_roll_number
    student.class_section_label = new_class_label
    student.updated_by_id = actor_membership.user_id if actor_membership else None
    student.save(
        update_fields=[
            "current_academic_session",
            "current_grade_class",
            "current_section",
            "current_roll_number",
            "class_section_label",
            "updated_by_id",
            "updated_at",
        ]
    )

    StudentLifecycleEvent.objects.create(
        school=student.school,
        branch=student.branch,
        created_by_id=actor_membership.user_id if actor_membership else None,
        student=student,
        event_type=StudentLifecycleEvent.EventType.PROMOTED,
        from_session_label=old_session_label,
        to_session_label=target_session.name,
        from_class_label=old_class_label,
        to_class_label=new_class_label,
        reason=remarks or "Session promotion",
    )

    record_audit_event(
        school_id=student.school_id,
        tenant_id=student.school.tenant_id,
        actor_user_id=actor_membership.user_id if actor_membership else None,
        actor_name=actor_membership.user.full_name if actor_membership else "System",
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action="STUDENT_PROMOTED",
        target_type="Student",
        target_id=str(student.id),
        metadata={"from_class": old_class_label, "to_class": new_class_label, "session": target_session.name},
    )
    return new_enrollment, False


@transaction.atomic
def assign_students_to_section(
    *,
    students: list[Student],
    target_grade_class: GradeClass,
    target_section: Section | None,
    reason: str = "",
    actor_membership=None,
) -> dict:
    """
    Reassigns one or more students to a target class and section within the same school,
    syncing both the Student snapshot and active StudentEnrollment row and logging a lifecycle event.
    """
    if target_section and target_section.grade_class_id != target_grade_class.id:
        raise VidyaFlowError(
            message=f"Section '{target_section.name}' does not belong to {target_grade_class.name}.",
            code="SECTION_CLASS_MISMATCH",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    new_label = (
        f"{target_grade_class.numeric_grade}-{target_section.name}"
        if target_section
        else target_grade_class.name
    )
    actor_user_id = actor_membership.user_id if actor_membership else None
    updated_ids: list[str] = []
    skipped_ids: list[str] = []

    for student in students:
        if student.school_id != target_grade_class.school_id:
            raise VidyaFlowError(
                message="Target class belongs to a different school.",
                code="CROSS_SCHOOL_ASSIGNMENT_FORBIDDEN",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if (
            student.current_grade_class_id == target_grade_class.id
            and student.current_section_id == (target_section.id if target_section else None)
            and student.class_section_label == new_label
        ):
            skipped_ids.append(str(student.id))
            continue

        old_label = student.class_section_label
        student.current_grade_class = target_grade_class
        student.current_section = target_section
        student.class_section_label = new_label
        student.updated_by_id = actor_user_id
        student.save(
            update_fields=[
                "current_grade_class",
                "current_section",
                "class_section_label",
                "updated_by_id",
                "updated_at",
            ]
        )

        active_enrollment = (
            StudentEnrollment.objects.filter(
                student=student,
                enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE,
            )
            .order_by("-created_at")
            .first()
        )
        if active_enrollment:
            active_enrollment.grade_class = target_grade_class
            active_enrollment.section = target_section
            active_enrollment.updated_by_id = actor_user_id
            active_enrollment.save(update_fields=["grade_class", "section", "updated_by_id", "updated_at"])

        StudentLifecycleEvent.objects.create(
            school=student.school,
            branch=student.branch,
            created_by_id=actor_user_id,
            student=student,
            event_type=StudentLifecycleEvent.EventType.TRANSFERRED,
            from_class_label=old_label,
            to_class_label=new_label,
            reason=reason.strip() or f"Moved from {old_label} to {new_label}",
        )
        updated_ids.append(str(student.id))

    if updated_ids:
        record_audit_event(
            school_id=target_grade_class.school_id,
            tenant_id=target_grade_class.school.tenant_id,
            actor_user_id=actor_user_id,
            actor_name=actor_membership.user.full_name if actor_membership else "System",
            actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
            category="Students",
            action="STUDENTS_SECTION_ASSIGNED",
            target_type="GradeClass",
            target_id=str(target_grade_class.id),
            metadata={
                "target_class": target_grade_class.name,
                "target_section": target_section.name if target_section else None,
                "moved_count": len(updated_ids),
                "skipped_count": len(skipped_ids),
            },
        )

    return {
        "moved_count": len(updated_ids),
        "skipped_count": len(skipped_ids),
        "moved_student_ids": updated_ids,
        "skipped_student_ids": skipped_ids,
        "class_section_label": new_label,
    }


def _clean_tc_segment(value: str, max_len: int) -> str:
    return str(value or "").replace("|", " ").replace(":", " ").replace("\r", " ").replace("\n", " ").strip()[:max_len]


def encode_tc_reason(
    *,
    dob: str = "",
    date_of_leaving: str = "",
    reason_for_leaving: str = "Parent Transfer",
    conduct: str = "Good",
    fee_dues_cleared: str = "Yes",
    qualified_for_promotion: str = "Yes",
) -> str:
    parts = [
        "TC",
        f"dob:{_clean_tc_segment(dob, 20) or '—'}",
        f"dol:{_clean_tc_segment(date_of_leaving, 20) or '—'}",
        f"rsn:{_clean_tc_segment(reason_for_leaving, 80) or 'Parent Transfer'}",
        f"cnd:{_clean_tc_segment(conduct, 30) or 'Good'}",
        f"dues:{'No' if str(fee_dues_cleared).strip().lower() in ('no', 'false', 'pending', '0') else 'Yes'}",
        f"prom:{'No' if str(qualified_for_promotion).strip().lower() in ('no', 'false', '0') else 'Yes'}",
    ]
    return "|".join(parts)[:255]


def serialize_tc_certificate(cert: IssuedCertificate | None) -> dict | None:
    if cert is None:
        return None
    return {
        "id": str(cert.id),
        "serial_number": cert.serial_number,
        "certificate_type": cert.certificate_type,
        "recipient_code": cert.recipient_code,
        "recipient_name": cert.recipient_name,
        "class_or_dept": cert.class_or_dept,
        "issue_date": cert.issue_date.isoformat() if cert.issue_date else "",
        "reason": cert.reason,
        "verification_hash": cert.verification_hash,
        "status": cert.status,
    }


def _next_tc_serial(school, issue_year: int) -> str:
    prefix = f"TC-{issue_year}-"
    existing = IssuedCertificate.objects.for_school(school.id).filter(
        serial_number__startswith=prefix
    ).values_list("serial_number", flat=True)
    max_seq = 0
    for sn in existing:
        tail = sn.rsplit("-", 1)[-1]
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))
    return f"{prefix}{max_seq + 1:04d}"


def get_student_clearance_summary(student: Student) -> dict:
    """Computes live fee dues & open gate-pass clearance info for TC issuance."""
    invoice_due = Decimal("0.00")
    open_invoices = 0
    try:
        from modules.finance.models import FeeInvoice

        inv_qs = FeeInvoice.objects.for_school(student.school_id).filter(
            Q(admission_number__iexact=student.admission_number) | Q(student_name__iexact=student.full_name, admission_number__iexact=student.admission_number)
        ).filter(due_amount_inr__gt=0)
        agg = inv_qs.aggregate(total=Sum("due_amount_inr"))
        invoice_due = Decimal(str(agg["total"] or "0.00"))
        open_invoices = inv_qs.count()
    except Exception:
        pass

    profile_due = Decimal(str(student.fee_dues_inr or "0.00"))
    effective_due = max(invoice_due, profile_due)
    fee_status_norm = str(student.fee_status or "").strip().lower()
    fee_dues_cleared = effective_due <= Decimal("0.00") and fee_status_norm not in ("overdue", "pending", "partial")

    open_gate_passes = StudentGatePass.objects.for_school(student.school_id).filter(
        student=student,
        status__in=[StudentGatePass.Status.ISSUED, StudentGatePass.Status.EXITED],
    ).count()

    latest_tc = (
        IssuedCertificate.objects.for_school(student.school_id)
        .filter(certificate_type__iexact="TC", recipient_code__iexact=student.admission_number)
        .order_by("-created_at")
        .first()
    )

    return {
        "fee_dues_inr": float(effective_due),
        "fee_status": student.fee_status or ("Cleared" if fee_dues_cleared else "Pending"),
        "open_invoices_count": open_invoices,
        "fee_dues_cleared": fee_dues_cleared,
        "open_gate_passes_count": open_gate_passes,
        "all_clear": fee_dues_cleared and open_gate_passes == 0,
        "active_tc": serialize_tc_certificate(latest_tc),
    }


@transaction.atomic
def issue_transfer_certificate_for_student(
    *,
    student: Student,
    leaving_date: str = "",
    reason_for_leaving: str = "Parent Transfer",
    conduct: str = "Good",
    fee_dues_cleared: str | None = None,
    qualified_for_promotion: str = "Yes",
    dob: str = "",
    actor_membership=None,
    reuse_existing: bool = True,
) -> IssuedCertificate:
    if reuse_existing:
        existing = (
            IssuedCertificate.objects.for_school(student.school_id)
            .filter(
                certificate_type__iexact="TC",
                recipient_code__iexact=student.admission_number,
                status="Issued",
            )
            .order_by("-created_at")
            .first()
        )
        if existing is not None:
            return existing

    today = timezone.localdate()
    issue_dt = today
    if leaving_date:
        try:
            from datetime import date as _date

            issue_dt = _date.fromisoformat(str(leaving_date)[:10])
        except ValueError:
            issue_dt = today

    if fee_dues_cleared is None:
        clearance = get_student_clearance_summary(student)
        fee_dues_cleared = "Yes" if clearance["fee_dues_cleared"] else "No"

    dob_str = dob or (student.date_of_birth.isoformat() if student.date_of_birth else "—")
    encoded_reason = encode_tc_reason(
        dob=dob_str,
        date_of_leaving=leaving_date or issue_dt.isoformat(),
        reason_for_leaving=reason_for_leaving,
        conduct=conduct,
        fee_dues_cleared=fee_dues_cleared,
        qualified_for_promotion=qualified_for_promotion,
    )

    actor_id = actor_membership.user_id if actor_membership else None
    cert = None
    for _attempt in range(3):
        serial = _next_tc_serial(student.school, issue_dt.year)
        digest = hashlib.sha256(
            f"{student.school_id}:{serial}:{student.admission_number}".encode("utf-8")
        ).hexdigest().upper()[:10]
        v_hash = f"VF-{digest}"
        try:
            with transaction.atomic():
                cert = IssuedCertificate.objects.create(
                    school=student.school,
                    branch=student.branch,
                    created_by_id=actor_id,
                    serial_number=serial,
                    certificate_type="TC",
                    recipient_code=student.admission_number,
                    recipient_name=student.full_name,
                    class_or_dept=student.class_section_label or "—",
                    issue_date=issue_dt,
                    reason=encoded_reason,
                    verification_hash=v_hash,
                    status="Issued",
                )
                break
        except IntegrityError:
            continue

    if cert is None:
        raise ConflictError(message="Could not allocate a unique TC serial number. Please retry.")

    record_audit_event(
        school_id=student.school_id,
        tenant_id=student.school.tenant_id,
        actor_user_id=actor_id,
        actor_name=actor_membership.user.full_name if actor_membership else "System",
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action="STUDENT_TC_ISSUED",
        target_type="IssuedCertificate",
        target_id=str(cert.id),
        metadata={"serial_number": cert.serial_number, "admission_number": student.admission_number},
    )
    return cert


@transaction.atomic
def withdraw_student_with_tc(
    *,
    student: Student,
    reason: str = "",
    remarks: str = "",
    leaving_date: str = "",
    conduct: str = "Good",
    fee_dues_cleared: str | None = None,
    qualified_for_promotion: str = "Yes",
    dob: str = "",
    issue_tc: bool = False,
    actor_membership=None,
) -> dict:
    """
    Idempotently withdraws a student and optionally persists a Transfer Certificate (`IssuedCertificate`).
    """
    clearance = get_student_clearance_summary(student)
    resolved_dues = fee_dues_cleared if fee_dues_cleared in ("Yes", "No") else (
        "Yes" if clearance["fee_dues_cleared"] else "No"
    )
    already_withdrawn = student.status == Student.Status.WITHDRAWN
    actor_id = actor_membership.user_id if actor_membership else None
    reason_text = (reason or "").strip() or "Transfer / Withdrawal"
    lifecycle_note = reason_text if not remarks.strip() else f"{reason_text} — {remarks.strip()}"
    if leaving_date:
        lifecycle_note = f"{lifecycle_note} (DOL: {leaving_date})"

    if not already_withdrawn:
        student.status = Student.Status.WITHDRAWN
        student.updated_by_id = actor_id
        student.save(update_fields=["status", "updated_by_id", "updated_at"])

        active_enr = (
            StudentEnrollment.objects.filter(
                student=student,
                enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE,
            )
            .order_by("-created_at")
            .first()
        )
        if active_enr:
            active_enr.enrollment_status = StudentEnrollment.EnrollmentStatus.WITHDRAWN
            active_enr.remarks = (active_enr.remarks + "\n" + lifecycle_note).strip()[:500]
            active_enr.updated_by_id = actor_id
            active_enr.save(update_fields=["enrollment_status", "remarks", "updated_by_id", "updated_at"])

        StudentLifecycleEvent.objects.create(
            school=student.school,
            branch=student.branch,
            created_by_id=actor_id,
            student=student,
            event_type=StudentLifecycleEvent.EventType.WITHDRAWN,
            from_class_label=student.class_section_label,
            to_class_label="WITHDRAWN",
            reason=lifecycle_note,
        )

        record_audit_event(
            school_id=student.school_id,
            tenant_id=student.school.tenant_id,
            actor_user_id=actor_id,
            actor_name=actor_membership.user.full_name if actor_membership else "System",
            actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
            category="Students",
            action="STUDENT_WITHDRAWN",
            target_type="Student",
            target_id=str(student.id),
            metadata={"reason": reason_text, "leaving_date": leaving_date, "issue_tc": issue_tc},
        )

    cert = None
    if issue_tc:
        cert = issue_transfer_certificate_for_student(
            student=student,
            leaving_date=leaving_date,
            reason_for_leaving=reason_text,
            conduct=conduct,
            fee_dues_cleared=resolved_dues,
            qualified_for_promotion=qualified_for_promotion,
            dob=dob,
            actor_membership=actor_membership,
            reuse_existing=True,
        )

    return {
        "student": student,
        "already_withdrawn": already_withdrawn,
        "certificate": serialize_tc_certificate(cert) if cert else clearance.get("active_tc"),
        "clearance": clearance,
    }


@transaction.atomic
def change_student_lifecycle_status(
    *,
    student: Student,
    new_status: str,
    event_type: str,
    reason: str = "",
    actor_membership=None,
) -> Student:
    if student.status == new_status:
        return student

    student.status = new_status
    student.updated_by_id = actor_membership.user_id if actor_membership else None
    student.save(update_fields=["status", "updated_by_id", "updated_at"])

    if new_status == Student.Status.ACTIVE:
        latest_enr = StudentEnrollment.objects.filter(student=student).order_by("-created_at").first()
        if latest_enr and latest_enr.enrollment_status == StudentEnrollment.EnrollmentStatus.WITHDRAWN:
            latest_enr.enrollment_status = StudentEnrollment.EnrollmentStatus.ACTIVE
            latest_enr.updated_by_id = actor_membership.user_id if actor_membership else None
            latest_enr.save(update_fields=["enrollment_status", "updated_by_id", "updated_at"])

    StudentLifecycleEvent.objects.create(
        school=student.school,
        branch=student.branch,
        created_by_id=actor_membership.user_id if actor_membership else None,
        student=student,
        event_type=event_type,
        from_class_label=student.class_section_label,
        to_class_label=student.class_section_label if new_status == Student.Status.ACTIVE else new_status.upper(),
        reason=reason,
    )

    record_audit_event(
        school_id=student.school_id,
        tenant_id=student.school.tenant_id,
        actor_user_id=actor_membership.user_id if actor_membership else None,
        category="Students",
        action=f"STUDENT_{event_type}",
        target_type="Student",
        target_id=str(student.id),
        metadata={"new_status": new_status, "reason": reason},
    )
    return student


@transaction.atomic
def sync_primary_guardian_for_student(*, student: Student, actor_membership=None) -> Guardian | None:
    """
    Keeps the primary Guardian & StudentGuardianLink synchronized when Student primary guardian fields change.
    """
    actor_id = actor_membership.user_id if actor_membership else None
    primary_link = (
        StudentGuardianLink.objects.filter(student=student, is_primary_contact=True)
        .select_related("guardian")
        .first()
    )
    if primary_link is None:
        primary_link = (
            StudentGuardianLink.objects.filter(student=student)
            .select_related("guardian")
            .order_by("created_at")
            .first()
        )
    if primary_link is not None and primary_link.guardian is not None:
        guardian = primary_link.guardian
        update_fields = ["updated_by_id", "updated_at"]
        guardian.updated_by_id = actor_id
        if student.primary_guardian_name:
            guardian.full_name = student.primary_guardian_name
            update_fields.append("full_name")
        if student.guardian_phone:
            guardian.phone = student.guardian_phone
            update_fields.append("phone")
        if student.guardian_email is not None:
            guardian.email = student.guardian_email
            update_fields.append("email")
        if student.guardian_occupation is not None:
            guardian.occupation = student.guardian_occupation
            update_fields.append("occupation")
        guardian.save(update_fields=update_fields)
        if not primary_link.is_primary_contact:
            primary_link.is_primary_contact = True
            primary_link.updated_by_id = actor_id
            primary_link.save(update_fields=["is_primary_contact", "updated_by_id", "updated_at"])
        return guardian

    if student.primary_guardian_name and student.guardian_phone:
        guardian = Guardian.objects.create(
            school=student.school,
            branch=student.branch,
            created_by_id=actor_id,
            full_name=student.primary_guardian_name,
            phone=student.guardian_phone,
            email=student.guardian_email,
            occupation=student.guardian_occupation,
        )
        StudentGuardianLink.objects.create(
            school=student.school,
            branch=student.branch,
            created_by_id=actor_id,
            student=student,
            guardian=guardian,
            relationship="father",
            is_primary_contact=True,
        )
        return guardian
    return None


@transaction.atomic
def sync_student_from_primary_guardian(*, guardian: Guardian, actor_membership=None) -> None:
    """Propagates updated primary guardian contact details back to linked Student summary fields."""
    actor_id = actor_membership.user_id if actor_membership else None
    primary_links = StudentGuardianLink.objects.filter(
        guardian=guardian, is_primary_contact=True
    ).select_related("student")
    for link in primary_links:
        stu = link.student
        if stu.deleted_at is not None:
            continue
        stu.primary_guardian_name = guardian.full_name
        stu.guardian_phone = guardian.phone
        stu.guardian_email = guardian.email
        stu.guardian_occupation = guardian.occupation
        stu.updated_by_id = actor_id
        stu.save(
            update_fields=[
                "primary_guardian_name",
                "guardian_phone",
                "guardian_email",
                "guardian_occupation",
                "updated_by_id",
                "updated_at",
            ]
        )


@transaction.atomic
def add_student_history_event(
    *,
    student: Student,
    event_type: str,
    reason: str,
    actor_membership=None,
) -> StudentLifecycleEvent:
    event = StudentLifecycleEvent.objects.create(
        school=student.school,
        branch=student.branch,
        created_by_id=actor_membership.user_id if actor_membership else None,
        student=student,
        event_type=event_type,
        from_class_label=student.class_section_label,
        to_class_label=student.class_section_label,
        reason=reason,
    )
    record_audit_event(
        school_id=student.school_id,
        tenant_id=student.school.tenant_id,
        actor_user_id=actor_membership.user_id if actor_membership else None,
        actor_name=actor_membership.user.full_name if actor_membership else "System",
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action=f"STUDENT_{event_type}",
        target_type="Student",
        target_id=str(student.id),
        metadata={"event_type": event_type, "reason": reason},
    )
    return event
