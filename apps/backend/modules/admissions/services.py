"""
VidyaFloww Admissions Workflow & Atomic Student Enrollment Service
"""

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status

from common.exceptions import ConflictError, VidyaFlowError
from modules.academics.models import Section
from modules.students.models import Student
from modules.students.services import create_student_with_enrollment
from platform_services.audit.services import record_audit_event
from platform_services.storage.models import StoredFile
from .models import AdmissionApplication, AdmissionEnquiry, AdmissionSequenceCounter


def _sequence_exists(school, sequence_type: str, candidate: str) -> bool:
    if sequence_type == AdmissionSequenceCounter.SequenceType.ENQUIRY:
        return AdmissionEnquiry.objects.filter(school=school, enquiry_number__iexact=candidate).exists()
    if sequence_type == AdmissionSequenceCounter.SequenceType.APPLICATION:
        return AdmissionApplication.objects.filter(school=school, application_number__iexact=candidate).exists()
    return Student.all_objects.filter(school=school, admission_number__iexact=candidate).exists()


@transaction.atomic
def generate_next_admission_sequence(
    *,
    school,
    sequence_type: str,
    year: int | None = None,
) -> str:
    """
    Generates a concurrency-safe per-school, per-year sequence number
    (ENQ-YYYY-NNNN, APP-YYYY-NNNN, ADM-YYYY-NNNN), skipping any existing manual numbers.
    """
    target_year = year or timezone.localdate().year
    prefix_map = {
        AdmissionSequenceCounter.SequenceType.ENQUIRY: f"ENQ-{target_year}-",
        AdmissionSequenceCounter.SequenceType.APPLICATION: f"APP-{target_year}-",
        AdmissionSequenceCounter.SequenceType.ADMISSION: f"ADM-{target_year}-",
    }
    prefix = prefix_map[sequence_type]

    try:
        counter = AdmissionSequenceCounter.objects.select_for_update().get(
            school=school,
            sequence_type=sequence_type,
            year=target_year,
        )
    except AdmissionSequenceCounter.DoesNotExist:
        try:
            with transaction.atomic():
                counter = AdmissionSequenceCounter.objects.create(
                    school=school,
                    sequence_type=sequence_type,
                    year=target_year,
                    last_value=0,
                )
        except IntegrityError:
            pass
        counter = AdmissionSequenceCounter.objects.select_for_update().get(
            school=school,
            sequence_type=sequence_type,
            year=target_year,
        )

    next_val = counter.last_value
    while True:
        next_val += 1
        candidate = f"{prefix}{next_val:04d}"
        if not _sequence_exists(school, sequence_type, candidate):
            break

    counter.last_value = next_val
    counter.save(update_fields=["last_value", "updated_at"])
    return candidate


@transaction.atomic
def create_admission_enquiry(
    *,
    school,
    branch,
    actor_membership,
    validated_data: dict,
) -> AdmissionEnquiry:
    data = dict(validated_data)
    raw_no = (data.get("enquiry_number") or "").strip()
    if not raw_no:
        enquiry_no = generate_next_admission_sequence(
            school=school,
            sequence_type=AdmissionSequenceCounter.SequenceType.ENQUIRY,
        )
    else:
        enquiry_no = raw_no
        if AdmissionEnquiry.objects.filter(school=school, enquiry_number__iexact=enquiry_no).exists():
            raise ConflictError(
                message=f"Enquiry '{enquiry_no}' already exists in this school.",
                code="DUPLICATE_ENQUIRY_NUMBER",
                errors={"enquiry_number": ["This enquiry number already exists."]},
            )
    data["enquiry_number"] = enquiry_no
    try:
        with transaction.atomic():
            enquiry = AdmissionEnquiry.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_membership.user_id,
                **data,
            )
    except IntegrityError as exc:
        raise ConflictError(
            message=f"Enquiry '{enquiry_no}' already exists in this school.",
            code="DUPLICATE_ENQUIRY_NUMBER",
            errors={"enquiry_number": ["This enquiry number already exists."]},
        ) from exc
    return enquiry


@transaction.atomic
def create_admission_application(
    *,
    school,
    branch,
    actor_membership,
    validated_data: dict,
    source_enquiry_id=None,
) -> AdmissionApplication:
    data = dict(validated_data)
    raw_no = (data.get("application_number") or "").strip()
    if not raw_no:
        app_no = generate_next_admission_sequence(
            school=school,
            sequence_type=AdmissionSequenceCounter.SequenceType.APPLICATION,
        )
    else:
        app_no = raw_no
        if AdmissionApplication.objects.filter(school=school, application_number__iexact=app_no).exists():
            raise ConflictError(
                message=f"Application '{app_no}' already exists in this school.",
                code="DUPLICATE_APPLICATION_NUMBER",
                errors={"application_number": ["This application number already exists."]},
            )
    data["application_number"] = app_no
    try:
        with transaction.atomic():
            app_obj = AdmissionApplication.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_membership.user_id,
                **data,
            )
    except IntegrityError as exc:
        raise ConflictError(
            message=f"Application '{app_no}' already exists in this school.",
            code="DUPLICATE_APPLICATION_NUMBER",
            errors={"application_number": ["This application number already exists."]},
        ) from exc

    if source_enquiry_id:
        branch_id = getattr(branch, "id", None)
        enquiry = (
            AdmissionEnquiry.objects.for_school(school.id)
            .for_branch(branch_id)
            .select_for_update()
            .filter(id=source_enquiry_id)
            .first()
        )
        if enquiry is None:
            raise VidyaFlowError(
                message="Source enquiry not found in this school or branch.",
                code="ENQUIRY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if enquiry.status != AdmissionEnquiry.Status.CONVERTED:
            enquiry.status = AdmissionEnquiry.Status.CONVERTED
            enquiry.updated_by_id = actor_membership.user_id
            enquiry.save(update_fields=["status", "updated_by_id", "updated_at"])
            record_audit_event(
                school_id=school.id,
                tenant_id=actor_membership.tenant_id,
                actor_user_id=actor_membership.user_id,
                actor_name=getattr(actor_membership.user, "full_name", "") or getattr(actor_membership.user, "email", ""),
                actor_role_label=actor_membership.user_type,
                category="Students",
                action="ENQUIRY_CONVERTED_TO_APPLICATION",
                target_type="AdmissionEnquiry",
                target_id=str(enquiry.id),
                metadata={
                    "enquiry_number": enquiry.enquiry_number,
                    "application_number": app_obj.application_number,
                },
            )
    return app_obj


@transaction.atomic
def approve_admission_application(
    *,
    application: AdmissionApplication,
    actor_membership,
    remarks: str = "",
) -> AdmissionApplication:
    application = AdmissionApplication.objects.select_for_update().get(pk=application.pk)
    if application.stage == AdmissionApplication.Stage.ENROLLED:
        raise ConflictError(message="Applicant is already enrolled as a student.")
    if application.stage == AdmissionApplication.Stage.APPROVED:
        return application

    application.stage = AdmissionApplication.Stage.APPROVED
    application.decision_remarks = remarks
    application.decided_by_id = actor_membership.user_id
    application.decided_at = timezone.now()
    application.updated_by_id = actor_membership.user_id
    application.save(
        update_fields=["stage", "decision_remarks", "decided_by_id", "decided_at", "updated_by_id", "updated_at"]
    )

    record_audit_event(
        school_id=application.school_id,
        tenant_id=application.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=getattr(actor_membership.user, "full_name", "") or getattr(actor_membership.user, "email", ""),
        actor_role_label=actor_membership.user_type,
        category="Students",
        action="ADMISSION_APPROVED",
        target_type="AdmissionApplication",
        target_id=str(application.id),
        metadata={"application_number": application.application_number, "candidate": application.candidate_name},
    )
    return application


@transaction.atomic
def enroll_applicant_to_student(
    *,
    application: AdmissionApplication,
    actor_membership,
    admission_number: str = "",
    section: Section | None = None,
    roll_number: str = "",
    house_name: str = "Ashoka",
    branch=None,
) -> AdmissionApplication:
    """
    Strictly enforces Master Prompt Section 10.1:
    An applicant cannot become an active Student unless the application is APPROVED
    and the authorized enrollment workflow is completed.
    """
    application = AdmissionApplication.objects.select_for_update().get(pk=application.pk)
    if application.stage == AdmissionApplication.Stage.ENROLLED or application.enrolled_student_id:
        raise ConflictError(
            message="This application has already been enrolled into the student directory.",
            code="ALREADY_ENROLLED",
        )

    if application.stage != AdmissionApplication.Stage.APPROVED:
        raise VidyaFlowError(
            message="Only APPROVED applications can be enrolled as active students.",
            code="APPLICATION_NOT_APPROVED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if section is not None:
        if section.school_id != application.school_id:
            raise VidyaFlowError(
                message="Selected section does not belong to this school.",
                code="INVALID_SECTION_SCOPE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if application.applied_class_id and section.grade_class_id != application.applied_class_id:
            raise VidyaFlowError(
                message="Selected section does not belong to the applied class.",
                code="SECTION_CLASS_MISMATCH",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    target_branch = application.branch or branch
    resolved_adm_no = (admission_number or "").strip()
    if not resolved_adm_no:
        resolved_adm_no = generate_next_admission_sequence(
            school=application.school,
            sequence_type=AdmissionSequenceCounter.SequenceType.ADMISSION,
        )

    student = create_student_with_enrollment(
        school=application.school,
        branch=target_branch,
        actor_membership=actor_membership,
        academic_session=application.academic_session,
        grade_class=application.applied_class,
        section=section,
        validated_data={
            "admission_number": resolved_adm_no,
            "full_name": application.candidate_name,
            "date_of_birth": application.date_of_birth,
            "gender": application.gender,
            "blood_group": application.blood_group,
            "category_quota": application.category_quota,
            "current_roll_number": roll_number,
            "house_name": house_name,
            "primary_guardian_name": application.primary_guardian_name,
            "guardian_phone": application.guardian_phone,
            "guardian_email": application.guardian_email,
            "guardian_occupation": application.guardian_occupation,
            "address": application.address,
            "city": application.city,
        },
    )

    # Carry over any ApplicantDocument links & applicant-scoped StoredFiles to the Student record
    for app_doc in application.documents.select_related("stored_file").all():
        if app_doc.stored_file_id and app_doc.stored_file is not None:
            sf = app_doc.stored_file
            sf.student = student
            sf.applicant = application
            if sf.branch_id is None and target_branch is not None:
                sf.branch = target_branch
            if not sf.document_category and app_doc.document_type:
                sf.document_category = app_doc.document_type
            sf.save(update_fields=["student", "applicant", "branch", "document_category", "updated_at"])

    unlinked_qs = StoredFile.objects.filter(
        school=application.school,
        applicant=application,
        student__isnull=True,
    )
    unlinked_qs.update(student=student)
    if target_branch is not None:
        StoredFile.objects.filter(
            school=application.school,
            applicant=application,
            student=student,
            branch__isnull=True,
        ).update(branch=target_branch)

    update_fields = ["stage", "enrolled_student", "updated_by_id", "updated_at"]
    if application.branch_id is None and target_branch is not None:
        application.branch = target_branch
        update_fields.append("branch")
    application.stage = AdmissionApplication.Stage.ENROLLED
    application.enrolled_student = student
    application.updated_by_id = actor_membership.user_id
    application.save(update_fields=update_fields)

    record_audit_event(
        school_id=application.school_id,
        tenant_id=application.school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=getattr(actor_membership.user, "full_name", "") or getattr(actor_membership.user, "email", ""),
        actor_role_label=actor_membership.user_type,
        category="Students",
        action="APPLICANT_CONVERTED_TO_STUDENT",
        target_type="Student",
        target_id=str(student.id),
        metadata={"application_number": application.application_number, "admission_number": student.admission_number},
    )
    return application
