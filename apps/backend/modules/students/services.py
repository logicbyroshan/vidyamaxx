"""
VidyaFloww Student Enrollment, Promotion & Lifecycle Services
"""

from django.db import IntegrityError, transaction
from rest_framework import status

from common.exceptions import ConflictError, VidyaFlowError
from modules.academics.models import AcademicSession, GradeClass, Section
from platform_services.audit.services import record_audit_event
from .models import Guardian, Student, StudentEnrollment, StudentGuardianLink, StudentLifecycleEvent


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
) -> StudentEnrollment:
    """
    Promotes a student to a new AcademicSession without overwriting prior session enrollment rows.
    """
    if target_session.school_id != student.school_id or target_grade_class.school_id != student.school_id:
        raise VidyaFlowError(
            message="Target session or class belongs to a different school.",
            code="CROSS_SCHOOL_PROMOTION_FORBIDDEN",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if StudentEnrollment.objects.filter(student=student, academic_session=target_session).exists():
        raise ConflictError(
            message=f"Student is already enrolled in session '{target_session.name}'.",
            code="ALREADY_ENROLLED_IN_SESSION",
        )

    prior_enrollment = (
        StudentEnrollment.objects.filter(student=student, enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE)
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
    return new_enrollment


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


@transaction.atomic
def change_student_lifecycle_status(
    *,
    student: Student,
    new_status: str,
    event_type: str,
    reason: str = "",
    actor_membership=None,
) -> Student:
    student.status = new_status
    student.updated_by_id = actor_membership.user_id if actor_membership else None
    student.save(update_fields=["status", "updated_by_id", "updated_at"])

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
