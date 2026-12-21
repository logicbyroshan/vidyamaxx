from django.urls import path
from .views import (
    PaymentGatewayWebhookView,
    PaymentOrderListCreateView,
    PaymentOrderReconcileView,
    PaymentOrderSimulateView,
    PaymentReconciliationSummaryView,
    PaymentRefundListCreateView,
)

urlpatterns = [
    path("orders/", PaymentOrderListCreateView.as_view(), name="integrations-payment-order"),
    path(
        "orders/<uuid:pk>/simulate/",
        PaymentOrderSimulateView.as_view(),
        name="integrations-payment-order-simulate",
    ),
    path(
        "orders/<uuid:pk>/reconcile/",
        PaymentOrderReconcileView.as_view(),
        name="integrations-payment-order-reconcile",
    ),
    path(
        "reconciliation/",
        PaymentReconciliationSummaryView.as_view(),
        name="integrations-payment-reconciliation",
    ),
    path("refunds/", PaymentRefundListCreateView.as_view(), name="integrations-payment-refunds"),
    path("webhook/", PaymentGatewayWebhookView.as_view(), name="integrations-payment-webhook"),
]
