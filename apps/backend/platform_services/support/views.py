"""
Help desk tickets and consent-based support access API (/api/v1/support/).
"""

from __future__ import annotations

from typing import Optional

from django.http import FileResponse, Http404
from django.utils import timezone
from rest_framework import status as http
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import VidyaFlowError
from common.utils import get_client_ip
from common.validators import validate_uploaded_file
from core.users.models import Membership
from django.core.exceptions import ValidationError as DjangoValidationError
from platform_services.audit.models import AuditEvent

from .models import (
    SupportAccessGrant,
    SupportTicket,
    SupportTicketAttachment,
    SupportTicketMessage,
)
from .services import (
    ALLOWED_DURATIONS_MINUTES,
    CODE_TTL_MINUTES,
    GRANT_TARGET_TYPE,
    close_grant,
    create_grant,
    is_platform_support_user,
    redeem_grant,
    refresh_grant_state,
)

MAX_ATTACHMENTS = 5
SCREENSHOT_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".pdf"}
SCREENSHOT_MIMES = {"image/png", "image/jpeg", "image/webp", "application/pdf"}
MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024


def _membership_for(request) -> Optional[Membership]:
    qs = Membership.objects.select_related("school", "tenant").filter(user=request.user, is_active=True)
    mid = request.headers.get("X-Membership-ID")
    if mid:
        try:
            found = qs.filter(id=mid).first()
        except (ValueError, DjangoValidationError):
            found = None
        if found:
            return found
    sid = request.headers.get("X-School-ID")
    if sid:
        try:
            found = qs.filter(school_id=sid).first()
        except (ValueError, DjangoValidationError):
            found = None
        if found:
            return found
    return qs.order_by("created_at").first()


def _is_staff(request) -> bool:
    return is_platform_support_user(request.user)


def _download_url(attachment: SupportTicketAttachment) -> str:
    return f"/api/v1/support/attachments/{attachment.id}/download/"


def _attachment_json(a: SupportTicketAttachment) -> dict:
    return {
        "id": str(a.id),
        "name": a.original_name,
        "content_type": a.content_type,
        "size_bytes": a.size_bytes,
        "url": _download_url(a),
        "message_id": str(a.message_id) if a.message_id else None,
    }


def _ticket_json(t: SupportTicket, *, detail: bool = False, staff: bool = False) -> dict:
    data = {
        "id": str(t.id),
        "ticket_number": t.ticket_number,
        "subject": t.subject,
        "category": t.category,
        "priority": t.priority,
        "status": t.status,
        "school_name": t.school_name,
        "created_by_name": t.created_by_name,
        "created_by_email": t.created_by_email,
        "created_by_role": t.created_by_role,
        "assigned_to_name": t.assigned_to_name,
        "created_at": t.created_at,
        "updated_at": t.updated_at,
        "resolved_at": t.resolved_at,
    }
    if detail:
        msgs = t.messages.all()
        if not staff:
            msgs = msgs.filter(is_internal=False)
        data.update(
            description=t.description,
            page_url=t.page_url,
            messages=[
                {
                    "id": str(m.id),
                    "author_name": m.author_name,
                    "is_staff": m.is_staff,
                    "is_internal": m.is_internal,
                    "body": m.body,
                    "created_at": m.created_at,
                }
                for m in msgs
            ],
            attachments=[_attachment_json(a) for a in t.attachments.all()],
        )
    return data


def _save_attachments(request, ticket: SupportTicket, message: Optional[SupportTicketMessage]) -> None:
    files = request.FILES.getlist("files")
    if len(files) > MAX_ATTACHMENTS:
        raise VidyaFlowError(message=f"You can attach up to {MAX_ATTACHMENTS} files.", code="SUPPORT_TOO_MANY_FILES")
    existing = ticket.attachments.count()
    if existing + len(files) > 15:
        raise VidyaFlowError(message="This ticket has reached its attachment limit.", code="SUPPORT_TOO_MANY_FILES")
    for f in files:
        try:
            safe_name = validate_uploaded_file(
                f,
                allowed_extensions=SCREENSHOT_EXTENSIONS,
                allowed_mimes=SCREENSHOT_MIMES,
                max_size_bytes=MAX_ATTACHMENT_BYTES,
            )
        except DjangoValidationError as exc:
            raise VidyaFlowError(
                message=exc.messages[0] if exc.messages else "Invalid file.",
                code=getattr(exc, "code", None) or "FILE_VALIDATION_ERROR",
            ) from exc
        SupportTicketAttachment.objects.create(
            ticket=ticket,
            message=message,
            file=f,
            original_name=safe_name[:255],
            content_type=(f.content_type or "application/octet-stream")[:120],
            size_bytes=f.size,
            uploaded_by_id=request.user.id,
        )


def _visible_tickets(request):
    if _is_staff(request):
        return SupportTicket.objects.all()
    return SupportTicket.objects.filter(created_by=request.user)


class TicketListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        qs = _visible_tickets(request)
        status_f = (request.query_params.get("status") or "").strip()
        if status_f and status_f != "all":
            qs = qs.filter(status=status_f)
        search = (request.query_params.get("q") or "").strip()
        if search and _is_staff(request):
            qs = qs.filter(subject__icontains=search) | qs.filter(ticket_number__icontains=search) | qs.filter(
                school_name__icontains=search
            )
        staff = _is_staff(request)
        counts = {}
        base = _visible_tickets(request)
        for s in SupportTicket.Status.values:
            counts[s] = base.filter(status=s).count()
        return Response({
            "results": [_ticket_json(t) for t in qs.distinct()[:200]],
            "counts": counts,
            "is_staff": staff,
        })

    def post(self, request):
        subject = (request.data.get("subject") or "").strip()
        description = (request.data.get("description") or "").strip()
        if len(subject) < 4 or len(description) < 10:
            raise VidyaFlowError(
                message="Add a short title and describe the problem (at least 10 characters).",
                code="SUPPORT_TICKET_INVALID",
            )
        category = request.data.get("category") or SupportTicket.Category.BUG
        priority = request.data.get("priority") or SupportTicket.Priority.NORMAL
        if category not in SupportTicket.Category.values or priority not in SupportTicket.Priority.values:
            raise VidyaFlowError(message="Invalid category or priority.", code="SUPPORT_TICKET_INVALID")
        m = _membership_for(request)
        ticket = SupportTicket.objects.create(
            tenant_id=m.tenant_id if m else None,
            school_id=m.school_id if m else None,
            school_name=m.school.name if m and m.school else "",
            created_by=request.user,
            created_by_name=request.user.full_name,
            created_by_email=request.user.email or "",
            created_by_role=m.user_type if m else "",
            subject=subject[:200],
            category=category,
            priority=priority,
            description=description[:5000],
            page_url=(request.data.get("page_url") or "")[:300],
        )
        _save_attachments(request, ticket, None)
        return Response(_ticket_json(ticket, detail=True), status=http.HTTP_201_CREATED)


class TicketDetailView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser]

    def _get(self, request, pk) -> SupportTicket:
        try:
            return _visible_tickets(request).get(pk=pk)
        except (SupportTicket.DoesNotExist, ValueError, DjangoValidationError):
            raise Http404

    def get(self, request, pk):
        return Response(_ticket_json(self._get(request, pk), detail=True, staff=_is_staff(request)))

    def patch(self, request, pk):
        ticket = self._get(request, pk)
        staff = _is_staff(request)
        new_status = request.data.get("status")
        fields = ["updated_at"]
        if new_status:
            if new_status not in SupportTicket.Status.values:
                raise VidyaFlowError(message="Invalid status.", code="SUPPORT_TICKET_INVALID")
            if not staff and new_status not in (SupportTicket.Status.CLOSED, SupportTicket.Status.OPEN):
                raise VidyaFlowError(message="You can only close or reopen your own ticket.",
                                     code="SUPPORT_NOT_ALLOWED", status_code=http.HTTP_403_FORBIDDEN)
            ticket.status = new_status
            if new_status in (SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED):
                ticket.resolved_at = timezone.now()
            else:
                ticket.resolved_at = None
            fields += ["status", "resolved_at"]
        if staff:
            if request.data.get("priority") in SupportTicket.Priority.values:
                ticket.priority = request.data["priority"]
                fields.append("priority")
            if request.data.get("assign_to_me"):
                ticket.assigned_to_id = request.user.id
                ticket.assigned_to_name = request.user.full_name
                fields += ["assigned_to_id", "assigned_to_name"]
        ticket.save(update_fields=fields)
        return Response(_ticket_json(ticket, detail=True, staff=staff))


class TicketMessageCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        try:
            ticket = _visible_tickets(request).get(pk=pk)
        except (SupportTicket.DoesNotExist, ValueError, DjangoValidationError):
            raise Http404
        body = (request.data.get("body") or "").strip()
        if len(body) < 2:
            raise VidyaFlowError(message="Write a reply first.", code="SUPPORT_TICKET_INVALID")
        staff = _is_staff(request)
        internal = staff and str(request.data.get("is_internal", "")).lower() in ("1", "true", "yes")
        msg = SupportTicketMessage.objects.create(
            ticket=ticket,
            author_id=request.user.id,
            author_name=request.user.full_name,
            is_staff=staff,
            is_internal=internal,
            body=body[:5000],
        )
        _save_attachments(request, ticket, msg)
        if staff and not internal and ticket.status in (SupportTicket.Status.OPEN,):
            ticket.status = SupportTicket.Status.IN_PROGRESS
        elif not staff and ticket.status in (
            SupportTicket.Status.WAITING_ON_USER, SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED
        ):
            ticket.status = SupportTicket.Status.OPEN
            ticket.resolved_at = None
        ticket.save()
        return Response(_ticket_json(ticket, detail=True, staff=staff), status=http.HTTP_201_CREATED)


class AttachmentDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            att = SupportTicketAttachment.objects.select_related("ticket").get(pk=pk)
        except (SupportTicketAttachment.DoesNotExist, ValueError, DjangoValidationError):
            raise Http404
        if not _visible_tickets(request).filter(pk=att.ticket_id).exists():
            raise Http404
        resp = FileResponse(att.file.open("rb"), content_type=att.content_type)
        resp["Content-Disposition"] = f'inline; filename="{att.original_name}"'
        resp["X-Content-Type-Options"] = "nosniff"
        return resp


def _grant_json(g: SupportAccessGrant, *, include_user: bool = False) -> dict:
    refresh_grant_state(g)
    data = {
        "id": str(g.id),
        "status": g.status,
        "duration_minutes": g.duration_minutes,
        "note": g.note,
        "created_at": g.created_at,
        "code_expires_at": g.code_expires_at,
        "redeemed_by_name": g.redeemed_by_name,
        "redeemed_at": g.redeemed_at,
        "access_ends_at": g.access_ends_at,
        "ended_at": g.ended_at,
        "school_name": g.school_name,
    }
    if include_user:
        data["user_name"] = g.user.full_name
        data["user_erp_id"] = g.user.erp_id
    return data


class AccessGrantListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser]

    def get(self, request):
        grants = SupportAccessGrant.objects.filter(user=request.user)[:50]
        return Response({
            "results": [_grant_json(g) for g in grants],
            "allowed_durations": list(ALLOWED_DURATIONS_MINUTES),
            "code_valid_minutes": CODE_TTL_MINUTES,
            "user_id": request.user.erp_id,
        })

    def post(self, request):
        try:
            duration = int(request.data.get("duration_minutes"))
        except (TypeError, ValueError):
            raise VidyaFlowError(message="Choose how long support may access your account.",
                                 code="SUPPORT_INVALID_DURATION")
        grant, code = create_grant(
            user=request.user,
            membership=_membership_for(request),
            duration_minutes=duration,
            note=(request.data.get("note") or "").strip(),
            ip=get_client_ip(request),
        )
        data = _grant_json(grant)
        data.update(code=code, user_id=request.user.erp_id)
        return Response(data, status=http.HTTP_201_CREATED)


class AccessGrantRevokeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            grant = SupportAccessGrant.objects.get(pk=pk, user=request.user)
        except (SupportAccessGrant.DoesNotExist, ValueError, DjangoValidationError):
            raise Http404
        refresh_grant_state(grant)
        if grant.status in (SupportAccessGrant.Status.PENDING, SupportAccessGrant.Status.ACTIVE):
            close_grant(grant, SupportAccessGrant.Status.REVOKED, actor_id=request.user.id,
                        actor_name=request.user.full_name, role="OWNER",
                        action="SUPPORT_ACCESS_REVOKED", ip=get_client_ip(request))
        return Response(_grant_json(grant))


class AccessGrantActivityView(APIView):
    """Audit-log timeline for one grant. Visible to the account owner and platform support staff."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            grant = SupportAccessGrant.objects.get(pk=pk)
        except (SupportAccessGrant.DoesNotExist, ValueError, DjangoValidationError):
            raise Http404
        if grant.user_id != request.user.id and not _is_staff(request):
            raise Http404
        events = AuditEvent.objects.filter(target_type=GRANT_TARGET_TYPE, target_id=str(grant.id)).order_by("created_at")[:300]
        return Response({
            "grant": _grant_json(grant),
            "events": [
                {
                    "id": str(e.id),
                    "at": e.created_at,
                    "action": e.action,
                    "actor_name": e.actor_name,
                    "status": e.status,
                    "ip_address": e.ip_address,
                    "detail": {
                        k: v for k, v in (e.metadata_json or {}).items()
                        if k in ("method", "path", "duration_minutes", "ends_at", "attempts")
                    },
                }
                for e in events
            ],
        })


class StaffAccessGrantListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _is_staff(request):
            raise VidyaFlowError(message="Platform support staff only.", code="SUPPORT_NOT_ALLOWED",
                                 status_code=http.HTTP_403_FORBIDDEN)
        grants = SupportAccessGrant.objects.select_related("user").all()[:100]
        return Response({"results": [_grant_json(g, include_user=True) for g in grants]})


class AccessRedeemView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser]

    def post(self, request):
        result = redeem_grant(
            staff=request.user,
            user_identifier=str(request.data.get("user_id") or ""),
            code=str(request.data.get("code") or ""),
            ip=get_client_ip(request),
        )
        return Response(result, status=http.HTTP_200_OK)


class AccessEndView(APIView):
    """Ends the active support session. Callable from inside the support session itself."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        grant = getattr(request, "support_grant", None)
        if grant is None:
            raise VidyaFlowError(message="No support session is active.", code="SUPPORT_NO_SESSION")
        close_grant(grant, SupportAccessGrant.Status.ENDED, actor_id=grant.redeemed_by_id,
                    actor_name=grant.redeemed_by_name or "Support", role="PLATFORM_SUPPORT",
                    action="SUPPORT_ACCESS_ENDED", ip=get_client_ip(request))
        return Response({"ended": True})
