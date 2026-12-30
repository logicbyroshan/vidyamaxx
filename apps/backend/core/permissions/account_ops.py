"""
School Setup Roles & Accounts Operations mounted under /api/v1/permissions/accounts/:
- Bulk Login Creation (dry-run preview, inactive/pending or unusable-password reset-token accounts;
  NEVER hardcodes, returns, or logs plaintext passwords!)
- Staff Credential Update (email/phone update, unlock, active toggle, admin-initiated token reset trigger)
- Employee / Student User ID Reports (filterable JSON + formula-safe CSV export)
"""

import csv
import re

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import request_has_role, resolve_user_tenant_context
from common.validators import normalize_indian_phone
from core.campuses.models import Branch
from core.users.models import Membership, UserType
from modules.hr.models import StaffProfile
from modules.students.models import Student
from platform_services.audit.services import record_audit_event

User = get_user_model()
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _csv_safe(value) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


class IsSchoolAccountsAdmin(BasePermission):
    """Restricts bulk login provisioning, credential management & ID reports to School/Platform Admins."""

    message = "Only school or platform administrators can manage user accounts and credentials."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership or not getattr(request, "school", None):
            return False
        return request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        )


def _derive_login_status(*, user, membership) -> str:
    if user is None:
        return "unlinked"
    if membership is not None and not membership.is_active:
        return "inactive"
    if not user.is_active:
        return "pending" if not user.has_usable_password() else "inactive"
    if not user.has_usable_password():
        return "pending"
    return "active"


def _branch_id(request):
    b = getattr(request, "branch", None)
    return b.id if b else None


class EligibleAccountsListView(APIView):
    """Lists employees and/or students without linked logins (or all when include_linked=true)."""

    permission_classes = [IsSchoolAccountsAdmin]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        entity_type = str(request.query_params.get("entity_type", "all")).lower()
        include_linked = str(request.query_params.get("include_linked", "")).lower() in ("1", "true", "yes")
        branch_id = _branch_id(request)
        search = (request.query_params.get("search") or "").strip()

        results = []
        if entity_type in ("all", "employee", "employees"):
            qs = StaffProfile.objects.for_school(request.school.id).for_branch(branch_id).select_related("branch", "user")
            if not include_linked:
                qs = qs.filter(user__isnull=True)
            if search:
                qs = qs.filter(
                    Q(full_name__icontains=search)
                    | Q(employee_code__icontains=search)
                    | Q(email__icontains=search)
                )
            for s in qs.order_by("employee_code")[:200]:
                results.append(
                    {
                        "entity_type": "employee",
                        "record_id": str(s.id),
                        "identifier": s.employee_code,
                        "full_name": s.full_name,
                        "email": s.email,
                        "phone": s.phone,
                        "branch_name": s.branch.name if s.branch_id else "",
                        "class_or_dept": s.department_name,
                        "has_login": bool(s.user_id),
                        "erp_id": s.user.erp_id if s.user_id else "",
                    }
                )

        if entity_type in ("all", "student", "students"):
            qs = Student.objects.for_school(request.school.id).for_branch(branch_id).select_related("branch", "user")
            if not include_linked:
                qs = qs.filter(user__isnull=True)
            if search:
                qs = qs.filter(
                    Q(full_name__icontains=search)
                    | Q(admission_number__icontains=search)
                    | Q(guardian_email__icontains=search)
                )
            for stu in qs.order_by("admission_number")[:200]:
                results.append(
                    {
                        "entity_type": "student",
                        "record_id": str(stu.id),
                        "identifier": stu.admission_number,
                        "full_name": stu.full_name,
                        "email": stu.guardian_email,
                        "phone": stu.guardian_phone,
                        "branch_name": stu.branch.name if stu.branch_id else "",
                        "class_or_dept": stu.class_section_label,
                        "has_login": bool(stu.user_id),
                        "erp_id": stu.user.erp_id if stu.user_id else "",
                    }
                )

        return Response({"success": True, "results": results, "count": len(results)})


class BulkLoginRowSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False)
    identifier = serializers.CharField(max_length=60, required=False, allow_blank=True)
    email = serializers.CharField(max_length=254, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=25, required=False, allow_blank=True)


class BulkLoginCreateSerializer(serializers.Serializer):
    entity_type = serializers.ChoiceField(choices=["employee", "student"])
    ids = serializers.ListField(child=serializers.UUIDField(), required=False, default=list)
    rows = BulkLoginRowSerializer(many=True, required=False, default=list)
    dry_run = serializers.BooleanField(required=False, default=True)


class BulkLoginCreateView(APIView):
    """
    Creates pending login accounts (is_active=False + unusable password + reset token trigger metadata).
    NEVER accepts, generates, stores, returns, or logs plaintext passwords.
    """

    permission_classes = [IsSchoolAccountsAdmin]
    serializer_class = BulkLoginCreateSerializer

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        # Reject any attempt to supply plaintext passwords
        if "password" in request.data or "default_password" in request.data:
            return Response(
                {
                    "success": False,
                    "code": "PLAINTEXT_PASSWORD_NOT_ALLOWED",
                    "message": "Bulk login creation uses pending reset-token accounts only; plaintext passwords are not permitted.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = BulkLoginCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        entity_type = d["entity_type"]
        dry_run = d["dry_run"]
        ids = d.get("ids") or []
        custom_rows = d.get("rows") or []

        if not ids and not custom_rows:
            return Response(
                {
                    "success": False,
                    "code": "TARGETS_REQUIRED",
                    "message": "Provide 'ids' or 'rows' to preview or create login accounts.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        targets = []
        if entity_type == "employee":
            model_cls = StaffProfile
            role_type = UserType.TEACHER
            id_field = "employee_code"
        else:
            model_cls = Student
            role_type = UserType.STUDENT
            id_field = "admission_number"

        if ids:
            records_by_id = {
                str(obj.id): obj
                for obj in model_cls.objects.for_school(request.school.id)
                .select_related("user", "branch")
                .filter(id__in=ids)
            }
            for uid in ids:
                rec = records_by_id.get(str(uid))
                targets.append((str(uid), rec, {}))
        else:
            for item in custom_rows:
                rec = None
                if item.get("id"):
                    rec = (
                        model_cls.objects.for_school(request.school.id)
                        .select_related("user", "branch")
                        .filter(id=item["id"])
                        .first()
                    )
                elif item.get("identifier"):
                    rec = (
                        model_cls.objects.for_school(request.school.id)
                        .select_related("user", "branch")
                        .filter(**{f"{id_field}__iexact": item["identifier"].strip()})
                        .first()
                    )
                targets.append((str(item.get("id") or item.get("identifier") or ""), rec, item))

        seen_emails: set[str] = set()
        seen_phones: set[str] = set()
        preview_rows = []
        created_count = 0
        skipped_count = 0
        error_count = 0

        for ref, rec, overrides in targets:
            if rec is None:
                error_count += 1
                preview_rows.append(
                    {
                        "ref": ref,
                        "status": "error",
                        "errors": [f"{entity_type.title()} record not found in active school."],
                    }
                )
                continue

            identifier = getattr(rec, id_field)
            if rec.user_id is not None:
                skipped_count += 1
                preview_rows.append(
                    {
                        "record_id": str(rec.id),
                        "identifier": identifier,
                        "full_name": rec.full_name,
                        "status": "skipped",
                        "erp_id": rec.user.erp_id,
                        "reason": "Login account already linked.",
                    }
                )
                continue

            raw_email = (overrides.get("email") or (rec.email if entity_type == "employee" else rec.guardian_email) or "").strip().lower()
            raw_phone = (overrides.get("phone") or (rec.phone if entity_type == "employee" else rec.guardian_phone) or "").strip()

            errs = []
            clean_email = None
            if raw_email:
                if not _EMAIL_RE.match(raw_email):
                    errs.append(f"Invalid email '{raw_email}'.")
                elif raw_email in seen_emails:
                    errs.append(f"Duplicate email '{raw_email}' in request batch.")
                elif User.objects.filter(email=raw_email).exists():
                    errs.append(f"Email '{raw_email}' is already registered to another user.")
                else:
                    clean_email = raw_email

            clean_phone = None
            if raw_phone:
                try:
                    normalized_phone = normalize_indian_phone(raw_phone)
                except Exception:
                    normalized_phone = raw_phone
                if normalized_phone in seen_phones:
                    errs.append(f"Duplicate phone '{raw_phone}' in request batch.")
                elif User.objects.filter(phone=normalized_phone).exists():
                    errs.append(f"Phone '{raw_phone}' is already registered to another user.")
                else:
                    clean_phone = normalized_phone

            if errs:
                error_count += 1
                preview_rows.append(
                    {
                        "record_id": str(rec.id),
                        "identifier": identifier,
                        "full_name": rec.full_name,
                        "status": "error",
                        "errors": errs,
                    }
                )
                continue

            if clean_email:
                seen_emails.add(clean_email)
            if clean_phone:
                seen_phones.add(clean_phone)

            if dry_run:
                preview_rows.append(
                    {
                        "record_id": str(rec.id),
                        "identifier": identifier,
                        "full_name": rec.full_name,
                        "email": clean_email or "",
                        "phone": clean_phone or "",
                        "status": "will_create",
                        "activation_mode": "pending_reset_token",
                        "account_active": False,
                        "has_usable_password": False,
                    }
                )
                continue

            try:
                with transaction.atomic():
                    user = User.objects.create_user(
                        email=clean_email,
                        phone=clean_phone,
                        password=None,  # sets unusable password
                        full_name=rec.full_name,
                        is_active=False,  # pending activation until token reset completed
                        is_verified=False,
                    )
                    mem, _ = Membership.objects.get_or_create(
                        user=user,
                        tenant=request.school.tenant,
                        school=request.school,
                        user_type=role_type,
                        defaults={
                            "default_branch": rec.branch or getattr(request, "branch", None),
                            "is_active": True,
                            "preferences_json": {
                                "activation_mode": "pending_reset_token",
                            },
                        },
                    )
                    rec.user = user
                    if entity_type == "employee":
                        rec.membership = mem
                        rec.save(update_fields=["user", "membership", "updated_at"])
                    else:
                        rec.save(update_fields=["user", "updated_at"])

                    created_count += 1
                    preview_rows.append(
                        {
                            "record_id": str(rec.id),
                            "identifier": identifier,
                            "full_name": rec.full_name,
                            "user_id": str(user.id),
                            "erp_id": user.erp_id,
                            "username": user.username,
                            "email": user.email or "",
                            "status": "created",
                            "activation_mode": "pending_reset_token",
                            "account_active": False,
                            "has_usable_password": False,
                            "reset_token_issued": False,
                        }
                    )
            except IntegrityError:
                error_count += 1
                preview_rows.append(
                    {
                        "record_id": str(rec.id),
                        "identifier": identifier,
                        "full_name": rec.full_name,
                        "status": "error",
                        "errors": ["A matching account already exists."],
                    }
                )

        if not dry_run:
            record_audit_event(
                school_id=request.school.id,
                tenant_id=request.school.tenant_id,
                actor_user_id=membership.user_id,
                actor_name=membership.user.full_name,
                actor_role_label=membership.user_type,
                category="Security",
                action="BULK_LOGIN_CREATED",
                target_type=entity_type,
                target_id=str(request.school.id),
                metadata={
                    "created_count": created_count,
                    "skipped_count": skipped_count,
                    "error_count": error_count,
                    "activation_mode": "pending_reset_token",
                },
            )

        return Response(
            {
                "success": True,
                "entity_type": entity_type,
                "dry_run": dry_run,
                "total": len(targets),
                "created_count": created_count,
                "skipped_count": skipped_count,
                "error_count": error_count,
                "rows": preview_rows,
            },
            status=status.HTTP_200_OK if dry_run else status.HTTP_201_CREATED,
        )


class StaffCredentialListView(APIView):
    """Lists staff profiles and their credential/login metadata (never passwords or hashes)."""

    permission_classes = [IsSchoolAccountsAdmin]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = (
            StaffProfile.objects.for_school(request.school.id)
            .for_branch(_branch_id(request))
            .select_related("user", "membership", "branch")
            .order_by("employee_code")
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(employee_code__icontains=search)
                | Q(email__icontains=search)
                | Q(user__erp_id__icontains=search)
                | Q(user__username__icontains=search)
            )
        rows = []
        for s in qs[:300]:
            u = s.user
            mem = s.membership
            prefs = (mem.preferences_json if mem and isinstance(mem.preferences_json, dict) else {})
            rows.append(
                {
                    "staff_id": str(s.id),
                    "employee_code": s.employee_code,
                    "full_name": s.full_name,
                    "department_name": s.department_name,
                    "designation_title": s.designation_title,
                    "branch_name": s.branch.name if s.branch_id else "",
                    "user_id": str(u.id) if u else None,
                    "erp_id": u.erp_id if u else "",
                    "username": u.username if u else "",
                    "email": (u.email if u else s.email) or "",
                    "phone": (u.phone if u else s.phone) or "",
                    "is_active": bool(u.is_active) if u else False,
                    "membership_active": bool(mem.is_active) if mem else False,
                    "has_usable_password": bool(u.has_usable_password()) if u else False,
                    "password_changed_at": u.password_changed_at.isoformat() if (u and u.password_changed_at) else None,
                    "reset_requested_at": prefs.get("reset_requested_at"),
                    "is_locked": bool(prefs.get("is_locked", False)),
                    "login_status": _derive_login_status(user=u, membership=mem),
                }
            )
        return Response({"success": True, "results": rows, "count": len(rows)})


class StaffCredentialUpdateSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    phone = serializers.CharField(max_length=25, required=False, allow_blank=True, allow_null=True)
    is_active = serializers.BooleanField(required=False)
    unlock = serializers.BooleanField(required=False, default=False)
    trigger_password_reset = serializers.BooleanField(required=False, default=False)


class StaffCredentialUpdateView(APIView):
    """
    Admin-initiated credential maintenance for a staff member's linked account:
    - Update login email / phone
    - Toggle active / inactive status
    - Unlock account
    - Trigger token-based password reset (invalidates usable password; NO plaintext password storage/logging)
    """

    permission_classes = [IsSchoolAccountsAdmin]
    serializer_class = StaffCredentialUpdateSerializer

    def post(self, request, staff_id):
        actor_membership = resolve_user_tenant_context(request, require_school=True)
        if "password" in request.data or "new_password" in request.data:
            return Response(
                {
                    "success": False,
                    "code": "PLAINTEXT_PASSWORD_NOT_ALLOWED",
                    "message": "Plaintext password updates are disabled. Use trigger_password_reset=true for token-based resets.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        staff = get_object_or_404(
            StaffProfile.objects.for_school(request.school.id).select_related("user", "membership"),
            id=staff_id,
        )
        if not staff.user_id:
            return Response(
                {
                    "success": False,
                    "code": "NO_LINKED_ACCOUNT",
                    "message": "This staff member does not have a linked login account yet. Use Bulk Login Creation first.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = StaffCredentialUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        user = staff.user
        mem = Membership.objects.filter(
            user=user, school=request.school, pk=staff.membership_id
        ).first() if staff.membership_id else Membership.objects.filter(
            user=user, school=request.school
        ).first()
        other_memberships = Membership.objects.filter(user=user).exclude(
            pk=getattr(mem, "pk", None)
        )
        changes_identity = "is_active" in d or "email" in d or "phone" in d
        if changes_identity and (mem is None or other_memberships.exists()):
            return Response(
                {
                    "success": False,
                    "code": "SHARED_ACCOUNT_IDENTITY",
                    "message": "Global login details must be managed through the shared account's verified profile.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        changed_actions = []

        if "email" in d:
            new_email = (d.get("email") or "").strip().lower() or None
            if new_email and User.objects.filter(email=new_email).exclude(pk=user.pk).exists():
                return Response(
                    {
                        "success": False,
                        "code": "EMAIL_TAKEN",
                        "message": f"Email '{new_email}' is already assigned to another account.",
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            user.email = new_email
            staff.email = new_email or ""
            changed_actions.append("email_updated")

        if "phone" in d:
            raw_phone = (d.get("phone") or "").strip()
            new_phone = None
            if raw_phone:
                try:
                    new_phone = normalize_indian_phone(raw_phone)
                except Exception:
                    new_phone = raw_phone
                if User.objects.filter(phone=new_phone).exclude(pk=user.pk).exists():
                    return Response(
                        {
                            "success": False,
                            "code": "PHONE_TAKEN",
                            "message": f"Phone '{raw_phone}' is already assigned to another account.",
                        },
                        status=status.HTTP_409_CONFLICT,
                    )
            user.phone = new_phone
            staff.phone = new_phone or ""
            changed_actions.append("phone_updated")

        if "is_active" in d:
            target_active = bool(d["is_active"])
            user.is_active = target_active
            if mem:
                mem.is_active = target_active
                mem.deactivated_at = None if target_active else timezone.now()
            changed_actions.append("activated" if target_active else "deactivated")

        prefs = dict(mem.preferences_json) if (mem and isinstance(mem.preferences_json, dict)) else {}
        if d.get("unlock"):
            prefs["is_locked"] = False
            prefs["failed_attempts"] = 0
            prefs["unlocked_at"] = timezone.now().isoformat()
            changed_actions.append("unlocked")

        reset_triggered = False
        reset_requested_at = None
        if d.get("trigger_password_reset"):
            return Response(
                {
                    "success": False,
                    "code": "USE_VERIFIED_PASSWORD_RECOVERY",
                    "message": "Use the verified Forgot Password flow to reset this account.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            user.save()
            staff.updated_by_id = actor_membership.user_id
            staff.save(update_fields=["email", "phone", "updated_by_id", "updated_at"])
            if mem:
                mem.preferences_json = prefs
                mem.save(update_fields=["is_active", "deactivated_at", "preferences_json", "updated_at"])

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=actor_membership.user_id,
            actor_name=actor_membership.user.full_name,
            actor_role_label=actor_membership.user_type,
            category="Security",
            action="STAFF_CREDENTIAL_UPDATED",
            target_type="StaffProfile",
            target_id=str(staff.id),
            metadata={
                "employee_code": staff.employee_code,
                "actions": changed_actions,
                "reset_triggered": reset_triggered,
            },
        )

        return Response(
            {
                "success": True,
                "staff_id": str(staff.id),
                "user_id": str(user.id),
                "erp_id": user.erp_id,
                "username": user.username,
                "email": user.email or "",
                "phone": user.phone or "",
                "is_active": user.is_active,
                "has_usable_password": user.has_usable_password(),
                "is_locked": bool(prefs.get("is_locked", False)),
                "reset_triggered": reset_triggered,
                "reset_requested_at": reset_requested_at,
                "actions": changed_actions,
                "login_status": _derive_login_status(user=user, membership=mem),
            }
        )


class UserIdReportView(APIView):
    """Filterable Employee / Student User ID Report with optional CSV export."""

    permission_classes = [IsSchoolAccountsAdmin]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        entity_type = str(request.query_params.get("entity_type", "all")).lower()
        login_status_filter = str(request.query_params.get("login_status", "all")).lower()
        role_filter = str(request.query_params.get("role", "")).strip().upper()
        class_filter = str(request.query_params.get("class_label", "")).strip()
        search = (request.query_params.get("search") or "").strip().lower()
        export_format = str(
            request.query_params.get("export")
            or request.query_params.get("format")
            or "json"
        ).lower()

        branch_id = _branch_id(request)
        explicit_branch_id = request.query_params.get("branch_id")
        if explicit_branch_id:
            branch_obj = Branch.objects.filter(school=request.school, id=explicit_branch_id).first()
            if not branch_obj:
                return Response(
                    {"success": False, "code": "INVALID_BRANCH", "message": "Branch not found in active school."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            branch_id = branch_obj.id

        rows = []

        if entity_type in ("all", "employee", "employees"):
            qs = (
                StaffProfile.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .select_related("user", "membership", "branch")
                .order_by("employee_code")
            )
            for s in qs:
                u = s.user
                mem = s.membership
                role_label = mem.user_type if mem else UserType.TEACHER
                st = _derive_login_status(user=u, membership=mem)
                rows.append(
                    {
                        "entity_type": "employee",
                        "record_id": str(s.id),
                        "identifier": s.employee_code,
                        "full_name": s.full_name,
                        "role": role_label,
                        "branch_name": s.branch.name if s.branch_id else "",
                        "class_or_dept": s.department_name,
                        "user_id": str(u.id) if u else "",
                        "erp_id": u.erp_id if u else "",
                        "username": u.username if u else "",
                        "email": (u.email if u else s.email) or "",
                        "login_status": st,
                        "is_active": bool(u.is_active) if u else False,
                        "has_usable_password": bool(u.has_usable_password()) if u else False,
                    }
                )

        if entity_type in ("all", "student", "students"):
            qs = (
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .select_related("user", "branch")
                .order_by("admission_number")
            )
            if class_filter:
                qs = qs.filter(class_section_label__icontains=class_filter)
            mem_by_user_id = {
                m.user_id: m
                for m in Membership.objects.filter(
                    school=request.school, user_type=UserType.STUDENT
                )
            }
            for stu in qs:
                u = stu.user
                mem = mem_by_user_id.get(stu.user_id) if stu.user_id else None
                st = _derive_login_status(user=u, membership=mem)
                rows.append(
                    {
                        "entity_type": "student",
                        "record_id": str(stu.id),
                        "identifier": stu.admission_number,
                        "full_name": stu.full_name,
                        "role": UserType.STUDENT,
                        "branch_name": stu.branch.name if stu.branch_id else "",
                        "class_or_dept": stu.class_section_label,
                        "user_id": str(u.id) if u else "",
                        "erp_id": u.erp_id if u else "",
                        "username": u.username if u else "",
                        "email": (u.email if u else stu.guardian_email) or "",
                        "login_status": st,
                        "is_active": bool(u.is_active) if u else False,
                        "has_usable_password": bool(u.has_usable_password()) if u else False,
                    }
                )

        # Apply in-memory filters for consistency across employees & students
        filtered = []
        for r in rows:
            if login_status_filter != "all" and r["login_status"] != login_status_filter:
                continue
            if role_filter and r["role"].upper() != role_filter:
                continue
            if search:
                haystack = " ".join(
                    [r["full_name"], r["identifier"], r["erp_id"], r["username"], r["email"], r["class_or_dept"]]
                ).lower()
                if search not in haystack:
                    continue
            filtered.append(r)

        if export_format == "csv":
            response = HttpResponse(content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = 'attachment; filename="user-id-report.csv"'
            writer = csv.writer(response)
            writer.writerow(
                [
                    "Entity Type",
                    "Identifier",
                    "Full Name",
                    "Role",
                    "Branch",
                    "Class / Department",
                    "ERP ID",
                    "Username",
                    "Email",
                    "Login Status",
                ]
            )
            for r in filtered:
                writer.writerow(
                    [
                        _csv_safe(r["entity_type"]),
                        _csv_safe(r["identifier"]),
                        _csv_safe(r["full_name"]),
                        _csv_safe(r["role"]),
                        _csv_safe(r["branch_name"]),
                        _csv_safe(r["class_or_dept"]),
                        _csv_safe(r["erp_id"]),
                        _csv_safe(r["username"]),
                        _csv_safe(r["email"]),
                        _csv_safe(r["login_status"]),
                    ]
                )
            return response

        return Response(
            {
                "success": True,
                "results": filtered,
                "count": len(filtered),
                "summary": {
                    "total": len(filtered),
                    "active": sum(1 for r in filtered if r["login_status"] == "active"),
                    "pending": sum(1 for r in filtered if r["login_status"] == "pending"),
                    "inactive": sum(1 for r in filtered if r["login_status"] == "inactive"),
                    "unlinked": sum(1 for r in filtered if r["login_status"] == "unlinked"),
                },
            }
        )
