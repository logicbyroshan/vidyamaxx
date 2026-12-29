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
    "campus-life/celebrations/": "celebrations",
    "campus-life/ptm/": "ptm",
    "campus-life/lost-found/": "lost-found",
    "campus-life/achievements/": "achievements",
    "campus-life/canteen/": "canteen",
    "examinations/online/": "online-exams",
    "examinations/question-bank/": "online-exams",
    "examinations/report-cards/": "report-cards",
    "examinations/report-card-template/": "report-cards",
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

# Transparent add-on catalog for optional ERP modules outside the core 7-module bundle.
MODULE_ADDON_CATALOG = [
    {
        "id": "transport",
        "name_en": "Transport & GPS Tracking",
        "name_hi": "ट्रांसपोर्ट व GPS ट्रैकिंग",
        "category": "Campus Ops",
        "description_en": "Bus routes, stops, vehicle compliance, passes, and live parent pickup alerts.",
        "description_hi": "बस रूट, स्टॉप, वाहन अनुपालन, पास और लाइव अभिभावक अलर्ट।",
        "price_monthly_inr": 1999,
        "price_annual_inr": 19990,
        "is_addon": True,
    },
    {
        "id": "hostel",
        "name_en": "Hostel & Mess Management",
        "name_hi": "हॉस्टल व मेस प्रबंधन",
        "category": "Campus Ops",
        "description_en": "Room allocation, warden roll call, gate passes, and mess billing.",
        "description_hi": "कक्ष आवंटन, वार्डन उपस्थिति, गेट पास और मेस बिलिंग।",
        "price_monthly_inr": 1799,
        "price_annual_inr": 17990,
        "is_addon": True,
    },
    {
        "id": "library",
        "name_en": "Library & Barcode Issue",
        "name_hi": "पुस्तकालय व बारकोड प्रणाली",
        "category": "Campus Ops",
        "description_en": "Book catalog, barcode checkout/return, holds, and overdue fine ledger.",
        "description_hi": "पुस्तक सूची, बारकोड इश्यू/रिटर्न, होल्ड और विलंब शुल्क खाता।",
        "price_monthly_inr": 1299,
        "price_annual_inr": 12990,
        "is_addon": True,
    },
    {
        "id": "online-exams",
        "name_en": "Online Exams & Question Bank",
        "name_hi": "ऑनलाइन परीक्षा व प्रश्न बैंक",
        "category": "Academics",
        "description_en": "Timed CBT assessments, MCQ/subjective question bank, and auto-grading.",
        "description_hi": "समयबद्ध ऑनलाइन टेस्ट, प्रश्न बैंक और स्वचालित मूल्यांकन।",
        "price_monthly_inr": 2499,
        "price_annual_inr": 24990,
        "is_addon": True,
    },
    {
        "id": "homework",
        "name_en": "Homework & Assignments",
        "name_hi": "होमवर्क व असाइनमेंट",
        "category": "Academics",
        "description_en": "Daily class assignments, submission tracking, and teacher feedback.",
        "description_hi": "दैनिक असाइनमेंट, सबमिशन ट्रैकिंग और शिक्षक प्रतिक्रिया।",
        "price_monthly_inr": 999,
        "price_annual_inr": 9990,
        "is_addon": True,
    },
    {
        "id": "teaching",
        "name_en": "Live Classes & Lesson Plans",
        "name_hi": "लाइव क्लास व पाठ योजना",
        "category": "Academics",
        "description_en": "Daily class diary, syllabus lesson plans, and virtual classroom links.",
        "description_hi": "दैनिक क्लास डायरी, पाठ योजना और वर्चुअल कक्षा लिंक।",
        "price_monthly_inr": 1499,
        "price_annual_inr": 14990,
        "is_addon": True,
    },
    {
        "id": "certificates",
        "name_en": "TC & Certificate Designer",
        "name_hi": "TC व प्रमाणपत्र डिज़ाइनर",
        "category": "Documents",
        "description_en": "Transfer certificates, bonafide letters, character certs, and QR verify.",
        "description_hi": "स्थानांतरण, बोनाफाइड, चरित्र प्रमाणपत्र और QR सत्यापन।",
        "price_monthly_inr": 899,
        "price_annual_inr": 8990,
        "is_addon": True,
    },
    {
        "id": "forms",
        "name_en": "Custom Forms & Submissions",
        "name_hi": "कस्टम फ़ॉर्म बिल्डर",
        "category": "Administration",
        "description_en": "Build consent slips, event registrations, and internal workflow forms.",
        "description_hi": "सहमति पत्र, कार्यक्रम पंजीकरण और आंतरिक फ़ॉर्म बनाएँ।",
        "price_monthly_inr": 799,
        "price_annual_inr": 7990,
        "is_addon": True,
    },
    {
        "id": "purchasing",
        "name_en": "Purchasing & Inventory",
        "name_hi": "खरीद व इन्वेंटरी",
        "category": "Finance & Ops",
        "description_en": "Vendor directory, purchase orders, GRN stock-in, and department indents.",
        "description_hi": "विक्रेता सूची, खरीद आदेश, स्टॉक और विभाग मांग।",
        "price_monthly_inr": 1999,
        "price_annual_inr": 19990,
        "is_addon": True,
    },
    {
        "id": "accounting",
        "name_en": "Double-Entry Accounting",
        "name_hi": "डबल-एंट्री लेखांकन",
        "category": "Finance & Ops",
        "description_en": "Chart of accounts, vouchers, trial balance, and daybook reconciliation.",
        "description_hi": "खाता बही, वाउचर, ट्रायल बैलेंस और रोकड़ मिलान।",
        "price_monthly_inr": 2499,
        "price_annual_inr": 24990,
        "is_addon": True,
    },
    {
        "id": "alumni",
        "name_en": "Alumni Network & Portal",
        "name_hi": "पूर्व छात्र नेटवर्क",
        "category": "Community",
        "description_en": "Graduate directory, reunions, career updates, and transcript requests.",
        "description_hi": "पूर्व छात्र निर्देशिका, पुनर्मिलन और ट्रांसक्रिप्ट अनुरोध।",
        "price_monthly_inr": 999,
        "price_annual_inr": 9990,
        "is_addon": True,
    },
    {
        "id": "surveys",
        "name_en": "Parent & Staff Surveys",
        "name_hi": "अभिभावक व स्टाफ सर्वे",
        "category": "Community",
        "description_en": "Targeted feedback polls, satisfaction scores, and response analytics.",
        "description_hi": "फीडबैक पोल, संतुष्टि स्कोर और परिणाम विश्लेषण।",
        "price_monthly_inr": 699,
        "price_annual_inr": 6990,
        "is_addon": True,
    },
    {
        "id": "operations",
        "name_en": "Health & Counselling Desk",
        "name_hi": "स्वास्थ्य व काउंसलिंग डेस्क",
        "category": "Campus Ops",
        "description_en": "Infirmary visits, medical records, vaccination logs, and counselling notes.",
        "description_hi": "चिकित्सा रिकॉर्ड, स्वास्थ्य जांच और काउंसलिंग नोट्स।",
        "price_monthly_inr": 1199,
        "price_annual_inr": 11990,
        "is_addon": True,
    },
    {
        "id": "celebrations",
        "name_en": "Birthday & Anniversary Wishes",
        "name_hi": "जन्मदिन व वर्षगाँठ शुभकामनाएँ",
        "category": "Community",
        "description_en": "Student & staff birthday reminders, work anniversaries, bilingual templates, and wish logs.",
        "description_hi": "छात्र व स्टाफ जन्मदिन, कार्य वर्षगाँठ, द्विभाषी टेम्पलेट और शुभकामना लॉग।",
        "price_monthly_inr": 599,
        "price_annual_inr": 5990,
        "is_addon": True,
    },
    {
        "id": "ptm",
        "name_en": "PTM Scheduler & Slots",
        "name_hi": "पीटीएम शेड्यूलर",
        "category": "Community",
        "description_en": "Parent-teacher meeting sessions, appointment slots, remarks, and follow-up tracking.",
        "description_hi": "अभिभावक-शिक्षक बैठक सत्र, स्लॉट बुकिंग, टिप्पणी और फॉलो-अप ट्रैकिंग।",
        "price_monthly_inr": 799,
        "price_annual_inr": 7990,
        "is_addon": True,
    },
    {
        "id": "lost-found",
        "name_en": "Lost & Found Desk",
        "name_hi": "खोया-पाया डेस्क",
        "category": "Campus Ops",
        "description_en": "Track lost and found campus belongings with claim verification and handover logs.",
        "description_hi": "कैंपस में खोई-पाई वस्तुओं का रिकॉर्ड, दावा सत्यापन और हैंडओवर लॉग।",
        "price_monthly_inr": 499,
        "price_annual_inr": 4990,
        "is_addon": True,
    },
    {
        "id": "achievements",
        "name_en": "Achievements & Awards",
        "name_hi": "उपलब्धियाँ व पुरस्कार",
        "category": "Academics",
        "description_en": "Institutional hall of fame for student, staff, and team awards across levels.",
        "description_hi": "छात्र, स्टाफ और टीम पुरस्कारों एवं उपलब्धियों की सूची।",
        "price_monthly_inr": 699,
        "price_annual_inr": 6990,
        "is_addon": True,
    },
    {
        "id": "canteen",
        "name_en": "Canteen & Meal Menu",
        "name_hi": "कैंटीन व भोजन मेन्यू",
        "category": "Campus Ops",
        "description_en": "Weekly meal schedules, pricing, dietary/allergen labels, and item availability.",
        "description_hi": "साप्ताहिक भोजन मेन्यू, मूल्य, एलर्जी टैग और उपलब्धता प्रबंधन।",
        "price_monthly_inr": 799,
        "price_annual_inr": 7990,
        "is_addon": True,
    },
]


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
