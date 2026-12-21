from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from common.utils import get_client_ip
from platform_services.audit.models import AuditEvent
from platform_services.audit.services import record_audit_event
from .models import (
    AssetMaintenanceLog,
    FixedAssetRecord,
    InventoryDisposalRecord,
    InventoryStockItem,
    PurchaseOrder,
    StockIssueRecord,
    StockReceipt,
)

MAX_POSITIVE_INT = 2147483647


def scoped(model, request):
    return model.objects.filter(school=request.school, branch=request.branch)


def audit(request):
    return dict(school=request.school, branch=request.branch, created_by_id=request.user.pk)


def _record_inventory_audit(request, *, action, target_type, target_id, metadata=None):
    membership = getattr(request, "membership", None)
    record_audit_event(
        school_id=request.school.id,
        tenant_id=getattr(request.school, "tenant_id", None),
        actor_user_id=request.user.pk,
        actor_name=getattr(request.user, "full_name", "System") or "System",
        actor_role_label=str(getattr(membership, "user_type", "") or ""),
        category=AuditEvent.Category.SETTINGS,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        ip_address=get_client_ip(request),
        status=AuditEvent.Status.SUCCESS,
        metadata=metadata or {},
    )


@transaction.atomic
def place(request, item, reference, **fields):
    stock = get_object_or_404(scoped(InventoryStockItem, request).select_for_update(), pk=item)
    try:
        return PurchaseOrder.objects.create(
            **audit(request), item=stock, reference=reference, **fields
        )
    except IntegrityError:
        raise ValidationError({"reference": "Reference already used."}) from None


@transaction.atomic
def process(request, pk, action, expected_received, quantity=None):
    order = get_object_or_404(scoped(PurchaseOrder, request), pk=pk)
    # Compare the displayed balance in the write itself to reject stale or retried deliveries.
    current = scoped(PurchaseOrder, request).filter(
        pk=pk, received=expected_received, cancelled=False
    )
    if action == "cancel":
        if not current.filter(received=0).update(cancelled=True, updated_by_id=request.user.pk):
            raise ValidationError("Only untouched orders can be cancelled.")
        return
    if not quantity or not current.filter(quantity__gte=expected_received + quantity).update(
        received=F("received") + quantity, updated_by_id=request.user.pk
    ):
        raise ValidationError("Invalid delivery or changed balance.")
    if not scoped(InventoryStockItem, request).filter(
        pk=order.item_id, quantity_on_hand__lte=2147483647 - quantity
    ).update(quantity_on_hand=F("quantity_on_hand") + quantity, updated_by_id=request.user.pk):
        raise ValidationError("Stock is unavailable or at capacity.")
    StockReceipt.objects.create(order=order, quantity=quantity, **audit(request))


@transaction.atomic
def issue_stock(request, *, item, issued_to, quantity_issued, purpose="", issued_on=None):
    stock = get_object_or_404(scoped(InventoryStockItem, request).select_for_update(), pk=item)
    if quantity_issued <= 0:
        raise ValidationError({"quantity_issued": "Quantity issued must be at least 1."})
    if quantity_issued > stock.quantity_on_hand:
        raise ValidationError(
            {"quantity_issued": f"Insufficient stock. Available: {stock.quantity_on_hand}."}
        )

    updated = scoped(InventoryStockItem, request).filter(
        pk=stock.pk, quantity_on_hand__gte=quantity_issued
    ).update(
        quantity_on_hand=F("quantity_on_hand") - quantity_issued,
        updated_by_id=request.user.pk,
    )
    if not updated:
        raise ValidationError({"quantity_issued": "Insufficient stock."})

    record = StockIssueRecord.objects.create(
        **audit(request),
        item=stock,
        issued_to=issued_to.strip(),
        purpose=(purpose or "").strip(),
        quantity_issued=quantity_issued,
        quantity_returned=0,
        status=StockIssueRecord.Status.ISSUED,
        issued_on=issued_on or timezone.localdate(),
    )
    _record_inventory_audit(
        request,
        action="INVENTORY_STOCK_ISSUED",
        target_type="StockIssueRecord",
        target_id=record.id,
        metadata={
            "item_id": str(stock.id),
            "sku_code": stock.sku_code,
            "issued_to": record.issued_to,
            "quantity_issued": quantity_issued,
        },
    )
    return record


@transaction.atomic
def return_issued_stock(request, pk, *, quantity):
    record = get_object_or_404(
        scoped(StockIssueRecord, request).select_related("item").select_for_update(), pk=pk
    )
    remaining = record.quantity_issued - record.quantity_returned
    if remaining <= 0:
        raise ValidationError("This stock issue has already been fully returned.")
    if quantity <= 0 or quantity > remaining:
        raise ValidationError(
            {"quantity": f"Return quantity must be between 1 and {remaining}."}
        )

    stock = get_object_or_404(
        scoped(InventoryStockItem, request).select_for_update(), pk=record.item_id
    )
    if stock.quantity_on_hand > MAX_POSITIVE_INT - quantity:
        raise ValidationError("Stock capacity limit exceeded.")

    scoped(InventoryStockItem, request).filter(pk=stock.pk).update(
        quantity_on_hand=F("quantity_on_hand") + quantity,
        updated_by_id=request.user.pk,
    )

    record.quantity_returned += quantity
    if record.quantity_returned == record.quantity_issued:
        record.status = StockIssueRecord.Status.RETURNED
        record.returned_at = timezone.now()
    else:
        record.status = StockIssueRecord.Status.PARTIALLY_RETURNED
    record.updated_by_id = request.user.pk
    record.save(
        update_fields=[
            "quantity_returned",
            "status",
            "returned_at",
            "updated_by_id",
            "updated_at",
        ]
    )
    record.item.refresh_from_db(fields=["quantity_on_hand"])

    _record_inventory_audit(
        request,
        action="INVENTORY_STOCK_RETURNED",
        target_type="StockIssueRecord",
        target_id=record.id,
        metadata={
            "item_id": str(stock.id),
            "quantity_returned_now": quantity,
            "total_returned": record.quantity_returned,
            "status": record.status,
        },
    )
    return record


@transaction.atomic
def create_maintenance_log(
    request,
    *,
    asset,
    maintenance_type,
    vendor_or_technician,
    reported_issue,
    cost_inr=Decimal("0.00"),
    scheduled_date=None,
    status=AssetMaintenanceLog.Status.IN_PROGRESS,
    resolution_notes="",
):
    asset_obj = get_object_or_404(scoped(FixedAssetRecord, request).select_for_update(), pk=asset)
    if asset_obj.condition_status == "Retired":
        raise ValidationError({"asset": "Maintenance cannot be logged on a retired asset."})

    cleaned_resolution = (resolution_notes or "").strip()
    is_completed = status == AssetMaintenanceLog.Status.COMPLETED
    log = AssetMaintenanceLog.objects.create(
        **audit(request),
        asset=asset_obj,
        maintenance_type=maintenance_type,
        vendor_or_technician=vendor_or_technician.strip(),
        reported_issue=reported_issue.strip(),
        resolution_notes=cleaned_resolution,
        cost_inr=cost_inr,
        scheduled_date=scheduled_date or timezone.localdate(),
        completed_at=timezone.now() if is_completed else None,
        status=status,
    )

    if is_completed:
        asset_obj.condition_status = "Operational"
        asset_obj.last_service_notes = (cleaned_resolution or log.reported_issue)[:255]
        asset_obj.updated_by_id = request.user.pk
        asset_obj.save(
            update_fields=["condition_status", "last_service_notes", "updated_by_id", "updated_at"]
        )
    else:
        asset_obj.condition_status = "Under Maintenance"
        asset_obj.updated_by_id = request.user.pk
        asset_obj.save(update_fields=["condition_status", "updated_by_id", "updated_at"])

    _record_inventory_audit(
        request,
        action="ASSET_MAINTENANCE_LOGGED",
        target_type="AssetMaintenanceLog",
        target_id=log.id,
        metadata={
            "asset_id": str(asset_obj.id),
            "asset_tag": asset_obj.asset_tag,
            "maintenance_type": log.maintenance_type,
            "status": log.status,
            "cost_inr": str(log.cost_inr),
        },
    )
    return log


@transaction.atomic
def complete_maintenance_log(request, pk, *, resolution_notes, cost_inr=None):
    cleaned_resolution = (resolution_notes or "").strip()
    if not cleaned_resolution:
        raise ValidationError({"resolution_notes": "Resolution notes are required."})

    log = get_object_or_404(
        scoped(AssetMaintenanceLog, request).select_related("asset").select_for_update(), pk=pk
    )
    if log.status == AssetMaintenanceLog.Status.COMPLETED:
        raise ValidationError("Maintenance log is already completed.")

    asset_obj = get_object_or_404(
        scoped(FixedAssetRecord, request).select_for_update(), pk=log.asset_id
    )
    if asset_obj.condition_status == "Retired":
        raise ValidationError("Cannot complete maintenance on a retired asset.")

    log.status = AssetMaintenanceLog.Status.COMPLETED
    log.resolution_notes = cleaned_resolution[:255]
    log.completed_at = timezone.now()
    if cost_inr is not None:
        log.cost_inr = cost_inr
    log.updated_by_id = request.user.pk
    log.save(
        update_fields=[
            "status",
            "resolution_notes",
            "completed_at",
            "cost_inr",
            "updated_by_id",
            "updated_at",
        ]
    )

    has_other_open = (
        scoped(AssetMaintenanceLog, request)
        .filter(
            asset=asset_obj,
            status__in=[
                AssetMaintenanceLog.Status.SCHEDULED,
                AssetMaintenanceLog.Status.IN_PROGRESS,
            ],
        )
        .exclude(pk=log.pk)
        .exists()
    )
    if not has_other_open:
        asset_obj.condition_status = "Operational"
    asset_obj.last_service_notes = cleaned_resolution[:255]
    asset_obj.updated_by_id = request.user.pk
    asset_obj.save(
        update_fields=["condition_status", "last_service_notes", "updated_by_id", "updated_at"]
    )
    log.asset = asset_obj

    _record_inventory_audit(
        request,
        action="ASSET_MAINTENANCE_COMPLETED",
        target_type="AssetMaintenanceLog",
        target_id=log.id,
        metadata={
            "asset_id": str(asset_obj.id),
            "asset_tag": asset_obj.asset_tag,
            "cost_inr": str(log.cost_inr),
            "asset_condition_status": asset_obj.condition_status,
        },
    )
    return log


@transaction.atomic
def record_disposal(
    request,
    *,
    asset=None,
    stock_item=None,
    quantity=1,
    disposal_method,
    disposal_date=None,
    salvage_value_inr=Decimal("0.00"),
    reason,
    approved_by_name,
    reference_code,
):
    if bool(asset) == bool(stock_item):
        raise ValidationError("Specify either an asset or a stock_item to dispose, not both.")

    normalized_ref = reference_code.strip().upper()
    cleaned_reason = reason.strip()
    cleaned_approver = approved_by_name.strip()

    asset_obj = None
    stock_obj = None

    if asset:
        asset_obj = get_object_or_404(scoped(FixedAssetRecord, request).select_for_update(), pk=asset)
        if asset_obj.condition_status == "Retired":
            raise ValidationError({"asset": "Asset is already retired and cannot be disposed again."})
        if quantity != 1:
            raise ValidationError({"quantity": "Fixed asset disposal quantity must be 1."})
        asset_obj.condition_status = "Retired"
        asset_obj.last_service_notes = f"Disposed ({disposal_method}): {cleaned_reason}"[:255]
        asset_obj.updated_by_id = request.user.pk
        asset_obj.save(
            update_fields=["condition_status", "last_service_notes", "updated_by_id", "updated_at"]
        )
    else:
        stock_obj = get_object_or_404(
            scoped(InventoryStockItem, request).select_for_update(), pk=stock_item
        )
        if quantity <= 0:
            raise ValidationError({"quantity": "Write-off quantity must be at least 1."})
        if quantity > stock_obj.quantity_on_hand:
            raise ValidationError(
                {"quantity": f"Insufficient stock for disposal. Available: {stock_obj.quantity_on_hand}."}
            )
        updated = scoped(InventoryStockItem, request).filter(
            pk=stock_obj.pk, quantity_on_hand__gte=quantity
        ).update(
            quantity_on_hand=F("quantity_on_hand") - quantity,
            updated_by_id=request.user.pk,
        )
        if not updated:
            raise ValidationError({"quantity": "Insufficient stock for disposal."})
        stock_obj.refresh_from_db(fields=["quantity_on_hand"])

    try:
        record = InventoryDisposalRecord.objects.create(
            **audit(request),
            asset=asset_obj,
            stock_item=stock_obj,
            quantity=quantity,
            disposal_method=disposal_method,
            disposal_date=disposal_date or timezone.localdate(),
            salvage_value_inr=salvage_value_inr,
            reason=cleaned_reason,
            approved_by_name=cleaned_approver,
            reference_code=normalized_ref,
        )
    except IntegrityError:
        raise ValidationError({"reference_code": "Disposal reference code already used."}) from None

    _record_inventory_audit(
        request,
        action="INVENTORY_DISPOSAL_RECORDED",
        target_type="InventoryDisposalRecord",
        target_id=record.id,
        metadata={
            "reference_code": record.reference_code,
            "asset_id": str(asset_obj.id) if asset_obj else None,
            "stock_item_id": str(stock_obj.id) if stock_obj else None,
            "quantity": record.quantity,
            "disposal_method": record.disposal_method,
            "salvage_value_inr": str(record.salvage_value_inr),
        },
    )
    return record
