import csv
from decimal import Decimal
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import VidyaFlowError
from common.permissions import (
    HasWorkDivisionAccess,
    effective_roles,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.permissions.services import get_active_class_scope
from core.users.models import Membership as MembershipModel, UserType
from modules.academics.models import AcademicSession, GradeClass, Section
from modules.accounting.models import ChartOfAccount
from modules.accounting.permissions import IsSchoolAdminOnly
from modules.students.models import Student
from platform_services.audit.services import record_audit_event
from .models import FeeReceipt, FeeStructure, FeeTransaction, ScholarshipGrant, StudentFeeInvoice
from .services import (
    assess_late_fine,
    collect_fee_payment,
    generate_invoices_for_structure,
    reverse_fee_receipt,
)


def _branch_id(request):
    branch = getattr(request, "branch", None)
    return branch.id if branch else None


def _get_executive_class_scope(request, membership):
    if request_has_role(
        request,
        UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    ):
        return None

    roles = effective_roles(request)
    if UserType.SCHOOL_EXECUTIVE in roles:
        exec_membership = membership
        if exec_membership.user_type != UserType.SCHOOL_EXECUTIVE:
            exec_membership = (
                MembershipModel.objects.filter(
                    user_id=membership.user_id,
                    school_id=request.school.id,
                    user_type=UserType.SCHOOL_EXECUTIVE,
                    is_active=True,
                ).first()
                or membership
            )
        return get_active_class_scope(request.school.id, exec_membership)

    if roles == {UserType.TEACHER}:
        scope = get_active_class_scope(request.school.id, membership)
        return scope if scope is not None else {"grade_class_ids": [], "section_ids": []}

    return None


def _scope_student_linked_qs(qs, request, membership, *, student_prefix: str = "student__"):
    qs = qs.for_school(request.school.id).for_branch(_branch_id(request))
    scope = _get_executive_class_scope(request, membership)
    if scope is None:
        return qs

    grade_ids = scope["grade_class_ids"]
    section_ids = scope["section_ids"]
    if not grade_ids and not section_ids:
        return qs.none()

    scope_q = Q()
    if grade_ids:
        scope_q |= Q(**{f"{student_prefix}current_grade_class_id__in": grade_ids})
    if section_ids:
        scope_q |= Q(**{f"{student_prefix}current_section_id__in": section_ids})
    return qs.filter(scope_q)


def _allowed_grade_ids_from_scope(request, scope: dict) -> set[str]:
    allowed = set(str(gid) for gid in (scope.get("grade_class_ids") or []))
    section_ids = scope.get("section_ids") or []
    if section_ids:
        allowed.update(
            str(gid)
            for gid in Section.objects.filter(
                school=request.school, id__in=section_ids
            ).values_list("grade_class_id", flat=True)
        )
    return allowed


def _scope_structure_qs(qs, request, membership):
    qs = qs.for_school(request.school.id).for_branch(_branch_id(request))
    scope = _get_executive_class_scope(request, membership)
    if scope is None:
        return qs
    allowed_grade_ids = _allowed_grade_ids_from_scope(request, scope)
    if not allowed_grade_ids:
        return qs.none()
    return qs.filter(grade_class_id__in=allowed_grade_ids)


def _ensure_student_in_scope(request, membership, student: Student | None) -> None:
    scope = _get_executive_class_scope(request, membership)
    if scope is None:
        return
    if student is None:
        raise PermissionDenied("Your class scope does not permit actions on unassigned students.")
    grade_ok = student.current_grade_class_id and str(student.current_grade_class_id) in scope["grade_class_ids"]
    section_ok = student.current_section_id and str(student.current_section_id) in scope["section_ids"]
    if not (grade_ok or section_ok):
        raise PermissionDenied("This student is outside your assigned class scope.")


def _ensure_grade_class_in_scope(request, membership, grade_class_id) -> None:
    scope = _get_executive_class_scope(request, membership)
    if scope is None:
        return
    if not grade_class_id:
        raise PermissionDenied("Your class scope requires a specific assigned grade class.")
    allowed_grade_ids = _allowed_grade_ids_from_scope(request, scope)
    if str(grade_class_id) not in allowed_grade_ids:
        raise PermissionDenied("This class is outside your assigned class scope.")


def _csv_safe(value) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


class ChartOfAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChartOfAccount
        fields = ["id", "account_code", "account_name", "account_type", "balance_inr", "created_at"]
        read_only_fields = ["id", "created_at"]


class FeeStructureSerializer(serializers.ModelSerializer):
    academic_session_name = serializers.SerializerMethodField()
    grade_class_name = serializers.SerializerMethodField()
    period_gross_inr = serializers.SerializerMethodField()

    class Meta:
        model = FeeStructure
        fields = [
            "id",
            "academic_session",
            "academic_session_name",
            "grade_class",
            "grade_class_name",
            "grade_class_label",
            "name",
            "structure_code",
            "billing_frequency",
            "due_day_of_month",
            "base_tuition_inr",
            "lab_tech_fee_inr",
            "transport_fee_inr",
            "library_fee_inr",
            "fee_heads_json",
            "charge_category",
            "gst_rate_pct",
            "gst_mode",
            "annual_total_inr",
            "period_gross_inr",
            "late_fine_enabled",
            "late_fine_grace_days",
            "late_fine_type",
            "late_fine_amount_inr",
            "late_fine_cap_inr",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "annual_total_inr", "archived_at", "created_at", "updated_at"]

    def get_academic_session_name(self, obj):
        return obj.academic_session.name if obj.academic_session_id else None

    def get_grade_class_name(self, obj):
        return obj.grade_class.name if obj.grade_class_id else None

    def get_period_gross_inr(self, obj):
        return f"{obj.compute_period_gross():.2f}"

    def validate_due_day_of_month(self, value):
        if value < 1 or value > 31:
            raise serializers.ValidationError("due_day_of_month must be between 1 and 31.")
        return value

    def validate_fee_heads_json(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("fee_heads_json must be a list of fee head objects.")
        normalized = []
        for idx, item in enumerate(value):
            if not isinstance(item, dict):
                raise serializers.ValidationError(f"Fee head #{idx + 1} must be an object.")
            code = str(item.get("code") or "").strip()
            label = str(item.get("label") or "").strip()
            raw_amt = item.get("amount_inr")
            if not code or not label:
                raise serializers.ValidationError(f"Fee head #{idx + 1} requires non-empty code and label.")
            try:
                amt = Decimal(str(raw_amt)).quantize(Decimal("0.01"))
            except Exception as exc:
                raise serializers.ValidationError(f"Fee head '{code}' has an invalid amount_inr.") from exc
            if amt < Decimal("0.00"):
                raise serializers.ValidationError(f"Fee head '{code}' cannot have a negative amount.")
            normalized.append({"code": code, "label": label, "amount_inr": f"{amt:.2f}"})
        return normalized

    def validate(self, attrs):
        for field_name in (
            "base_tuition_inr",
            "lab_tech_fee_inr",
            "transport_fee_inr",
            "library_fee_inr",
            "late_fine_amount_inr",
            "late_fine_cap_inr",
        ):
            val = attrs.get(field_name)
            if val is not None and val < Decimal("0.00"):
                raise serializers.ValidationError({field_name: "Amount cannot be negative."})

        if self.instance is None:
            standard_keys = (
                "base_tuition_inr",
                "lab_tech_fee_inr",
                "transport_fee_inr",
                "library_fee_inr",
            )
            has_explicit_heads = any(k in self.initial_data for k in standard_keys) or bool(
                attrs.get("fee_heads_json")
            )
            if has_explicit_heads:
                for k in standard_keys:
                    if k not in self.initial_data:
                        attrs[k] = Decimal("0.00")

        return attrs


class GenerateStructureInvoicesSerializer(serializers.Serializer):
    period_label = serializers.CharField(max_length=100)
    due_date = serializers.DateField(required=False, allow_null=True, default=None)
    academic_session = serializers.UUIDField(required=False, allow_null=True, default=None)


class AssessLateFineSerializer(serializers.Serializer):
    amount_inr = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        required=False,
        allow_null=True,
        default=None,
        min_value=Decimal("0.01"),
    )
    idempotency_key = serializers.CharField(
        max_length=120,
        required=False,
        allow_null=True,
        default=None,
    )
    force_overdue = serializers.BooleanField(required=False, default=False)
    as_of_date = serializers.DateField(required=False, allow_null=True, default=None)
    narration = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class ScholarshipGrantSerializer(serializers.ModelSerializer):
    class Meta:
        model = ScholarshipGrant
        fields = [
            "id",
            "student",
            "admission_number",
            "student_name",
            "scheme_name",
            "category",
            "waiver_pct",
            "waiver_amount_inr",
            "funding_agency",
            "sanction_ref",
            "status",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class FeeReceiptSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeeReceipt
        fields = [
            "id",
            "receipt_number",
            "invoice",
            "admission_number",
            "student_name",
            "amount_inr",
            "payment_mode",
            "period_label",
            "cashier_name",
            "paid_at",
            "status",
            "reversal_reason",
            "reversed_at",
            "idempotency_key",
        ]
        read_only_fields = ["id", "paid_at", "status", "reversed_at"]


class FeeTransactionSerializer(serializers.ModelSerializer):
    invoice_number = serializers.CharField(source="invoice.invoice_number", read_only=True)
    admission_number = serializers.CharField(source="invoice.admission_number", read_only=True)
    student_name = serializers.CharField(source="invoice.student_name", read_only=True)
    class_section_label = serializers.CharField(source="invoice.class_section_label", read_only=True)
    receipt_number = serializers.SerializerMethodField()
    receipt_status = serializers.SerializerMethodField()
    payment_mode = serializers.SerializerMethodField()

    class Meta:
        model = FeeTransaction
        fields = [
            "id",
            "invoice",
            "invoice_number",
            "admission_number",
            "student_name",
            "class_section_label",
            "receipt",
            "receipt_number",
            "receipt_status",
            "payment_mode",
            "transaction_type",
            "amount_inr",
            "narration",
            "idempotency_key",
            "created_at",
        ]

    def get_receipt_number(self, obj):
        return obj.receipt.receipt_number if obj.receipt_id else None

    def get_receipt_status(self, obj):
        return obj.receipt.status if obj.receipt_id else None

    def get_payment_mode(self, obj):
        return obj.receipt.payment_mode if obj.receipt_id else None


class StudentFeeInvoiceSerializer(serializers.ModelSerializer):
    receipts = FeeReceiptSerializer(many=True, read_only=True)
    fee_structure_name = serializers.SerializerMethodField()

    class Meta:
        model = StudentFeeInvoice
        fields = [
            "id",
            "invoice_number",
            "student",
            "fee_structure",
            "fee_structure_name",
            "academic_session",
            "admission_number",
            "student_name",
            "class_section_label",
            "payment_plan",
            "period_label",
            "due_date",
            "gross_fee_inr",
            "scholarship_relief_inr",
            "net_assessed_fee_inr",
            "late_fine_inr",
            "late_fine_assessed_at",
            "paid_amount_inr",
            "due_amount_inr",
            "status",
            "receipts",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "net_assessed_fee_inr",
            "late_fine_inr",
            "late_fine_assessed_at",
            "paid_amount_inr",
            "due_amount_inr",
            "status",
            "created_at",
        ]

    def get_fee_structure_name(self, obj):
        if not obj.fee_structure_id:
            return None
        return obj.fee_structure.name or obj.fee_structure.grade_class_label

    def validate(self, attrs):
        gross = attrs.get("gross_fee_inr", Decimal("54000.00"))
        relief = attrs.get("scholarship_relief_inr", Decimal("0.00"))
        if gross <= Decimal("0.00"):
            raise serializers.ValidationError({"gross_fee_inr": "Gross fee must be greater than zero."})
        if relief < Decimal("0.00") or relief > gross:
            raise serializers.ValidationError(
                {"scholarship_relief_inr": "Scholarship relief must be between 0 and gross fee."}
            )
        return attrs


class CollectPaymentSerializer(serializers.Serializer):
    invoice_id = serializers.UUIDField()
    receipt_number = serializers.CharField(max_length=50)
    amount_inr = serializers.DecimalField(max_digits=12, decimal_places=2)
    payment_mode = serializers.CharField(max_length=50, required=False, default="UPI / QR Code")
    period_label = serializers.CharField(max_length=100, required=False, default="Installment Payment")
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_null=True, default=None)


class ReverseReceiptSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255)


class FeeStructureListCreateView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = FeeStructureSerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _scope_structure_qs(
            FeeStructure.objects.select_related("academic_session", "grade_class"),
            request,
            membership,
        )
        include_archived = str(request.query_params.get("include_archived", "")).lower() in ("1", "true", "yes")
        is_active_param = request.query_params.get("is_active")
        if is_active_param is not None:
            if is_active_param.lower() in ("1", "true"):
                qs = qs.filter(is_active=True)
            elif is_active_param.lower() in ("0", "false"):
                qs = qs.filter(is_active=False)
        elif not include_archived:
            qs = qs.filter(is_active=True)

        payload = FeeStructureSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = FeeStructureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = dict(serializer.validated_data)

        grade_class = validated.get("grade_class")
        if grade_class and grade_class.school_id != request.school.id:
            raise VidyaFlowError(
                message="Selected grade class does not belong to the active school.",
                code="CROSS_SCHOOL_REFERENCE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        academic_session = validated.get("academic_session")
        if academic_session and academic_session.school_id != request.school.id:
            raise VidyaFlowError(
                message="Selected academic session does not belong to the active school.",
                code="CROSS_SCHOOL_REFERENCE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        _ensure_grade_class_in_scope(request, membership, grade_class.id if grade_class else None)

        if grade_class and "grade_class_label" not in request.data:
            validated["grade_class_label"] = grade_class.name

        structure = FeeStructure(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
            **validated,
        )
        structure.annual_total_inr = structure.compute_annual_total()
        structure.save()

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="FEE_STRUCTURE_CREATED",
            target_type="FeeStructure",
            target_id=str(structure.id),
            metadata={
                "name": structure.name or structure.grade_class_label,
                "annual_total_inr": str(structure.annual_total_inr),
            },
        )
        payload = FeeStructureSerializer(structure).data
        return Response({"success": True, "data": payload, "structure": payload}, status=status.HTTP_201_CREATED)


class FeeStructureDetailView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = FeeStructureSerializer
    permission_classes = [HasWorkDivisionAccess]

    def _get_structure(self, request, pk, membership):
        qs = _scope_structure_qs(
            FeeStructure.objects.select_related("academic_session", "grade_class"),
            request,
            membership,
        )
        return get_object_or_404(qs, id=pk)

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        structure = self._get_structure(request, pk, membership)
        payload = FeeStructureSerializer(structure).data
        return Response({"success": True, "data": payload, "structure": payload})

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        structure = self._get_structure(request, pk, membership)
        serializer = FeeStructureSerializer(structure, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        validated = dict(serializer.validated_data)

        if "grade_class" in validated:
            gc = validated["grade_class"]
            if gc and gc.school_id != request.school.id:
                raise VidyaFlowError(
                    message="Selected grade class does not belong to the active school.",
                    code="CROSS_SCHOOL_REFERENCE",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            _ensure_grade_class_in_scope(request, membership, gc.id if gc else None)
            if gc and "grade_class_label" not in request.data:
                validated["grade_class_label"] = gc.name

        if "academic_session" in validated:
            sess = validated["academic_session"]
            if sess and sess.school_id != request.school.id:
                raise VidyaFlowError(
                    message="Selected academic session does not belong to the active school.",
                    code="CROSS_SCHOOL_REFERENCE",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

        for field_name, val in validated.items():
            setattr(structure, field_name, val)

        if "is_active" in validated:
            structure.archived_at = None if validated["is_active"] else (structure.archived_at or timezone.now())

        structure.updated_by_id = membership.user_id
        structure.annual_total_inr = structure.compute_annual_total()
        structure.save()

        record_audit_event(
            school_id=request.school.id,
            tenant_id=request.school.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Finance",
            action="FEE_STRUCTURE_UPDATED",
            target_type="FeeStructure",
            target_id=str(structure.id),
            metadata={"annual_total_inr": str(structure.annual_total_inr), "is_active": structure.is_active},
        )
        payload = FeeStructureSerializer(structure).data
        return Response({"success": True, "data": payload, "structure": payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        structure = self._get_structure(request, pk, membership)
        if structure.is_active:
            structure.is_active = False
            structure.archived_at = timezone.now()
            structure.updated_by_id = membership.user_id
            structure.save(update_fields=["is_active", "archived_at", "updated_by_id", "updated_at"])
            record_audit_event(
                school_id=request.school.id,
                tenant_id=request.school.tenant_id,
                actor_user_id=membership.user_id,
                actor_name=membership.user.full_name,
                actor_role_label=membership.user_type,
                category="Finance",
                action="FEE_STRUCTURE_ARCHIVED",
                target_type="FeeStructure",
                target_id=str(structure.id),
                status="Warning",
            )
        payload = FeeStructureSerializer(structure).data
        return Response({"success": True, "data": payload, "structure": payload})


class FeeStructureGenerateInvoicesView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = GenerateStructureInvoicesSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        structure = get_object_or_404(
            _scope_structure_qs(
                FeeStructure.objects.select_related("academic_session", "grade_class"),
                request,
                membership,
            ),
            id=pk,
        )
        serializer = GenerateStructureInvoicesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        session_obj = None
        if d.get("academic_session"):
            session_obj = get_object_or_404(
                AcademicSession, id=d["academic_session"], school=request.school
            )

        scope = _get_executive_class_scope(request, membership)
        allowed_student_ids = None
        if scope is not None:
            allowed_student_ids = set(
                _scope_student_linked_qs(
                    Student.objects.all(), request, membership, student_prefix=""
                ).values_list("id", flat=True)
            )

        result = generate_invoices_for_structure(
            structure=structure,
            actor_membership=membership,
            period_label=d["period_label"],
            due_date=d.get("due_date"),
            academic_session=session_obj,
            branch=getattr(request, "branch", None),
            allowed_student_ids=allowed_student_ids,
        )
        invoices_payload = StudentFeeInvoiceSerializer(result["created_invoices"], many=True).data
        payload = {
            "created_count": result["created_count"],
            "skipped_count": result["skipped_count"],
            "period_label": result["period_label"],
            "due_date": result["due_date"],
            "invoices": invoices_payload,
        }
        return Response(
            {"success": True, "data": payload, **payload},
            status=status.HTTP_201_CREATED if result["created_count"] > 0 else status.HTTP_200_OK,
        )


def _filtered_invoices_qs(request, membership):
    qs = _scope_student_linked_qs(
        StudentFeeInvoice.objects.select_related("fee_structure", "academic_session", "student").prefetch_related("receipts"),
        request,
        membership,
    )
    adm_no = request.query_params.get("admission_number")
    if adm_no:
        qs = qs.filter(admission_number=adm_no)
    status_param = request.query_params.get("status")
    if status_param:
        qs = qs.filter(status__iexact=status_param)
    structure_id = request.query_params.get("fee_structure")
    if structure_id:
        qs = qs.filter(fee_structure_id=structure_id)
    search = (request.query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(invoice_number__icontains=search)
            | Q(student_name__icontains=search)
            | Q(admission_number__icontains=search)
            | Q(class_section_label__icontains=search)
            | Q(period_label__icontains=search)
        )
    return qs


class StudentFeeInvoiceListCreateView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = StudentFeeInvoiceSerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _filtered_invoices_qs(request, membership)
        from common.pagination import paginate_api_queryset
        return paginate_api_queryset(
            request,
            qs,
            StudentFeeInvoiceSerializer,
            default_page_size=20,
            max_page_size=100,
            fallback_limit=250,
        )

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = StudentFeeInvoiceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = dict(serializer.validated_data)

        student = validated.get("student")
        if student and student.school_id != request.school.id:
            raise VidyaFlowError(
                message="Selected student does not belong to the active school.",
                code="CROSS_SCHOOL_REFERENCE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if student is None and validated.get("admission_number"):
            matched = Student.objects.for_school(request.school.id).filter(
                admission_number=validated["admission_number"]
            )
            if matched.count() == 1:
                student = matched.first()
                validated["student"] = student

        _ensure_student_in_scope(request, membership, student)

        fee_structure = validated.get("fee_structure")
        if fee_structure and fee_structure.school_id != request.school.id:
            raise VidyaFlowError(
                message="Selected fee structure does not belong to the active school.",
                code="CROSS_SCHOOL_REFERENCE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        academic_session = validated.get("academic_session")
        if academic_session and academic_session.school_id != request.school.id:
            raise VidyaFlowError(
                message="Selected academic session does not belong to the active school.",
                code="CROSS_SCHOOL_REFERENCE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        gross = Decimal(str(validated.get("gross_fee_inr", Decimal("54000.00")))).quantize(Decimal("0.01"))
        relief = Decimal(str(validated.get("scholarship_relief_inr", Decimal("0.00")))).quantize(Decimal("0.01"))
        net_assessed = max(Decimal("0.00"), gross - relief).quantize(Decimal("0.01"))
        due_date = validated.get("due_date")
        today = timezone.localdate()

        computed_status = (
            StudentFeeInvoice.Status.CLEARED
            if net_assessed <= Decimal("0.00")
            else (
                StudentFeeInvoice.Status.OVERDUE
                if due_date is not None and due_date < today
                else StudentFeeInvoice.Status.PENDING
            )
        )

        validated["gross_fee_inr"] = gross
        validated["scholarship_relief_inr"] = relief
        validated["net_assessed_fee_inr"] = net_assessed
        validated["late_fine_inr"] = Decimal("0.00")
        validated["late_fine_assessed_at"] = None
        validated["paid_amount_inr"] = Decimal("0.00")
        validated["due_amount_inr"] = net_assessed
        validated["status"] = computed_status

        inv = StudentFeeInvoice.objects.create(
            school=request.school,
            branch=(student.branch if student and student.branch_id else getattr(request, "branch", None)),
            created_by_id=membership.user_id,
            **validated,
        )
        payload = StudentFeeInvoiceSerializer(inv).data
        return Response({"success": True, "data": payload, "invoice": payload}, status=status.HTTP_201_CREATED)


class StudentFeeInvoiceExportView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    required_action = "export"
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _filtered_invoices_qs(request, membership)

        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="fee-invoices.csv"'
        writer = csv.writer(response)
        writer.writerow(
            [
                "Invoice Number",
                "Admission Number",
                "Student Name",
                "Class Section",
                "Period",
                "Due Date",
                "Payment Plan",
                "Gross Fee (INR)",
                "Scholarship Relief (INR)",
                "Net Assessed (INR)",
                "Late Fine (INR)",
                "Paid (INR)",
                "Due (INR)",
                "Status",
            ]
        )
        for inv in qs:
            writer.writerow(
                [
                    _csv_safe(inv.invoice_number),
                    _csv_safe(inv.admission_number),
                    _csv_safe(inv.student_name),
                    _csv_safe(inv.class_section_label),
                    _csv_safe(inv.period_label),
                    inv.due_date.isoformat() if inv.due_date else "",
                    _csv_safe(inv.payment_plan),
                    f"{inv.gross_fee_inr:.2f}",
                    f"{inv.scholarship_relief_inr:.2f}",
                    f"{inv.net_assessed_fee_inr:.2f}",
                    f"{inv.late_fine_inr:.2f}",
                    f"{inv.paid_amount_inr:.2f}",
                    f"{inv.due_amount_inr:.2f}",
                    _csv_safe(inv.status),
                ]
            )
        return response


class AssessLateFineView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = AssessLateFineSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        invoice = get_object_or_404(
            _scope_student_linked_qs(
                StudentFeeInvoice.objects.select_related("fee_structure", "student"),
                request,
                membership,
            ),
            id=pk,
        )
        serializer = AssessLateFineSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        tx, created = assess_late_fine(
            invoice=invoice,
            actor_membership=membership,
            amount_inr=d.get("amount_inr"),
            idempotency_key=d.get("idempotency_key"),
            force_overdue=d.get("force_overdue", False),
            as_of_date=d.get("as_of_date"),
            narration=d.get("narration", ""),
        )
        invoice.refresh_from_db()
        payload = {
            "transaction": FeeTransactionSerializer(tx).data,
            "invoice": StudentFeeInvoiceSerializer(invoice).data,
            "idempotent_replay": not created,
        }
        return Response(
            {"success": True, "data": payload, **payload},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class FeePaymentCollectView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = CollectPaymentSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = CollectPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        invoice = get_object_or_404(
            _scope_student_linked_qs(StudentFeeInvoice.objects.all(), request, membership),
            id=d["invoice_id"],
        )

        receipt, created = collect_fee_payment(
            invoice=invoice,
            actor_membership=membership,
            amount_inr=Decimal(str(d["amount_inr"])),
            receipt_number=d["receipt_number"],
            payment_mode=d.get("payment_mode", "UPI / QR Code"),
            period_label=d.get("period_label", "Installment Payment"),
            idempotency_key=d.get("idempotency_key"),
        )
        payload = {
            "receipt": FeeReceiptSerializer(receipt).data,
            "invoice": StudentFeeInvoiceSerializer(invoice).data,
            "idempotent_replay": not created,
        }
        return Response(
            {"success": True, "data": payload, **payload},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class FeeReceiptDetailView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = FeeReceiptSerializer
    permission_classes = [HasWorkDivisionAccess]

    def _get_receipt(self, request, pk, membership):
        qs = _scope_student_linked_qs(
            FeeReceipt.objects.select_related("invoice", "invoice__student", "school", "branch"),
            request,
            membership,
            student_prefix="invoice__student__",
        )
        return get_object_or_404(qs, id=pk)

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        receipt = self._get_receipt(request, pk, membership)
        inv = receipt.invoice
        payload = {
            "receipt": FeeReceiptSerializer(receipt).data,
            "invoice": {
                "id": str(inv.id),
                "invoice_number": inv.invoice_number,
                "class_section_label": inv.class_section_label,
                "period_label": inv.period_label,
                "due_date": inv.due_date.isoformat() if inv.due_date else None,
                "payment_plan": inv.payment_plan,
                "gross_fee_inr": f"{inv.gross_fee_inr:.2f}",
                "scholarship_relief_inr": f"{inv.scholarship_relief_inr:.2f}",
                "net_assessed_fee_inr": f"{inv.net_assessed_fee_inr:.2f}",
                "late_fine_inr": f"{inv.late_fine_inr:.2f}",
                "paid_amount_inr": f"{inv.paid_amount_inr:.2f}",
                "due_amount_inr": f"{inv.due_amount_inr:.2f}",
                "status": inv.status,
            },
            "school": {
                "name": receipt.school.name,
                "short_code": receipt.school.short_code,
                "city": receipt.school.city,
            },
            "branch": (
                {"id": str(receipt.branch.id), "code": receipt.branch.code, "name": receipt.branch.name}
                if receipt.branch_id
                else None
            ),
        }
        return Response({"success": True, "data": payload, **payload})

    def delete(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        receipt = self._get_receipt(request, pk, membership)
        # Triggers FeeReceipt.delete() immutability guard -> 403 IMMUTABLE_FINANCIAL_RECORD
        receipt.delete()
        return Response({"success": False})


class FeeReceiptReverseView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    required_action = "approve"
    serializer_class = ReverseReceiptSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        receipt = get_object_or_404(
            _scope_student_linked_qs(
                FeeReceipt.objects.select_related("invoice"),
                request,
                membership,
                student_prefix="invoice__student__",
            ),
            id=pk,
        )
        serializer = ReverseReceiptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reversed_rec = reverse_fee_receipt(
            receipt=receipt,
            actor_membership=membership,
            reason=serializer.validated_data["reason"],
        )
        payload = {
            "receipt": FeeReceiptSerializer(reversed_rec).data,
            "invoice": StudentFeeInvoiceSerializer(reversed_rec.invoice).data,
        }
        return Response({"success": True, "data": payload, **payload})


class FeeLedgerListView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = FeeTransactionSerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _scope_student_linked_qs(
            FeeTransaction.objects.select_related("invoice", "receipt"),
            request,
            membership,
            student_prefix="invoice__student__",
        )
        txn_type = request.query_params.get("transaction_type")
        if txn_type:
            qs = qs.filter(transaction_type=txn_type)
        invoice_id = request.query_params.get("invoice_id")
        if invoice_id:
            qs = qs.filter(invoice_id=invoice_id)
        adm_no = request.query_params.get("admission_number")
        if adm_no:
            qs = qs.filter(invoice__admission_number=adm_no)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(invoice__invoice_number__icontains=search)
                | Q(invoice__student_name__icontains=search)
                | Q(invoice__admission_number__icontains=search)
                | Q(receipt__receipt_number__icontains=search)
                | Q(narration__icontains=search)
            )
        payload = FeeTransactionSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})


class ScholarshipGrantListCreateView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = ScholarshipGrantSerializer
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        qs = _scope_student_linked_qs(ScholarshipGrant.objects.all(), request, membership)
        adm_no = request.query_params.get("admission_number")
        if adm_no:
            qs = qs.filter(admission_number=adm_no)
        payload = ScholarshipGrantSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = ScholarshipGrantSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = dict(serializer.validated_data)

        student = validated.get("student")
        if student and student.school_id != request.school.id:
            raise VidyaFlowError(
                message="Selected student does not belong to the active school.",
                code="CROSS_SCHOOL_REFERENCE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if student is None and validated.get("admission_number"):
            matched = Student.objects.for_school(request.school.id).filter(
                admission_number=validated["admission_number"]
            )
            if matched.count() == 1:
                student = matched.first()
                validated["student"] = student

        _ensure_student_in_scope(request, membership, student)

        grant = ScholarshipGrant.objects.create(
            school=request.school,
            branch=(student.branch if student and student.branch_id else getattr(request, "branch", None)),
            created_by_id=membership.user_id,
            **validated,
        )
        payload = ScholarshipGrantSerializer(grant).data
        return Response({"success": True, "data": payload, "scholarship": payload}, status=status.HTTP_201_CREATED)


class ChartOfAccountListCreateView(APIView):
    work_division = WorkDivision.FEES_FINANCE
    serializer_class = ChartOfAccountSerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsSchoolAdminOnly()]
        return [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = ChartOfAccount.objects.for_school(request.school.id).for_branch(_branch_id(request))
        payload = ChartOfAccountSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = ChartOfAccountSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        coa = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = ChartOfAccountSerializer(coa).data
        return Response({"success": True, "data": payload, "account": payload}, status=status.HTTP_201_CREATED)
