"""
VidyaFloww Standalone Question Bank & Learning Outcome Mapping API
"""

from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess, IsAuthenticatedTenantMember, effective_roles
from core.permissions.models import WorkDivision
from core.users.models import UserType
from platform_services.audit.services import record_audit_event
from .models import QuestionBankItem


ALLOWED_BANK_ROLES = {
    UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
    UserType.SCHOOL_EXECUTIVE,
    UserType.TEACHER,
    UserType.PLATFORM_ADMIN,
    UserType.PLATFORM_EXECUTIVE,
}


class QuestionBankItemSerializer(serializers.ModelSerializer):
    subject = serializers.CharField(max_length=120)
    class_section = serializers.CharField(max_length=40)
    topic = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    learning_outcome = serializers.CharField(
        max_length=200, required=False, allow_blank=True, default=""
    )
    difficulty = serializers.ChoiceField(
        choices=QuestionBankItem.Difficulty.choices,
        default=QuestionBankItem.Difficulty.MEDIUM,
    )
    bloom_level = serializers.ChoiceField(
        choices=QuestionBankItem.BloomLevel.choices,
        default=QuestionBankItem.BloomLevel.UNDERSTAND,
    )
    prompt = serializers.CharField(max_length=1200)
    choices = serializers.ListField(
        child=serializers.CharField(max_length=300, allow_blank=False),
        min_length=2,
        max_length=8,
    )
    correct = serializers.IntegerField(min_value=0)
    marks = serializers.IntegerField(min_value=1, max_value=100, default=1)
    is_active = serializers.BooleanField(required=False, default=True)

    class Meta:
        model = QuestionBankItem
        fields = [
            "id",
            "subject",
            "class_section",
            "topic",
            "learning_outcome",
            "difficulty",
            "bloom_level",
            "prompt",
            "choices",
            "correct",
            "marks",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_subject(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValidationError("Subject is required.")
        return cleaned

    def validate_class_section(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValidationError("Class / section is required.")
        return cleaned

    def validate_prompt(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValidationError("Question prompt is required.")
        return cleaned

    def validate_topic(self, value: str) -> str:
        return value.strip()

    def validate_learning_outcome(self, value: str) -> str:
        return value.strip()

    def validate_choices(self, value):
        cleaned = [str(choice).strip() for choice in value]
        if len(cleaned) < 2 or len(cleaned) > 8:
            raise ValidationError("Provide between 2 and 8 answer choices.")
        if any(not choice for choice in cleaned):
            raise ValidationError("Answer choices cannot be empty.")
        if len(set(cleaned)) != len(cleaned):
            raise ValidationError("Provide distinct answer choices.")
        return cleaned

    def validate(self, attrs):
        choices = attrs.get("choices")
        if choices is None and self.instance is not None:
            choices = self.instance.choices
        correct = attrs.get("correct")
        if correct is None and self.instance is not None:
            correct = self.instance.correct

        if choices is not None and correct is not None:
            if correct < 0 or correct >= len(choices):
                raise ValidationError(
                    {"correct": "Correct answer index must reference one of the provided choices."}
                )
        return attrs


def authorize_question_bank(request, view):
    if not (effective_roles(request) & ALLOWED_BANK_ROLES):
        raise PermissionDenied("You do not have permission to access the question bank.")
    if not HasWorkDivisionAccess().has_permission(request, view):
        raise PermissionDenied("Examinations work-division access is required.")


def scoped_question_bank(request):
    return QuestionBankItem.objects.for_school(request.school.pk).filter(branch=request.branch)


def _truthy(raw) -> bool:
    return str(raw or "").strip().lower() in ("true", "1", "yes")


class QuestionBankListCreateView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    work_division = WorkDivision.EXAMINATIONS
    serializer_class = QuestionBankItemSerializer

    def get(self, request):
        authorize_question_bank(request, self)
        base_qs = scoped_question_bank(request)
        include_archived = _truthy(request.query_params.get("include_archived"))
        if not include_archived:
            base_qs = base_qs.filter(is_active=True)

        # Facet options reflect the school/branch bank before narrow filters
        subjects = sorted(
            {s for s in base_qs.values_list("subject", flat=True).distinct() if s}
        )
        class_sections = sorted(
            {c for c in base_qs.values_list("class_section", flat=True).distinct() if c}
        )

        qs = base_qs
        subject = (request.query_params.get("subject") or "").strip()
        if subject:
            qs = qs.filter(subject__iexact=subject)

        class_section = (request.query_params.get("class_section") or "").strip()
        if class_section:
            qs = qs.filter(class_section__iexact=class_section)

        difficulty = (request.query_params.get("difficulty") or "").strip()
        if difficulty:
            qs = qs.filter(difficulty__iexact=difficulty)

        bloom_level = (request.query_params.get("bloom_level") or "").strip()
        if bloom_level:
            qs = qs.filter(bloom_level__iexact=bloom_level)

        outcome = (request.query_params.get("outcome") or "").strip()
        if outcome:
            qs = qs.filter(learning_outcome__icontains=outcome)

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(prompt__icontains=search)
                | Q(subject__icontains=search)
                | Q(class_section__icontains=search)
                | Q(topic__icontains=search)
                | Q(learning_outcome__icontains=search)
            )

        difficulty_counts = {
            QuestionBankItem.Difficulty.EASY: 0,
            QuestionBankItem.Difficulty.MEDIUM: 0,
            QuestionBankItem.Difficulty.HARD: 0,
        }
        for row in qs.values("difficulty").annotate(total=Count("id")):
            if row["difficulty"] in difficulty_counts:
                difficulty_counts[row["difficulty"]] = row["total"]

        mapped_outcomes_count = qs.exclude(learning_outcome="").count()
        payload = QuestionBankItemSerializer(qs, many=True).data

        return Response(
            {
                "success": True,
                "results": payload,
                "data": payload,
                "subjects": subjects,
                "class_sections": class_sections,
                "difficulty_counts": difficulty_counts,
                "mapped_outcomes_count": mapped_outcomes_count,
                "summary": {
                    "total": len(payload),
                    "subjects": subjects,
                    "class_sections": class_sections,
                    "difficulty_counts": difficulty_counts,
                    "mapped_outcomes_count": mapped_outcomes_count,
                },
            }
        )

    @transaction.atomic
    def post(self, request):
        authorize_question_bank(request, self)
        serializer = QuestionBankItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = serializer.save(
            school=request.school,
            branch=request.branch,
            created_by_id=request.user.pk,
            updated_by_id=request.user.pk,
        )
        record_audit_event(
            school_id=request.school.pk,
            tenant_id=request.school.tenant_id,
            actor_user_id=request.user.pk,
            actor_name=request.user.full_name,
            actor_role_label=request.membership.user_type,
            category="Academics",
            action="QUESTION_BANK_CREATED",
            target_type="QuestionBankItem",
            target_id=str(item.pk),
            metadata={
                "subject": item.subject,
                "class_section": item.class_section,
                "difficulty": item.difficulty,
                "bloom_level": item.bloom_level,
            },
        )
        return Response(QuestionBankItemSerializer(item).data, status=status.HTTP_201_CREATED)


class QuestionBankDetailView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    work_division = WorkDivision.EXAMINATIONS
    serializer_class = QuestionBankItemSerializer

    def get(self, request, pk):
        authorize_question_bank(request, self)
        item = get_object_or_404(scoped_question_bank(request), pk=pk)
        return Response(QuestionBankItemSerializer(item).data)

    @transaction.atomic
    def patch(self, request, pk):
        authorize_question_bank(request, self)
        item = get_object_or_404(scoped_question_bank(request).select_for_update(), pk=pk)
        was_active = item.is_active
        serializer = QuestionBankItemSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=request.user.pk)
        action = (
            "QUESTION_BANK_ARCHIVED"
            if was_active and not updated.is_active
            else "QUESTION_BANK_RESTORED"
            if not was_active and updated.is_active
            else "QUESTION_BANK_UPDATED"
        )
        record_audit_event(
            school_id=request.school.pk,
            tenant_id=request.school.tenant_id,
            actor_user_id=request.user.pk,
            actor_name=request.user.full_name,
            actor_role_label=request.membership.user_type,
            category="Academics",
            action=action,
            target_type="QuestionBankItem",
            target_id=str(updated.pk),
            metadata={
                "subject": updated.subject,
                "class_section": updated.class_section,
                "is_active": updated.is_active,
            },
        )
        return Response(QuestionBankItemSerializer(updated).data)

    @transaction.atomic
    def delete(self, request, pk):
        authorize_question_bank(request, self)
        item = get_object_or_404(scoped_question_bank(request).select_for_update(), pk=pk)
        item.is_active = False
        item.updated_by_id = request.user.pk
        item.save(update_fields=["is_active", "updated_by_id", "updated_at"])
        record_audit_event(
            school_id=request.school.pk,
            tenant_id=request.school.tenant_id,
            actor_user_id=request.user.pk,
            actor_name=request.user.full_name,
            actor_role_label=request.membership.user_type,
            category="Academics",
            action="QUESTION_BANK_ARCHIVED",
            target_type="QuestionBankItem",
            target_id=str(item.pk),
            metadata={
                "subject": item.subject,
                "class_section": item.class_section,
                "is_active": False,
            },
        )
        return Response(
            {
                "success": True,
                "archived": True,
                "id": str(item.pk),
                "is_active": False,
            },
            status=status.HTTP_200_OK,
        )
