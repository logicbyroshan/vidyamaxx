from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess, IsAuthenticatedTenantMember, request_has_role
from core.permissions.models import WorkDivision
from core.users.models import UserType
from modules.students.models import Student
from .models import ExamAttempt, OnlineExam


class Question(serializers.Serializer):
    prompt = serializers.CharField(max_length=1200)
    choices = serializers.ListField(child=serializers.CharField(max_length=300), min_length=2, max_length=8)
    correct = serializers.IntegerField(min_value=0)

    def validate(self, attrs):
        choices = attrs["choices"]
        if attrs["correct"] >= len(choices) or len(set(choices)) != len(choices):
            raise ValidationError("Provide distinct choices and one valid answer.")
        return attrs


class Paper(serializers.ModelSerializer):
    questions = Question(many=True, min_length=1, max_length=100)
    duration_minutes = serializers.IntegerField(min_value=1, max_value=240)

    class Meta:
        model = OnlineExam
        fields = ["id", "title", "class_section", "duration_minutes", "status", "questions"]
        read_only_fields = ["id", "status"]


class Submission(serializers.Serializer):
    answers = serializers.ListField(child=serializers.IntegerField(min_value=-1), max_length=100)


AUTHOR_ROLES = (
    UserType.PLATFORM_ADMIN,
    UserType.PLATFORM_EXECUTIVE,
    UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
    UserType.SCHOOL_EXECUTIVE,
    UserType.TEACHER,
)


def audience(request, view, action):
    if not request_has_role(request, *AUTHOR_ROLES):
        if request_has_role(request, UserType.STUDENT):
            if action not in ("list", "start", "save", "submit"):
                raise PermissionDenied()
            students = Student.objects.for_school(request.school.pk).for_branch(getattr(request.branch, "pk", None))
            linked = list(students.filter(user=request.user, status=Student.Status.ACTIVE)[:2])
            if len(linked) != 1 or not linked[0].class_section_label:
                raise PermissionDenied()
            return linked[0]
        raise PermissionDenied()
    if action not in ("list", "create", "publish", "release"):
        raise PermissionDenied()
    if action in ("publish", "release"):
        view.required_action = "edit"
    if not HasWorkDivisionAccess().has_permission(request, view):
        raise PermissionDenied()
    return None


def papers(request, student):
    qs = OnlineExam.objects.for_school(request.school.pk)
    if student:
        branch = getattr(request.branch, "pk", None) or student.branch_id
        qs = qs.for_branch(branch) if branch else qs.filter(branch=None)
        return qs.filter(class_section=student.class_section_label, status__in=["published", "released"])
    return qs.for_branch(getattr(getattr(request, "branch", None), "pk", None))


def grade(exam, answers):
    return sum(q["correct"] == answer for q, answer in zip(exam.questions, answers, strict=True))


def attempt_data(exam, attempt, student, now):
    expired = now >= attempt.deadline
    submitted = attempt.submitted_at or (attempt.deadline if expired else None)
    score = attempt.score
    if score is None and expired:
        score = grade(exam, attempt.answers)
    if not student:
        return {"student_name": attempt.student.full_name, "score": score, "submitted_at": submitted}
    return {
        "deadline": attempt.deadline, "submitted_at": submitted,
        "score": score if exam.status == "released" else None,
        "questions": [{"prompt": q["prompt"], "choices": q["choices"]} for q in exam.questions],
        "answers": attempt.answers,
    }


@transaction.atomic
def transition(request, student, pk, action):
    exam = get_object_or_404(papers(request, student).select_for_update(), pk=pk)
    now = timezone.now()
    if action == "publish" and exam.status == "draft":
        exam.status = "published"
        exam.save()
        return
    if exam.status != "published":
        raise ValidationError("Exam is not open.")
    if action == "release":
        if exam.attempts.filter(submitted_at=None, deadline__gt=now).exists():
            raise ValidationError("An attempt is still in progress.")
        for attempt in exam.attempts.filter(submitted_at=None):
            attempt.score = grade(exam, attempt.answers)
            attempt.submitted_at = attempt.deadline
            attempt.save()
        exam.status = "released"
        exam.save()
        return
    if action == "start":
        ExamAttempt.objects.get_or_create(
            exam=exam, student=student,
            defaults=dict(school=request.school, branch=exam.branch, created_by_id=request.user.pk,
                          deadline=now + timedelta(minutes=exam.duration_minutes), answers=[-1] * len(exam.questions)),
        )
        return
    if action not in ("save", "submit"):
        raise ValidationError("Invalid action.")
    attempt = get_object_or_404(exam.attempts.select_for_update(), student=student)
    if attempt.submitted_at or now >= attempt.deadline:
        raise ValidationError("Attempt closed.")
    payload = Submission(data=request.data)
    payload.is_valid(raise_exception=True)
    answers = payload.validated_data["answers"]
    if len(answers) != len(exam.questions) or any(
        answer >= len(q["choices"]) for q, answer in zip(exam.questions, answers)
    ):
        raise ValidationError("Invalid answer selection.")
    attempt.answers = answers
    if action == "submit":
        attempt.submitted_at = now
        attempt.score = grade(exam, answers)
    attempt.save()


class OnlineExams(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    work_division = WorkDivision.EXAMINATIONS
    serializer_class = Paper

    def get(self, request):
        student = audience(request, self, "list")
        exams = list(papers(request, student))
        attempts = ExamAttempt.objects.filter(exam__in=exams, school=request.school)
        attempts = attempts.filter(student=student) if student else attempts.select_related("student")
        grouped = {}
        now = timezone.now()
        by_id = {exam.pk: exam for exam in exams}
        for item in attempts:
            grouped.setdefault(item.exam_id, []).append(attempt_data(by_id[item.exam_id], item, student, now))
        results = []
        for exam in exams:
            rows = grouped.get(exam.pk, [])
            if student:
                data = {key: getattr(exam, key) for key in ("id", "title", "class_section", "duration_minutes", "status")}
                data["attempt"] = rows[0] if rows else None
            else:
                data = {**Paper(exam).data, "attempts": rows}
            results.append(data)
        return Response({"results": results})

    def post(self, request):
        audience(request, self, "create")
        paper = Paper(data=request.data)
        paper.is_valid(raise_exception=True)
        paper.save(school=request.school, branch=request.branch, created_by_id=request.user.pk)
        return Response(paper.data, status=201)


class ExamAction(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    work_division = WorkDivision.EXAMINATIONS
    serializer_class = Submission

    def post(self, request, pk, action):
        if action not in ("publish", "release", "start", "save", "submit"):
            raise ValidationError("Invalid action.")
        transition(request, audience(request, self, action), pk, action)
        return Response({"success": True})
