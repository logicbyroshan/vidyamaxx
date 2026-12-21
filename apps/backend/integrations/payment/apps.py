from django.apps import AppConfig


class PaymentIntegrationConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "integrations.payment"
    label = "payment"
    verbose_name = "Payment Gateway Sandbox, Reconciliation & Refunds"
