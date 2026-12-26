"""School module policy applied after authenticating the school membership."""

from django.utils import timezone

from common.exceptions import TenantAccessDeniedError
from .models import CustomerSubscription


# Match narrower feature APIs before their shared domain prefixes.
MODULE_APIS = {
    "operations/library/": "library",
    "operations/hostel/": "hostel",
    "operations/transport/": "transport",
    "operations/certificates/": "certificates",
    "operations/leave/": "leave",
    "operations/tasks/": "tasks",
    "operations/calendar/": "calendar",
    "operations/": "operations",
    "examinations/online/": "online-exams",
    "examinations/question-bank/": "online-exams",
    "examinations/": "examinations",
    "students/alumni/": "alumni",
    "students/id-cards/": "id-cards",
    "students/": "students",
    "staff/payroll/": "payroll",
    "staff/my-profile/": "payroll",
    "staff/": "teachers",
    "admissions/enquiries/": "enquiries",
    "admissions/": "admissions",
    "academics/": "academics",
    "attendance/": "attendance",
    "timetable/generate/": "scheduler",
    "timetable/": "timetable",
    "teaching/": "teaching",
    "homework/": "homework",
    "finance/": "finance",
    "integrations/payment/": "finance",
    "integrations/biometric/": "attendance",
    "purchasing/": "purchasing",
    "accounting/": "accounting",
    "forms/": "forms",
    "messages/": "messages",
    "engagement/complaints/": "complaints",
    "engagement/surveys/": "surveys",
    "engagement/circulars/": "communication",
    "notifications/deliveries/": "communication",
    "engagement/health/": "operations",
    "engagement/counselling/": "operations",
    "analytics/statistics/": "statistics",
    "analytics/ai/": "statistics",
    "analytics/reports/": "reports",
    "analytics/compliance/": "reports",
}
SERVER_CONTROLLED_MODULES = frozenset(MODULE_APIS.values())


def current_subscription(tenant_id):
    return (
        CustomerSubscription.objects.select_related("plan")
        .filter(tenant_id=tenant_id)
        .order_by("-created_at", "-pk")
        .first()
    )


def plan_modules(subscription):
    # Existing unmanaged plans retain their current access until configured.
    if subscription is None:
        return SERVER_CONTROLLED_MODULES
    features = subscription.plan.features_json
    if not isinstance(features, dict) or "modules" not in features:
        return SERVER_CONTROLLED_MODULES
    today = timezone.localdate()
    if (
        not subscription.plan.is_active
        or subscription.status not in {CustomerSubscription.Status.ACTIVE, CustomerSubscription.Status.TRIAL}
        or not subscription.current_period_start <= today <= subscription.current_period_end
        or subscription.license_activated_at is None
    ):
        return frozenset()
    modules = features["modules"]
    if not isinstance(modules, list):
        return frozenset()
    return SERVER_CONTROLLED_MODULES.intersection(module for module in modules if isinstance(module, str))


def enforce_school_module(request, school):
    if not request.path_info.startswith("/api/v1/"):
        return
    from common.permissions import request_has_role
    from core.users.models import UserType

    # Demo accounts bypass plan/disabled-module locks to demonstrate every module inside their assigned school.
    if request_has_role(request, UserType.DEMO):
        return
    path = request.path_info.removeprefix("/api/v1/")
    module = next((module for prefix, module in MODULE_APIS.items() if path.startswith(prefix)), None)
    if module is not None:
        require_school_module(school, module)


def require_school_module(school, module):
    if module not in enabled_school_modules(school):
        raise TenantAccessDeniedError(message="This module is unavailable for the selected school.", code="MODULE_UNAVAILABLE")


def enabled_school_modules(school):
    return plan_modules(current_subscription(school.tenant_id)).difference(school.disabled_modules)
