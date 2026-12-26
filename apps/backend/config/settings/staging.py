"""
VidyaFloww Django Settings — Staging Environment

Extends production hardening for pre-production staging deployments while
avoiding shared-root HSTS subdomain pinning and keeping staging origins configurable.
"""

import sentry_sdk

from .production import *  # noqa: F401, F403

# ─── Security & HTTPS ─────────────────────────────────────────────────────────

DEBUG = False
ALLOWED_HOSTS = parse_csv_env("DJANGO_ALLOWED_HOSTS")  # noqa: F405
CORS_ALLOWED_ORIGINS = parse_csv_env("CORS_ALLOWED_ORIGINS")  # noqa: F405
CSRF_TRUSTED_ORIGINS = parse_csv_env("CSRF_TRUSTED_ORIGINS")  # noqa: F405

SECURE_SSL_REDIRECT = os.getenv("SECURE_SSL_REDIRECT", "true").lower() in ("true", "1", "yes")  # noqa: F405
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Avoid shared-root HSTS pinning across *.vidyafloww.com by default in staging
SECURE_HSTS_INCLUDE_SUBDOMAINS = os.getenv("SECURE_HSTS_INCLUDE_SUBDOMAINS", "false").lower() in ("true", "1", "yes")  # noqa: F405
SECURE_HSTS_PRELOAD = os.getenv("SECURE_HSTS_PRELOAD", "false").lower() in ("true", "1", "yes")  # noqa: F405
SECURE_HSTS_SECONDS = int(os.getenv("SECURE_HSTS_SECONDS", "3600"))  # noqa: F405

SESSION_COOKIE_SECURE = os.getenv(  # noqa: F405
    "SESSION_COOKIE_SECURE",
    "true" if SECURE_SSL_REDIRECT else "false",
).lower() in ("true", "1", "yes")
CSRF_COOKIE_SECURE = os.getenv(  # noqa: F405
    "CSRF_COOKIE_SECURE",
    "true" if SECURE_SSL_REDIRECT else "false",
).lower() in ("true", "1", "yes")

# ─── Ephemeral Single-Node Bootstrap Overrides (Explicit Opt-In Only) ────────

if USE_SQLITE:  # noqa: F405
    _staging_sqlite_path = os.getenv("VIDYAFLOWW_DEV_SQLITE_PATH", "").strip()  # noqa: F405
    if not _staging_sqlite_path:
        raise ImproperlyConfigured(  # noqa: F405
            "VIDYAFLOWW_DEV_SQLITE_PATH must be set when USE_SQLITE=true in staging."
        )
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": _staging_sqlite_path,
        }
    }

if os.getenv("USE_LOCMEM_CACHE", "false").lower() in ("true", "1", "yes"):  # noqa: F405
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        }
    }
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }

# ─── Sentry Monitoring ────────────────────────────────────────────────────────

SENTRY_ENVIRONMENT = os.getenv("SENTRY_ENVIRONMENT", "staging")  # noqa: F405
sentry_sdk.init(
    dsn=os.getenv("SENTRY_DSN"),  # noqa: F405
    traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0.2")),  # noqa: F405
    profiles_sample_rate=float(os.getenv("SENTRY_PROFILES_SAMPLE_RATE", "0.1")),  # noqa: F405
    environment=SENTRY_ENVIRONMENT,
)

# ─── Staging Operational Defaults ─────────────────────────────────────────────

PAYMENT_SANDBOX_ENABLED = os.getenv("PAYMENT_SANDBOX_ENABLED", "false").lower() in ("true", "1", "yes")  # noqa: F405
RAZORPAY_TEST_MODE_ENABLED = (
    os.getenv("RAZORPAY_TEST_MODE_ENABLED", "false").lower() in ("true", "1", "yes")  # noqa: F405
    or os.getenv("RAZORPAY_PROVIDER_TEST_MODE") == "1"  # noqa: F405
)

EMAIL_BACKEND = os.getenv(  # noqa: F405
    "EMAIL_BACKEND",
    "django.core.mail.backends.smtp.EmailBackend"
    if os.getenv("EMAIL_HOST")  # noqa: F405
    else "django.core.mail.backends.console.EmailBackend",
)
