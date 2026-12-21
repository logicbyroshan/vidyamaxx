from django.db import IntegrityError, transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from .models import InventoryStockItem, PurchaseOrder, StockReceipt


def scoped(model, request):
    return model.objects.filter(school=request.school, branch=request.branch)


def audit(request):
    return dict(school=request.school, branch=request.branch, created_by_id=request.user.pk)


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
