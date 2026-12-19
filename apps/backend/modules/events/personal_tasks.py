from rest_framework import generics, serializers

from common.permissions import IsAuthenticatedTenantMember
from core.users.models import UserType
from .models import PersonalTask


class TaskAccess(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.membership.user_type in (
            UserType.STAFF, UserType.SCHOOL_ADMIN, UserType.SCHOOL_EXECUTIVE,
        )


class TaskSerializer(serializers.ModelSerializer):
    class Meta:
        model = PersonalTask
        fields = ["id", "title", "due_date", "done"]
        read_only_fields = ["id"]


class ScopedTasks(generics.GenericAPIView):
    permission_classes = [TaskAccess]
    serializer_class = TaskSerializer

    def get_queryset(self):
        return PersonalTask.objects.filter(
            school=self.request.school, branch=self.request.branch, owner=self.request.membership,
        )


class TaskList(ScopedTasks, generics.ListCreateAPIView):
    pagination_class = None

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data = {"results": response.data}
        return response

    def perform_create(self, serializer):
        serializer.save(
            owner=self.request.membership, school=self.request.school,
            branch=self.request.branch, created_by_id=self.request.user.pk,
        )


class TaskDetail(ScopedTasks, generics.RetrieveUpdateDestroyAPIView):
    http_method_names = ["patch", "delete", "options"]
