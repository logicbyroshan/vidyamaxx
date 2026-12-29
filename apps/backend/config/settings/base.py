"""
VidyaFloww Django Settings — Base Configuration

This module contains shared settings common to all environments.
Environment-specific settings are in development.py, production.py, and testing.py.
"""

import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse
from corsheaders.defaults import default_headers

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent.parent


def parse_csv_env(name: str, default: str = "") -> list[str]:
    """Parse a comma-separated environment variable into a stripped list."""
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


def build_postgres_database_config(default_sslmode: str = "prefer") -> dict:
    """Build PostgreSQL DATABASES['default'] config with optional DATABASE_URL and PgBouncer support."""
    database_url = os.getenv("DATABASE_URL", "").strip()
    explicit_pg_override = bool(os.getenv("POSTGRES_DB") or os.getenv("POSTGRES_HOST"))

    db_name = os.getenv("POSTGRES_DB", "vidyafloww_db")
    db_user = os.getenv("POSTGRES_USER", "vidyafloww")
    db_password = os.getenv("POSTGRES_PASSWORD", "password")
    db_host = os.getenv("POSTGRES_HOST", "localhost")
    db_port = os.getenv("POSTGRES_PORT", "5432")
    url_sslmode = None

    if database_url and not explicit_pg_override:
        parsed = urlparse(database_url)
        scheme = parsed.scheme.split("+")[0].lower()
        if scheme in ("postgres", "postgresql"):
            if parsed.path and parsed.path.lstrip("/"):
                db_name = unquote(parsed.path.lstrip("/"))
            if parsed.username is not None:
                db_user = unquote(parsed.username)
            if parsed.password is not None:
                db_password = unquote(parsed.password)
            if parsed.hostname:
                db_host = parsed.hostname
            if parsed.port:
                db_port = str(parsed.port)
            query_params = parse_qs(parsed.query)
            if query_params.get("sslmode"):
                url_sslmode = query_params["sslmode"][0]

    use_transaction_pooler = os.getenv("USE_TRANSACTION_POOLER", "0").lower() in ("1", "true", "yes")
    conn_max_age = 0 if use_transaction_pooler else int(os.getenv("PG_CONN_MAX_AGE", "60"))
    sslmode = os.getenv("POSTGRES_SSL_MODE") or url_sslmode or default_sslmode
    connect_timeout = int(os.getenv("PG_CONNECT_TIMEOUT", "5"))

    config = {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": db_name,
        "USER": db_user,
        "PASSWORD": db_password,
        "HOST": db_host,
        "PORT": db_port,
        "CONN_MAX_AGE": conn_max_age,
        "CONN_HEALTH_CHECKS": True,
        "OPTIONS": {
            "sslmode": sslmode,
            "connect_timeout": connect_timeout,
        },
    }
    if use_transaction_pooler:
        config["DISABLE_SERVER_SIDE_CURSORS"] = True
    return config

# ─── Application Definition ───────────────────────────────────────────────────

DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    "django_filters",
    "corsheaders",
    "channels",
    "celery",
    "django_celery_beat",
    "django_celery_results",
    "storages",
    "drf_spectacular",
]

LOCAL_APPS = [
    # Core
    "core.accounts",
    "core.authentication",
    "core.organizations",
    "core.campuses",
    "core.users",
    "core.permissions",
    "core.sessions",
    # Platform
    "platform_services.notifications",
    "platform_services.storage",
    "platform_services.audit",
    "platform_services.reports",
    "platform_services.settings",
    "platform_services.forms",
    "platform_services.support",
    # Modules
    "modules.admissions",
    "modules.students",
    "modules.academics",
    "modules.attendance",
    "modules.examinations",
    "modules.homework",
    "modules.lms",
    "modules.finance",
    "modules.hr",
    "modules.library",
    "modules.hostel",
    "modules.transport",
    "modules.communication",
    "modules.documents",
    "modules.inventory",
    "modules.medical",
    "modules.events",
    "modules.discipline",
    "modules.analytics",
    "modules.timetable",
    "modules.accounting",
    "modules.certificates",
    "modules.welfare",
    "modules.campus_life",
    # Integrations
    "integrations.payment",
    "integrations.sms",
    "integrations.email",
    "integrations.whatsapp",
    "integrations.biometric",
    "integrations.webhook",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

# ─── Middleware ────────────────────────────────────────────────────────────────

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "common.middleware.RequestLoggingMiddleware",
    "common.middleware.TenantContextMiddleware",
]

CORS_ALLOW_HEADERS = list(default_headers) + [
    "x-school-id",
    "x-membership-id",
    "x-branch-id",
    "x-request-id",
    "idempotency-key",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# ─── Database ─────────────────────────────────────────────────────────────────

DATABASES = {
    "default": build_postgres_database_config(default_sslmode="prefer"),
}

# ─── Caching (Redis) ──────────────────────────────────────────────────────────

CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": os.getenv("REDIS_URL", "redis://localhost:6379/0"),
        "OPTIONS": {"CLIENT_CLASS": "django_redis.client.DefaultClient"},
    }
}

# ─── Authentication ───────────────────────────────────────────────────────────

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

import importlib.util as _importlib_util

PASSWORD_HASHERS = (
    [
        "django.contrib.auth.hashers.Argon2PasswordHasher",
        "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    ]
    if _importlib_util.find_spec("argon2") is not None
    else [
        "django.contrib.auth.hashers.PBKDF2PasswordHasher",
        "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    ]
)

AUTH_USER_MODEL = "accounts.User"

# ─── Internationalization ─────────────────────────────────────────────────────

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True
LOCALE_PATHS = [BASE_DIR / "locale"]

# ─── Static & Media ───────────────────────────────────────────────────────────

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [BASE_DIR / "static"] if (BASE_DIR / "static").exists() else []

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ─── REST Framework ───────────────────────────────────────────────────────────

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "platform_services.support.authentication.SupportAwareJWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
        "rest_framework.parsers.MultiPartParser",
    ],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "common.pagination.StandardResultsSetPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "common.exceptions.custom_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "100/hour",
        "user": "2000/hour",
        "license_activation": "10/hour",
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# ─── Channels ─────────────────────────────────────────────────────────────────

CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [os.getenv("REDIS_URL", "redis://localhost:6379/0")],
        },
    },
}

# ─── Celery ───────────────────────────────────────────────────────────────────

CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/1")
CELERY_RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND", "redis://localhost:6379/2")
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = TIME_ZONE
CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"

# ─── API Documentation ────────────────────────────────────────────────────────

SPECTACULAR_SETTINGS = {
    "TITLE": "VidyaFloww API",
    "DESCRIPTION": "Enterprise School Management Platform REST API",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "ENUM_NAME_OVERRIDES": {
        "BranchStatusEnum": "core.campuses.models.Branch.Status",
        "AuditEventStatusEnum": "platform_services.audit.models.AuditEvent.Status",
        "ClassSubjectStatusEnum": "modules.academics.models.ClassSubjectMapping.Status",
        "MilestoneStatusEnum": "modules.academics.models.AcademicMilestone.Status",
        "StaffEmploymentStatusEnum": "modules.hr.models.StaffProfile.EmploymentStatus",
        "StudentStatusEnum": "modules.students.models.Student.Status",
        "EnrollmentStatusEnum": "modules.students.models.StudentEnrollment.EnrollmentStatus",
        "EnquiryStatusEnum": "modules.admissions.models.AdmissionEnquiry.Status",
        "AttendanceStatusEnum": "modules.attendance.models.StudentAttendanceRecord.Status",
        "LeaveApplicationStatusEnum": "modules.attendance.models.LeaveApplication.Status",
        "LeaveDecisionStatusEnum": [("Approved", "Approved"), ("Rejected", "Rejected")],
        "LessonPlanStatusEnum": "modules.lms.models.LessonPlan.Status",
        "HomeworkAssignmentStatusEnum": "modules.homework.models.HomeworkAssignment.Status",
        "HomeworkSubmissionStatusEnum": "modules.homework.models.HomeworkSubmission.Status",
        "ExamCycleStatusEnum": "modules.examinations.models.ExaminationCycle.Status",
        "ScholarshipStatusEnum": "modules.finance.models.ScholarshipGrant.Status",
        "StudentInvoiceStatusEnum": "modules.finance.models.StudentFeeInvoice.Status",
        "FeeReceiptStatusEnum": "modules.finance.models.FeeReceipt.Status",
    },
}

# ─── Security Hardening Defaults ──────────────────────────────────────────────

SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True
CSRF_TRUSTED_ORIGINS = parse_csv_env("CSRF_TRUSTED_ORIGINS")

# ─── Logging ──────────────────────────────────────────────────────────────────

os.makedirs(BASE_DIR / "logs", exist_ok=True)

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {module} {process:d} {thread:d} {message}",
            "style": "{",
        },
        "simple": {
            "format": "{levelname} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
        "file": {
            "class": "logging.handlers.RotatingFileHandler",
            "filename": BASE_DIR / "logs" / "vidyafloww.log",
            "maxBytes": 1024 * 1024 * 10,  # 10 MB
            "backupCount": 5,
            "formatter": "verbose",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
    "loggers": {
        "django": {
            "handlers": ["console", "file"],
            "level": "INFO",
            "propagate": False,
        },
        "vidyafloww": {
            "handlers": ["console", "file"],
            "level": "DEBUG",
            "propagate": False,
        },
    },
}
