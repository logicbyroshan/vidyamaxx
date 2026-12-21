from rest_framework import serializers
from .models import FamilyThread, ThreadMessage


class Reply(serializers.Serializer):
    body = serializers.CharField(max_length=3000, allow_blank=False, trim_whitespace=True)

    def validate_body(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Message body cannot be empty or whitespace only.")
        return cleaned


class Start(Reply):
    subject = serializers.CharField(max_length=160, allow_blank=False, trim_whitespace=True)

    def validate_subject(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Subject cannot be empty or whitespace only.")
        return cleaned


class Summary(serializers.ModelSerializer):
    family_name = serializers.CharField(source="family.user.full_name")

    class Meta:
        model = FamilyThread
        fields = ["id", "subject", "family_name", "updated_at"]


class Message(serializers.ModelSerializer):
    from_family = serializers.SerializerMethodField()

    def get_from_family(self, obj):
        return obj.author_id == self.context["thread"].family_id

    class Meta:
        model = ThreadMessage
        fields = ["id", "from_family", "body", "created_at"]
