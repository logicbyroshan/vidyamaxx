"""
DRF Serializers for In-App Notifications, Consent Preferences, and Simulated Deliveries.
"""

import re
from rest_framework import serializers

from .models import (
    InAppNotification,
    NotificationConsentPreference,
    NotificationDeliveryAttempt,
)

HHMM_PATTERN = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = InAppNotification
        fields = [
            "id",
            "title",
            "description",
            "notification_type",
            "is_read",
            "read_at",
            "action_url",
            "created_at",
        ]


class NotificationConsentUpdateSerializer(serializers.Serializer):
    in_app_enabled = serializers.BooleanField(required=False)
    email_enabled = serializers.BooleanField(required=False)
    sms_enabled = serializers.BooleanField(required=False)
    whatsapp_enabled = serializers.BooleanField(required=False)
    push_enabled = serializers.BooleanField(required=False)
    reminders_enabled = serializers.BooleanField(required=False)
    quiet_hours_start = serializers.CharField(
        max_length=5,
        required=False,
        allow_blank=True,
        trim_whitespace=True,
    )
    quiet_hours_end = serializers.CharField(
        max_length=5,
        required=False,
        allow_blank=True,
        trim_whitespace=True,
    )
    consent_source = serializers.CharField(
        max_length=40,
        required=False,
        allow_blank=False,
        trim_whitespace=True,
    )

    def _validate_hhmm(self, value: str, field_name: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            return ""
        if not HHMM_PATTERN.match(cleaned):
            raise serializers.ValidationError(
                f"{field_name} must be in 24-hour HH:MM format (e.g. 21:00)."
            )
        return cleaned

    def validate_quiet_hours_start(self, value: str) -> str:
        return self._validate_hhmm(value, "quiet_hours_start")

    def validate_quiet_hours_end(self, value: str) -> str:
        return self._validate_hhmm(value, "quiet_hours_end")

    def validate_consent_source(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("consent_source cannot be blank.")
        return cleaned

    def validate(self, attrs):
        existing: NotificationConsentPreference | None = self.context.get("existing_pref")
        start = attrs.get(
            "quiet_hours_start",
            existing.quiet_hours_start if existing else "",
        )
        end = attrs.get(
            "quiet_hours_end",
            existing.quiet_hours_end if existing else "",
        )
        if bool(start) != bool(end):
            raise serializers.ValidationError(
                "Both quiet_hours_start and quiet_hours_end must be set together, or both left blank."
            )
        if start and end and start == end:
            raise serializers.ValidationError(
                "quiet_hours_start and quiet_hours_end cannot be identical."
            )
        return attrs


class DispatchDeliverySerializer(serializers.Serializer):
    recipient_user_id = serializers.UUIDField()
    channel = serializers.ChoiceField(choices=NotificationDeliveryAttempt.Channel.choices)
    category = serializers.ChoiceField(
        choices=NotificationDeliveryAttempt.Category.choices,
        default=NotificationDeliveryAttempt.Category.REMINDER,
    )
    subject = serializers.CharField(max_length=200, allow_blank=False, trim_whitespace=True)
    message_body = serializers.CharField(max_length=2000, allow_blank=False, trim_whitespace=True)
    max_retries = serializers.IntegerField(min_value=1, max_value=10, default=3)
    simulate_failure = serializers.BooleanField(default=False)
    failure_reason = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
        trim_whitespace=True,
    )
    idempotency_key = serializers.CharField(
        max_length=120,
        required=False,
        allow_blank=True,
        default="",
        trim_whitespace=True,
    )

    def validate_subject(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Subject cannot be empty or whitespace only.")
        return cleaned

    def validate_message_body(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Message body cannot be empty or whitespace only.")
        return cleaned


class RetryDeliverySerializer(serializers.Serializer):
    simulate_failure = serializers.BooleanField(default=False)
    failure_reason = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
        trim_whitespace=True,
    )


class NotificationDeliveryAttemptSerializer(serializers.ModelSerializer):
    recipient_user_id = serializers.UUIDField(read_only=True)
    recipient_name = serializers.CharField(source="recipient_user.full_name", read_only=True)
    recipient_email = serializers.SerializerMethodField()
    can_retry = serializers.SerializerMethodField()

    class Meta:
        model = NotificationDeliveryAttempt
        fields = [
            "id",
            "recipient_user_id",
            "recipient_name",
            "recipient_email",
            "channel",
            "category",
            "subject",
            "message_body",
            "status",
            "attempt_count",
            "max_retries",
            "is_simulated",
            "simulated_provider_ref",
            "last_error",
            "idempotency_key",
            "next_retry_at",
            "delivered_at",
            "created_at",
            "updated_at",
            "can_retry",
        ]

    def get_recipient_email(self, obj: NotificationDeliveryAttempt) -> str:
        return obj.recipient_user.email or ""

    def get_can_retry(self, obj: NotificationDeliveryAttempt) -> bool:
        return obj.status in (
            NotificationDeliveryAttempt.Status.FAILED,
            NotificationDeliveryAttempt.Status.QUEUED,
        )
