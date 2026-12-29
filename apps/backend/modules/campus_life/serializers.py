from rest_framework import serializers
from .models import (
    CanteenMenuItem,
    CelebrationWishLog,
    CelebrationWishTemplate,
    LostFoundItem,
    PTMAppointment,
    PTMSession,
    SchoolAchievement,
)


class CelebrationWishTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = CelebrationWishTemplate
        fields = [
            "id",
            "title",
            "occasion",
            "channel",
            "body_en",
            "body_hi",
            "is_default",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class CelebrationWishLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = CelebrationWishLog
        fields = [
            "id",
            "occasion",
            "recipient_type",
            "recipient_id",
            "recipient_name",
            "recipient_code",
            "class_or_dept",
            "event_date",
            "channel",
            "message_text",
            "status",
            "sent_by_name",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class SendWishItemSerializer(serializers.Serializer):
    occasion = serializers.ChoiceField(choices=CelebrationWishLog.Occasion.choices)
    recipient_type = serializers.ChoiceField(choices=CelebrationWishLog.RecipientType.choices)
    recipient_id = serializers.CharField(max_length=64)
    recipient_name = serializers.CharField(max_length=150)
    recipient_code = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    class_or_dept = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    event_date = serializers.DateField(required=False)
    channel = serializers.ChoiceField(choices=CelebrationWishLog.Channel.choices, default="in_app")
    message_text = serializers.CharField(max_length=1000)


class SendWishesRequestSerializer(serializers.Serializer):
    wishes = SendWishItemSerializer(many=True, allow_empty=False)


class PTMSessionSerializer(serializers.ModelSerializer):
    appointments_count = serializers.IntegerField(source="appointments.count", read_only=True)

    class Meta:
        model = PTMSession
        fields = [
            "id",
            "title",
            "ptm_date",
            "start_time",
            "end_time",
            "slot_duration_minutes",
            "venue",
            "classes_label",
            "status",
            "meeting_mode",
            "meeting_link",
            "live_status",
            "notes",
            "appointments_count",
            "created_at",
        ]
        read_only_fields = ["id", "appointments_count", "created_at"]


class PTMAppointmentSerializer(serializers.ModelSerializer):
    session_title = serializers.CharField(source="session.title", read_only=True)
    ptm_date = serializers.DateField(source="session.ptm_date", read_only=True)

    class Meta:
        model = PTMAppointment
        fields = [
            "id",
            "session",
            "session_title",
            "ptm_date",
            "student_name",
            "admission_number",
            "class_section_label",
            "parent_name",
            "parent_phone",
            "teacher_name",
            "slot_time",
            "status",
            "meeting_mode",
            "meeting_link",
            "live_status",
            "teacher_remarks",
            "follow_up_action",
            "created_at",
        ]
        read_only_fields = ["id", "session_title", "ptm_date", "created_at"]


class LostFoundItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = LostFoundItem
        fields = [
            "id",
            "item_code",
            "item_name",
            "report_type",
            "category",
            "location",
            "reported_date",
            "reported_by",
            "contact_phone",
            "description",
            "status",
            "claimed_by",
            "handover_date",
            "handover_remarks",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class SchoolAchievementSerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolAchievement
        fields = [
            "id",
            "title",
            "recipient_type",
            "recipient_name",
            "recipient_code",
            "class_or_dept",
            "category",
            "level",
            "award_rank",
            "event_name",
            "achieved_date",
            "certificate_ref",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class CanteenMenuItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = CanteenMenuItem
        fields = [
            "id",
            "day_of_week",
            "meal_type",
            "item_name",
            "description",
            "price_inr",
            "is_veg",
            "allergens",
            "is_available",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
