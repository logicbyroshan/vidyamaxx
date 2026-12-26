from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    effective_roles,
    evaluate_staff_responsibility,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from integrations.whatsapp.services import get_whatsapp_test_transport_status
from .models import InAppNotification, NotificationDeliveryAttempt
from .selectors import (
    get_consent_preference,
    get_delivery_summary,
    list_delivery_attempts,
    list_eligible_branch_recipients,
    serialize_consent_state,
)
from .serializers import (
    DispatchDeliverySerializer,
    NotificationConsentUpdateSerializer,
    NotificationDeliveryAttemptSerializer,
    NotificationSerializer,
    RetryDeliverySerializer,
)
from .services import (
    dispatch_simulated_notification,
    get_all_channels_readiness_status,
    retry_simulated_delivery,
    update_user_consent,
)


class NotificationListView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = NotificationSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        base_qs = InAppNotification.objects.for_school(request.school.id).filter(
            recipient_user_id=request.user.id
        )
        unread_count = base_qs.filter(is_read=False).count()
        qs = base_qs[:50]
        return Response(
            {
                "success": True,
                "unread_count": unread_count,
                "results": NotificationSerializer(qs, many=True).data,
            }
        )


class NotificationMarkReadView(APIView):
    """Marks a single in-app notification belonging to the current user & school as read."""

    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = NotificationSerializer

    def _mark_read(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        notif = get_object_or_404(
            InAppNotification.objects.for_school(request.school.id).filter(
                recipient_user_id=request.user.id
            ),
            pk=pk,
        )
        if not notif.is_read:
            notif.is_read = True
            notif.read_at = timezone.now()
            notif.save(update_fields=["is_read", "read_at", "updated_at"])
        return Response(
            {"success": True, "data": NotificationSerializer(notif).data},
            status=status.HTTP_200_OK,
        )

    def post(self, request, pk):
        return self._mark_read(request, pk)

    def patch(self, request, pk):
        return self._mark_read(request, pk)


class NotificationChannelStatusView(APIView):
    """
    Returns non-secret channel readiness & environment/credential blockers
    for In-App, Email, SMS, Push, and WhatsApp.
    """

    work_division = WorkDivision.COMMUNICATION
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        return Response(
            {
                "success": True,
                "channels": get_all_channels_readiness_status(),
            },
            headers={"Cache-Control": "private, no-store"},
        )


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = NotificationSerializer

    def post(self, request):
        resolve_user_tenant_context(request, require_school=True)
        updated = (
            InAppNotification.objects.for_school(request.school.id)
            .filter(recipient_user_id=request.user.id, is_read=False)
            .update(is_read=True, read_at=timezone.now())
        )
        return Response({"success": True, "marked_count": updated})


class NotificationConsentView(APIView):
    """
    Self-service notification channel consent management for any authenticated tenant member,
    plus `?scope=directory` listing for authorized communication admins/staff within active school & branch.
    """

    permission_classes = [IsAuthenticatedTenantMember]
    serializer_class = NotificationConsentUpdateSerializer

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        school = request.school
        branch = getattr(request, "branch", None)

        if request.query_params.get("scope") == "directory":
            allowed = evaluate_staff_responsibility(
                membership,
                work_division=WorkDivision.COMMUNICATION,
                action="view",
                branch_id=str(branch.id) if branch else None,
                effective_user_types=effective_roles(request),
            )
            if not allowed:
                raise PermissionDenied(
                    "You do not have permission to view the branch notification consent directory."
                )
            recipients = list_eligible_branch_recipients(school, branch)
            return Response(
                {
                    "success": True,
                    "results": recipients,
                    "data": recipients,
                },
                headers={"Cache-Control": "private, no-store"},
            )

        pref = get_consent_preference(school, branch, request.user)
        payload = serialize_consent_state(school, branch, request.user, pref=pref)
        return Response(
            {"success": True, "data": payload},
            headers={"Cache-Control": "private, no-store"},
        )

    def _update(self, request):
        resolve_user_tenant_context(request, require_school=True)
        school = request.school
        branch = getattr(request, "branch", None)
        existing = get_consent_preference(school, branch, request.user)
        serializer = NotificationConsentUpdateSerializer(
            data=request.data,
            context={"existing_pref": existing},
        )
        serializer.is_valid(raise_exception=True)
        pref = update_user_consent(request, serializer.validated_data)
        payload = serialize_consent_state(school, branch, request.user, pref=pref)
        return Response({"success": True, "data": payload}, status=status.HTTP_200_OK)

    def put(self, request):
        return self._update(request)

    def patch(self, request):
        return self._update(request)


class NotificationDeliveryListCreateView(APIView):
    """
    Local simulated notification dispatch & ledger endpoint.
    Authorized strictly for SCHOOL_ADMIN, SCHOOL_EXECUTIVE, and COMMUNICATION-scoped TEACHER.
    """

    work_division = WorkDivision.COMMUNICATION
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = DispatchDeliverySerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        school = request.school
        branch = getattr(request, "branch", None)

        channel = (request.query_params.get("channel") or "").strip() or None
        status_filter = (request.query_params.get("status") or "").strip() or None
        category = (request.query_params.get("category") or "").strip() or None

        if channel and channel not in NotificationDeliveryAttempt.Channel.values:
            channel = None
        if status_filter and status_filter not in NotificationDeliveryAttempt.Status.values:
            status_filter = None
        if category and category not in NotificationDeliveryAttempt.Category.values:
            category = None

        attempts = list_delivery_attempts(
            school,
            branch,
            channel=channel,
            status_filter=status_filter,
            category=category,
        )
        serialized = NotificationDeliveryAttemptSerializer(attempts, many=True).data
        summary = get_delivery_summary(school, branch)
        recipients = list_eligible_branch_recipients(school, branch)

        return Response(
            {
                "success": True,
                "simulation_only": True,
                "whatsapp_test_transport": get_whatsapp_test_transport_status(),
                "summary": summary,
                "recipients": recipients,
                "results": serialized,
                "data": serialized,
            },
            headers={"Cache-Control": "private, no-store"},
        )

    def post(self, request):
        resolve_user_tenant_context(request, require_school=True)
        serializer = DispatchDeliverySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        attempt, created = dispatch_simulated_notification(request, serializer.validated_data)
        payload = NotificationDeliveryAttemptSerializer(attempt).data
        return Response(
            {
                "success": True,
                "simulation_only": True,
                "idempotent_replay": not created,
                "data": payload,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class NotificationDeliveryRetryView(APIView):
    """
    Atomic simulated delivery retry endpoint with live consent re-evaluation.
    Requires WorkDivision.COMMUNICATION edit permission.
    """

    work_division = WorkDivision.COMMUNICATION
    required_action = "edit"
    permission_classes = [HasWorkDivisionAccess]
    serializer_class = RetryDeliverySerializer

    def post(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        serializer = RetryDeliverySerializer(data=request.data or {})
        serializer.is_valid(raise_exception=True)
        attempt = retry_simulated_delivery(
            request,
            pk,
            simulate_failure=serializer.validated_data.get("simulate_failure", False),
            failure_reason=serializer.validated_data.get("failure_reason", ""),
        )
        payload = NotificationDeliveryAttemptSerializer(attempt).data
        return Response(
            {
                "success": True,
                "simulation_only": True,
                "data": payload,
            },
            status=status.HTTP_200_OK,
        )
