"""
Read-only tenant-scoped selectors for Notification Consent & Simulated Deliveries.
"""

from typing import Any, Dict, List, Optional
from django.db.models import Count, Q

from core.users.models import Membership
from .models import NotificationConsentPreference, NotificationDeliveryAttempt

DEFAULT_CONSENT_POLICY: Dict[str, Any] = {
    "in_app_enabled": True,
    "email_enabled": True,
    "sms_enabled": False,
    "whatsapp_enabled": False,
    "push_enabled": False,
    "reminders_enabled": True,
    "quiet_hours_start": "",
    "quiet_hours_end": "",
    "consent_source": "default_policy",
}


def get_consent_preference(school, branch, user) -> Optional[NotificationConsentPreference]:
    return (
        NotificationConsentPreference.objects.filter(
            school=school,
            branch=branch,
            user=user,
        )
        .first()
    )


def serialize_consent_state(
    school,
    branch,
    user,
    pref: Optional[NotificationConsentPreference] = None,
) -> Dict[str, Any]:
    if pref is None:
        return {
            "id": None,
            "user_id": str(user.id),
            "full_name": user.full_name,
            "email": user.email or "",
            "phone": user.phone or "",
            "school_id": str(school.id),
            "branch_id": str(branch.id) if branch else None,
            "has_saved_preference": False,
            "consent_updated_at": None,
            **DEFAULT_CONSENT_POLICY,
        }
    return {
        "id": str(pref.id),
        "user_id": str(user.id),
        "full_name": user.full_name,
        "email": user.email or "",
        "phone": user.phone or "",
        "school_id": str(school.id),
        "branch_id": str(branch.id) if branch else None,
        "has_saved_preference": True,
        "in_app_enabled": pref.in_app_enabled,
        "email_enabled": pref.email_enabled,
        "sms_enabled": pref.sms_enabled,
        "whatsapp_enabled": pref.whatsapp_enabled,
        "push_enabled": pref.push_enabled,
        "reminders_enabled": pref.reminders_enabled,
        "quiet_hours_start": pref.quiet_hours_start,
        "quiet_hours_end": pref.quiet_hours_end,
        "consent_source": pref.consent_source,
        "consent_updated_at": pref.consent_updated_at.isoformat() if pref.consent_updated_at else None,
    }


def eligible_branch_memberships_qs(school, branch):
    qs = Membership.objects.filter(school=school, is_active=True).select_related("user", "default_branch")
    if branch is not None:
        return qs.filter(Q(default_branch=branch) | Q(default_branch__isnull=True))
    return qs.filter(default_branch__isnull=True)


def list_eligible_branch_recipients(school, branch) -> List[Dict[str, Any]]:
    memberships = list(eligible_branch_memberships_qs(school, branch).order_by("user__full_name", "id"))
    seen_user_ids = set()
    unique_memberships = []
    for m in memberships:
        if m.user_id not in seen_user_ids:
            seen_user_ids.add(m.user_id)
            unique_memberships.append(m)

    if not unique_memberships:
        return []

    prefs_by_user = {
        pref.user_id: pref
        for pref in NotificationConsentPreference.objects.filter(
            school=school,
            branch=branch,
            user_id__in=seen_user_ids,
        )
    }

    directory: List[Dict[str, Any]] = []
    for m in unique_memberships:
        pref = prefs_by_user.get(m.user_id)
        consent = serialize_consent_state(school, branch, m.user, pref=pref)
        directory.append(
            {
                "user_id": str(m.user_id),
                "membership_id": str(m.id),
                "full_name": m.user.full_name,
                "email": m.user.email or "",
                "phone": m.user.phone or "",
                "user_type": m.user_type,
                "branch_id": str(m.default_branch_id) if m.default_branch_id else None,
                "consent": consent,
            }
        )
    return directory


def list_delivery_attempts(
    school,
    branch,
    *,
    channel: Optional[str] = None,
    status_filter: Optional[str] = None,
    category: Optional[str] = None,
):
    qs = NotificationDeliveryAttempt.objects.filter(
        school=school,
        branch=branch,
    ).select_related("recipient_user")
    if channel:
        qs = qs.filter(channel=channel)
    if status_filter:
        qs = qs.filter(status=status_filter)
    if category:
        qs = qs.filter(category=category)
    return qs[:100]


def get_delivery_summary(school, branch) -> Dict[str, int]:
    rows = (
        NotificationDeliveryAttempt.objects.filter(school=school, branch=branch)
        .values("status")
        .annotate(count=Count("id"))
    )
    counts = {
        "total": 0,
        "queued": 0,
        "delivered": 0,
        "failed": 0,
        "blocked_no_consent": 0,
        "exhausted": 0,
    }
    for row in rows:
        st = row["status"]
        c = int(row["count"] or 0)
        counts["total"] += c
        if st in counts:
            counts[st] = c
    return counts
