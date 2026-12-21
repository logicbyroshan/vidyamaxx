from rest_framework import serializers
from .models import FamilyThread, ThreadMessage


class Reply(serializers.Serializer):
    body = serializers.CharField(max_length=3000)


class Start(Reply):
    subject = serializers.CharField(max_length=160)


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
