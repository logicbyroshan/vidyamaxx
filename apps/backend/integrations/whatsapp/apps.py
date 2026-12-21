from django.apps import AppConfig


class WhatsAppIntegrationConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "integrations.whatsapp"
    label = "whatsapp"
    verbose_name = "WhatsApp Test Transport & Webhook"
