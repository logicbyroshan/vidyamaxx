from rest_framework import serializers


class BedInput(serializers.Serializer):
    block = serializers.CharField(max_length=80)
    room = serializers.CharField(max_length=30)
    label = serializers.CharField(max_length=30)

    def validate(self, attrs):
        return {key: " ".join(value.upper().split()) for key, value in attrs.items()}


class Assignment(serializers.Serializer):
    admission_number = serializers.CharField(max_length=50)


class Release(serializers.Serializer):
    stay = serializers.UUIDField()


class BedOutput(BedInput):
    id = serializers.UUIDField()
    occupant = serializers.SerializerMethodField()

    def get_occupant(self, obj):
        if not obj.current:
            return None
        stay = obj.current[0]
        return {"stay": stay.pk, "name": stay.student.full_name,
                "admission_number": stay.student.admission_number, "since": stay.created_at}
