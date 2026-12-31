from uuid import UUID

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import VidyaFlowError
from common.permissions import (
    scope_operational_branch,
    HasWorkDivisionAccess,
    effective_roles,
    evaluate_staff_responsibility,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.academics.models import Section
from platform_services.audit.services import record_audit_event
from platform_services.storage.models import StoredFile
from platform_services.storage.services import (
    FileQuarantinedError,
    get_secure_download_info,
    quarantined_response_payload,
    raise_storage_validation_error,
    store_uploaded_file,
)
from .models import AdmissionApplication, AdmissionEnquiry, AdmissionFormConfig, ApplicantDocument
from .services import (
    approve_admission_application,
    create_admission_application,
    create_admission_enquiry,
    enroll_applicant_to_student,
)


class AdmissionEnquirySerializer(serializers.ModelSerializer):
    enquiry_number = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")

    class Meta:
        model = AdmissionEnquiry
        fields = [
            "id",
            "enquiry_number",
            "candidate_name",
            "applied_grade_label",
            "guardian_name",
            "phone",
            "email",
            "source",
            "status",
            "follow_up_notes",
            "next_follow_up_date",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class AdmissionApplicationSerializer(serializers.ModelSerializer):
    application_number = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    admission_number = serializers.SerializerMethodField()

    def get_admission_number(self, obj: AdmissionApplication) -> str:
        student = obj.enrolled_student
        return student.admission_number if student is not None else ""

    class Meta:
        model = AdmissionApplication
        fields = [
            "id",
            "application_number",
            "admission_number",
            "academic_session",
            "applied_class",
            "applied_grade_label",
            "candidate_name",
            "date_of_birth",
            "gender",
            "blood_group",
            "category_quota",
            "previous_school_name",
            "previous_score_pct",
            "primary_guardian_name",
            "primary_guardian_relation",
            "guardian_phone",
            "guardian_email",
            "guardian_occupation",
            "address",
            "city",
            "merit_score",
            "documents_verified",
            "stage",
            "enrolled_student",
            "decision_remarks",
            "decided_at",
            "created_at",
        ]
        read_only_fields = ["id", "admission_number", "stage", "enrolled_student", "decided_at", "created_at"]


class ApproveApplicationSerializer(serializers.Serializer):
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


class EnrollApplicationSerializer(serializers.Serializer):
    admission_number = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    section_id = serializers.UUIDField(required=False, allow_null=True)
    roll_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    house_name = serializers.CharField(max_length=60, required=False, default="Ashoka")


class AdmissionEnquiryListCreateView(APIView):
    work_division = WorkDivision.ADMISSIONS
    work_submodule = "admissions.enquiries"
    serializer_class = AdmissionEnquirySerializer

    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = scope_operational_branch(AdmissionEnquiry.objects.for_school(request.school.id), request)
        status_filter = (request.query_params.get("status") or "").strip().upper()
        if status_filter:
            if status_filter not in AdmissionEnquiry.Status.values:
                raise serializers.ValidationError({"status": f"Unsupported status '{status_filter}'."})
            qs = qs.filter(status=status_filter)
        search = (request.query_params.get("search") or "").strip()[:120]
        if search:
            qs = qs.filter(
                Q(candidate_name__icontains=search)
                | Q(enquiry_number__icontains=search)
                | Q(guardian_name__icontains=search)
                | Q(phone__icontains=search)
            )
        from common.pagination import paginate_api_queryset
        return paginate_api_queryset(
            request,
            qs,
            AdmissionEnquirySerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=200,
        )

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = AdmissionEnquirySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        enquiry = create_admission_enquiry(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            validated_data=serializer.validated_data,
        )
        payload = AdmissionEnquirySerializer(enquiry).data
        return Response(
            {"success": True, "data": payload, "enquiry": payload},
            status=status.HTTP_201_CREATED,
        )


class AdmissionEnquiryDetailView(APIView):
    work_division = WorkDivision.ADMISSIONS
    work_submodule = "admissions.enquiries"
    serializer_class = AdmissionEnquirySerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        enquiry = get_object_or_404(
            scope_operational_branch(AdmissionEnquiry.objects.for_school(request.school.id), request),
            id=pk,
        )
        payload = AdmissionEnquirySerializer(enquiry).data
        return Response({"success": True, "data": payload, "enquiry": payload})

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        enquiry = get_object_or_404(
            scope_operational_branch(AdmissionEnquiry.objects.for_school(request.school.id), request).select_for_update(),
            id=pk,
        )
        data = dict(request.data)
        if "enquiry_number" in data and not str(data["enquiry_number"] or "").strip():
            raise serializers.ValidationError({"enquiry_number": "Enquiry number cannot be blank."})
        if (
            enquiry.status == AdmissionEnquiry.Status.CONVERTED
            and "status" in data
            and str(data["status"] or "").strip().upper() != AdmissionEnquiry.Status.CONVERTED
        ):
            raise serializers.ValidationError(
                {"status": "Converted enquiries cannot be moved back to another stage."}
            )
        serializer = AdmissionEnquirySerializer(enquiry, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=membership.user_id)
        record_audit_event(
            school_id=updated.school_id,
            tenant_id=membership.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=getattr(membership.user, "full_name", "") or getattr(request.user, "email", ""),
            actor_role_label=membership.user_type,
            category="Students",
            action="ENQUIRY_FUNNEL_UPDATED",
            target_type="AdmissionEnquiry",
            target_id=str(updated.id),
            metadata={"enquiry_number": updated.enquiry_number, "status": updated.status},
        )
        payload = AdmissionEnquirySerializer(updated).data
        return Response({"success": True, "data": payload, "enquiry": payload})


class AdmissionApplicationListCreateView(APIView):
    work_division = WorkDivision.ADMISSIONS
    serializer_class = AdmissionApplicationSerializer

    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            AdmissionApplication.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("academic_session", "applied_class", "enrolled_student")
        )
        stage = (request.query_params.get("stage") or "").strip().lower()
        if stage:
            if stage not in AdmissionApplication.Stage.values:
                raise serializers.ValidationError({"stage": f"Unsupported stage '{stage}'."})
            qs = qs.filter(stage=stage)
        search = (request.query_params.get("search") or "").strip()[:120]
        if search:
            qs = qs.filter(
                Q(candidate_name__icontains=search)
                | Q(application_number__icontains=search)
                | Q(primary_guardian_name__icontains=search)
                | Q(guardian_phone__icontains=search)
            )
        from common.pagination import paginate_api_queryset
        return paginate_api_queryset(
            request,
            qs,
            AdmissionApplicationSerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=200,
        )

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        data = dict(request.data)
        raw_source_enquiry_id = data.pop("source_enquiry_id", None)
        source_enquiry_id = None
        if raw_source_enquiry_id not in (None, ""):
            try:
                source_enquiry_id = UUID(str(raw_source_enquiry_id).strip())
            except (ValueError, TypeError):
                raise serializers.ValidationError({"source_enquiry_id": "Invalid enquiry ID."})
        if "applied_class_id" in data and "applied_class" not in data:
            data["applied_class"] = data["applied_class_id"]
        serializer = AdmissionApplicationSerializer(data=data)
        for field in ("academic_session", "applied_class"):
            relation = serializer.fields[field]
            relation.queryset = relation.queryset.for_school(request.school.id).for_branch(branch_id)
        serializer.is_valid(raise_exception=True)
        app_obj = create_admission_application(
            school=request.school,
            branch=branch,
            actor_membership=membership,
            validated_data=serializer.validated_data,
            source_enquiry_id=source_enquiry_id,
        )
        payload = AdmissionApplicationSerializer(app_obj).data
        return Response(
            {"success": True, "data": payload, "application": payload},
            status=status.HTTP_201_CREATED,
        )


class AdmissionApplicationDetailView(APIView):
    """GET/PATCH individual admission application (supports review/waitlist/reject/edit)."""

    work_division = WorkDivision.ADMISSIONS
    serializer_class = AdmissionApplicationSerializer
    permission_classes = [HasWorkDivisionAccess]

    def _get_application(self, request, pk):
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        return get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("academic_session", "applied_class", "enrolled_student"),
            id=pk,
        )

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        app_obj = self._get_application(request, pk)
        payload = AdmissionApplicationSerializer(app_obj).data
        return Response({"success": True, "data": payload, "application": payload})

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        app_obj = get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("academic_session", "applied_class", "enrolled_student")
            .select_for_update(),
            id=pk,
        )
        data = dict(request.data)
        if "application_number" in data and not str(data["application_number"] or "").strip():
            raise serializers.ValidationError({"application_number": "Application number cannot be blank."})
        if app_obj.stage == AdmissionApplication.Stage.ENROLLED and (
            "applied_class" in data or "academic_session" in data
        ):
            raise serializers.ValidationError(
                {"stage": "Enrolled applications cannot change class or academic session."}
            )
        next_stage = data.pop("stage", None)
        serializer = AdmissionApplicationSerializer(app_obj, data=data, partial=True)
        for field in ("academic_session", "applied_class"):
            relation = serializer.fields[field]
            relation.queryset = relation.queryset.for_school(request.school.id).for_branch(branch_id)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=membership.user_id)
        if next_stage is not None:
            allowed_stages = {
                c for c in AdmissionApplication.Stage.values if c != AdmissionApplication.Stage.ENROLLED
            }
            cleaned_stage = str(next_stage).strip().lower()
            if cleaned_stage not in allowed_stages:
                raise serializers.ValidationError({"stage": f"Unsupported stage '{next_stage}'."})
            if updated.stage == AdmissionApplication.Stage.ENROLLED:
                raise serializers.ValidationError({"stage": "Enrolled applications cannot change stage."})
            updated.stage = cleaned_stage
            updated.save(update_fields=["stage", "updated_at"])
        record_audit_event(
            school_id=updated.school_id,
            tenant_id=membership.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=getattr(request.user, "full_name", "") or getattr(request.user, "email", ""),
            actor_role_label=membership.user_type,
            category="Students",
            action="ADMISSION_APPLICATION_UPDATED",
            target_type="AdmissionApplication",
            target_id=str(updated.id),
            metadata={"application_number": updated.application_number, "stage": updated.stage},
        )
        payload = AdmissionApplicationSerializer(updated).data
        return Response({"success": True, "data": payload, "application": payload})


class AdmissionApproveView(APIView):
    work_division = WorkDivision.ADMISSIONS
    required_action = "approve"
    serializer_class = ApproveApplicationSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        app_obj = get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("academic_session", "applied_class", "enrolled_student"),
            id=pk,
        )
        serializer = ApproveApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        approved = approve_admission_application(
            application=app_obj,
            actor_membership=membership,
            remarks=serializer.validated_data.get("remarks", ""),
        )
        payload = AdmissionApplicationSerializer(approved).data
        return Response({"success": True, "data": payload, "application": payload})


class AdmissionEnrollView(APIView):
    work_division = WorkDivision.ADMISSIONS
    required_action = "approve"
    serializer_class = EnrollApplicationSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        app_obj = get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("academic_session", "applied_class", "enrolled_student"),
            id=pk,
        )
        serializer = EnrollApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        sec = (
            get_object_or_404(
                Section.objects.for_school(request.school.id).for_branch(branch_id),
                id=d["section_id"],
            )
            if d.get("section_id")
            else None
        )
        enrolled = enroll_applicant_to_student(
            application=app_obj,
            actor_membership=membership,
            admission_number=d.get("admission_number", ""),
            section=sec,
            roll_number=d.get("roll_number", ""),
            house_name=d.get("house_name", "Ashoka"),
            branch=branch,
        )
        assigned_adm_no = enrolled.enrolled_student.admission_number if enrolled.enrolled_student else d.get("admission_number", "")
        app_payload = {
            **AdmissionApplicationSerializer(enrolled).data,
            "admission_number": assigned_adm_no,
            "student_id": str(enrolled.enrolled_student_id),
        }
        return Response(
            {
                "success": True,
                "data": app_payload,
                "application": app_payload,
                "student_id": str(enrolled.enrolled_student_id),
            },
            status=status.HTTP_201_CREATED,
        )


class ApplicantDocumentListCreateView(APIView):
    work_division = WorkDivision.ADMISSIONS
    permission_classes = [HasWorkDivisionAccess]
    parser_classes = [MultiPartParser, FormParser]

    def _serialize(self, doc: ApplicantDocument) -> dict:
        sf = doc.stored_file
        return {
            "id": str(doc.id),
            "application_id": str(doc.application_id),
            "document_type": doc.document_type,
            "verification_status": doc.verification_status,
            "remarks": doc.remarks,
            "stored_file": {
                "id": str(sf.id),
                "original_name": sf.original_name,
                "title": sf.title or sf.original_name,
                "document_category": sf.document_category or doc.document_type,
                "content_type": sf.content_type,
                "size_bytes": sf.size_bytes,
                "is_confidential": sf.is_confidential,
                "download": get_secure_download_info(sf),
            }
            if sf
            else None,
            "created_at": doc.created_at,
        }

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        app_obj = get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        docs = (
            app_obj.documents.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("stored_file")
            .exclude(stored_file__scan_status=StoredFile.ScanStatus.QUARANTINED)
        )
        if branch_id is not None:
            docs = docs.filter(
                Q(stored_file__isnull=True)
                | Q(stored_file__branch_id=branch_id)
                | Q(stored_file__branch_id__isnull=True)
            )

        roles = effective_roles(request)
        is_admin_or_exec = bool(
            roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE}
        )
        if not is_admin_or_exec:
            can_conf = evaluate_staff_responsibility(
                membership,
                work_division=WorkDivision.ADMISSIONS,
                action="manage",
                effective_user_types=roles,
            ) or evaluate_staff_responsibility(
                membership,
                work_division=WorkDivision.SECURITY_AUDIT,
                action="view",
                effective_user_types=roles,
            )
            if not can_conf:
                docs = docs.filter(
                    Q(stored_file__isnull=True)
                    | Q(stored_file__is_confidential=False)
                    | Q(stored_file__uploaded_by_id=membership.user_id)
                )

        docs = docs.order_by("-created_at")
        total_count = docs.count()
        payload = [self._serialize(d) for d in docs[:100]]
        return Response({"success": True, "count": total_count, "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        app_obj = get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        uploaded = request.FILES.get("file")
        if not uploaded:
            raise VidyaFlowError(message="No file provided in `file` field.", code="FILE_MISSING")

        category = request.data.get("category", StoredFile.Category.DOCUMENT)
        requested_visibility = request.data.get("visibility")
        if category not in StoredFile.Category.values:
            raise VidyaFlowError(message="Invalid file category.", code="VALIDATION_ERROR")

        doc_type = (request.data.get("document_type") or request.data.get("document_category") or "Application Document").strip()
        title = (request.data.get("title") or uploaded.name or doc_type).strip()[:255]
        is_conf = str(request.data.get("is_confidential", "false")).lower() in ("1", "true", "yes")

        try:
            stored = store_uploaded_file(
                uploaded_file=uploaded,
                school=request.school,
                branch=app_obj.branch or branch,
                uploaded_by_id=membership.user_id,
                category=category,
                visibility=requested_visibility,
                is_confidential=is_conf,
                title=title,
                document_category=doc_type[:80],
                applicant=app_obj,
                student=app_obj.enrolled_student,
            )
        except DjangoValidationError as exc:
            raise_storage_validation_error(exc)
        except FileQuarantinedError as exc:
            return Response(quarantined_response_payload(exc), status=status.HTTP_422_UNPROCESSABLE_ENTITY)

        doc = ApplicantDocument.objects.create(
            school=request.school,
            branch=app_obj.branch or branch,
            created_by_id=membership.user_id,
            application=app_obj,
            document_type=doc_type[:80],
            stored_file=stored,
            remarks=(request.data.get("remarks") or "").strip()[:255],
        )
        record_audit_event(
            school_id=app_obj.school_id,
            tenant_id=membership.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=getattr(membership.user, "full_name", "") or getattr(request.user, "email", ""),
            actor_role_label=membership.user_type,
            category="Students",
            action="APPLICANT_DOCUMENT_UPLOADED",
            target_type="ApplicantDocument",
            target_id=str(doc.id),
            metadata={
                "application_number": app_obj.application_number,
                "document_type": doc.document_type,
            },
        )
        payload = self._serialize(doc)
        return Response({"success": True, "data": payload, "document": payload}, status=status.HTTP_201_CREATED)


_VALID_DOC_REQUIREMENTS = {"required", "optional", "conditional"}
_VALID_ADMISSION_CATEGORIES = {
    "fresh",
    "cbse_transfer",
    "non_cbse_transfer",
    "mid_term_transfer",
    "board_change",
}


def _normalize_documents_config(raw_docs: list) -> list[dict]:
    normalized: list[dict] = []
    seen_keys: set[str] = set()
    for item in raw_docs:
        if not isinstance(item, dict):
            continue
        key = str(item.get("key") or "").strip()[:80]
        label = str(item.get("label") or "").strip()[:160]
        if not key or not label or key in seen_keys:
            continue
        seen_keys.add(key)
        enabled = bool(item.get("enabled", True))
        raw_req = str(item.get("requirement") or "").strip().lower()
        if raw_req in _VALID_DOC_REQUIREMENTS:
            requirement = raw_req
        else:
            requirement = "required" if item.get("required") else "optional"
        if not enabled:
            required = False
        else:
            required = requirement == "required"
        raw_cats = item.get("categories")
        categories = (
            [str(c) for c in raw_cats if str(c) in _VALID_ADMISSION_CATEGORIES]
            if isinstance(raw_cats, list)
            else []
        )
        entry: dict = {
            "key": key,
            "label": label,
            "labelHi": str(item.get("labelHi") or label).strip()[:160],
            "enabled": enabled,
            "required": required,
            "requirement": requirement,
            "categories": categories,
            "requiresCountersign": bool(item.get("requiresCountersign", False)),
            "countersignNote": str(item.get("countersignNote") or "").strip()[:500],
            "countersignNoteHi": str(item.get("countersignNoteHi") or "").strip()[:500],
            "note": str(item.get("note") or "").strip()[:500],
            "noteHi": str(item.get("noteHi") or "").strip()[:500],
            "cbseRule": bool(item.get("cbseRule", False)),
            "isCustom": bool(item.get("isCustom", False)),
        }
        normalized.append(entry)
    return normalized


_VALID_FIELD_TARGETS = {"application", "enquiry"}
_VALID_FIELD_SECTIONS = {"candidate", "guardian", "academic", "address", "custom"}
_VALID_FIELD_TYPES = {"text", "email", "tel", "number", "date", "textarea", "select", "photo"}
_VALID_DESIGN_TEMPLATES = {"classic", "modern", "cbse", "compact"}
_VALID_DESIGN_PAGES = {"1", "2"}
_VALID_DESIGN_FONTS = {"sans", "serif"}
_VALID_DESIGN_MARGINS = {"narrow", "normal", "wide"}


def _normalize_fields_config(raw_fields: list) -> list[dict]:
    normalized: list[dict] = []
    seen_keys: set[str] = set()
    for item in raw_fields[:120]:
        if not isinstance(item, dict):
            continue
        key = str(item.get("key") or "").strip()[:80]
        label = str(item.get("label") or "").strip()[:160]
        target = str(item.get("target") or "application").strip().lower()
        section = str(item.get("section") or "custom").strip().lower()
        field_type = str(item.get("type") or "text").strip().lower()
        if (
            not key
            or not label
            or target not in _VALID_FIELD_TARGETS
            or section not in _VALID_FIELD_SECTIONS
            or field_type not in _VALID_FIELD_TYPES
        ):
            continue
        dedupe = f"{target}:{key}"
        if dedupe in seen_keys:
            continue
        seen_keys.add(dedupe)
        enabled = bool(item.get("enabled", True))
        raw_options = item.get("options")
        options = (
            [str(o).strip()[:100] for o in raw_options[:50] if str(o).strip()]
            if isinstance(raw_options, list)
            else None
        )
        entry: dict = {
            "key": key,
            "label": label,
            "labelHi": str(item.get("labelHi") or label).strip()[:160],
            "target": target,
            "section": section,
            "type": field_type,
            "enabled": enabled,
            "required": bool(enabled and item.get("required", False)),
            "locked": bool(item.get("locked", False)),
            "isCustom": bool(item.get("isCustom", False)),
            "placeholder": str(item.get("placeholder") or "").strip()[:160],
        }
        if options:
            entry["options"] = options
        normalized.append(entry)
    return normalized


def _normalize_design_config(raw_design: dict) -> dict:
    template_id = str(raw_design.get("templateId") or "classic").strip().lower()
    page_mode = str(raw_design.get("pageMode") or "2").strip()
    font_family = str(raw_design.get("fontFamily") or "serif").strip().lower()
    margin = str(raw_design.get("margin") or "normal").strip().lower()
    return {
        "templateId": template_id if template_id in _VALID_DESIGN_TEMPLATES else "classic",
        "pageMode": page_mode if page_mode in _VALID_DESIGN_PAGES else "2",
        "fontFamily": font_family if font_family in _VALID_DESIGN_FONTS else "serif",
        "margin": margin if margin in _VALID_DESIGN_MARGINS else "normal",
        "formTitle": str(raw_design.get("formTitle") or "").strip()[:200],
        "subtitle": str(raw_design.get("subtitle") or "").strip()[:250],
        "instructions": str(raw_design.get("instructions") or "").strip()[:2000],
        "declaration": str(raw_design.get("declaration") or "").strip()[:2000],
        "showFormNoStrip": bool(raw_design.get("showFormNoStrip", True)),
        "showInstructions": bool(raw_design.get("showInstructions", True)),
        "showDocumentsChecklist": bool(raw_design.get("showDocumentsChecklist", True)),
        "showDeclaration": bool(raw_design.get("showDeclaration", True)),
        "showOfficeUseBox": bool(raw_design.get("showOfficeUseBox", True)),
    }


class AdmissionFormConfigView(APIView):
    """GET/PUT per-school admission form fields, CBSE document checklist, and A4 print design."""

    work_division = WorkDivision.ADMISSIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        cfg = AdmissionFormConfig.objects.filter(school=request.school).first()
        return Response(
            {
                "fields": cfg.fields_json if cfg else [],
                "documents": cfg.documents_json if cfg else [],
                "design": cfg.design_json if cfg else {},
                "updated_at": cfg.updated_at.isoformat() if cfg else None,
            }
        )

    @transaction.atomic
    def put(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        cfg, _ = AdmissionFormConfig.objects.select_for_update().get_or_create(school=request.school)
        changed_sections: list[str] = []
        if "fields" in request.data and isinstance(request.data["fields"], list):
            cfg.fields_json = _normalize_fields_config(request.data["fields"])
            changed_sections.append("fields")
        if "documents" in request.data and isinstance(request.data["documents"], list):
            cfg.documents_json = _normalize_documents_config(request.data["documents"])
            changed_sections.append("documents")
        if "design" in request.data and isinstance(request.data["design"], dict):
            cfg.design_json = _normalize_design_config(request.data["design"])
            changed_sections.append("design")
        cfg.updated_by_id = membership.user_id
        cfg.save()
        record_audit_event(
            school_id=request.school.id,
            tenant_id=membership.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=getattr(membership.user, "full_name", "") or getattr(request.user, "email", ""),
            actor_role_label=membership.user_type,
            category="Students",
            action="ADMISSION_FORM_CONFIG_UPDATED",
            target_type="AdmissionFormConfig",
            target_id=str(cfg.id),
            metadata={"sections": changed_sections},
        )
        return Response(
            {
                "success": True,
                "fields": cfg.fields_json,
                "documents": cfg.documents_json,
                "design": cfg.design_json,
                "updated_at": cfg.updated_at.isoformat(),
            }
        )
