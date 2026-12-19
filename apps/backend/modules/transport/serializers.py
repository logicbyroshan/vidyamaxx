from rest_framework import serializers


class Assignment(serializers.Serializer):
    route = serializers.UUIDField()
    admission_number = serializers.CharField(max_length=50)
    stop = serializers.CharField(max_length=120)


class PassRecord(serializers.Serializer):
    id = serializers.UUIDField()
    route = serializers.UUIDField(source="route_id")
    admission_number = serializers.CharField(source="student.admission_number")
    student_name = serializers.CharField(source="student.full_name")
    stop = serializers.CharField()
