from rest_framework import generics, serializers

from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.users.models import UserType
from .models import PersonalTask


class TaskAccess(IsAuthenticatedTenantMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request_has_role(
            request, UserType.TEACHER, UserType.SCHOOL_ADMIN, UserType.PRINCIPAL, UserType.SCHOOL_EXECUTIVE,
        )


class TaskSerializer(serializers.ModelSerializer):
    class Meta:
        model = PersonalTask
        fields = [
            "id",
            "title",
            "description",
            "due_date",
            "status",
            "done",
            "labels_json",
            "checklist_json",
            "comments_json",
        ]
        read_only_fields = ["id"]

    def validate(self, attrs):
        status_val = attrs.get("status")
        done_val = attrs.get("done")
        if status_val is not None:
            attrs["done"] = status_val == PersonalTask.Status.DONE
        elif done_val is not None:
            if done_val:
                attrs["status"] = PersonalTask.Status.DONE
            elif self.instance is None or self.instance.status == PersonalTask.Status.DONE:
                attrs["status"] = PersonalTask.Status.TODO
        return attrs


class ScopedTasks(generics.GenericAPIView):
    permission_classes = [TaskAccess]
    serializer_class = TaskSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False) or not hasattr(self.request, "school"):
            return PersonalTask.objects.none()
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
