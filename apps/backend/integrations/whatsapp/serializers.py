"""
DRF Serializers for WhatsApp Cloud API Webhook payloads.
"""

from rest_framework import serializers


class WhatsAppWebhookResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    processed = serializers.IntegerField(required=False)
    updated = serializers.IntegerField(required=False)
    unmatched = serializers.IntegerField(required=False)
