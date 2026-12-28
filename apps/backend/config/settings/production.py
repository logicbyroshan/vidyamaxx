"""
VidyaFloww Django Settings — Production Environment

Overrides base settings for production deployment.
All sensitive values must be provided via environment variables.
"""

from django.core.exceptions import ImproperlyConfigured
import sentry_sdk

from .base import *  # noqa: F401, F403

# ─── Security ─────────────────────────────────────────────────────────────────

DEBUG = False
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY")  # noqa: F405 - MUST be set in production
ALLOWED_HOSTS = parse_csv_env("DJANGO_ALLOWED_HOSTS")  # noqa: F405

SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_HSTS_SECONDS = 31536000
SECURE_SSL_REDIRECT = True
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = True
SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "Lax")  # noqa: F405
SESSION_COOKIE_DOMAIN = os.getenv("SESSION_COOKIE_DOMAIN") or None  # noqa: F405
CSRF_COOKIE_SECURE = True
CSRF_TRUSTED_ORIGINS = parse_csv_env("CSRF_TRUSTED_ORIGINS")  # noqa: F405
AUTH_COOKIE_SAMESITE = os.getenv("AUTH_COOKIE_SAMESITE", "Lax")  # noqa: F405
AUTH_COOKIE_DOMAIN = os.getenv("AUTH_COOKIE_DOMAIN") or None  # noqa: F405
X_FRAME_OPTIONS = "DENY"

# ─── Database ─────────────────────────────────────────────────────────────────

USE_SQLITE = os.getenv("USE_SQLITE", "false").lower() in ("true", "1", "yes")  # noqa: F405
DATABASES = {
    "default": build_postgres_database_config(default_sslmode="require"),  # noqa: F405
}

if not USE_SQLITE and "postgresql" in DATABASES["default"].get("ENGINE", "") and DATABASES["default"].get("PASSWORD") == "password":
    raise ImproperlyConfigured(
        "POSTGRES_PASSWORD cannot use the insecure default 'password' when USE_SQLITE is disabled in production."
    )

# ─── CORS ─────────────────────────────────────────────────────────────────────

CORS_ALLOWED_ORIGINS = parse_csv_env("CORS_ALLOWED_ORIGINS")  # noqa: F405
CORS_ALLOW_CREDENTIALS = True

# ─── Sentry Monitoring ────────────────────────────────────────────────────────

SENTRY_ENVIRONMENT = os.getenv("SENTRY_ENVIRONMENT", "production")  # noqa: F405
sentry_sdk.init(
    dsn=os.getenv("SENTRY_DSN"),  # noqa: F405
    traces_sample_rate=0.1,
    profiles_sample_rate=0.1,
    environment=SENTRY_ENVIRONMENT,
)

# ─── Email ────────────────────────────────────────────────────────────────────

EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = os.getenv("EMAIL_HOST")  # noqa: F405
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587"))  # noqa: F405
EMAIL_USE_TLS = True
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER")  # noqa: F405
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD")  # noqa: F405
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "noreply@vidyafloww.com")  # noqa: F405

# ─── Static & Media (S3 Private Storage) ──────────────────────────────────────

AWS_STORAGE_BUCKET_NAME = os.getenv("AWS_STORAGE_BUCKET_NAME", "").strip()  # noqa: F405
if AWS_STORAGE_BUCKET_NAME:
    AWS_S3_REGION_NAME = os.getenv("AWS_S3_REGION_NAME", "ap-south-1")  # noqa: F405
    AWS_S3_ENDPOINT_URL = os.getenv("AWS_S3_ENDPOINT_URL") or None  # noqa: F405
    AWS_DEFAULT_ACL = "private"
    AWS_QUERYSTRING_AUTH = True
    AWS_QUERYSTRING_EXPIRE = 300
    AWS_S3_FILE_OVERWRITE = False
    AWS_S3_OBJECT_PARAMETERS = {"CacheControl": "private, no-store"}
    STORAGES = {
        "default": {
            "BACKEND": "storages.backends.s3.S3Storage",
        },
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
        },
    }
