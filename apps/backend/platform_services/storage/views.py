import hashlib
import hmac
import os
import re

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.storage import default_storage
from django.http import FileResponse, HttpResponseForbidden, HttpResponseNotFound
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError, VidyaFlowError
from common.permissions import (
    IsAuthenticatedTenantMember,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    evaluate_staff_responsibility,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.students.models import Student, StudentGuardianLink
from modules.students.views import _scope_students_for_membership
from .models import StoredFile
from .services import (
    FileQuarantinedError,
    get_secure_download_info,
    get_storage_and_scan_status,
    purge_quarantined_file,
    quarantined_response_payload,
    raise_storage_validation_error,
    release_quarantined_file,
    store_uploaded_file,
)


class StoredFileSerializer(serializers.ModelSerializer):
    download = serializers.SerializerMethodField()

    class Meta:
        model = StoredFile
        fields = [
            "id",
            "original_name",
            "title",
            "document_category",
            "is_confidential",
            "student_id",
            "staff_profile_id",
            "applicant_id",
            "branch_id",
            "uploaded_by_id",
            "content_type",
            "size_bytes",
            "sha256_checksum",
            "visibility",
            "category",
            "scan_status",
            "scanned_at",
            "quarantined_at",
            "scan_engine",
            "quarantine_reason",
            "created_at",
            "download",
        ]

    def get_download(self, obj) -> dict:
        return get_secure_download_info(obj)


class FileUploadView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]
    parser_classes = [MultiPartParser, FormParser]
    serializer_class = StoredFileSerializer

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        uploaded = request.FILES.get("file")
        if not uploaded:
            raise VidyaFlowError(message="No file provided in `file` field.", code="FILE_MISSING")

        category = request.data.get("category", StoredFile.Category.DOCUMENT)
        requested_visibility = request.data.get("visibility")
        if category not in StoredFile.Category.values:
            raise VidyaFlowError(message="Invalid file category.", code="VALIDATION_ERROR")

        title = (request.data.get("title") or "").strip()[:255]
        doc_category = (request.data.get("document_category") or "").strip()[:80]
        is_confidential = str(request.data.get("is_confidential", "false")).lower() in ("1", "true", "yes")

        try:
            stored = store_uploaded_file(
                uploaded_file=uploaded,
                school=request.school,
                branch=getattr(request, "branch", None),
                uploaded_by_id=membership.user_id,
                category=category,
                visibility=requested_visibility,
                is_confidential=is_confidential,
                title=title,
                document_category=doc_category or (category if (title or is_confidential) else ""),
            )
        except DjangoValidationError as exc:
            raise_storage_validation_error(exc)
        except FileQuarantinedError as exc:
            return Response(quarantined_response_payload(exc), status=status.HTTP_422_UNPROCESSABLE_ENTITY)

        return Response({"success": True, "file": StoredFileSerializer(stored).data}, status=status.HTTP_201_CREATED)


class FileDownloadView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = StoredFileSerializer

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        stored = get_object_or_404(
            StoredFile.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("student", "staff_profile", "applicant"),
            id=pk,
        )

        is_entity_owned = bool(stored.student_id or stored.staff_profile_id or stored.applicant_id)
        is_unlinked = not is_entity_owned
        roles = effective_roles(request)

        if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL}:
            pass
        elif UserType.SCHOOL_EXECUTIVE in roles:
            has_audit = evaluate_staff_responsibility(
                membership,
                work_division=WorkDivision.SECURITY_AUDIT,
                action="view",
                effective_user_types=roles,
            )
            if stored.student_id and not _scope_students_for_membership(
                Student.objects.filter(school=request.school, id=stored.student_id), request, membership
            ).exists():
                raise ForbiddenActionError(message="You do not have access to this student's document.")
            if (
                stored.visibility == StoredFile.Visibility.PRIVATE
                and is_unlinked
                and stored.uploaded_by_id != membership.user_id
                and not has_audit
            ):
                raise ForbiddenActionError(message="You do not have access to this private file.")
        elif UserType.TEACHER in roles:
            has_audit = evaluate_staff_responsibility(
                membership,
                work_division=WorkDivision.SECURITY_AUDIT,
                action="view",
                effective_user_types=roles,
            )
            if (
                stored.visibility == StoredFile.Visibility.PRIVATE
                and is_unlinked
                and stored.uploaded_by_id != membership.user_id
                and not has_audit
            ):
                raise ForbiddenActionError(message="You do not have access to this private file.")

            if stored.student_id:
                if not _scope_students_for_membership(
                    Student.objects.filter(school=request.school, id=stored.student_id), request, membership
                ).exists():
                    raise ForbiddenActionError(message="You do not have access to this student's document.")
                can_manage_students = evaluate_staff_responsibility(
                    membership,
                    work_division=WorkDivision.STUDENTS,
                    action="manage",
                    effective_user_types=roles,
                )
                if (
                    stored.is_confidential
                    and stored.uploaded_by_id != membership.user_id
                    and not (has_audit or can_manage_students)
                ):
                    raise ForbiddenActionError(message="You do not have access to this confidential document.")
            elif stored.staff_profile_id:
                is_own_staff = (
                    stored.staff_profile.user_id == membership.user_id
                    or stored.staff_profile.membership_id == membership.id
                )
                can_view_hr = evaluate_staff_responsibility(
                    membership,
                    work_division=WorkDivision.STAFF_HR,
                    action="view",
                    effective_user_types=roles,
                )
                if not (is_own_staff or can_view_hr or has_audit):
                    raise ForbiddenActionError(message="You do not have access to this staff document.")
                can_manage_hr = evaluate_staff_responsibility(
                    membership,
                    work_division=WorkDivision.STAFF_HR,
                    action="manage",
                    effective_user_types=roles,
                )
                if (
                    stored.is_confidential
                    and stored.uploaded_by_id != membership.user_id
                    and not (has_audit or can_manage_hr)
                ):
                    raise ForbiddenActionError(message="You do not have access to this confidential staff document.")
            elif stored.applicant_id:
                can_view_adm = evaluate_staff_responsibility(
                    membership,
                    work_division=WorkDivision.ADMISSIONS,
                    action="view",
                    effective_user_types=roles,
                )
                if not (can_view_adm or has_audit):
                    raise ForbiddenActionError(message="You do not have access to this applicant document.")
                can_manage_adm = evaluate_staff_responsibility(
                    membership,
                    work_division=WorkDivision.ADMISSIONS,
                    action="manage",
                    effective_user_types=roles,
                )
                if (
                    stored.is_confidential
                    and stored.uploaded_by_id != membership.user_id
                    and not (has_audit or can_manage_adm)
                ):
                    raise ForbiddenActionError(message="You do not have access to this confidential applicant document.")
            elif (
                stored.is_confidential
                and stored.uploaded_by_id != membership.user_id
                and not has_audit
            ):
                raise ForbiddenActionError(message="You do not have access to this confidential file.")
        elif UserType.STUDENT in roles:
            if is_unlinked and stored.visibility == StoredFile.Visibility.PUBLIC and not stored.is_confidential:
                pass
            elif (
                stored.student_id
                and stored.student.user_id == membership.user_id
                and not stored.is_confidential
            ):
                pass
            else:
                raise ForbiddenActionError(message="Students can only access their own non-confidential documents.")
        elif UserType.PARENT in roles:
            if is_unlinked and stored.visibility == StoredFile.Visibility.PUBLIC and not stored.is_confidential:
                pass
            elif (
                stored.student_id
                and StudentGuardianLink.objects.filter(
                    school=request.school,
                    student_id=stored.student_id,
                    guardian__user_id=membership.user_id,
                ).exists()
                and not stored.is_confidential
            ):
                pass
            else:
                raise ForbiddenActionError(
                    message="Parents can only access their linked children's non-confidential documents."
                )
        else:
            raise ForbiddenActionError(message="You do not have access to this file.")

        if stored.scan_status == StoredFile.ScanStatus.QUARANTINED:
            raise VidyaFlowError(
                message="This file has been quarantined due to security policy and cannot be downloaded.",
                code="FILE_QUARANTINED",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        if stored.scan_status != StoredFile.ScanStatus.CLEAN:
            raise VidyaFlowError(
                message="This file has not completed security scanning and cannot be downloaded.",
                code="FILE_NOT_SCANNED",
                status_code=status.HTTP_409_CONFLICT,
            )

        if not default_storage.exists(stored.storage_key):
            raise VidyaFlowError(message="Stored file object not found on disk.", code="FILE_NOT_FOUND", status_code=404)
        fh = default_storage.open(stored.storage_key, "rb")
        response = FileResponse(
            fh,
            content_type=stored.content_type,
            as_attachment=True,
            filename=stored.original_name,
        )
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class StorageQuarantineView(APIView):
    """
    Lists and manages quarantined files for security administrators and SECURITY_AUDIT (manage).
    """

    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = StoredFileSerializer

    def _assert_quarantine_manage_access(self, request, membership) -> None:
        roles = effective_roles(request)
        if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL}:
            return
        if evaluate_staff_responsibility(
            membership,
            work_division=WorkDivision.SECURITY_AUDIT,
            action="manage",
            effective_user_types=roles,
        ):
            return
        raise ForbiddenActionError(message="Only security administrators can view or manage quarantined files.")

    def get(self, request, pk=None):
        membership = resolve_user_tenant_context(request, require_school=True)
        self._assert_quarantine_manage_access(request, membership)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            StoredFile.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(scan_status=StoredFile.ScanStatus.QUARANTINED)
        )
        if pk is not None:
            stored = get_object_or_404(qs, id=pk)
            return Response({"success": True, "file": StoredFileSerializer(stored).data})

        payload = StoredFileSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request, pk=None):
        membership = resolve_user_tenant_context(request, require_school=True)
        self._assert_quarantine_manage_access(request, membership)
        if pk is None:
            raise VidyaFlowError(message="Quarantined file ID is required.", code="VALIDATION_ERROR")

        branch_id = getattr(getattr(request, "branch", None), "id", None)
        stored = get_object_or_404(
            StoredFile.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        action = (request.data.get("action") or "").strip().lower()
        if action in {"release", "rescan_and_release", "release_after_rescan"}:
            released = release_quarantined_file(stored_file=stored, actor_user_id=membership.user_id)
            return Response(
                {
                    "success": True,
                    "action": "release",
                    "file": StoredFileSerializer(released).data,
                },
                status=status.HTTP_200_OK,
            )
        if action in {"purge", "delete"}:
            purged_id = purge_quarantined_file(stored_file=stored, actor_user_id=membership.user_id)
            return Response(
                {
                    "success": True,
                    "action": "purge",
                    "purged_file_id": purged_id,
                },
                status=status.HTTP_200_OK,
            )
        raise VidyaFlowError(
            message="Invalid quarantine action. Expected 'release' or 'purge'.",
            code="VALIDATION_ERROR",
        )


class StorageReadinessStatusView(APIView):
    """
    Returns non-secret storage backend and ClamAV malware-scanner readiness.
    Restricted to authenticated institutional staff and administrators.
    """

    permission_classes = [IsInstitutionalStaffOrAdmin]
    serializer_class = StoredFileSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        payload = get_storage_and_scan_status()
        return Response({"success": True, **payload, "data": payload})


_PHOTO_SCHOOL_ID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
_PHOTO_FILENAME_RE = re.compile(r"^[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$", re.IGNORECASE)
_PHOTO_SIG_RE = re.compile(r"^[0-9a-f]{24}$")
_PHOTO_CONTENT_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def sign_private_photo_path(school_id: str, kind: str, filename: str) -> str:
    """Return a deterministic 24-hex HMAC-SHA256 signature for a private photo path."""
    msg = f"adarshflow-private-photo-v1:{school_id}:{kind}:{filename}".encode("utf-8")
    key = settings.SECRET_KEY.encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()[:24]


class PrivatePhotoView(APIView):
    """
    Serves private staff/student portrait photos strictly via HMAC-signed URLs so
    browser <img> tags render without Bearer headers while preventing unauthenticated
    enumeration, guessing, cross-school leakage, and directory traversal.
    """

    authentication_classes = []
    permission_classes = []

    def get(self, request, school_id: str, kind: str, filename: str):
        if kind not in ("staff", "students"):
            return HttpResponseForbidden("Invalid photo category.")
        if not _PHOTO_SCHOOL_ID_RE.match(school_id):
            return HttpResponseForbidden("Invalid school identifier.")
        if not _PHOTO_FILENAME_RE.match(filename) or ".." in filename:
            return HttpResponseForbidden("Invalid photo filename.")

        sig = (request.query_params.get("sig") or "").strip().lower()
        if not _PHOTO_SIG_RE.match(sig):
            return HttpResponseForbidden("Missing or invalid signature.")
        expected = sign_private_photo_path(school_id, kind, filename)
        if not hmac.compare_digest(sig, expected):
            return HttpResponseForbidden("Invalid signature.")

        base_dir = os.path.realpath(os.path.join(str(settings.MEDIA_ROOT), "private_photos", school_id))
        target = os.path.realpath(os.path.join(base_dir, kind, filename))
        if not target.startswith(base_dir + os.sep):
            return HttpResponseForbidden("Invalid path.")
        if not os.path.isfile(target):
            return HttpResponseNotFound("Photo not found.")

        ext = os.path.splitext(filename)[1].lower()
        content_type = _PHOTO_CONTENT_TYPES.get(ext, "application/octet-stream")
        response = FileResponse(open(target, "rb"), content_type=content_type)
        response["Cache-Control"] = "private, max-age=86400"
        response["X-Content-Type-Options"] = "nosniff"
        response["X-Robots-Tag"] = "noindex, nofollow"
        return response
