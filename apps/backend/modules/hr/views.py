from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    HasWorkDivisionAccess,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    evaluate_staff_responsibility,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from .models import PayrollRun, Payslip, PayslipLineItem, StaffDossierFieldConfig, StaffProfile
from .services import (
    add_payslip_line_item,
    add_payslip_to_run,
    create_payroll_run,
    create_staff_member,
    delete_payslip_line_item,
    finalize_payroll_run,
    update_payslip,
)


class StaffProfileSerializer(serializers.ModelSerializer):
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
            "base_salary_inr",
            "bank_account_masked",
            "assigned_classes_json",
            "custom_fields_json",
            "created_at",
        ]
        read_only_fields = ["id", "user_id", "membership_id", "created_at"]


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
        qs = StaffProfile.objects.for_school(request.school.id)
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
        payload = StaffProfileSerializer(qs, many=True).data
        roles = effective_roles(request)
        can_view_payroll = evaluate_staff_responsibility(
            membership, work_division=WorkDivision.STAFF_HR, action="view", effective_user_types=roles
        ) or evaluate_staff_responsibility(
            membership, work_division=WorkDivision.FEES_FINANCE, action="view", effective_user_types=roles
        )
        if not can_view_payroll:
            for item in payload:
                item["base_salary_inr"] = None
                item["bank_account_masked"] = ""
        return Response({"success": True, "data": payload, "results": payload})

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

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        staff = get_object_or_404(StaffProfile, id=pk, school=request.school)
        payload = StaffProfileSerializer(staff).data
        return Response({"success": True, "data": payload, "staff": payload})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        staff = get_object_or_404(StaffProfile, id=pk, school=request.school)
        serializer = StaffProfileSerializer(staff, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        staff = serializer.save(updated_by_id=membership.user_id)
        payload = StaffProfileSerializer(staff).data
        return Response({"success": True, "data": payload, "staff": payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        staff = get_object_or_404(StaffProfile, id=pk, school=request.school)
        staff.soft_delete(by_user_id=membership.user_id)
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}}, status=status.HTTP_200_OK)


class MyStaffProfilePayslipsView(APIView):
    """
    Strictly self-scoped profile and released payslip view for the authenticated staff member.
    Never accepts staff_id overrides and never exposes draft runs or other employees' records.
    """

    permission_classes = [IsInstitutionalStaffOrAdmin]

    @extend_schema(operation_id="v1_staff_my_profile")
    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        staff_qs = StaffProfile.objects.for_school(request.school.id).select_related("school", "branch")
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
        qs = StaffDossierFieldConfig.objects.for_school(request.school.id)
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
    """Requires an active SCHOOL_ADMIN or SCHOOL_EXECUTIVE membership for the active school context."""

    message = "Only School Administrators and Executives can access payroll ledger endpoints."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        return bool(
            membership
            and request_has_role(request, UserType.SCHOOL_ADMIN, UserType.SCHOOL_EXECUTIVE)
        )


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

        payload = PayrollRunSummarySerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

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
            ).exclude(employment_status=StaffProfile.EmploymentStatus.RESIGNED)
            eligible_unadded_staff = [
                {
                    "id": str(s.id),
                    "employee_code": s.employee_code,
                    "full_name": s.full_name,
                    "designation_title": s.designation_title,
                    "department_name": s.department_name,
                    "base_salary_inr": str(s.base_salary_inr),
                }
                for s in unadded_qs
            ]

        return Response(
            {
                "success": True,
                "data": payload,
                "payroll_run": payload,
                "eligible_unadded_staff": eligible_unadded_staff,
            }
        )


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
