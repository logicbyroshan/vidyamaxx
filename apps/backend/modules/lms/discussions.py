from django.db import transaction
from django.db.models import Prefetch, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.users.models import UserType
from .models import DiscussionEntry as Entry


class BoardAccess(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.TEACHER,
            UserType.PARENT,
            UserType.STUDENT,
        )


class Message(serializers.Serializer):
    thread = serializers.UUIDField(required=False)
    title = serializers.CharField(max_length=150, required=False)
    body = serializers.CharField(max_length=4000)

    def validate(self, attrs):
        if ("thread" in attrs) == ("title" in attrs):
            raise serializers.ValidationError("Supply either a title or a thread.")
        return attrs


class Decision(serializers.Serializer):
    state = serializers.ChoiceField(choices=[Entry.State.PUBLISHED, Entry.State.HIDDEN])


class PublicEntry(serializers.ModelSerializer):
    # Do not reveal names or student identifiers on the shared board.
    role = serializers.CharField(source="author.user_type")

    class Meta:
        model = Entry
        fields = ["id", "title", "body", "role", "state", "created_at"]


class Thread(PublicEntry):
    comments = PublicEntry(many=True)

    class Meta(PublicEntry.Meta):
        fields = [*PublicEntry.Meta.fields, "comments"]


def scoped(request):
    return Entry.objects.filter(school=request.school, branch=request.branch, author__school=request.school)


def visible_threads(request):
    rows = scoped(request).select_related("author")
    if not request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL):
        rows = rows.filter(Q(state=Entry.State.PUBLISHED) | Q(author=request.membership))
    return rows.filter(thread=None).prefetch_related(
        Prefetch("comments", queryset=rows.order_by("created_at"))
    )


@transaction.atomic
def write_message(request, body, title="", thread=None):
    author = request.membership
    if thread:
        thread = get_object_or_404(
            scoped(request).select_for_update(), pk=thread, thread=None, state=Entry.State.PUBLISHED,
        )
    elif not request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.TEACHER):
        raise PermissionDenied()
    return Entry.objects.create(
        school=request.school, branch=request.branch, author=author, created_by_id=request.user.pk,
        thread=thread, title=title, body=body,
        state=Entry.State.PUBLISHED if request_has_role(request, UserType.SCHOOL_ADMIN) else Entry.State.PENDING,
    )


class DiscussionBoard(APIView):
    permission_classes = [BoardAccess]
    serializer_class = Message

    def get(self, request):
        return Response({"results": Thread(visible_threads(request), many=True).data})

    def post(self, request):
        data = Message(data=request.data)
        data.is_valid(raise_exception=True)
        return Response(PublicEntry(write_message(request, **data.validated_data)).data, status=201)


class Review(APIView):
    permission_classes = [BoardAccess]
    serializer_class = Decision

    @transaction.atomic
    def patch(self, request, pk):
        if not request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL):
            raise PermissionDenied()
        data = Decision(data=request.data)
        data.is_valid(raise_exception=True)
        entry = get_object_or_404(scoped(request).select_for_update(), pk=pk)
        entry.state = data.validated_data["state"]
        entry.updated_by_id = request.user.pk
        entry.reviewed_at = timezone.now()
        entry.save()
        return Response(PublicEntry(entry).data)
