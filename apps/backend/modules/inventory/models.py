"""
VidyaFloww Inventory Consumables (#16) & Fixed Assets / Maintenance (#17) Models
"""

from decimal import Decimal
from django.db import models
from django.utils import timezone
from common.models import TenantScopedModel


class InventoryStockItem(TenantScopedModel):
    """School consumable store item (Work Division #16 Inventory)."""

    sku_code = models.CharField(max_length=50)
    item_name = models.CharField(max_length=150)
    category = models.CharField(max_length=80, default="Lab Consumables")
    quantity_on_hand = models.PositiveIntegerField(default=50)
    reorder_threshold = models.PositiveIntegerField(default=10)
    unit_label = models.CharField(max_length=30, default="Units")

    class Meta:
        db_table = "inventory_stock_item"
        ordering = ["item_name"]


class FixedAssetRecord(TenantScopedModel):
    """Institutional fixed asset & maintenance log (Work Division #17 Assets & Maintenance)."""

    asset_tag = models.CharField(max_length=50)
    asset_name = models.CharField(max_length=150)
    location_room = models.CharField(max_length=80, default="Computer Lab 1")
    purchase_value_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("45000.00"))
    condition_status = models.CharField(max_length=30, default="Operational")  # Operational | Under Maintenance | Retired
    last_service_notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "inventory_fixed_asset"
        ordering = ["asset_tag"]


class PurchaseOrder(TenantScopedModel):
    reference = models.CharField(max_length=50)
    supplier = models.CharField(max_length=150)
    item = models.ForeignKey(InventoryStockItem, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    received = models.PositiveIntegerField(default=0)
    cancelled = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["school", "reference"], name="unique_school_po"),
            models.CheckConstraint(condition=models.Q(received__lte=models.F("quantity")), name="po_received_limit"),
        ]


class StockReceipt(TenantScopedModel):
    order = models.ForeignKey(PurchaseOrder, related_name="receipts", on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()

    class Meta:
        ordering = ["-created_at"]


class StockIssueRecord(TenantScopedModel):
    class Status(models.TextChoices):
        ISSUED = "issued", "Issued"
        PARTIALLY_RETURNED = "partially_returned", "Partially Returned"
        RETURNED = "returned", "Returned"

    item = models.ForeignKey(
        InventoryStockItem,
        on_delete=models.PROTECT,
        related_name="issues",
    )
    issued_to = models.CharField(max_length=150)
    purpose = models.CharField(max_length=255, blank=True, default="")
    quantity_issued = models.PositiveIntegerField()
    quantity_returned = models.PositiveIntegerField(default=0)
    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.ISSUED,
        db_index=True,
    )
    issued_on = models.DateField(default=timezone.localdate)
    returned_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "inventory_stock_issue"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity_issued__gt=0),
                name="stock_issue_qty_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity_returned__lte=models.F("quantity_issued")),
                name="stock_issue_returned_lte_issued",
            ),
        ]


class AssetMaintenanceLog(TenantScopedModel):
    class MaintenanceType(models.TextChoices):
        PREVENTIVE = "preventive", "Preventive"
        CORRECTIVE = "corrective", "Corrective"
        CALIBRATION = "calibration", "Calibration"
        INSPECTION = "inspection", "Inspection"

    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        IN_PROGRESS = "in_progress", "In Progress"
        COMPLETED = "completed", "Completed"

    asset = models.ForeignKey(
        FixedAssetRecord,
        on_delete=models.PROTECT,
        related_name="maintenance_logs",
    )
    maintenance_type = models.CharField(
        max_length=25,
        choices=MaintenanceType.choices,
        default=MaintenanceType.CORRECTIVE,
    )
    vendor_or_technician = models.CharField(max_length=150)
    reported_issue = models.CharField(max_length=255)
    resolution_notes = models.CharField(max_length=255, blank=True, default="")
    cost_inr = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    scheduled_date = models.DateField(default=timezone.localdate)
    completed_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.IN_PROGRESS,
        db_index=True,
    )

    class Meta:
        db_table = "inventory_asset_maintenance"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(cost_inr__gte=Decimal("0.00")),
                name="asset_maintenance_cost_non_negative",
            ),
        ]


class InventoryDisposalRecord(TenantScopedModel):
    class DisposalMethod(models.TextChoices):
        AUCTION = "auction", "Auction"
        SCRAP = "scrap", "Scrap"
        DONATION = "donation", "Donation"
        WRITE_OFF = "write_off", "Write-Off"
        RECYCLE = "recycle", "Recycle"

    asset = models.ForeignKey(
        FixedAssetRecord,
        on_delete=models.PROTECT,
        related_name="disposals",
        null=True,
        blank=True,
    )
    stock_item = models.ForeignKey(
        InventoryStockItem,
        on_delete=models.PROTECT,
        related_name="disposals",
        null=True,
        blank=True,
    )
    quantity = models.PositiveIntegerField(default=1)
    disposal_method = models.CharField(
        max_length=20,
        choices=DisposalMethod.choices,
        default=DisposalMethod.WRITE_OFF,
    )
    disposal_date = models.DateField(default=timezone.localdate)
    salvage_value_inr = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    reason = models.CharField(max_length=255)
    approved_by_name = models.CharField(max_length=150)
    reference_code = models.CharField(max_length=50)

    class Meta:
        db_table = "inventory_disposal_record"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "reference_code"],
                name="unique_school_disposal_ref",
            ),
            models.CheckConstraint(
                condition=(
                    (models.Q(asset__isnull=False) & models.Q(stock_item__isnull=True))
                    | (models.Q(asset__isnull=True) & models.Q(stock_item__isnull=False))
                ),
                name="disposal_exactly_one_target",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="disposal_quantity_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(salvage_value_inr__gte=Decimal("0.00")),
                name="disposal_salvage_non_negative",
            ),
        ]
