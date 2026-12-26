# Deployment Guide — Staging

This guide defines the reproducible isolated staging topologies, non-secret environment variable matrix, disposable PostgreSQL backup/restore drill, and pre/post-deploy verification checks for **VidyaFloww**.

> **Security Rule:** Never store real secrets, API tokens, passwords, `.env` files, or production URLs in this repository or in staging configs. Inject secrets at runtime via your container/host secret manager or ephemeral CLI flags.

---

## 1. Staging Topologies

### Option A — Ephemeral Local HTTPS Staging Bootstrap (Single-Machine Verification)

Use the isolated HTTPS bootstrap script when verifying TLS cookies, CORS/CSRF origins, or browser acceptance against a local staging-like origin without altering system trust stores or your regular Chrome profile:

```powershell
node scripts/staging-https-bootstrap.mjs --dev-password "<your-local-password>"
```

- **TLS & Isolation:** Generates a self-signed certificate inside an ephemeral temporary directory and launches an isolated browser profile without modifying the OS root trust store or your primary browser profile.
- **Staging URL:** Serves the HTTPS staging origin at `https://localhost:3443`.
- **Plan Entitlement Verification:** Pass `--restricted-plan` to seed a subset of entitled modules (`SubscriptionPlan.features_json`) and verify plan-based feature gating in the browser:

```powershell
node scripts/staging-https-bootstrap.mjs --dev-password "<your-local-password>" --restricted-plan
```

### Option B — Full Docker Staging Stack

For multi-container staging parity (Gunicorn/Uvicorn + Celery + Nginx + ClamAV + MinIO), run the dedicated staging compose stack:

```bash
docker compose -f docker/docker-compose.staging.yml up -d --build
```

| Service | Image / Target | Role in Staging |
| :--- | :--- | :--- |
| `postgres` | `postgres:16-alpine` | Primary PostgreSQL 16 database (non-default credentials, healthchecked) |
| `redis` | `redis:7-alpine` | Cache, Django Channels layer, and Celery broker/result backend |
| `clamav` | `clamav/clamav:stable` | Malware scanning daemon (`CLAMD_HOST=clamav`, `CLAMD_PORT=3310`) |
| `minio` | MinIO S3-compatible server | Private staging S3 bucket (`AWS_DEFAULT_ACL=private`, pre-signed URLs) |
| `backend` | `docker/Dockerfile.backend` (`production` target) | Django API & ASGI/WSGI (`DJANGO_SETTINGS_MODULE=config.settings.staging`) |
| `celery` | `docker/Dockerfile.backend` (`production` target) | Asynchronous notifications, storage AV scans, and report jobs |
| `nginx` | Nginx reverse proxy + `apps/web` static build | TLS termination (`X-Forwarded-Proto: https`) and security headers |

---

## 2. Non-Secret Environment Variable Matrix

All staging backend processes must run with `DJANGO_SETTINGS_MODULE=config.settings.staging` (which inherits `config.settings.production` hardening while disabling root-domain HSTS subdomain/preload pinning).

### Core, Origins & Cookie Security

| Variable | Staging Value / Example | Notes |
| :--- | :--- | :--- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.staging` | Required for all staging API/worker processes |
| `DJANGO_SECRET_KEY` | `<runtime-secret>` | Required when `DEBUG=False`; never commit real keys |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` or `<staging-host>` | Comma-separated allowed hostnames |
| `CORS_ALLOWED_ORIGINS` | `https://localhost:3443` or `https://<staging-host>` | Comma-separated HTTPS origins |
| `CSRF_TRUSTED_ORIGINS` | `https://localhost:3443` or `https://<staging-host>` | Must include scheme (`https://`) |
| `SECURE_SSL_REDIRECT` | `true` | Exempts `^api/v1/health/$` for internal readiness probes |
| `SECURE_HSTS_SECONDS` | `3600` | Staging default (1 hour); production uses `31536000` |
| `SECURE_HSTS_INCLUDE_SUBDOMAINS` | `false` | Kept `false` in staging to avoid shared-domain pinning |
| `SECURE_HSTS_PRELOAD` | `false` | Kept `false` in staging |
| `SESSION_COOKIE_SECURE` | `true` | Defaults to `true` when `SECURE_SSL_REDIRECT=true` |
| `CSRF_COOKIE_SECURE` | `true` | Defaults to `true` when `SECURE_SSL_REDIRECT=true` |
| `SESSION_COOKIE_SAMESITE` | `Lax` (or `None` for cross-subdomain) | Use `None` only when web & API sit on distinct subdomains |
| `SESSION_COOKIE_DOMAIN` | unset or `.<staging-domain>` | Leave empty for single-host `localhost:3443` |
| `AUTH_COOKIE_SAMESITE` | `Lax` (or `None` for cross-subdomain) | Controls `vidyafloww_refresh` cookie `SameSite` attribute |
| `AUTH_COOKIE_DOMAIN` | unset or `.<staging-domain>` | Controls `vidyafloww_refresh` cookie `Domain` attribute |

### Database, Redis & Celery

| Variable | Staging Value / Example | Notes |
| :--- | :--- | :--- |
| `USE_SQLITE` | `false` (Docker/staging) / `true` (synthetic CI only) | Production/staging fail fast if `POSTGRES_PASSWORD=password` when `USE_SQLITE=false` |
| `DATABASE_URL` | `postgresql://<user>:<pass>@<host>:5432/<db>?sslmode=require` | Optional; overridden if `POSTGRES_DB` or `POSTGRES_HOST` is set |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_HOST` / `POSTGRES_PORT` | `<non-default-staging-db-config>` | `POSTGRES_PASSWORD` must never be `password` |
| `POSTGRES_SSL_MODE` | `require` | Default `require` in `production`/`staging`; set `disable` only inside an isolated Docker bridge network |
| `USE_TRANSACTION_POOLER` | `0` (or `1` with PgBouncer) | When `1`, sets `CONN_MAX_AGE=0` and `DISABLE_SERVER_SIDE_CURSORS=True` |
| `REDIS_URL` | `redis://redis:6379/0` | Cache & Channels backend |
| `CELERY_BROKER_URL` | `redis://redis:6379/1` | Celery task broker |
| `CELERY_RESULT_BACKEND` | `redis://redis:6379/2` | Celery result store |

### Storage (Private S3 / MinIO) & ClamAV

| Variable | Staging Value / Example | Notes |
| :--- | :--- | :--- |
| `AWS_STORAGE_BUCKET_NAME` | `vidyafloww-staging-private` | Enables S3 storage with `AWS_DEFAULT_ACL=private`, `AWS_QUERYSTRING_AUTH=True` (300s expiry), and `CacheControl: private, no-store` |
| `AWS_S3_REGION_NAME` | `ap-south-1` | Default region when S3 bucket is configured |
| `AWS_S3_ENDPOINT_URL` | `http://minio:9000` (Docker) or unset (AWS S3) | Custom S3-compatible endpoint for MinIO staging |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | `<runtime-secret>` | Scoped staging IAM / MinIO credentials |
| `CLAMD_HOST` | `clamav` (Docker) or `<clamd-host>` | Enables ClamAV stream scanning for uploaded files |
| `CLAMD_PORT` | `3310` | Default ClamAV daemon TCP port |

### Payments (Sandbox / Razorpay Test Mode Only)

| Variable | Staging Value / Example | Notes |
| :--- | :--- | :--- |
| `PAYMENT_SANDBOX_ENABLED` | `true` | Enables explicit staging sandbox order simulation |
| `RAZORPAY_TEST_MODE_ENABLED` | `true` | Accepts `true`/`1`/`yes` (or `RAZORPAY_PROVIDER_TEST_MODE=1`) |
| `RAZORPAY_KEY_ID` | `rzp_test_<non-secret-test-id>` | Must strictly be a `rzp_test_*` test key in staging |
| `RAZORPAY_KEY_SECRET` | `<runtime-secret>` | Razorpay test secret |
| `RAZORPAY_WEBHOOK_SECRET` | `<runtime-secret>` | HMAC secret for `/api/v1/integrations/payment/webhook/` |
| `CASHFREE_WEBHOOK_SECRET` | `<runtime-secret>` | Optional Cashfree webhook secret |

### Notifications & Messaging Transports

| Variable | Staging Value / Example | Notes |
| :--- | :--- | :--- |
| `WHATSAPP_TEST_TRANSPORT_ENABLED` | `0` (or `1` with single allowlist) | Disabled by default |
| `WHATSAPP_TEST_RECIPIENT_E164` | `+<country><number>` | Must be a **single** valid E.164 phone number; lists/wildcards are rejected |
| `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | `<runtime-secret>` / `<test-phone-id>` | Meta Cloud API v21.0 test credentials |
| `WHATSAPP_TEST_TEMPLATE_NAME` | `<approved-test-template>` | Template name used for sandbox/test sends |
| `WHATSAPP_LIVE_TRANSPORT_ENABLED` | `0` | Keep `0` in staging to prevent live broadcasts |
| `MSG91_AUTH_KEY` / `MSG91_SENDER_ID` | `<runtime-secret>` / `VFLOWW` | TRAI DLT / MSG91 SMS adapter credentials |
| `TRAI_DLT_PE_ID` / `SMS_DLT_TEMPLATE_ID` | `<runtime-dlt-ids>` | Required DLT entity and template metadata |
| `SMS_LIVE_TRANSPORT_ENABLED` | `0` | Keep `0` in staging so SMS runs in local sandbox mode |
| `EMAIL_BACKEND` | `django.core.mail.backends.smtp.EmailBackend` | Defaults to `console.EmailBackend` if `EMAIL_HOST` is unset |
| `EMAIL_HOST` / `EMAIL_PORT` | `<smtp-sandbox-host>` / `587` | TLS SMTP relay (e.g. Mailpit/sandbox SMTP in staging) |
| `EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD` / `DEFAULT_FROM_EMAIL` | `<runtime-secret>` / `noreply@staging.vidyafloww.local` | SMTP auth and sender identity |
| `FCM_SERVER_KEY` / `VAPID_PRIVATE_KEY` | `<runtime-secret>` | Push notification keys (optional; unconfigured reports explicit blocker) |

### Observability

| Variable | Staging Value / Example | Notes |
| :--- | :--- | :--- |
| `SENTRY_DSN` | `<runtime-dsn>` | Optional Sentry error/performance DSN |
| `SENTRY_ENVIRONMENT` | `staging` | Default tag in `config.settings.staging` |
| `SENTRY_TRACES_SAMPLE_RATE` | `0.2` | Staging trace sampling |
| `SENTRY_PROFILES_SAMPLE_RATE` | `0.1` | Staging profile sampling |

---

## 3. Disposable PostgreSQL Backup & Restore Drill

Run `verify_postgres_backup` strictly against a **pre-created, empty, disposable target database**. The command refuses protected names (`postgres`, `template0`, `template1`, `vidyafloww_db`, `production`, `prod`, `staging`, `vidyafloww`, `vidyafloww_prod`, `vidyafloww_production`) and refuses to restore into `--source-db`.

```bash
# 1. Validate safety guards without executing pg_dump / pg_restore
python apps/backend/manage.py verify_postgres_backup \
  --source-db vidyafloww_staging \
  --restored-db vidyafloww_restore_test \
  --dry-run

# 2. Execute pg_dump (-Fc) + pg_restore (--no-owner --no-acl --single-transaction)
#    and verify row-count parity across 7 critical tables (School, User, Membership,
#    Student, StudentFeeInvoice, JournalEntry, StoredFile).
PGPASSWORD="<staging-db-password>" python apps/backend/manage.py verify_postgres_backup \
  --source-db vidyafloww_staging \
  --restored-db vidyafloww_restore_test \
  --host localhost \
  --port 5432 \
  --user vidyafloww
```

Target names containing `disposable`, `restore_test`, `backup_verify`, `verify_tmp`, `scratch`, `_tmp`, `_test`, or `_verify` are recognized as disposable; any other non-protected name requires `--confirm-disposable`. Never pass passwords on the CLI—supply `PGPASSWORD` via environment.

---

## 4. Pre-Deploy & Post-Deploy Smoke Checks

### Pre-Deploy Verification

```bash
# 1. Verify zero unmigrated model changes
python apps/backend/manage.py makemigrations --check --dry-run

# 2. Inspect planned migrations before applying
python apps/backend/manage.py migrate --plan --settings=config.settings.staging

# 3. Run Django deployment security check against staging settings
python apps/backend/manage.py check --deploy --settings=config.settings.staging
```

> **Note on `--deploy` warnings:** `security.W005` (`SECURE_HSTS_INCLUDE_SUBDOMAINS`) and `security.W021` (`SECURE_HSTS_PRELOAD`) are expected in `config.settings.staging` because staging intentionally avoids root-domain HSTS pinning.

### Post-Deploy Endpoint Smoke Checks

Verify the running staging API (e.g. `https://localhost:3443` or `https://<staging-host>`):

1. **Core Health & Cache (`GET /api/v1/health/`)** — Unauthenticated probe (exempt from SSL redirect); must return `200 OK` with `{"status": "ok", "database": "ok", "cache": "ok"}`.
2. **Storage & Malware Scanner (`GET /api/v1/storage/status/`)** — Authenticated platform/school admin probe verifying private S3/MinIO bucket & ClamAV readiness.
3. **Notification Channels (`GET /api/v1/notifications/channel-status/`)** — Authenticated probe verifying Email, SMS (`MSG91`/`TRAI_DLT`), WhatsApp allowlist/test mode, and Push (`FCM`/`VAPID`) status and explicit blockers.
4. **Payment Integration (`GET /api/v1/integrations/payment/status/`)** — Authenticated probe verifying `PAYMENT_SANDBOX_ENABLED` / `RAZORPAY_TEST_MODE_ENABLED` (`rzp_test_*`) readiness without exposing secrets.
