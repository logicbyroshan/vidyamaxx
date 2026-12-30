from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.users.models import UserType
from .selectors import inbox, thread_messages
from .serializers import Message, Reply, Start, Summary
from .services import send


class InboxPermission(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request_has_role(
            request,
            UserType.PARENT,
            UserType.STUDENT,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
        )


class Inbox(APIView):
    permission_classes = [InboxPermission]
    serializer_class = Start

    def get(self, request):
        return Response(
            {"results": Summary(inbox(request), many=True).data},
            headers={"Cache-Control": "private, no-store"},
        )

    def post(self, request):
        if request_has_role(request, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL) and not request_has_role(request, UserType.DEMO):
            raise PermissionDenied("School administrators cannot initiate unsolicited family threads.")
        payload = Start(data=request.data)
        payload.is_valid(raise_exception=True)
        thread = send(request, **payload.validated_data)
        return Response({"id": str(thread.pk)}, status=201)


class Conversation(APIView):
    permission_classes = [InboxPermission]
    serializer_class = Reply

    def get(self, request, pk):
        thread = get_object_or_404(inbox(request), pk=pk)
        rows = thread_messages(request, thread)
        data = Message(rows, many=True, context={"thread": thread}).data
        return Response({"results": data}, headers={"Cache-Control": "private, no-store"})

    def post(self, request, pk):
        payload = Reply(data=request.data)
        payload.is_valid(raise_exception=True)
        thread = send(request, pk=pk, **payload.validated_data)
        return Response({"id": str(thread.pk)}, status=201)
