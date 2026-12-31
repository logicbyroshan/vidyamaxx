"""
API Views for HR Masters, Bulk Updates, Geofence Settings, Payroll Setup,
Statutory Tax Setup, Loans/Advances, Monthly Overrides, Leave/Shift Allotments,
Field Tracking & Punch Logs, Staff Attendance Register, and Parity Reports.
"""

from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ForbiddenActionError, VidyaFlowError
from common.permissions import (
    HasWorkDivisionAccess,
    IsInstitutionalStaffOrAdmin,
    effective_roles,
    evaluate_staff_responsibility,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType

from .models import (
    EmployeeLoanAdvance,
    GeofenceSetting,
    IncomeTaxSlab,
    LeaveAllotment,
    LeaveTypeMaster,
    MonthlyAmountSetting,
    ProfessionalTaxSlab,
    SalaryHeadMaster,
    SalaryStructureLine,
    SalaryStructureMaster,
    SalaryTypeMaster,
    ShiftAllotment,
    ShiftMaster,
    StaffAttendanceRegister,
    StaffProfile,
    StaffPunchLog,
    StatutoryPfEsicSetting,
)
from .parity_serializers import (
    EmployeeLoanAdvanceSerializer,
    GeofenceSettingSerializer,
    IncomeTaxSlabSerializer,
    LeaveAllotmentSerializer,
    LeaveTypeMasterSerializer,
    LoanRepaymentSerializer,
    MonthlyAmountSettingSerializer,
    ProfessionalTaxSlabSerializer,
    SalaryHeadMasterSerializer,
    SalaryStructureMasterSerializer,
    SalaryTypeMasterSerializer,
    ShiftAllotmentSerializer,
    ShiftMasterSerializer,
    StaffAttendanceRegisterSerializer,
    StaffBulkUpdateRequestSerializer,
    StaffPunchLogSerializer,
    StatutoryPfEsicSettingSerializer,
    StatutoryPreviewSerializer,
)
from .parity_services import (
    build_bank_payout_report,
    build_csv_response,
    build_salary_consolidation_report,
    build_staff_attendance_report,
    calculate_statutory_preview,
    evaluate_geofence_for_punch,
    process_staff_bulk_updates,
    record_loan_repayment,
)
from .views import IsSchoolAdminOnly


def _has_hr_role(request, membership, action: str = "view") -> bool:
    roles = effective_roles(request)
    if roles & {UserType.PLATFORM_ADMIN, UserType.PLATFORM_EXECUTIVE, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL}:
        return True
    return evaluate_staff_responsibility(
        membership, work_division=WorkDivision.STAFF_HR, action=action, effective_user_types=roles
    )


def _get_self_staff_profile(request, membership) -> StaffProfile | None:
    return (
        StaffProfile.objects.for_school(request.school.id)
        .filter(Q(membership_id=membership.id) | Q(user_id=request.user.id))
        .order_by("-created_at")
        .first()
    )


def _scope_branch(qs, request):
    branch = getattr(request, "branch", None)
    if branch is not None:
        return qs.filter(branch=branch)
    return qs


def _integrity_error(message: str):
    return VidyaFlowError(message=message, code="DUPLICATE_RECORD", status_code=status.HTTP_400_BAD_REQUEST)


# ─── 1. Masters: Leave Type, Shift, Salary Type, Geofence ───────────────────


class LeaveTypeMasterListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = LeaveTypeMaster.objects.for_school(request.school.id)
        if request.query_params.get("active_only") == "1":
            qs = qs.filter(active=True)
        data = LeaveTypeMasterSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = LeaveTypeMasterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(school=request.school, branch=getattr(request, "branch", None), created_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A leave type with this code already exists in this school.") from exc
        data = LeaveTypeMasterSerializer(obj).data
        return Response({"success": True, "data": data}, status=status.HTTP_201_CREATED)


class LeaveTypeMasterDetailView(APIView):
    work_division = WorkDivision.STAFF_HR
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(LeaveTypeMaster.objects.for_school(request.school.id), id=pk)
        ser = LeaveTypeMasterSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(updated_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A leave type with this code already exists in this school.") from exc
        return Response({"success": True, "data": LeaveTypeMasterSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(LeaveTypeMaster.objects.for_school(request.school.id), id=pk)
        if obj.allotments.exists():
            obj.active = False
            obj.save(update_fields=["active", "updated_at"])
            return Response({"success": True, "data": {"id": str(pk), "deactivated": True}})
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class ShiftMasterListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = ShiftMaster.objects.for_school(request.school.id)
        if request.query_params.get("active_only") == "1":
            qs = qs.filter(active=True)
        data = ShiftMasterSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = ShiftMasterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(school=request.school, branch=getattr(request, "branch", None), created_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A shift with this code already exists in this school.") from exc
        return Response({"success": True, "data": ShiftMasterSerializer(obj).data}, status=status.HTTP_201_CREATED)


class ShiftMasterDetailView(APIView):
    work_division = WorkDivision.STAFF_HR
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ShiftMaster.objects.for_school(request.school.id), id=pk)
        ser = ShiftMasterSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(updated_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A shift with this code already exists in this school.") from exc
        return Response({"success": True, "data": ShiftMasterSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ShiftMaster.objects.for_school(request.school.id), id=pk)
        if obj.allotments.exists():
            obj.active = False
            obj.save(update_fields=["active", "updated_at"])
            return Response({"success": True, "data": {"id": str(pk), "deactivated": True}})
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class SalaryTypeMasterListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = SalaryTypeMaster.objects.for_school(request.school.id)
        if request.query_params.get("active_only") == "1":
            qs = qs.filter(active=True)
        data = SalaryTypeMasterSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = SalaryTypeMasterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(school=request.school, branch=getattr(request, "branch", None), created_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A salary type with this code already exists in this school.") from exc
        return Response({"success": True, "data": SalaryTypeMasterSerializer(obj).data}, status=status.HTTP_201_CREATED)


class SalaryTypeMasterDetailView(APIView):
    work_division = WorkDivision.STAFF_HR
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SalaryTypeMaster.objects.for_school(request.school.id), id=pk)
        ser = SalaryTypeMasterSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(updated_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A salary type with this code already exists in this school.") from exc
        return Response({"success": True, "data": SalaryTypeMasterSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SalaryTypeMaster.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class StaffBulkUpdateView(APIView):
    work_division = WorkDivision.STAFF_HR
    required_action = "edit"
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = StaffBulkUpdateRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = process_staff_bulk_updates(
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            mode=ser.validated_data["mode"],
            updates=ser.validated_data["updates"],
        )
        return Response({"success": True, "data": result})


class GeofenceSettingView(APIView):
    work_division = WorkDivision.STAFF_HR

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        qs = GeofenceSetting.objects.for_school(request.school.id).select_related("branch")
        current = qs.filter(branch=branch).first() if branch else qs.filter(branch__isnull=True).first()
        all_settings = GeofenceSettingSerializer(qs[:100], many=True).data
        return Response(
            {
                "success": True,
                "data": GeofenceSettingSerializer(current).data if current else None,
                "results": all_settings,
            }
        )

    def put(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        qs = GeofenceSetting.objects.for_school(request.school.id)
        existing = qs.filter(branch=branch).first() if branch else qs.filter(branch__isnull=True).first()
        ser = GeofenceSettingSerializer(existing, data=request.data, partial=bool(existing))
        ser.is_valid(raise_exception=True)
        if existing:
            obj = ser.save(updated_by_id=membership.user_id)
            code = status.HTTP_200_OK
        else:
            obj = ser.save(school=request.school, branch=branch, created_by_id=membership.user_id)
            code = status.HTTP_201_CREATED
        return Response({"success": True, "data": GeofenceSettingSerializer(obj).data}, status=code)

    def post(self, request):
        return self.put(request)


# ─── 2. Payroll Setup (School Admin / Executive Only) ───────────────────────


class SalaryHeadMasterListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = SalaryHeadMaster.objects.for_school(request.school.id)
        head_type = request.query_params.get("head_type")
        if head_type in (SalaryHeadMaster.HeadType.EARNING, SalaryHeadMaster.HeadType.DEDUCTION):
            qs = qs.filter(head_type=head_type)
        data = SalaryHeadMasterSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = SalaryHeadMasterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(school=request.school, branch=getattr(request, "branch", None), created_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A salary head with this code already exists in this school.") from exc
        return Response({"success": True, "data": SalaryHeadMasterSerializer(obj).data}, status=status.HTTP_201_CREATED)


class SalaryHeadMasterDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SalaryHeadMaster.objects.for_school(request.school.id), id=pk)
        ser = SalaryHeadMasterSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = ser.save(updated_by_id=membership.user_id)
        except IntegrityError as exc:
            raise _integrity_error("A salary head with this code already exists in this school.") from exc
        return Response({"success": True, "data": SalaryHeadMasterSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SalaryHeadMaster.objects.for_school(request.school.id), id=pk)
        if obj.structure_lines.exists():
            obj.active = False
            obj.save(update_fields=["active", "updated_at"])
            return Response({"success": True, "data": {"id": str(pk), "deactivated": True}})
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


def _save_structure_lines(*, structure: SalaryStructureMaster, line_inputs: list[dict], actor_membership):
    structure.lines.all().delete()
    for line in line_inputs:
        head = get_object_or_404(SalaryHeadMaster.objects.for_school(structure.school_id), id=line["salary_head_id"])
        SalaryStructureLine.objects.create(
            school=structure.school,
            branch=structure.branch,
            created_by_id=actor_membership.user_id,
            structure=structure,
            salary_head=head,
            calculation_type=line["calculation_type"],
            default_amount=line.get("default_amount", Decimal("0.00")),
            percent=line.get("percent", Decimal("0.00")),
            sort_order=line.get("sort_order", 10),
        )


class SalaryStructureMasterListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = SalaryStructureMaster.objects.for_school(request.school.id).select_related("salary_type").prefetch_related("lines__salary_head")
        data = SalaryStructureMasterSerializer(qs[:100], many=True).data
        return Response({"success": True, "data": data, "results": data})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = SalaryStructureMasterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        line_inputs = v.pop("line_inputs", [])
        st_id = v.pop("salary_type_id", None)
        salary_type = get_object_or_404(SalaryTypeMaster.objects.for_school(request.school.id), id=st_id) if st_id else None
        try:
            obj = SalaryStructureMaster.objects.create(
                school=request.school,
                branch=getattr(request, "branch", None),
                created_by_id=membership.user_id,
                salary_type=salary_type,
                **v,
            )
        except IntegrityError as exc:
            raise _integrity_error("A salary structure with this code already exists in this school.") from exc
        if line_inputs:
            _save_structure_lines(structure=obj, line_inputs=line_inputs, actor_membership=membership)
        obj = SalaryStructureMaster.objects.select_related("salary_type").prefetch_related("lines__salary_head").get(pk=obj.pk)
        return Response({"success": True, "data": SalaryStructureMasterSerializer(obj).data}, status=status.HTTP_201_CREATED)


class SalaryStructureMasterDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SalaryStructureMaster.objects.for_school(request.school.id), id=pk)
        ser = SalaryStructureMasterSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        line_inputs = v.pop("line_inputs", None)
        if "salary_type_id" in v:
            st_id = v.pop("salary_type_id")
            obj.salary_type = get_object_or_404(SalaryTypeMaster.objects.for_school(request.school.id), id=st_id) if st_id else None
        for k, val in v.items():
            setattr(obj, k, val)
        obj.updated_by_id = membership.user_id
        obj.save()
        if line_inputs is not None:
            _save_structure_lines(structure=obj, line_inputs=line_inputs, actor_membership=membership)
        obj = SalaryStructureMaster.objects.select_related("salary_type").prefetch_related("lines__salary_head").get(pk=obj.pk)
        return Response({"success": True, "data": SalaryStructureMasterSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SalaryStructureMaster.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class StatutoryPfEsicSettingListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = StatutoryPfEsicSetting.objects.for_school(request.school.id)
        data = StatutoryPfEsicSettingSerializer(qs[:100], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = StatutoryPfEsicSettingSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=request.school, branch=None, created_by_id=membership.user_id)
        return Response({"success": True, "data": StatutoryPfEsicSettingSerializer(obj).data}, status=status.HTTP_201_CREATED)


class StatutoryPfEsicSettingDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(StatutoryPfEsicSetting.objects.for_school(request.school.id), id=pk)
        ser = StatutoryPfEsicSettingSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": StatutoryPfEsicSettingSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(StatutoryPfEsicSetting.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class IncomeTaxSlabListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = IncomeTaxSlab.objects.for_school(request.school.id)
        fy = request.query_params.get("financial_year")
        if fy:
            qs = qs.filter(financial_year=fy)
        regime = request.query_params.get("regime")
        if regime in (IncomeTaxSlab.Regime.NEW, IncomeTaxSlab.Regime.OLD):
            qs = qs.filter(regime=regime)
        data = IncomeTaxSlabSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = IncomeTaxSlabSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=request.school, branch=None, created_by_id=membership.user_id)
        return Response({"success": True, "data": IncomeTaxSlabSerializer(obj).data}, status=status.HTTP_201_CREATED)


class IncomeTaxSlabDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(IncomeTaxSlab.objects.for_school(request.school.id), id=pk)
        ser = IncomeTaxSlabSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": IncomeTaxSlabSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(IncomeTaxSlab.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class ProfessionalTaxSlabListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = ProfessionalTaxSlab.objects.for_school(request.school.id)
        state = request.query_params.get("state_name")
        if state:
            qs = qs.filter(state_name__iexact=state)
        data = ProfessionalTaxSlabSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = ProfessionalTaxSlabSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(school=request.school, branch=None, created_by_id=membership.user_id)
        return Response({"success": True, "data": ProfessionalTaxSlabSerializer(obj).data}, status=status.HTTP_201_CREATED)


class ProfessionalTaxSlabDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ProfessionalTaxSlab.objects.for_school(request.school.id), id=pk)
        ser = ProfessionalTaxSlabSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": ProfessionalTaxSlabSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(ProfessionalTaxSlab.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class StatutoryPreviewView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    required_action = "view"

    def post(self, request):
        resolve_user_tenant_context(request, require_school=True)
        ser = StatutoryPreviewSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = calculate_statutory_preview(school=request.school, **ser.validated_data)
        return Response({"success": True, "data": result})


class EmployeeLoanAdvanceListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = _scope_branch(EmployeeLoanAdvance.objects.for_school(request.school.id).select_related("staff"), request)
        status_param = request.query_params.get("status")
        if status_param in EmployeeLoanAdvance.Status.values:
            qs = qs.filter(status=status_param)
        staff_id = request.query_params.get("staff_id")
        if staff_id:
            qs = qs.filter(staff_id=staff_id)
        data = EmployeeLoanAdvanceSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = EmployeeLoanAdvanceSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(StaffProfile.objects.for_school(request.school.id).for_branch(branch_id), id=v.pop("staff_id"))
        principal = Decimal(v["principal_amount"])
        tenure = v["tenure_months"]
        installment = v.get("monthly_installment") or (principal / Decimal(tenure)).quantize(Decimal("0.01"))
        v["monthly_installment"] = installment
        obj = EmployeeLoanAdvance.objects.create(
            school=request.school,
            branch=staff.branch or getattr(request, "branch", None),
            created_by_id=membership.user_id,
            staff=staff,
            recovered_amount=Decimal("0.00"),
            balance_amount=principal,
            **v,
        )
        return Response({"success": True, "data": EmployeeLoanAdvanceSerializer(obj).data}, status=status.HTTP_201_CREATED)


class EmployeeLoanAdvanceDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(
            _scope_branch(EmployeeLoanAdvance.objects.for_school(request.school.id).select_related("staff"), request),
            id=pk,
        )
        ser = EmployeeLoanAdvanceSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        v.pop("staff_id", None)
        for k, val in v.items():
            setattr(obj, k, val)
        obj.updated_by_id = membership.user_id
        obj.save()
        return Response({"success": True, "data": EmployeeLoanAdvanceSerializer(obj).data})


class EmployeeLoanRepaymentView(APIView):
    permission_classes = [IsSchoolAdminOnly]
    required_action = "edit"

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        loan = get_object_or_404(
            _scope_branch(EmployeeLoanAdvance.objects.for_school(request.school.id).select_related("staff"), request),
            id=pk,
        )
        ser = LoanRepaymentSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        updated = record_loan_repayment(
            loan=loan,
            amount=ser.validated_data["amount"],
            actor_membership=membership,
            notes=ser.validated_data.get("notes", ""),
        )
        return Response({"success": True, "data": EmployeeLoanAdvanceSerializer(updated).data})


class MonthlyAmountSettingListCreateView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = _scope_branch(
            MonthlyAmountSetting.objects.for_school(request.school.id).select_related("staff", "salary_head"),
            request,
        )
        year_param = request.query_params.get("year")
        if year_param and year_param.isdigit():
            qs = qs.filter(period_year=int(year_param))
        month_param = request.query_params.get("month")
        if month_param and month_param.isdigit():
            qs = qs.filter(period_month=int(month_param))
        staff_id = request.query_params.get("staff_id")
        if staff_id:
            qs = qs.filter(staff_id=staff_id)
        data = MonthlyAmountSettingSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = MonthlyAmountSettingSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(StaffProfile.objects.for_school(request.school.id).for_branch(branch_id), id=v.pop("staff_id"))
        head_id = v.pop("salary_head_id", None)
        head = get_object_or_404(SalaryHeadMaster.objects.for_school(request.school.id), id=head_id) if head_id else None
        obj = MonthlyAmountSetting.objects.create(
            school=request.school,
            branch=staff.branch or getattr(request, "branch", None),
            created_by_id=membership.user_id,
            staff=staff,
            salary_head=head,
            **v,
        )
        return Response({"success": True, "data": MonthlyAmountSettingSerializer(obj).data}, status=status.HTTP_201_CREATED)


class MonthlyAmountSettingDetailView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(
            _scope_branch(MonthlyAmountSetting.objects.for_school(request.school.id).select_related("staff", "salary_head"), request),
            id=pk,
        )
        ser = MonthlyAmountSettingSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        v.pop("staff_id", None)
        if "salary_head_id" in v:
            hid = v.pop("salary_head_id")
            obj.salary_head = get_object_or_404(SalaryHeadMaster.objects.for_school(request.school.id), id=hid) if hid else None
        for k, val in v.items():
            setattr(obj, k, val)
        obj.updated_by_id = membership.user_id
        obj.save()
        return Response({"success": True, "data": MonthlyAmountSettingSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(_scope_branch(MonthlyAmountSetting.objects.for_school(request.school.id), request), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


# ─── 3. Attendance & Leave: Allotments, Punch Logs, Register & Verification ─


class LeaveAllotmentListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _scope_branch(
            LeaveAllotment.objects.for_school(request.school.id).select_related("staff", "leave_type"),
            request,
        )
        if not _has_hr_role(request, membership, "view"):
            self_staff = _get_self_staff_profile(request, membership)
            qs = qs.filter(staff=self_staff) if self_staff else qs.none()
        session = request.query_params.get("session_label")
        if session:
            qs = qs.filter(session_label=session)
        staff_id = request.query_params.get("staff_id")
        if staff_id and _has_hr_role(request, membership, "view"):
            qs = qs.filter(staff_id=staff_id)
        data = LeaveAllotmentSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = LeaveAllotmentSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(StaffProfile.objects.for_school(request.school.id).for_branch(branch_id), id=v.pop("staff_id"))
        leave_type = get_object_or_404(LeaveTypeMaster.objects.for_school(request.school.id), id=v.pop("leave_type_id"))
        try:
            obj = LeaveAllotment.objects.create(
                school=request.school,
                branch=staff.branch or getattr(request, "branch", None),
                created_by_id=membership.user_id,
                staff=staff,
                leave_type=leave_type,
                **v,
            )
        except IntegrityError as exc:
            raise _integrity_error("Leave allotment already exists for this staff member, leave type, and session.") from exc
        return Response({"success": True, "data": LeaveAllotmentSerializer(obj).data}, status=status.HTTP_201_CREATED)


class LeaveAllotmentDetailView(APIView):
    work_division = WorkDivision.STAFF_HR
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(
            _scope_branch(LeaveAllotment.objects.for_school(request.school.id).select_related("staff", "leave_type"), request),
            id=pk,
        )
        ser = LeaveAllotmentSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        v.pop("staff_id", None)
        v.pop("leave_type_id", None)
        for k, val in v.items():
            setattr(obj, k, val)
        obj.updated_by_id = membership.user_id
        obj.save()
        return Response({"success": True, "data": LeaveAllotmentSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(_scope_branch(LeaveAllotment.objects.for_school(request.school.id), request), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class ShiftAllotmentListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _scope_branch(
            ShiftAllotment.objects.for_school(request.school.id).select_related("staff", "shift"),
            request,
        )
        if not _has_hr_role(request, membership, "view"):
            self_staff = _get_self_staff_profile(request, membership)
            qs = qs.filter(staff=self_staff) if self_staff else qs.none()
        staff_id = request.query_params.get("staff_id")
        if staff_id and _has_hr_role(request, membership, "view"):
            qs = qs.filter(staff_id=staff_id)
        data = ShiftAllotmentSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = ShiftAllotmentSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(StaffProfile.objects.for_school(request.school.id).for_branch(branch_id), id=v.pop("staff_id"))
        shift = get_object_or_404(ShiftMaster.objects.for_school(request.school.id), id=v.pop("shift_id"))
        obj = ShiftAllotment.objects.create(
            school=request.school,
            branch=staff.branch or getattr(request, "branch", None),
            created_by_id=membership.user_id,
            staff=staff,
            shift=shift,
            **v,
        )
        if obj.active:
            staff.shift = shift
            staff.save(update_fields=["shift", "updated_at"])
        return Response({"success": True, "data": ShiftAllotmentSerializer(obj).data}, status=status.HTTP_201_CREATED)


class ShiftAllotmentDetailView(APIView):
    work_division = WorkDivision.STAFF_HR
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(
            _scope_branch(ShiftAllotment.objects.for_school(request.school.id).select_related("staff", "shift"), request),
            id=pk,
        )
        ser = ShiftAllotmentSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        v.pop("staff_id", None)
        if "shift_id" in v:
            sid = v.pop("shift_id")
            obj.shift = get_object_or_404(ShiftMaster.objects.for_school(request.school.id), id=sid)
        for k, val in v.items():
            setattr(obj, k, val)
        obj.updated_by_id = membership.user_id
        obj.save()
        return Response({"success": True, "data": ShiftAllotmentSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(_scope_branch(ShiftAllotment.objects.for_school(request.school.id), request), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class StaffPunchLogListCreateView(APIView):
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _scope_branch(StaffPunchLog.objects.for_school(request.school.id).select_related("staff"), request)
        if not _has_hr_role(request, membership, "view"):
            self_staff = _get_self_staff_profile(request, membership)
            qs = qs.filter(staff=self_staff) if self_staff else qs.none()
        date_param = request.query_params.get("date")
        if date_param:
            qs = qs.filter(attendance_date=date_param)
        staff_id = request.query_params.get("staff_id")
        if staff_id and _has_hr_role(request, membership, "view"):
            qs = qs.filter(staff_id=staff_id)
        data = StaffPunchLogSerializer(qs[:200], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = StaffPunchLogSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        requested_staff_id = v.pop("staff_id", None)

        if requested_staff_id:
            if not _has_hr_role(request, membership, "create"):
                self_staff = _get_self_staff_profile(request, membership)
                if not self_staff or str(self_staff.id) != str(requested_staff_id):
                    raise ForbiddenActionError(message="You can only record punch logs for yourself.")
                staff = self_staff
            else:
                staff = get_object_or_404(
                    StaffProfile.objects.for_school(request.school.id).for_branch(
                        getattr(getattr(request, "branch", None), "id", None)
                    ),
                    id=requested_staff_id,
                )
        else:
            staff = _get_self_staff_profile(request, membership)
            if not staff:
                raise VidyaFlowError(
                    message="Select a staff member or link your account to a staff profile.",
                    code="STAFF_PROFILE_REQUIRED",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

        dist, geo_status = evaluate_geofence_for_punch(
            school=request.school,
            branch=staff.branch or getattr(request, "branch", None),
            source=v.get("source", StaffPunchLog.Source.WEB),
            latitude=v.get("latitude"),
            longitude=v.get("longitude"),
        )
        obj = StaffPunchLog.objects.create(
            school=request.school,
            branch=staff.branch or getattr(request, "branch", None),
            created_by_id=membership.user_id,
            staff=staff,
            distance_meters=dist,
            geofence_status=geo_status,
            **v,
        )
        return Response({"success": True, "data": StaffPunchLogSerializer(obj).data}, status=status.HTTP_201_CREATED)


class StaffPunchLogVerifyView(APIView):
    work_division = WorkDivision.STAFF_HR
    required_action = "approve"
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(
            _scope_branch(StaffPunchLog.objects.for_school(request.school.id).select_related("staff"), request),
            id=pk,
        )
        obj.is_verified = True
        obj.verified_by_id = membership.user_id
        obj.verified_by_name = membership.user.full_name
        obj.verified_at = timezone.now()
        obj.save(update_fields=["is_verified", "verified_by_id", "verified_by_name", "verified_at", "updated_at"])
        return Response({"success": True, "data": StaffPunchLogSerializer(obj).data})


class StaffAttendanceRegisterListCreateView(APIView):
    work_division = WorkDivision.STAFF_HR

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _scope_branch(
            StaffAttendanceRegister.objects.for_school(request.school.id).select_related("staff", "shift"),
            request,
        )
        if not _has_hr_role(request, membership, "view"):
            self_staff = _get_self_staff_profile(request, membership)
            qs = qs.filter(staff=self_staff) if self_staff else qs.none()
        date_param = request.query_params.get("date")
        if date_param:
            qs = qs.filter(attendance_date=date_param)
        year_param = request.query_params.get("year")
        if year_param and year_param.isdigit():
            qs = qs.filter(attendance_date__year=int(year_param))
        month_param = request.query_params.get("month")
        if month_param and month_param.isdigit():
            qs = qs.filter(attendance_date__month=int(month_param))
        data = StaffAttendanceRegisterSerializer(qs[:500], many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = StaffAttendanceRegisterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        staff = get_object_or_404(StaffProfile.objects.for_school(request.school.id).for_branch(branch_id), id=v.pop("staff_id"))
        shift_id = v.pop("shift_id", None)
        shift = get_object_or_404(ShiftMaster.objects.for_school(request.school.id), id=shift_id) if shift_id else staff.shift
        att_date = v.pop("attendance_date")
        obj, created = StaffAttendanceRegister.objects.update_or_create(
            school=request.school,
            staff=staff,
            attendance_date=att_date,
            defaults={
                "branch": staff.branch or getattr(request, "branch", None),
                "shift": shift,
                "updated_by_id": membership.user_id,
                **v,
            },
        )
        if created:
            obj.created_by_id = membership.user_id
            obj.save(update_fields=["created_by_id"])
        return Response(
            {"success": True, "data": StaffAttendanceRegisterSerializer(obj).data},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class StaffAttendanceRegisterVerifyView(APIView):
    work_division = WorkDivision.STAFF_HR
    required_action = "approve"
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(
            _scope_branch(StaffAttendanceRegister.objects.for_school(request.school.id).select_related("staff", "shift"), request),
            id=pk,
        )
        obj.is_verified = True
        obj.verified_by_id = membership.user_id
        obj.verified_by_name = membership.user.full_name
        obj.verified_at = timezone.now()
        obj.save(update_fields=["is_verified", "verified_by_id", "verified_by_name", "verified_at", "updated_at"])
        return Response({"success": True, "data": StaffAttendanceRegisterSerializer(obj).data})


# ─── 4. Reports: Bank Payout, Salary Consolidation, Staff Attendance ────────


class BankPayoutReportView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        report = build_bank_payout_report(
            school=request.school,
            branch=getattr(request, "branch", None),
            run_id=request.query_params.get("run_id") or None,
            period_year=request.query_params.get("year") or None,
            period_month=request.query_params.get("month") or None,
        )
        if request.query_params.get("export") == "csv":
            headers = ["Payslip #", "Period", "Emp Code", "Staff Name", "Department", "Bank", "IFSC", "Account (Masked)", "Net Pay (INR)", "Status"]
            rows = [
                [r["payslip_number"], r["period_label"], r["employee_code"], r["staff_name"], r["department_name"], r["bank_name"], r["bank_ifsc"], r["bank_account_masked"], r["net_pay_inr"], r["status"]]
                for r in report["rows"]
            ]
            return build_csv_response("bank-payout-report.csv", headers, rows)
        return Response({"success": True, "data": report})


class SalaryConsolidationReportView(APIView):
    permission_classes = [IsSchoolAdminOnly]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        report = build_salary_consolidation_report(
            school=request.school,
            branch=getattr(request, "branch", None),
            period_year=request.query_params.get("year") or None,
            period_month=request.query_params.get("month") or None,
        )
        if request.query_params.get("export") == "csv":
            headers = ["Section", "Department / Head", "Type", "Staff / Count", "Base / Amount (INR)", "Gross (INR)", "Deductions (INR)", "Net Pay (INR)"]
            rows = []
            for d in report["by_department"]:
                rows.append(["Department", d["department_name"], "", d["staff_count"], d["base_salary_inr"], d["total_earnings_inr"], d["total_deductions_inr"], d["net_pay_inr"]])
            for h in report["by_head"]:
                rows.append(["Head", h["label"], h["item_type"], h["count"], h["amount_inr"], "", "", ""])
            return build_csv_response("salary-consolidation-report.csv", headers, rows)
        return Response({"success": True, "data": report})


class StaffAttendanceReportView(APIView):
    work_division = WorkDivision.STAFF_HR
    required_action = "view"
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        today = timezone.localdate()
        try:
            year = int(request.query_params.get("year") or today.year)
            month = int(request.query_params.get("month") or today.month)
        except (TypeError, ValueError) as exc:
            raise VidyaFlowError(message="Invalid year or month.", code="INVALID_PERIOD", status_code=status.HTTP_400_BAD_REQUEST) from exc
        if not (2000 <= year <= 2100) or not (1 <= month <= 12):
            raise VidyaFlowError(message="Invalid year or month.", code="INVALID_PERIOD", status_code=status.HTTP_400_BAD_REQUEST)
        dept = request.query_params.get("department") or ""
        report = build_staff_attendance_report(
            school=request.school,
            branch=getattr(request, "branch", None),
            period_year=year,
            period_month=month,
            department=dept,
        )
        if request.query_params.get("export") == "csv":
            headers = ["Emp Code", "Staff Name", "Department", "Designation", "Marked Days", "Present", "Absent", "Late", "Half Day", "Leave", "Weekly Off", "Verified", "Attendance %"]
            rows = [
                [
                    r["employee_code"], r["staff_name"], r["department_name"], r["designation_title"],
                    r["marked_days"], r["present_days"], r["absent_days"], r["late_days"],
                    r["half_days"], r["leave_days"], r["weekly_off_days"], r["verified_days"], r["attendance_pct"],
                ]
                for r in report["rows"]
            ]
            return build_csv_response(f"staff-attendance-{year}-{month:02d}.csv", headers, rows)
        return Response({"success": True, "data": report})
