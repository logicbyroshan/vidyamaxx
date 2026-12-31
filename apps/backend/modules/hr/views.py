from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError, VidyaFlowError
from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    evaluate_staff_responsibility,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from platform_services.storage.models import StoredFile
from platform_services.storage.services import (
    FileQuarantinedError,
    get_secure_download_info,
    quarantined_response_payload,
    raise_storage_validation_error,
    store_uploaded_file,
)
from .models import (
    PayrollRun,
    Payslip,
    PayslipLineItem,
    StaffDossierFieldConfig,
    StaffLifecycleEvent,
    StaffProfile,
)
from .services import (
    add_payslip_line_item,
    add_payslip_to_run,
    add_staff_history_event,
    create_payroll_run,
    create_staff_member,
    delete_draft_payroll_run,
    delete_payslip_line_item,
    finalize_payroll_run,
    record_staff_exit,
    update_payslip,
)


class StaffProfileSerializer(serializers.ModelSerializer):
    shift_name = serializers.SerializerMethodField()
    salary_type_name = serializers.SerializerMethodField()

    class Meta:
        model = StaffProfile
        fields = [
            "id",
            "user_id",
            "membership_id",
            "employee_code",
            "full_name",
            "avatar_url",
            "designation_title",
            "department_name",
            "primary_subject",
            "secondary_subject",
            "qualification",
            "experience_years",
            "joining_date",
            "phone",
            "email",
            "class_mentor_label",
            "room_number",
            "weekly_periods_load",
            "max_weekly_periods",
            "employment_status",
            "exit_type",
            "resignation_date",
            "last_working_day",
            "exit_reason",
            "clearance_status",
            "exit_remarks",
            "exited_at",
            "base_salary_inr",
            "bank_account_masked",
            "bank_name",
            "bank_ifsc",
            "shift",
            "shift_name",
            "salary_type",
            "salary_type_name",
            "assigned_classes_json",
            "custom_fields_json",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "user_id",
            "membership_id",
            "exit_type",
            "resignation_date",
            "last_working_day",
            "exit_reason",
            "clearance_status",
            "exit_remarks",
            "exited_at",
            "shift_name",
            "salary_type_name",
            "created_at",
        ]

    def get_shift_name(self, obj):
        return obj.shift.name if obj.shift_id else ""

    def get_salary_type_name(self, obj):
        return obj.salary_type.name if obj.salary_type_id else ""


class StaffLifecycleEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffLifecycleEvent
        fields = [
            "id",
            "event_type",
            "title",
            "remarks",
            "effective_date",
            "metadata_json",
            "created_at",
        ]


class StaffHistoryCreateSerializer(serializers.Serializer):
    event_type = serializers.ChoiceField(
        choices=[
            StaffLifecycleEvent.EventType.REMARK,
            StaffLifecycleEvent.EventType.PROMOTION,
            StaffLifecycleEvent.EventType.TRANSFER,
        ],
        default=StaffLifecycleEvent.EventType.REMARK,
    )
    title = serializers.CharField(max_length=180, required=False, allow_blank=True, default="")
    remarks = serializers.CharField(max_length=2000)
    effective_date = serializers.DateField(required=False, allow_null=True)

    def validate_remarks(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Remarks text is required.")
        return cleaned


class StaffExitSerializer(serializers.Serializer):
    exit_type = serializers.ChoiceField(choices=StaffProfile.ExitType.choices)
    resignation_date = serializers.DateField(required=False, allow_null=True)
    last_working_day = serializers.DateField(required=False, allow_null=True)
    exit_reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000)
    clearance_status = serializers.ChoiceField(
        choices=StaffProfile.ClearanceStatus.choices,
        default=StaffProfile.ClearanceStatus.PENDING,
    )
    exit_remarks = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000)
    employment_status = serializers.ChoiceField(
        choices=[
            StaffProfile.EmploymentStatus.RESIGNED,
            StaffProfile.EmploymentStatus.EXITED,
        ],
        required=False,
        allow_null=True,
    )
    deactivate_access = serializers.BooleanField(required=False, default=True)


class StaffDossierFieldSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffDossierFieldConfig
        fields = ["id", "field_key", "label", "category", "field_type", "is_visible", "is_custom"]
        read_only_fields = ["id"]


class StaffListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR
    serializer_class = StaffProfileSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    @extend_schema(operation_id="v1_staff_list")
    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            StaffProfile.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("shift", "salary_type")
        )
        dept = request.query_params.get("department")
        if dept:
            qs = qs.filter(department_name__iexact=dept)
        search = request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(employee_code__icontains=search)
                | Q(primary_subject__icontains=search)
            )
        roles = effective_roles(request)
        can_view_payroll = evaluate_staff_responsibility(
            membership, work_division=WorkDivision.STAFF_HR, action="view", effective_user_types=roles
        ) or evaluate_staff_responsibility(
            membership, work_division=WorkDivision.FEES_FINANCE, action="view", effective_user_types=roles
        )

        def _redact(items):
            if not can_view_payroll:
                for item in items:
                    item["base_salary_inr"] = None
                    item["bank_account_masked"] = ""
            return items

        from common.pagination import paginate_api_queryset
        return paginate_api_queryset(
            request,
            qs,
            StaffProfileSerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=200,
            post_process=_redact,
        )

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = StaffProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        staff = create_staff_member(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            validated_data=serializer.validated_data,
        )
        payload = StaffProfileSerializer(staff).data
        return Response(
            {"success": True, "data": payload, "staff": payload},
            status=status.HTTP_201_CREATED,
        )


class StaffDetailView(APIView):
    work_division = WorkDivision.STAFF_HR
    serializer_class = StaffProfileSerializer
    permission_classes = [HasWorkDivisionAccess]

    def _get_staff(self, request, pk):
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        return get_object_or_404(
            StaffProfile.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("shift", "salary_type"),
            id=pk,
        )

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        staff = self._get_staff(request, pk)
        payload = StaffProfileSerializer(staff).data
        return Response({"success": True, "data": payload, "staff": payload})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        staff = self._get_staff(request, pk)
        serializer = StaffProfileSerializer(staff, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        staff = serializer.save(updated_by_id=membership.user_id)
        payload = StaffProfileSerializer(staff).data
        return Response({"success": True, "data": payload, "staff": payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        staff = self._get_staff(request, pk)
        staff.soft_delete(by_user_id=membership.user_id)
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}}, status=status.HTTP_200_OK)


class StaffExitView(APIView):
    work_division = WorkDivision.STAFF_HR
    required_action = "manage"
    serializer_class = StaffExitSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(
            StaffProfile.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        serializer = StaffExitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        updated = record_staff_exit(
            staff=staff,
            actor_membership=membership,
            exit_type=d["exit_type"],
            resignation_date=d.get("resignation_date"),
            last_working_day=d.get("last_working_day"),
            exit_reason=d.get("exit_reason", ""),
            clearance_status=d.get("clearance_status", StaffProfile.ClearanceStatus.PENDING),
            exit_remarks=d.get("exit_remarks", ""),
            employment_status=d.get("employment_status"),
            deactivate_access=d.get("deactivate_access", True),
        )
        payload = StaffProfileSerializer(updated).data
        return Response({"success": True, "data": payload, "staff": payload}, status=status.HTTP_200_OK)


def _assert_staff_read_access(request, membership, staff: StaffProfile) -> bool:
    roles = effective_roles(request)
    if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL}:
        return True
    if evaluate_staff_responsibility(
        membership, work_division=WorkDivision.STAFF_HR, action="view", effective_user_types=roles
    ):
        return False
    if staff.user_id == membership.user_id or staff.membership_id == membership.id:
        return False
    raise ForbiddenActionError(message="You do not have permission to access this staff member's records.")


class StaffHistoryView(APIView):
    work_division = WorkDivision.STAFF_HR
    serializer_class = StaffLifecycleEventSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(
            StaffProfile.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        _assert_staff_read_access(request, membership, staff)
        events_qs = staff.lifecycle_events.all().order_by("-created_at")
        total_count = events_qs.count()
        limit_param = request.query_params.get("limit")
        offset_param = request.query_params.get("offset")
        try:
            limit = int(limit_param) if limit_param is not None else 100
        except (TypeError, ValueError):
            limit = 100
        limit = max(1, min(limit, 200))
        try:
            offset = int(offset_param) if offset_param is not None else 0
        except (TypeError, ValueError):
            offset = 0
        offset = max(0, offset)
        events_qs = events_qs[offset : offset + limit]
        payload = StaffLifecycleEventSerializer(events_qs, many=True).data
        return Response(
            {
                "success": True,
                "staff_id": str(staff.id),
                "count": total_count,
                "data": payload,
                "results": payload,
                "events": payload,
            }
        )

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(
            StaffProfile.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        serializer = StaffHistoryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        event = add_staff_history_event(
            staff=staff,
            event_type=d["event_type"],
            title=d.get("title", ""),
            remarks=d["remarks"],
            effective_date=d.get("effective_date"),
            actor_membership=membership,
        )
        payload = StaffLifecycleEventSerializer(event).data
        return Response({"success": True, "data": payload, "event": payload}, status=status.HTTP_201_CREATED)


def _serialize_staff_doc(sf: StoredFile) -> dict:
    return {
        "id": str(sf.id),
        "original_name": sf.original_name,
        "title": sf.title or sf.original_name,
        "document_category": sf.document_category or sf.category,
        "category": sf.category,
        "visibility": sf.visibility,
        "is_confidential": sf.is_confidential,
        "content_type": sf.content_type,
        "size_bytes": sf.size_bytes,
        "staff_profile_id": str(sf.staff_profile_id) if sf.staff_profile_id else None,
        "branch_id": str(sf.branch_id) if sf.branch_id else None,
        "uploaded_by_id": str(sf.uploaded_by_id) if sf.uploaded_by_id else None,
        "created_at": sf.created_at,
        "download": get_secure_download_info(sf),
    }


class StaffDocumentListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR
    parser_classes = [MultiPartParser, FormParser]

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(
            StaffProfile.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        is_admin_or_exec = _assert_staff_read_access(request, membership, staff)
        docs_qs = (
            StoredFile.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(staff_profile=staff)
            .exclude(scan_status=StoredFile.ScanStatus.QUARANTINED)
        )
        if not is_admin_or_exec:
            roles = effective_roles(request)
            can_conf = evaluate_staff_responsibility(
                membership, work_division=WorkDivision.STAFF_HR, action="manage", effective_user_types=roles
            ) or evaluate_staff_responsibility(
                membership, work_division=WorkDivision.SECURITY_AUDIT, action="view", effective_user_types=roles
            )
            if not can_conf:
                docs_qs = docs_qs.filter(Q(is_confidential=False) | Q(uploaded_by_id=membership.user_id))
        payload = [_serialize_staff_doc(sf) for sf in docs_qs[:200]]
        return Response({"success": True, "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        staff = get_object_or_404(
            StaffProfile.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        uploaded = request.FILES.get("file")
        if not uploaded:
            raise VidyaFlowError(message="No file provided in `file` field.", code="FILE_MISSING")

        category = request.data.get("category", StoredFile.Category.DOCUMENT)
        requested_visibility = request.data.get("visibility")
        if category not in StoredFile.Category.values:
            raise VidyaFlowError(message="Invalid file category.", code="VALIDATION_ERROR")

        title = (request.data.get("title") or uploaded.name or "Staff Document").strip()[:255]
        doc_category = (request.data.get("document_category") or category).strip()[:80]
        is_confidential = str(request.data.get("is_confidential", "false")).lower() in ("1", "true", "yes")

        try:
            stored = store_uploaded_file(
                uploaded_file=uploaded,
                school=request.school,
                branch=staff.branch or branch,
                uploaded_by_id=membership.user_id,
                category=category,
                visibility=requested_visibility,
                is_confidential=is_confidential,
                title=title,
                document_category=doc_category,
                staff_profile=staff,
            )
        except DjangoValidationError as exc:
            raise_storage_validation_error(exc)
        except FileQuarantinedError as exc:
            return Response(quarantined_response_payload(exc), status=status.HTTP_422_UNPROCESSABLE_ENTITY)

        add_staff_history_event(
            staff=staff,
            event_type=StaffLifecycleEvent.EventType.DOCUMENT_UPLOADED,
            title=f"Document Uploaded: {title}",
            remarks=f"Category: {doc_category}",
            actor_membership=membership,
        )

        payload = _serialize_staff_doc(stored)
        return Response({"success": True, "data": payload, "file": payload}, status=status.HTTP_201_CREATED)


class MyStaffProfilePayslipsView(APIView):
    """
    Strictly self-scoped profile and released payslip view for the authenticated staff member.
    Never accepts staff_id overrides and never exposes draft runs or other employees' records.
    """

    permission_classes = [IsInstitutionalStaffOrAdmin]

    @extend_schema(operation_id="v1_staff_my_profile")
    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        staff_qs = StaffProfile.objects.for_school(request.school.id).select_related(
            "school", "branch", "shift", "salary_type"
        )
        staff = (
            staff_qs.filter(Q(membership_id=membership.id) | Q(user_id=request.user.id))
            .order_by("-created_at")
            .first()
        )
        if staff is None and request.user.email:
            staff = staff_qs.filter(
                user__isnull=True,
                membership__isnull=True,
                email__iexact=request.user.email,
            ).first()

        if staff is None:
            return Response(
                {
                    "success": True,
                    "data": {
                        "staff_profile": None,
                        "payslips": [],
                    },
                    "staff_profile": None,
                    "payslips": [],
                }
            )

        staff_data = StaffProfileSerializer(staff).data
        staff_data["school_name"] = staff.school.name if staff.school else ""
        staff_data["school_short_code"] = getattr(staff.school, "short_code", "") if staff.school else ""
        staff_data["branch_name"] = staff.branch.name if staff.branch else ""
        staff_data["branch_code"] = staff.branch.code if staff.branch else ""
        staff_data["branch_city"] = staff.branch.city if staff.branch else ""

        payslips_qs = (
            Payslip.objects.for_school(request.school.id)
            .filter(
                staff_id=staff.id,
                status=Payslip.Status.FINALIZED,
                payroll_run__status=PayrollRun.Status.FINALIZED,
            )
            .select_related("payroll_run", "school", "branch")
            .prefetch_related("line_items")
            .order_by("-payroll_run__period_year", "-payroll_run__period_month", "-created_at")
        )
        payslips_data = PayslipSerializer(payslips_qs, many=True).data

        payload = {
            "staff_profile": staff_data,
            "payslips": payslips_data,
        }
        return Response({"success": True, "data": payload, **payload})


class StaffDossierFieldListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR
    serializer_class = StaffDossierFieldSerializer

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    @extend_schema(operation_id="v1_staff_dossier_fields_list")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = StaffDossierFieldConfig.objects.for_school(request.school.id)[:200]
        payload = StaffDossierFieldSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = StaffDossierFieldSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        field_cfg = serializer.save(school=request.school, created_by_id=membership.user_id)
        payload = StaffDossierFieldSerializer(field_cfg).data
        return Response(
            {"success": True, "data": payload, "field": payload},
            status=status.HTTP_201_CREATED,
        )


# ─── Payroll Ledger (School Admin Only, School & Branch Scoped) ──────────────


class IsSchoolAdminOnly(BasePermission):
    """
    Requires an active SCHOOL_ADMIN, PRINCIPAL, or SCHOOL_EXECUTIVE membership for the active school context.
    Restricted SCHOOL_EXECUTIVE accounts fail closed unless explicitly granted the `payroll` module
    and the action required by the view/HTTP method.
    """

    message = "Only School Administrators and authorized Executives can access payroll ledger endpoints."

    METHOD_ACTION_MAP = {
        "GET": "view",
        "HEAD": "view",
        "OPTIONS": "view",
        "POST": "create",
        "PUT": "edit",
        "PATCH": "edit",
        "DELETE": "delete",
    }

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership:
            return False
        roles = effective_roles(request)
        if roles & {UserType.SCHOOL_ADMIN, UserType.PRINCIPAL}:
            return True
        if UserType.SCHOOL_EXECUTIVE not in roles:
            return False

        from core.permissions.executive_views import executive_access_allows, get_executive_access
        from core.users.models import Membership as MembershipModel

        exec_mem = (
            membership
            if membership.user_type == UserType.SCHOOL_EXECUTIVE
            else MembershipModel.objects.filter(
                user_id=membership.user_id,
                school_id=request.school.id,
                user_type=UserType.SCHOOL_EXECUTIVE,
                is_active=True,
            ).first()
        )
        if exec_mem is None:
            return False
        access = get_executive_access(request.school.id, exec_mem)
        required_action = getattr(view, "required_action", None) or self.METHOD_ACTION_MAP.get(request.method, "view")
        return executive_access_allows(access, "payroll", required_action)


def _scope_payroll_queryset(queryset, request):
    qs = queryset.for_school(request.school.id)
    branch = getattr(request, "branch", None)
    if branch is not None:
        return qs.filter(branch=branch)
    return qs.filter(branch__isnull=True)


class PayslipLineItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayslipLineItem
        fields = [
            "id",
            "payslip_id",
            "item_type",
            "label",
            "amount_inr",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "payslip_id", "created_at"]


class PayslipLineItemCreateSerializer(serializers.Serializer):
    item_type = serializers.ChoiceField(choices=PayslipLineItem.ItemType.choices)
    label = serializers.CharField(max_length=120)
    amount_inr = serializers.DecimalField(max_digits=12, decimal_places=2)
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class PayslipSerializer(serializers.ModelSerializer):
    line_items = PayslipLineItemSerializer(many=True, read_only=True)
    period_year = serializers.IntegerField(source="payroll_run.period_year", read_only=True)
    period_month = serializers.IntegerField(source="payroll_run.period_month", read_only=True)
    period_label = serializers.CharField(source="payroll_run.period_label", read_only=True)
    run_status = serializers.CharField(source="payroll_run.status", read_only=True)
    school_name = serializers.CharField(source="school.name", read_only=True)
    branch_name = serializers.SerializerMethodField()

    class Meta:
        model = Payslip
        fields = [
            "id",
            "payroll_run_id",
            "staff_id",
            "payslip_number",
            "employee_code",
            "staff_name",
            "designation_title",
            "department_name",
            "bank_account_masked",
            "base_salary_inr",
            "total_earnings_inr",
            "total_deductions_inr",
            "net_pay_inr",
            "remarks",
            "status",
            "finalized_at",
            "period_year",
            "period_month",
            "period_label",
            "run_status",
            "school_name",
            "branch_name",
            "line_items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else ""


class PayslipUpdateSerializer(serializers.Serializer):
    base_salary_inr = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True)


class PayrollRunCreateSerializer(serializers.Serializer):
    period_year = serializers.IntegerField(min_value=2000, max_value=2100)
    period_month = serializers.IntegerField(min_value=1, max_value=12)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    staff_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        allow_empty=True,
    )


class PayrollRunAddPayslipSerializer(serializers.Serializer):
    staff_id = serializers.UUIDField()
    base_salary_inr = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, allow_null=True)
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class PayrollRunFinalizeSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)


class PayrollRunSummarySerializer(serializers.ModelSerializer):
    branch_name = serializers.SerializerMethodField()

    class Meta:
        model = PayrollRun
        fields = [
            "id",
            "school_id",
            "branch_id",
            "branch_name",
            "period_year",
            "period_month",
            "period_label",
            "status",
            "notes",
            "total_staff_count",
            "total_gross_inr",
            "total_deductions_inr",
            "total_net_pay_inr",
            "finalized_at",
            "finalized_by_id",
            "finalized_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else ""


class PayrollRunDetailSerializer(PayrollRunSummarySerializer):
    payslips = PayslipSerializer(many=True, read_only=True)

    class Meta(PayrollRunSummarySerializer.Meta):
        fields = PayrollRunSummarySerializer.Meta.fields + ["payslips"]
        read_only_fields = fields


class PayrollRunListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    serializer_class = PayrollRunSummarySerializer

    @extend_schema(operation_id="v1_payroll_runs_list")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = _scope_payroll_queryset(PayrollRun.objects.select_related("branch"), request)

        year_param = request.query_params.get("year")
        if year_param and year_param.isdigit():
            qs = qs.filter(period_year=int(year_param))

        month_param = request.query_params.get("month")
        if month_param and month_param.isdigit():
            qs = qs.filter(period_month=int(month_param))

        status_param = request.query_params.get("status")
        if status_param in (PayrollRun.Status.DRAFT, PayrollRun.Status.FINALIZED):
            qs = qs.filter(status=status_param)

        from common.pagination import paginate_api_queryset
        return paginate_api_queryset(
            request,
            qs,
            PayrollRunSummarySerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=100,
        )

    @extend_schema(operation_id="v1_payroll_runs_create", request=PayrollRunCreateSerializer)
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = PayrollRunCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        payroll_run = create_payroll_run(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            period_year=data["period_year"],
            period_month=data["period_month"],
            notes=data.get("notes", ""),
            staff_ids=data.get("staff_ids"),
        )
        payroll_run = (
            PayrollRun.objects.select_related("branch", "school")
            .prefetch_related("payslips__line_items", "payslips__school", "payslips__branch")
            .get(pk=payroll_run.pk)
        )
        payload = PayrollRunDetailSerializer(payroll_run).data
        return Response(
            {"success": True, "data": payload, "payroll_run": payload},
            status=status.HTTP_201_CREATED,
        )


class PayrollRunDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    serializer_class = PayrollRunDetailSerializer

    @extend_schema(operation_id="v1_payroll_runs_retrieve")
    def get(self, request, run_id):
        resolve_user_tenant_context(request, require_school=True)
        qs = _scope_payroll_queryset(
            PayrollRun.objects.select_related("branch", "school").prefetch_related(
                "payslips__line_items", "payslips__school", "payslips__branch"
            ),
            request,
        )
        payroll_run = get_object_or_404(qs, id=run_id)
        payload = PayrollRunDetailSerializer(payroll_run).data

        eligible_unadded_staff = []
        if payroll_run.status == PayrollRun.Status.DRAFT:
            existing_staff_ids = payroll_run.payslips.values_list("staff_id", flat=True)
            unadded_qs = _scope_payroll_queryset(StaffProfile.objects, request).exclude(
                id__in=existing_staff_ids
            ).exclude(
                employment_status__in=[
                    StaffProfile.EmploymentStatus.RESIGNED,
                    StaffProfile.EmploymentStatus.EXITED,
                ]
            )
            eligible_unadded_staff = [
                {
                    "id": str(s.id),
                    "employee_code": s.employee_code,
                    "full_name": s.full_name,
                    "designation_title": s.designation_title,
                    "department_name": s.department_name,
                    "base_salary_inr": str(s.base_salary_inr),
                }
                for s in unadded_qs[:200]
            ]

        return Response(
            {
                "success": True,
                "data": payload,
                "payroll_run": payload,
                "eligible_unadded_staff": eligible_unadded_staff,
            }
        )

    @extend_schema(operation_id="v1_payroll_runs_delete")
    def delete(self, request, run_id):
        membership = resolve_user_tenant_context(request, require_school=True)
        payroll_run = get_object_or_404(_scope_payroll_queryset(PayrollRun.objects, request), id=run_id)
        result = delete_draft_payroll_run(payroll_run=payroll_run, actor_membership=membership)
        return Response({"success": True, "data": result}, status=status.HTTP_200_OK)


class PayrollRunAddPayslipView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    serializer_class = PayslipSerializer

    @extend_schema(operation_id="v1_payroll_runs_add_payslip", request=PayrollRunAddPayslipSerializer)
    def post(self, request, run_id):
        membership = resolve_user_tenant_context(request, require_school=True)
        payroll_run = get_object_or_404(_scope_payroll_queryset(PayrollRun.objects, request), id=run_id)
        serializer = PayrollRunAddPayslipSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        staff = get_object_or_404(
            _scope_payroll_queryset(StaffProfile.objects, request),
            id=data["staff_id"],
        )
        payslip = add_payslip_to_run(
            payroll_run=payroll_run,
            staff=staff,
            actor_membership=membership,
            base_salary_inr=data.get("base_salary_inr"),
            remarks=data.get("remarks", ""),
        )
        payslip = (
            Payslip.objects.select_related("payroll_run", "school", "branch")
            .prefetch_related("line_items")
            .get(pk=payslip.pk)
        )
        payload = PayslipSerializer(payslip).data
        return Response(
            {"success": True, "data": payload, "payslip": payload},
            status=status.HTTP_201_CREATED,
        )


class PayrollRunFinalizeView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    required_action = "approve"
    serializer_class = PayrollRunDetailSerializer

    @extend_schema(operation_id="v1_payroll_runs_finalize", request=PayrollRunFinalizeSerializer)
    def post(self, request, run_id):
        membership = resolve_user_tenant_context(request, require_school=True)
        payroll_run = get_object_or_404(_scope_payroll_queryset(PayrollRun.objects, request), id=run_id)
        serializer = PayrollRunFinalizeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payroll_run = finalize_payroll_run(
            payroll_run=payroll_run,
            actor_membership=membership,
            notes=serializer.validated_data.get("notes"),
        )
        payroll_run = (
            PayrollRun.objects.select_related("branch", "school")
            .prefetch_related("payslips__line_items", "payslips__school", "payslips__branch")
            .get(pk=payroll_run.pk)
        )
        payload = PayrollRunDetailSerializer(payroll_run).data
        return Response({"success": True, "data": payload, "payroll_run": payload})


class PayslipDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    serializer_class = PayslipSerializer

    @extend_schema(operation_id="v1_payroll_payslip_retrieve")
    def get(self, request, payslip_id):
        resolve_user_tenant_context(request, require_school=True)
        qs = _scope_payroll_queryset(
            Payslip.objects.select_related("payroll_run", "school", "branch").prefetch_related("line_items"),
            request,
        )
        payslip = get_object_or_404(qs, id=payslip_id)
        payload = PayslipSerializer(payslip).data
        return Response({"success": True, "data": payload, "payslip": payload})

    @extend_schema(operation_id="v1_payroll_payslip_update", request=PayslipUpdateSerializer)
    def patch(self, request, payslip_id):
        membership = resolve_user_tenant_context(request, require_school=True)
        payslip = get_object_or_404(_scope_payroll_queryset(Payslip.objects, request), id=payslip_id)
        serializer = PayslipUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        payslip = update_payslip(
            payslip=payslip,
            actor_membership=membership,
            base_salary_inr=data.get("base_salary_inr"),
            remarks=data.get("remarks"),
        )
        payslip = (
            Payslip.objects.select_related("payroll_run", "school", "branch")
            .prefetch_related("line_items")
            .get(pk=payslip.pk)
        )
        payload = PayslipSerializer(payslip).data
        return Response({"success": True, "data": payload, "payslip": payload})


class PayslipLineItemCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    serializer_class = PayslipLineItemSerializer

    @extend_schema(operation_id="v1_payroll_line_item_create", request=PayslipLineItemCreateSerializer)
    def post(self, request, payslip_id):
        membership = resolve_user_tenant_context(request, require_school=True)
        payslip = get_object_or_404(_scope_payroll_queryset(Payslip.objects, request), id=payslip_id)
        serializer = PayslipLineItemCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        line_item = add_payslip_line_item(
            payslip=payslip,
            actor_membership=membership,
            item_type=data["item_type"],
            label=data["label"],
            amount_inr=data["amount_inr"],
            notes=data.get("notes", ""),
        )
        refreshed_payslip = (
            Payslip.objects.select_related("payroll_run", "school", "branch")
            .prefetch_related("line_items")
            .get(pk=payslip.pk)
        )
        item_payload = PayslipLineItemSerializer(line_item).data
        payslip_payload = PayslipSerializer(refreshed_payslip).data
        return Response(
            {
                "success": True,
                "data": item_payload,
                "line_item": item_payload,
                "payslip": payslip_payload,
            },
            status=status.HTTP_201_CREATED,
        )


class PayslipLineItemDeleteView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    @extend_schema(operation_id="v1_payroll_line_item_delete")
    def delete(self, request, payslip_id, item_id):
        membership = resolve_user_tenant_context(request, require_school=True)
        payslip = get_object_or_404(_scope_payroll_queryset(Payslip.objects, request), id=payslip_id)
        line_item = get_object_or_404(
            _scope_payroll_queryset(PayslipLineItem.objects, request).filter(payslip=payslip),
            id=item_id,
        )
        refreshed_payslip = delete_payslip_line_item(line_item=line_item, actor_membership=membership)
        refreshed_payslip = (
            Payslip.objects.select_related("payroll_run", "school", "branch")
            .prefetch_related("line_items")
            .get(pk=refreshed_payslip.pk)
        )
        payslip_payload = PayslipSerializer(refreshed_payslip).data
        return Response(
            {
                "success": True,
                "data": {"id": str(item_id), "deleted": True},
                "payslip": payslip_payload,
            },
            status=status.HTTP_200_OK,
        )


class MyStaffAttendanceView(APIView):
    """Returns the logged-in staff/teacher member's own attendance register history & summary."""

    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        from django.db.models import Q
        from .models import StaffAttendanceRegister

        membership = resolve_user_tenant_context(request, require_school=True)
        staff = (
            StaffProfile.objects.for_school(request.school.id)
            .filter(Q(user_id=membership.user_id) | Q(membership_id=membership.id))
            .first()
        )
        if not staff:
            return Response(
                {
                    "success": True,
                    "staff_linked": False,
                    "summary": {"total": 0, "present": 0, "late": 0, "half_day": 0, "leave": 0, "absent": 0},
                    "records": [],
                }
            )

        qs = StaffAttendanceRegister.objects.for_school(request.school.id).filter(staff=staff).order_by("-attendance_date")
        rows = list(qs[:60])
        counts = {"PRESENT": 0, "LATE": 0, "HALF_DAY": 0, "LEAVE": 0, "ABSENT": 0}
        for row_stat in qs.values("status").annotate(cnt=Count("id")):
            st = row_stat["status"]
            if st in counts:
                counts[st] = row_stat["cnt"]
        total = sum(counts.values())
        return Response(
            {
                "success": True,
                "staff_linked": True,
                "summary": {
                    "total": total,
                    "present": counts["PRESENT"],
                    "late": counts["LATE"],
                    "half_day": counts["HALF_DAY"],
                    "leave": counts["LEAVE"],
                    "absent": counts["ABSENT"],
                },
                "records": [
                    {
                        "id": str(r.id),
                        "attendance_date": r.attendance_date.isoformat(),
                        "status": r.status,
                        "check_in_time": r.check_in_time,
                        "check_out_time": r.check_out_time,
                        "remarks": r.remarks,
                    }
                    for r in rows
                ],
            }
        )
