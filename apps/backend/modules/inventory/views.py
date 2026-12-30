from decimal import Decimal

from django.db.models import Count, Q, Sum
from rest_framework import serializers
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    IsAuthenticatedTenantMember,
    effective_roles,
    evaluate_staff_responsibility,
    request_has_role,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from core.users.models import UserType
from .models import (
    AssetMaintenanceLog,
    FixedAssetRecord,
    InventoryDisposalRecord,
    InventoryStockItem,
    PurchaseOrder,
    StockIssueRecord,
    StockReceipt,
)
from .services import (
    complete_maintenance_log,
    create_maintenance_log,
    issue_stock,
    place,
    process,
    record_disposal,
    return_issued_stock,
    scoped,
)


class Principal(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.SCHOOL_EXECUTIVE,
        )


class HasInventoryLifecycleAccess(BasePermission):
    """
    Allows SCHOOL_ADMIN, SCHOOL_EXECUTIVE, PLATFORM_ADMIN, PLATFORM_EXECUTIVE,
    or TEACHER with active INVENTORY / ASSETS_MAINTENANCE responsibility.
    Denies STUDENT, PARENT, and unscoped TEACHER.
    """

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
        action = getattr(view, "required_action", None) or self.METHOD_ACTION_MAP.get(request.method, "view")
        divisions = getattr(
            view,
            "allowed_work_divisions",
            (WorkDivision.INVENTORY, WorkDivision.ASSETS_MAINTENANCE),
        )
        branch_id = str(request.branch.id) if getattr(request, "branch", None) else None
        return any(
            evaluate_staff_responsibility(
                membership,
                work_division=division,
                action=action,
                branch_id=branch_id,
                effective_user_types=effective_roles(request),
            )
            for division in divisions
        )


class OrderInput(serializers.Serializer):
    item = serializers.UUIDField()
    reference = serializers.RegexField(r"^[a-zA-Z0-9/_-]+$", max_length=50)
    supplier = serializers.CharField(max_length=150)
    quantity = serializers.IntegerField(min_value=1, max_value=1000000)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))

    def validate_reference(self, value):
        return value.upper()


class Action(serializers.Serializer):
    action = serializers.ChoiceField(choices=["receive", "cancel"])
    expected_received = serializers.IntegerField(min_value=0, max_value=1000000)
    quantity = serializers.IntegerField(min_value=1, max_value=1000000, required=False)


class Receipt(serializers.ModelSerializer):
    class Meta:
        model = StockReceipt
        fields = ["id", "quantity", "created_at"]


class Order(serializers.ModelSerializer):
    receipts = Receipt(many=True)

    class Meta:
        model = PurchaseOrder
        fields = ["id", "reference", "supplier", "item", "quantity", "unit_price", "received", "cancelled", "receipts"]


class Orders(APIView):
    permission_classes = [Principal]
    serializer_class = OrderInput

    def get(self, request):
        rows = scoped(PurchaseOrder, request).prefetch_related("receipts")
        stock = scoped(InventoryStockItem, request).values("id", "sku_code", "item_name", "quantity_on_hand", "unit_label")
        return Response({"results": Order(rows, many=True).data, "stock": list(stock)})

    def post(self, request):
        data = OrderInput(data=request.data)
        data.is_valid(raise_exception=True)
        return Response(Order(place(request, **data.validated_data)).data, status=201)


class Delivery(APIView):
    permission_classes = [Principal]
    serializer_class = Action

    def post(self, request, pk):
        data = Action(data=request.data)
        data.is_valid(raise_exception=True)
        process(request, pk, **data.validated_data)
        return Response(status=204)


def _format_inr(value) -> str:
    return f"{(value or Decimal('0.00')):.2f}"


class StockIssueCreateSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    issued_to = serializers.CharField(max_length=150)
    purpose = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    quantity_issued = serializers.IntegerField(min_value=1, max_value=1000000)
    issued_on = serializers.DateField(required=False, allow_null=True)

    def validate_issued_to(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Recipient department, lab, or staff name is required.")
        return cleaned


class StockIssueReturnSerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=1, max_value=1000000)


class StockIssueSerializer(serializers.ModelSerializer):
    sku_code = serializers.CharField(source="item.sku_code")
    item_name = serializers.CharField(source="item.item_name")
    unit_label = serializers.CharField(source="item.unit_label")
    item_quantity_on_hand = serializers.IntegerField(source="item.quantity_on_hand")
    quantity_remaining = serializers.SerializerMethodField()

    class Meta:
        model = StockIssueRecord
        fields = [
            "id",
            "item",
            "sku_code",
            "item_name",
            "unit_label",
            "item_quantity_on_hand",
            "issued_to",
            "purpose",
            "quantity_issued",
            "quantity_returned",
            "quantity_remaining",
            "status",
            "issued_on",
            "returned_at",
            "created_at",
        ]

    def get_quantity_remaining(self, obj):
        return max(obj.quantity_issued - obj.quantity_returned, 0)


class AssetMaintenanceCreateSerializer(serializers.Serializer):
    asset = serializers.UUIDField()
    maintenance_type = serializers.ChoiceField(
        choices=AssetMaintenanceLog.MaintenanceType.choices,
        default=AssetMaintenanceLog.MaintenanceType.CORRECTIVE,
    )
    vendor_or_technician = serializers.CharField(max_length=150)
    reported_issue = serializers.CharField(max_length=255)
    resolution_notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    cost_inr = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
        default=Decimal("0.00"),
    )
    scheduled_date = serializers.DateField(required=False, allow_null=True)
    status = serializers.ChoiceField(
        choices=AssetMaintenanceLog.Status.choices,
        required=False,
        default=AssetMaintenanceLog.Status.IN_PROGRESS,
    )

    def validate_vendor_or_technician(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Vendor or technician name is required.")
        return cleaned

    def validate_reported_issue(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Reported issue description is required.")
        return cleaned


class AssetMaintenanceCompleteSerializer(serializers.Serializer):
    resolution_notes = serializers.CharField(max_length=255)
    cost_inr = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
        allow_null=True,
    )

    def validate_resolution_notes(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Resolution notes are required.")
        return cleaned


class AssetMaintenanceSerializer(serializers.ModelSerializer):
    asset_tag = serializers.CharField(source="asset.asset_tag")
    asset_name = serializers.CharField(source="asset.asset_name")
    location_room = serializers.CharField(source="asset.location_room")
    asset_condition_status = serializers.CharField(source="asset.condition_status")

    class Meta:
        model = AssetMaintenanceLog
        fields = [
            "id",
            "asset",
            "asset_tag",
            "asset_name",
            "location_room",
            "asset_condition_status",
            "maintenance_type",
            "vendor_or_technician",
            "reported_issue",
            "resolution_notes",
            "cost_inr",
            "scheduled_date",
            "completed_at",
            "status",
            "created_at",
        ]


class InventoryDisposalCreateSerializer(serializers.Serializer):
    asset = serializers.UUIDField(required=False, allow_null=True, default=None)
    stock_item = serializers.UUIDField(required=False, allow_null=True, default=None)
    quantity = serializers.IntegerField(min_value=1, max_value=1000000, required=False, default=1)
    disposal_method = serializers.ChoiceField(
        choices=InventoryDisposalRecord.DisposalMethod.choices,
        default=InventoryDisposalRecord.DisposalMethod.WRITE_OFF,
    )
    disposal_date = serializers.DateField(required=False, allow_null=True)
    salvage_value_inr = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
        default=Decimal("0.00"),
    )
    reason = serializers.CharField(max_length=255)
    approved_by_name = serializers.CharField(max_length=150)
    reference_code = serializers.RegexField(r"^[a-zA-Z0-9/_-]+$", max_length=50)

    def validate_reference_code(self, value):
        return value.strip().upper()

    def validate_reason(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Disposal reason is required.")
        return cleaned

    def validate_approved_by_name(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Approver name is required.")
        return cleaned

    def validate(self, attrs):
        has_asset = bool(attrs.get("asset"))
        has_stock = bool(attrs.get("stock_item"))
        if has_asset == has_stock:
            raise serializers.ValidationError(
                "Provide either an asset or a stock_item to dispose, not both."
            )
        return attrs


class InventoryDisposalSerializer(serializers.ModelSerializer):
    target_type = serializers.SerializerMethodField()
    asset_tag = serializers.SerializerMethodField()
    asset_name = serializers.SerializerMethodField()
    sku_code = serializers.SerializerMethodField()
    stock_item_name = serializers.SerializerMethodField()
    unit_label = serializers.SerializerMethodField()

    class Meta:
        model = InventoryDisposalRecord
        fields = [
            "id",
            "target_type",
            "asset",
            "asset_tag",
            "asset_name",
            "stock_item",
            "sku_code",
            "stock_item_name",
            "unit_label",
            "quantity",
            "disposal_method",
            "disposal_date",
            "salvage_value_inr",
            "reason",
            "approved_by_name",
            "reference_code",
            "created_at",
        ]

    def get_target_type(self, obj):
        return "asset" if obj.asset_id else "stock"

    def get_asset_tag(self, obj):
        return obj.asset.asset_tag if obj.asset_id else None

    def get_asset_name(self, obj):
        return obj.asset.asset_name if obj.asset_id else None

    def get_sku_code(self, obj):
        return obj.stock_item.sku_code if obj.stock_item_id else None

    def get_stock_item_name(self, obj):
        return obj.stock_item.item_name if obj.stock_item_id else None

    def get_unit_label(self, obj):
        return obj.stock_item.unit_label if obj.stock_item_id else None


class StockIssuesView(APIView):
    permission_classes = [HasInventoryLifecycleAccess]
    allowed_work_divisions = (WorkDivision.INVENTORY, WorkDivision.ASSETS_MAINTENANCE)
    serializer_class = StockIssueCreateSerializer

    def get(self, request):
        base_qs = scoped(StockIssueRecord, request).select_related("item")
        agg = base_qs.aggregate(
            active_issues=Count(
                "id",
                filter=Q(
                    status__in=[
                        StockIssueRecord.Status.ISSUED,
                        StockIssueRecord.Status.PARTIALLY_RETURNED,
                    ]
                ),
            ),
            total_issued=Sum("quantity_issued"),
            total_returned=Sum("quantity_returned"),
        )
        qs = base_qs
        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter in {c[0] for c in StockIssueRecord.Status.choices}:
            qs = qs.filter(status=status_filter)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(item__item_name__icontains=q)
                | Q(item__sku_code__icontains=q)
                | Q(issued_to__icontains=q)
                | Q(purpose__icontains=q)
            )

        stock = list(
            scoped(InventoryStockItem, request).values(
                "id", "sku_code", "item_name", "category", "quantity_on_hand", "reorder_threshold", "unit_label"
            )
        )
        total_issued = agg["total_issued"] or 0
        total_returned = agg["total_returned"] or 0
        return Response(
            {
                "results": StockIssueSerializer(qs, many=True).data,
                "stock": stock,
                "summary": {
                    "active_issues": agg["active_issues"] or 0,
                    "total_units_issued": total_issued,
                    "total_units_outstanding": max(total_issued - total_returned, 0),
                },
            }
        )

    def post(self, request):
        serializer = StockIssueCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        record = issue_stock(request, **serializer.validated_data)
        return Response({"data": StockIssueSerializer(record).data}, status=201)


class StockIssueReturnView(APIView):
    permission_classes = [HasInventoryLifecycleAccess]
    allowed_work_divisions = (WorkDivision.INVENTORY, WorkDivision.ASSETS_MAINTENANCE)
    required_action = "edit"
    serializer_class = StockIssueReturnSerializer

    def post(self, request, pk):
        serializer = StockIssueReturnSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        record = return_issued_stock(request, pk, **serializer.validated_data)
        return Response({"data": StockIssueSerializer(record).data})


class AssetMaintenanceView(APIView):
    permission_classes = [HasInventoryLifecycleAccess]
    allowed_work_divisions = (WorkDivision.ASSETS_MAINTENANCE, WorkDivision.INVENTORY)
    serializer_class = AssetMaintenanceCreateSerializer

    def get(self, request):
        base_qs = scoped(AssetMaintenanceLog, request).select_related("asset")
        agg = base_qs.aggregate(
            open_count=Count(
                "id",
                filter=Q(
                    status__in=[
                        AssetMaintenanceLog.Status.SCHEDULED,
                        AssetMaintenanceLog.Status.IN_PROGRESS,
                    ]
                ),
            ),
            completed_count=Count("id", filter=Q(status=AssetMaintenanceLog.Status.COMPLETED)),
            total_cost=Sum("cost_inr"),
        )
        qs = base_qs
        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter in {c[0] for c in AssetMaintenanceLog.Status.choices}:
            qs = qs.filter(status=status_filter)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(asset__asset_tag__icontains=q)
                | Q(asset__asset_name__icontains=q)
                | Q(vendor_or_technician__icontains=q)
                | Q(reported_issue__icontains=q)
            )

        assets = list(
            scoped(FixedAssetRecord, request).values(
                "id",
                "asset_tag",
                "asset_name",
                "location_room",
                "purchase_value_inr",
                "condition_status",
                "last_service_notes",
            )
        )
        return Response(
            {
                "results": AssetMaintenanceSerializer(qs, many=True).data,
                "assets": assets,
                "summary": {
                    "open_count": agg["open_count"] or 0,
                    "completed_count": agg["completed_count"] or 0,
                    "total_cost_inr": _format_inr(agg["total_cost"]),
                },
            }
        )

    def post(self, request):
        serializer = AssetMaintenanceCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        log = create_maintenance_log(request, **serializer.validated_data)
        return Response({"data": AssetMaintenanceSerializer(log).data}, status=201)


class AssetMaintenanceCompleteView(APIView):
    permission_classes = [HasInventoryLifecycleAccess]
    allowed_work_divisions = (WorkDivision.ASSETS_MAINTENANCE, WorkDivision.INVENTORY)
    required_action = "edit"
    serializer_class = AssetMaintenanceCompleteSerializer

    def post(self, request, pk):
        serializer = AssetMaintenanceCompleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        log = complete_maintenance_log(request, pk, **serializer.validated_data)
        return Response({"data": AssetMaintenanceSerializer(log).data})


class InventoryDisposalsView(APIView):
    permission_classes = [HasInventoryLifecycleAccess]
    allowed_work_divisions = (WorkDivision.INVENTORY, WorkDivision.ASSETS_MAINTENANCE)
    serializer_class = InventoryDisposalCreateSerializer

    def get(self, request):
        base_qs = scoped(InventoryDisposalRecord, request).select_related("asset", "stock_item")
        agg = base_qs.aggregate(
            total_records=Count("id"),
            assets_retired=Count("id", filter=Q(asset__isnull=False)),
            stock_units_written_off=Sum("quantity", filter=Q(stock_item__isnull=False)),
            total_salvage=Sum("salvage_value_inr"),
        )
        qs = base_qs
        target_type = (request.query_params.get("target_type") or "").strip().lower()
        if target_type == "asset":
            qs = qs.filter(asset__isnull=False)
        elif target_type == "stock":
            qs = qs.filter(stock_item__isnull=False)

        method = (request.query_params.get("method") or "").strip().lower()
        if method in {c[0] for c in InventoryDisposalRecord.DisposalMethod.choices}:
            qs = qs.filter(disposal_method=method)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(reference_code__icontains=q)
                | Q(reason__icontains=q)
                | Q(approved_by_name__icontains=q)
                | Q(asset__asset_tag__icontains=q)
                | Q(asset__asset_name__icontains=q)
                | Q(stock_item__sku_code__icontains=q)
                | Q(stock_item__item_name__icontains=q)
            )

        assets = list(
            scoped(FixedAssetRecord, request).values(
                "id",
                "asset_tag",
                "asset_name",
                "location_room",
                "purchase_value_inr",
                "condition_status",
            )
        )
        stock = list(
            scoped(InventoryStockItem, request).values(
                "id", "sku_code", "item_name", "quantity_on_hand", "unit_label"
            )
        )
        return Response(
            {
                "results": InventoryDisposalSerializer(qs, many=True).data,
                "assets": assets,
                "stock": stock,
                "summary": {
                    "total_records": agg["total_records"] or 0,
                    "assets_retired": agg["assets_retired"] or 0,
                    "stock_units_written_off": agg["stock_units_written_off"] or 0,
                    "total_salvage_inr": _format_inr(agg["total_salvage"]),
                },
            }
        )

    def post(self, request):
        serializer = InventoryDisposalCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        record = record_disposal(request, **serializer.validated_data)
        return Response({"data": InventoryDisposalSerializer(record).data}, status=201)
