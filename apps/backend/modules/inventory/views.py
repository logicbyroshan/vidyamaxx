from decimal import Decimal

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember
from core.users.models import UserType
from .models import InventoryStockItem, PurchaseOrder, StockReceipt
from .services import place, process, scoped


class Principal(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.membership.user_type == UserType.SCHOOL_ADMIN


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
