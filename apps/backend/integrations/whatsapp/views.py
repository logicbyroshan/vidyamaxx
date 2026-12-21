"""
Meta WhatsApp Cloud API Webhook View (Challenge Verification + Signed Status Callbacks).
"""

from django.http import HttpResponse
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import WhatsAppWebhookResponseSerializer
from .services import (
    process_whatsapp_webhook_statuses,
    verify_webhook_challenge,
    verify_webhook_signature,
)


class WhatsAppWebhookView(APIView):
    """
    Meta WhatsApp Cloud API Webhook:
    - GET: verifies `hub.mode == "subscribe"` and `hub.verify_token` against `WHATSAPP_VERIFY_TOKEN`.
    - POST: verifies `X-Hub-Signature-256` against `WHATSAPP_APP_SECRET` and updates delivery attempts.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = WhatsAppWebhookResponseSerializer

    @extend_schema(operation_id="v1_integrations_whatsapp_webhook_verify")
    def get(self, request):
        mode = request.query_params.get("hub.mode", "")
        token = request.query_params.get("hub.verify_token", "")
        challenge = request.query_params.get("hub.challenge", "")

        if verify_webhook_challenge(mode, token):
            return HttpResponse(challenge, content_type="text/plain", status=200)
        return HttpResponse("Forbidden", content_type="text/plain", status=403)

    @extend_schema(operation_id="v1_integrations_whatsapp_webhook_receive")
    def post(self, request):
        signature = request.META.get("HTTP_X_HUB_SIGNATURE_256", "")
        if not verify_webhook_signature(request.body, signature):
            return Response(
                {"success": False, "detail": "Invalid or missing X-Hub-Signature-256."},
                status=status.HTTP_403_FORBIDDEN,
            )

        payload = request.data if isinstance(request.data, dict) else {}
        result = process_whatsapp_webhook_statuses(payload)
        return Response({"success": True, **result}, status=status.HTTP_200_OK)
