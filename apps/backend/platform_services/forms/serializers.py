from rest_framework import serializers

from .models import FamilyForm


class Question(serializers.Serializer):
    label = serializers.CharField(max_length=160)
    options = serializers.ListField(
        child=serializers.CharField(max_length=80), max_length=20, default=list,
    )
    required = serializers.BooleanField(default=True)

    def validate_options(self, value):
        if len(value) == 1 or len(set(value)) != len(value):
            raise serializers.ValidationError("Provide at least two distinct choices.")
        return value


class FormSerializer(serializers.ModelSerializer):
    questions = Question(many=True, min_length=1, max_length=30)
    audience = serializers.ChoiceField(choices=["PARENT", "STUDENT", "TEACHER", "ALL"])
    submitted = serializers.BooleanField(read_only=True, default=False)
    responses_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = FamilyForm
        fields = ["id", "title", "questions", "audience", "closed", "submitted", "responses_count", "created_at"]
        read_only_fields = ["id", "closed", "created_at"]

    def validate_questions(self, value):
        if len({q["label"].casefold() for q in value}) != len(value):
            raise serializers.ValidationError("Questions must have different labels.")
        return value


class FormUpdateSerializer(FormSerializer):
    class Meta(FormSerializer.Meta):
        read_only_fields = ["id", "created_at"]


class Answers(serializers.Serializer):
    answers = serializers.ListField(child=serializers.CharField(max_length=1500, allow_blank=True), max_length=30)

    def validate_answers(self, answers):
        questions = self.context["form"].questions
        if len(questions) != len(answers):
            raise serializers.ValidationError("Include each question.")
        for question, answer in zip(questions, answers):
            if not answer and question["required"]:
                raise serializers.ValidationError("Required answer missing.")
            if answer and question["options"] and answer not in question["options"]:
                raise serializers.ValidationError("Invalid choice.")
        return answers
