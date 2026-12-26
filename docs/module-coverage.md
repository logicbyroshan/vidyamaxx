# School ERP module coverage

## Isolated HTTPS staging provisioning & readiness evidence

Provisioned reproducible isolated HTTPS staging, containerised ClamAV + MinIO private storage configs, explicit provider/scanner readiness APIs & UI disclosure badges, and staging runbook/CD readiness checks on `feature/isolated-https-staging` (no production hosts, paid accounts, live messages, live charges, or global OS/Chrome profile trust stores modified):

| Provisioning workstream | Delivered artifacts & hardening | Observed verification | Environment / external blockers |
| --- | --- | --- | --- |
| **1. Ephemeral HTTPS bootstrap & 7-role Chromium walkthrough** | `scripts/staging-https-bootstrap.mjs` (per-run ephemeral 2048-bit self-signed TLS in OS temp dir, random secret key, isolated SQLite via `VIDYAFLOWW_DEV_SQLITE_PATH`, `uvicorn` + Vite behind Node HTTPS proxy on `:3443` with `X-Forwarded-Proto: https`), `apps/backend/config/settings/staging.py` opt-in `USE_SQLITE`/`USE_LOCMEM_CACHE`, `apps/backend/tests/test_staging_bootstrap_https.py` | `--self-test` passed (`/api/v1/health/` `200`, `Secure`+`HttpOnly` refresh cookie over HTTPS); disposable headless Chrome (`--ignore-certificate-errors`, temp `--user-data-dir`) passed all **7 canonical roles** over `https://localhost:3443` with `0` JS errors and `0` HTTP 500s + reload cookie session + `/integrations` readiness badges; `manage.py check --deploy --settings=config.settings.staging` exited `0` | **No cloud staging target, domain, or reverse-proxy certificate** supplied (only local ephemeral `https://localhost:3443` tested) |
| **2. ClamAV & private storage staging config + honest labeling** | `docker/docker-compose.staging.yml` + `docker/nginx/staging.conf` (`postgres`, `redis`, `clamav/clamav`, `minio` + `minio-init` `mc anonymous set none`, TLS Nginx with `Cache-Control: private, no-store` + `X-Content-Type-Options: nosniff`), `GET /api/v1/storage/status/` (`StorageReadinessStatusView` + `get_storage_and_scan_status()`) explicitly distinguishing `local_heuristic_simulation` (`is_simulated_scanner: true`) from live `clamd` TCP `zPING` & `local_rbac_stream` vs `s3_presigned_private`, `test_storage_readiness_status.py` | Verified `GET https://localhost:3443/api/v1/storage/status/` returns HTTP `200` with explicit `local_heuristic_simulation` & `local_rbac_stream` disclosure + blockers; unit tests verify RBAC (`403` student/parent, `200` staff/admin) and fail-closed mock `clamd` socket ping | **Docker Desktop and `clamd` daemon are not installed/running on this Windows host**; **no live S3 bucket/credentials configured** (real containerised ClamAV/MinIO execution requires running `docker compose -f docker/docker-compose.staging.yml up` on a Docker host) |
| **3. Payment & notification sandbox wiring + provider readiness** | `GET /api/v1/integrations/payment/status/` (`get_payment_provider_status()`), `provider_readiness` attached to `GET /orders/` and `GET /reconciliation/`, sharp `rounded-[4px]` readiness badges + bilingual `environment_blocker` banners in `PaymentSandboxPanel.tsx` & `RazorpayTestCheckoutPanel.tsx`, `test_provider_readiness_guards.py` (parity with `/api/v1/notifications/channel-status/`, `400 LIVE_KEY_FORBIDDEN_IN_TEST_MODE` on `rzp_live_*`, `403 SANDBOX_DISABLED`) | Verified `GET https://localhost:3443/api/v1/integrations/payment/status/` and `/api/v1/notifications/channel-status/` over HTTPS return non-secret readiness state + exact blockers; browser `/integrations` tabs rendered `Messaging & Notification Channels`, `Sandbox, Reconciliation & Refunds`, `Gateway Test Mode Unconfigured`, and `Webhook HMAC Unset` | **No Razorpay Test (`rzp_test_*`), SMTP, MSG91/TRAI DLT, FCM/VAPID, or Meta WhatsApp Cloud credentials supplied** (live external gateway/messaging dispatch remains gated & unexecuted) |
| **4. Staging deployment runbook & CD readiness gate** | `docs/deployment/staging.md` (ephemeral bootstrap, Docker staging topology, non-secret env matrix, disposable `verify_postgres_backup`, smoke checks), updated `docs/browser-acceptance-runbook.md` for canonical 7 roles & `https://localhost:3443`, `.github/workflows/cd.yml` (`staging-readiness-verify` job running static checks, `makemigrations --check`, `check --deploy --settings=config.settings.staging`, and staging readiness pytest while keeping unprovisioned `deploy-staging`/`deploy-production` disabled `if: false`) | Validated `.github/workflows/cd.yml` YAML structure cleanly | Cloud `deploy-staging` / `deploy-production` workflows remain intentionally disabled (`if: false`) pending real staging host/secrets provisioning |

## Staging verification & hardening evidence

Attempted four parallel staging verification streams on isolated branch `feature/staging-verification-fixes` without deploying, calling production `*.vidyafloww.com` hosts, issuing live charges/messages, or touching existing PostgreSQL/SQLite databases:

| Verification domain | External / staging blocker observed | Code & configuration hardening implemented & verified |
| --- | --- | --- |
| **1. All 7 browser roles on authorized staging HTTPS** | **No live HTTPS staging deployment or staging hostname exists** (`.github/workflows/cd.yml` has placeholder `TODO`, `docs/11-deployment.md` has `TODO`, `docs/deployment/staging.md` defines no URL; production `*.vidyafloww.com` not used) | Added `config.settings.staging` (separate from HSTS-pinned root domain assumptions), env-driven `CSRF_TRUSTED_ORIGINS` & `SECURE_REDIRECT_EXEMPT` for `/api/v1/health/`, configurable cross-origin auth refresh cookie (`AUTH_COOKIE_SAMESITE`/`AUTH_COOKIE_DOMAIN`), and configurable staging origins in `portalRouting.ts` / `subsystems.ts` (`test_staging_https_and_backup_readiness.py`: 18/18 passed; `portalRouting.test.ts`: 30/30 passed) |
| **2. Document scanning/quarantine & private storage** | No live staging S3 bucket (`AWS_STORAGE_BUCKET_NAME` unset) or running ClamAV `clamd` daemon (`CLAMD_HOST` unset) in environment | Fixed extension/MIME mismatch bypass & added empty/WebP/XLSX/CSV validation in `common/validators`; added `StoredFile.ScanStatus` (`PENDING`/`CLEAN`/`QUARANTINED`), EICAR/active-payload scanning + optional ClamAV `INSTREAM` fail-closed hook, `quarantine/schools/...` isolation, `403`/`409` download blocking, `/api/v1/storage/quarantine/` admin/audit review, `PRIVATE` confidential defaults, `Cache-Control: private, no-store` + `X-Content-Type-Options: nosniff`, and Django 5.2 S3 `STORAGES` private ACLs in `production.py` (`platform_storage.0003_*`; `test_storage_quarantine_and_private_acls.py` + `test_p0_admissions_people_docs.py` + `test_phase11_*`: 25/25 passed) |
| **3. Sandbox notifications & Razorpay Test Mode reconciliation** | All live/sandbox provider credentials unset in environment (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `MSG91_AUTH_KEY`, `TRAI_DLT_PE_ID`, `EMAIL_HOST`, `FCM_SERVER_KEY`, `VAPID_PRIVATE_KEY` all `False`) | Eliminated `verify-checkout` vs `payment.captured` double-credit/400 race on full & partial invoices, added gated Razorpay Test Mode refund path (`process_razorpay_test_refund`), guarded `POST /orders/` sandbox creation, included `late_fine_inr` in invoice balance recalculation, fixed cross-branch `idempotency_key` collisions (`ConflictError`), aligned SMS live-send guard + MSG91 `pe_id`/`recipients` payload, stripped `+` for Meta `"to"`, cleared `delivered_at` on failed webhooks, and widened `simulated_provider_ref` (`platform_notifications.0004_*`; 48/48 payment/notification pytest cases passed) |
| **4. PostgreSQL backup & restore** | Managed staging backup and restore remain unverified | Completed a local PostgreSQL 17 drill on a fresh loopback-only instance. The real dump/restore command matched row counts across seven critical tables, including schools, users, memberships, students, invoices, and journals. The storage table had zero rows in the synthetic fixture. The restore target was an empty disposable database. |

**Post-fix full monorepo suite**: `manage.py makemigrations --check --dry-run` (`No changes detected`), `manage.py check` (`0` issues), `@vidyafloww/constants` + `@vidyafloww/types` + `@vidyafloww/web` `type-check` (`0` errors), `pnpm --filter @vidyafloww/web test` (**6 files, 85/85 passed**), and `pytest apps/backend/tests/` (**187/187 passed**).

## P0 closure verification & signed-in browser evidence

All five P0 workstreams were implemented on isolated branch `feature/p0-closure` and verified against automated tests and an isolated synthetic SQLite fixture (`VIDYAFLOWW_DEV_SQLITE_PATH` outside the repository, keeping `vidyafloww_dev.sqlite3` untouched):

| Workstream | Implemented scope & migrations | Verification evidence | Remaining environment / provider blockers |
| --- | --- | --- | --- |
| **A — Fees** | Configurable `FeeStructure` CRUD/archiving + custom `fee_heads_json` + scholarship-aware bulk invoice generation (`finance.0002_feestructure_archived_at_and_more`); conservative opt-in idempotent late fine assessment (`DEBIT_LATE_FINE`, grace/cap/cleared guards); `/finance/ledger/`, `/finance/invoices/export/` CSV, printable `/finance/receipts/<id>/`, `.for_branch()` + `SCHOOL_EXECUTIVE` `class_scope` enforcement, `SCHOOL_ADMIN`-only CoA writes | `test_p0_finance_structures_fines.py` + `test_phase4_finance.py`; browser Fee Structure create + `VFConfirmDialog` confirm + reload persistence + Ledger tab; restricted-plan `/finance` denial | Production payment gateway live settlement & bank reconciliation |
| **B — Admissions, Student, Guardian & Staff** | Concurrency-safe `AdmissionSequenceCounter` (`admissions.0004_admissionsequencecounter`, `ENQ-`/`APP-`/`ADM-YYYY-NNNN` optional auto-numbering + manual override with savepoint `409 Conflict` duplicate guards); scoped `StoredFile` documents & `FileDownloadView` RBAC/branch hardening (`platform_storage.0002_*`); student/staff longitudinal timelines + remarks (`students.0005_*`, `hr.0003_*`); scoped Guardian directory + contact sync; `StaffProfile` exit/offboarding workflow + `Membership`/responsibility revocation | `test_p0_admissions_people_docs.py` + `test_phase2_core_data.py`; browser auto-number enquiry create + reload persistence; Student 360 History/Documents/Guardians + remark save/reload; multi-branch (`ACC-N-MAIN` vs `ACC-N-EAST`) and cross-school (`ACC-SOUTH` vs `ACC-NORTH`) isolation | Object storage antivirus / S3 CDN signed-URL verification on staging |
| **C — Attendance** | Student/Parent self-scoped `/attendance/records/` UI + `/attendance` `SCHOOL_EXECUTIVE` route entitlement; `AttendanceCorrectionLog` read endpoint (`/attendance/corrections/`) + modal reason capture + heatmap Leave/Late/Half-Day fixes; automatic `LeaveApplication` (`Approved`) -> `StudentAttendanceRecord(medical_leave)` & `attendance_pct` sync (`is_locked` preserved); `StaffLeave` -> `StaffProfile` sync; combined `GET /api/v1/attendance/staff-absences/` (`?format=csv` + UI tab) | `test_p0_attendance_leave_absence.py`, `test_phase3_academic_operations.py`, `test_attendance_roster_scope.py`, `test_staff_leave.py`; browser Teacher `Late` attendance save + reload, Staff Absence Report rendering, and Student/Parent self-only attendance | Physical biometric/RFID clock hardware tests |
| **D — Notifications** | `PUSH` channel + `push_enabled` (`platform_notifications.0003_*`); guardian-link alert resolution + consent/category/quiet-hours gating; branch/consent-aware circular Celery broadcast (`modules/communication/tasks.py`); gated SMS/Email/WhatsApp provider sandbox guards + `GET /api/v1/notifications/channel-status/` readiness disclosures; `/notifications/<id>/read/` + header notification bell popover + `/integrations` Messaging & Notification Channels cards | `test_p0_notifications_consent_channels.py`, `test_family_messaging_consent_retries.py`, `test_whatsapp_test_transport.py`, `test_phase10_*`, `test_phase12_*`; browser header bell + Mark all read reload + Parent Push Consent toggle save/reload | **External provider credentials & live sandboxes unconfigured in local env**: `EMAIL_HOST`/`EMAIL_HOST_USER`/`EMAIL_HOST_PASSWORD` (SMTP), `MSG91_AUTH_KEY`/`TRAI_DLT_PE_ID`/`SMS_LIVE_TRANSPORT_ENABLED=1` (SMS), `FCM_SERVER_KEY`/`VAPID_PRIVATE_KEY` (Push), `WHATSAPP_CLOUD_TOKEN`/`WHATSAPP_PHONE_NUMBER_ID`/`WHATSAPP_TEST_TRANSPORT_ENABLED=1` + `WHATSAPP_TEST_RECIPIENT_E164` (WhatsApp) |
| **E — Academics, Timetable, Exams, Security, Reports & Accounting** | Branch-scoped Academics Class/Section/Mapping/Milestone GET/PATCH/DELETE APIs & real UI persistence (`academics.tsx`); Timetable `STUDENT`/`PARENT` fixed class isolation (`timetable.py` + `timetable.tsx`) & `branch=None` auto-scheduler replacement fix; `OnlineExams` platform-role alignment & `.for_branch()` school-wide quiz visibility; `/security` canonical 7-role matrix persisted via `SecurityPolicyView`; `Analytics` `row_count` mapping + restricted `SCHOOL_EXECUTIVE` CSV exports (`reports.tsx`); Accounting `School` `select_for_update()` lock preventing concurrent `JE-YYYY-0001` races | `test_p0_academics_timetable_exams_accounting.py`, `test_question_bank.py`, `test_schedule_generation.py`, `test_accounting_periods_and_statements.py`, `test_journal.py`; browser `/security` 7-role save/reload, `/academics`, `/timetable` (Admin + Student + Parent), `/examinations` Marks Entry, `/online-exams`, `/accounting` Financial Statements | Repeat full walkthrough on deployed HTTPS portals/subdomains + PostgreSQL backup restore drill |

### Browser acceptance execution notes
- **Disposable Chromium walkthrough (16/16 checks PASS, `0` JS errors, `0` HTTP 500s)**: Executed in a fresh isolated `--user-data-dir` headless Chrome CDP session against `http://localhost:3000` and `http://127.0.0.1:8000` (`seed_browser_acceptance`, without touching regular user Chrome profile or `vidyafloww_dev.sqlite3`). Verified Platform Admin, Platform Executive, School Admin (North & South isolation), School Executive, combined Teacher + School Executive (`acc.teacher`), pure Teacher control (`acc.unscoped`), Student, and Parent positive flows, denied routes, save/reload persistence, EN↔HI language toggle, and branch switching (`ACC-N-MAIN` vs `ACC-N-EAST`).
- **Restricted-plan Chromium walkthrough (7/7 roles PASS)**: Seeded `--restricted-plan` on the isolated fixture and verified all 7 roles loaded their permitted route while `/finance` was denied across roles.
- **Browser-caught fixes resolved before merge**: Fixed missing `activeBranchId` / membership refetch dependencies in `students.tsx`, `teachers.tsx`, `homework.tsx`, and `timetable.tsx`; fixed `/timetable` so `STUDENT` and `PARENT` fetch their fixed backend-scoped class schedule without sending an Admin class filter; and defaulted `/homework` to the `Assigned Homework` review tab for students and parents.

## Restricted-plan and advanced workflows

| Area | Implemented and exercised | Open verification or scope |
| --- | --- | --- |
| Restricted plans | All seven browser roles opened an allowed page and were denied direct Finance access on a synthetic restricted plan. A dual-role teacher retained the selected membership after reload. API checks cover dashboard and statistics aggregates, reports and AI source domains, student ID cards and delivery management | Repeat critical paths on production-like hosts and verify integrations with real providers |
| Exam seating | Principal assigned a student to a room, reopened the saved seat plan after reload, and can explicitly publish or unpublish plans with confirmation dialogs and audit events. Family portal (`FamilyExamSeatsPanel`) shows only published seats: students see only their own seat; parents see only linked children | Repeat publish/unpublish checks against real staging hosts |
| Transport | Principal started and ended a trip, recorded manual or opt-in Browser GPS (`BROWSER_GPS`) locations, enabled or revoked live tracking, recorded deduplicated pickup events, and reopened history after reload. Family portal (`TransportFamilyLivePanel`) shows only active, enabled, unrevoked trips for linked students with local consent-aware simulated in-app alerts | External GPS hardware devices, live SMS/email/WhatsApp provider sandboxes, and old browser-local route details remain open |
| Alumni jobs | Principal posted a job, reopened it after reload, and can verify or revoke graduate user identity per school. Verified alumni self-service allows browsing same-school open jobs, applying, viewing only their own applications, and withdrawing | Repeat full multi-role alumni flow on staging hosts |

Apply the Examinations (`0005_seating_publication`), Students (`0004_alumni_verification`) and Transport (`0006_live_tracking_and_pickup_alerts`) migrations for these workflows. For isolated local acceptance, use the existing [browser runbook](browser-acceptance-runbook.md) with `seed_browser_acceptance --restricted-plan`.

## Portal workflow and licensing update

| Area | Implemented | Acceptance still required |
| --- | --- | --- |
| Library | Catalogue, circulation, reservations and fines in the standalone portal using existing APIs. Principal browser save and reload passed | Staff circulation walkthrough, physical scanner, and branch reconciliation |
| Hostel | Bed register, occupancy, check-in and checkout in the standalone portal. Principal browser bed save and reload passed | Check-in and checkout browser verification and reconciliation with the legacy room allocation register |
| Academics | Branch- and assignment-scoped syllabus progress and private class-teacher notes | Browser save and reload. Prior browser-only entries need review before any manual migration because their keys lack teacher and branch scope |
| Payroll and Alumni | Shared toolbars, drawer forms, and confirmations for consequential actions | Browser acceptance |
| Finance, Accounting, Communication, Purchasing, Online Exams, Operations | Shared control, drawer, scroll and confirmation improvements. Principal page navigation passed for all except Online Exams, which requires its own role walkthrough | Verify action dialogs, long-table scrolling and translations in browser |
| Module Control | Platform owner controls mapped modules per school. API permissions apply the school and license policy as well as the existing role checks | Verify in each deployment and role; audit API aliases and other aggregate surfaces before claiming full entitlement coverage |

Apply the Organizations and Academics migrations before deploying these changes.
For a managed plan, configure `SubscriptionPlan.features_json.modules` as an array of supported IDs from `core/organizations/entitlements.py`. Provision the tenant's current subscription with a Django password hash of its license key, then activate it in **License** as the platform owner. Keep raw keys outside the repository. Existing plans without a `modules` key retain their current access during rollout. A managed subscription must be active or in trial, in its current period, and activated before its mapped feature APIs are available. School-level switches can only reduce access. Existing role, branch and data-scope checks still apply.

The table records the baseline after PR 73. The following changes supersede the matching baseline entries. A route alone does not establish production readiness, a deployed subdomain or full equivalence to another product.

## Campus workflow updates

| Area | Implemented | Remaining acceptance work |
| --- | --- | --- |
| Library | Issue, return, overdue filtering, renewals, queued holds, overdue fines (assess, pay, waive with audit trail) and keyboard-wedge barcode/ISBN scanning (lookup, quick issue, quick return) | Run migrations and pytest/type-check verification; test physical USB/Bluetooth barcode readers and fine receipt exports |
| Hostel | Bed inventory, vacancy, occupancy constraints, checkout and family room details | Reconcile legacy room records before allocating beds. Verify transfers and boarding fees |
| Transport | Named student passes, stops, releases, capacity checks and family route details | Reconcile existing reservations. Live tracking, trip history and pickup notifications need provider testing |
| Leave | Staff requests, overlapping date checks and principal decisions | Verify leave balances and attendance reconciliation |
| Payroll | Administrator ledger, earnings, deductions, printable payslips and finalization | Validate local payroll rules, exports and external integrations. No bank transfer is initiated |
| Alumni | Graduation, directory and placement outcomes | Consent, engagement, job postings and applications |
| Tasks | Private staff tasks, due dates and completion | Delegation, scheduled notifications and moderated publishing |

Deploy the Django migrations (including `library.0004_libraryfine`, `inventory.0003_inventory_lifecycle`, `examinations.0003_questionbankitem`, `accounting.0003_accountingperiod`, `payment.0001_initial`, and `platform_notifications.0002_notification_consent_and_deliveries`) before serving these workflows. The new payroll, leave, alumni and tasks hosts require the shared web build, HTTPS, DNS and explicit API origin configuration. Verify authorized and denied accounts across schools and branches before production rollout.

## Public references

The source codes below identify the pages that describe each capability. Similar vendor features share a row. This comparison covers public descriptions on the requested pages and excludes pricing, training and sales terms.

* **V** covers administration, resource management, integrations and automation. [Vidyalaya School ERP](https://www.vidyalayaschoolsoftware.com/products-services/school-erp)
* **F** covers core, standard, premium and ultimate modules. [Fedena plans](https://fedena.com/pricing-and-plans)
* **A** covers institutional, faculty and student workflows and plan features. [Adhyora](https://pixelaks.in/adhyora)
* **E** covers school operations, teaching, websites and analytics. [Entab](https://www.entab.in/)

## Capability map

Web paths correspond to files under [routes](../apps/web/src/routes). Backend names refer to [Django modules](../apps/backend/modules) mounted through [API routing](../apps/backend/config/urls.py). The last column names unresolved requirements or verification work. “No workflow found” means the inspected routes and API did not demonstrate one.

| Workflow | Sources | Evidence at baseline | Remaining acceptance work |
| --- | --- | --- | --- |
| School network, owner and principal dashboards | F A E | Dashboard, statistics, analytics summary, school and branch APIs | Verify consolidated owner reports, delegated oversight and branch boundaries |
| Accounts, permissions, teacher and family portals | F A E | Login, [role rules](../packages/constants/src/roles.ts), [family dashboard](../apps/web/src/pages/FamilyDashboard.tsx) | Verify activation, revocation, linked accounts and browser sessions across hosts |
| Enquiries, registration and admissions | V F A E | /admissions, branch-scoped enquiries, applications, approval, enrolment APIs, duplicate 409 conflict checks and atomic locking | Track follow-ups and conversion analytics; run pytest and browser acceptance |
| Student profiles, history, remarks and documents | V F A E | /students, dossier fields, promotion, withdrawal, readmission | Verify custom remarks, file access and longitudinal history |
| Certificates and ID cards | V F | /certificates, templates, issued records and batch printable cards at /id-cards | Add revocation and independent verification |
| Departments, courses, classes and batches | V F A | /academics, sessions, grades, subjects | Add or verify department and year controls, cross-department faculty assignments and NEP versus traditional curricula |
| Calendar, activities and timetable | V F A E | /timetable, substitutions, branch-scoped schedule generation and [events APIs](../apps/backend/modules/events/urls.py) | Publish calendars to families and enforce working days |
| Attendance | V F A E | /attendance, branch-scoped bulk marking, student/parent read privacy, correction logs and live `attendance_pct` sync | Verify session, subject and hourly calculations, threshold alerts and period-level teacher and time history |
| Teacher planning, lessons and digital resources | V E | /teaching, LMS plans, diary, materials and online class sessions | Verify experiential activities, learning outcomes, resource sharing and live class participation |
| Homework and submissions | F A | /homework, branch-scoped assignments, student submission endpoint with anti-tampering guards, teacher grading and submission/evaluation counts | Verify year targeting, notifications, submission feedback and grade transfer |
| Assessment, gradebook and progress reports | V F A E | /examinations, branch-scoped cycles, lock + publish audit flow, marks bounds validation and published-only family overview | Verify weighted continuous evaluation, semester trends, holistic cards and live browser checks |
| Online exams and question banks | V F E | Timed attempts, answer saving, server-side scoring, result release, standalone question bank with difficulty/Bloom/outcome mapping and composer import at /online-exams | Add exam seating plans and verify migrations, pytest, and bilingual authoring/student checks |
| Staff records, leave and payroll | V F A | /teachers, HR staff records, leave requests and decisions | Verify employee self-service, salary runs, deductions, payslips and payroll export |
| Billing, immediate fees, advance payments and collections | V F A E | /finance, invoices, collection, reversals and scholarships | Verify fee schedules, prepayments, reconciliation, refunds and fee imports |
| Accounting and finance connectors | V F | Chart of accounts, balanced journals, ledger, reversal, trial balance, close periods (`OPEN`/`CLOSED` with posting/reversal locks and audited reopen), and Income & Expenditure + Balance Sheet statements with CSV export at /accounting | Add Tally, QuickBooks and Paybooks interoperability and verify migrations, pytest, and bilingual multi-branch checks |
| Online payments | V F A E | Local sandbox payment orders, failure/retry simulation, reconciliation, partial/full refunds with idempotency, signed webhook replay and branch isolation at `/integrations` | Run `payment.0001_initial` migration and pytest; record external provider sandbox evidence separately from local simulations |
| News, messages, notifications and parent alerts | V F A E | /communication circulars + local simulated delivery/retry sandbox, hardened private family-school messaging and self-service channel consent at `/messages` | Run `platform_notifications.0002_notification_consent_and_deliveries` migration and pytest; record external SMS, email and WhatsApp provider sandbox evidence separately from local simulations |
| Surveys, polls and forms | F E | /surveys, voting, enquiry workflows and a family form designer with validation and CSV response export at /forms | Add public contact forms and verify custom validation coverage |
| Complaints, conduct and wellbeing | V F E | /complaints, grievance, infirmary and counselling APIs | Verify confidential incident histories, interventions, medical follow-up and authorized access |
| Front desk and gate | V F | Operations visitor passes | Verify approvals, pickup authorization, check-out and gate device events |
| Library | V F E | /library, book and copy register, circulation, renewals, holds, overdue fines ledger (/fines/) and barcode/ISBN scanning (/scan/) | Verify physical barcode scanner hardware, migrations, pytest, and multi-branch fine reconciliation |
| Residential facilities | V F | /hostel, room allocation register | Verify capacity, bed assignment, transfers, vacancy and checkout |
| Transport | V F E | /transport, route register | Verify stops, riders, capacity, live GPS, pickup alerts and trip history |
| Assets, inventory and purchasing | V F E | /operations stock and asset APIs, plus purchase orders, receiving, cancellation, stock issue/return ledger, asset maintenance ledger and disposal/write-off ledger at /purchasing | Verify migrations, pytest, multi-branch store reconciliation and physical asset audit exports |
| Alumni and placement | V F | No workflow found | Build consent-based alumni records, engagement, vacancies, applications and placement outcomes |
| Reporting, audit and compliance | V F A E | /reports, /audit, /statistics, analytics filings | Verify custom reports, scoped department exports, accreditation evidence and audit retention |
| Imports, exports and document management | F A | Compliance records and storage API | Verify custom mapping, batch migration, duplicate rejection, export permissions and versioned files |
| Tasks, blogs, discussions and gallery | F E | Private staff tasks at /tasks and moderated role-only discussion board UI wired to `/api/v1/teaching/discussions/` in `/academics` and FamilyDashboard | Add blogs and consented media gallery; verify task delegation, scheduled reminders and bilingual discussion moderation checks |
| Public website, branding and embedded applications | F E | Portal themes and web shell | Verify accessible responsive public pages, navigation, search indexing, media, performance and trusted embeds |
| SSO and productivity integrations | F | Local authentication and LMS session records | Verify Google sign-in, Azure identity, Google Docs, Meet and BigBlueButton |
| Attendance hardware | V | Biometric punch endpoint | Verify device provisioning, UHF and barcode readers, replay rejection and offline synchronization |
| Mobile clients | V A E | [Mobile workspace](../apps/mobile) and desktop web | Verify mobile attendance, approvals, transport, welfare, academic records, payments and push delivery |
| AI-assisted school administration | V E | Analytics assistant endpoint | Evaluate actual scheduling, admissions, billing, accounting, transport, inventory, attendance and alumni assistance with approval controls |
| AI teaching and leadership | V E | Lesson and statistics records | Evaluate lesson and content generation, recommendations, personalized paths, grading, originality checks, chatbot accuracy, performance forecasts and conduct analysis |
| Operational safeguards | A E | /security, permission checks and test suites | Verify encryption configuration, availability monitoring, backup retention and a timed restore exercise |

## Release evidence

### Workspace acceptance

- [x] Open all 16 modules in the current Teacher sidebar in a signed-in browser. Save and reopen a formatted note after reload, then upload a synthetic PDF, reload, and download it from the server.
- [ ] Verify a write and denial scenario in each Teacher module. The route sweep confirms that each module opens.

- [x] Sign in through the local browser as all seven role types. Open their authorized sidebar modules (97 route visits excluding dashboards). No access restriction or error screen appeared during this navigation sweep.
- [x] Download the principal's live student CSV in the browser. Verify Stock Issues, Maintenance and Disposals show disabled write controls for a synthetic staff account with an inventory view-only grant.
- [x] Open Reports directly after signing in to confirm that browser session refresh preserves access.
- [x] Verify a direct-route denial for each of the seven role types. The principal was denied License and the other six test accounts were denied Accounting.
- [x] Save and reload a synthetic complaint as a parent and as a student. Verify the student cannot see the parent's ticket and the family workspace omits the staff action queue.
- [x] Save a personal task as a teacher and reload it. Confirm a separate staff account has an empty task list.
- [x] Publish a parent-only form as principal and reload it. Submit a response as parent and confirm it remains submitted after reload. Verify the student form list excludes the parent-only form.
- [x] Change a sidebar pin as platform administrator, platform executive and school executive. Reload to verify persistence and restore the original pin in each account.
- [ ] Complete save, reload and denial checks for the remaining module workflows. Route navigation and sidebar preferences do not verify changes to module records.

The Gemini source audit covered module routes against Students, Attendance and Timetable. Follow-up changes align the Hostel switcher and Transport section spacing, remove nested vertical table scrolling from Integrations, and hide survey creation from roles without create access. The school analytics assistant is restricted to administrative roles.

- [ ] Verify heading alignment and scroll ownership in signed-in browser sessions across all module routes, including long tables and empty states.
- [x] Match reporting, complaints and purchasing navigation to role permissions. Families can submit and track their own complaints. Authorized inventory staff can open lifecycle tabs, and purchase orders remain principal-only. Report sample downloads are labeled and do not create report history.
- [x] Provide live CSV downloads for school administrators and executives for students, fees, attendance, examinations, faculty and compliance. Exports use the active school and branch.
- [x] Verify that staff with a view-only inventory grant can read the three lifecycle registers and cannot create, return or complete records through the API. Disable the corresponding controls in the module.
- [ ] Verify complaints, inventory and report downloads in signed-in browser sessions for each role. Verify remaining institutional branch scoping.

- [ ] In the school portal, verify a principal with an active Platform Owner membership in the same tenant sees the governance modules while retaining the Principal label. Disable that owner membership and verify access is removed.
- [ ] Open Module settings in the sidebar. Verify the catalog shows authorized modules and pin changes apply only to the current membership on this browser.
- [ ] Switch the active branch and verify the principal summary refreshes. Verify staff cannot load the administrative summary.
- [ ] Check the shared header and page scroll on desktop for platform, school, staff, student and parent accounts.

The follow-up branch passed 85 backend and 70 web tests, including a synthetic school day and local payment and messaging simulations. Signed-in browser acceptance and live provider sandbox evidence are pending.

Payment simulation is enabled in development and tests. Other settings use the existing provider order path and reject simulated settlement and refunds. This restriction was added during code review. Real provider checkout and reconciliation still require sandbox acceptance.

| Status | Scope |
| --- | --- |
| Implemented, automated checks passed | Question bank, accounting periods and statements, library fines and barcode input, inventory lifecycle. The backend suite passed 65 tests before the follow-up workstreams. |
| Implemented, pending Codex/CI run | Cross-role school-day synthetic acceptance (`test_school_day_acceptance.py`, `school_day_acceptance.test.ts`) + 6 verified workflow/privacy fixes; local payment sandbox simulation, reconciliation and refunds (`payment.0001_initial`, `test_payment_sandbox_reconciliation_refunds.py`); family messaging fixes + notification consent and local delivery retry simulation (`platform_notifications.0002_notification_consent_and_deliveries`, `test_family_messaging_consent_retries.py`). |
| Remaining verification | Signed-in browser acceptance, real provider sandbox evidence, physical devices, live HTTPS hosts and backup recovery. |

### School day acceptance checklist

- [x] Seed a fresh migrated SQLite database and verify password sign-in and the authenticated profile endpoint for nine synthetic accounts spanning all seven role types. This uses Django's real authentication endpoints in process.
- [ ] Complete the signed-in browser workflow for each role using the same isolated fixture. Successful API sign-in alone does not cover UI navigation or the school-day actions below.

#### Provider setup for a test deployment

* **Razorpay:** In the Razorpay Dashboard select **Test Mode → Account & Settings → API Keys**. Generate Test Mode keys and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in the Django process environment. For webhook acceptance, configure a Test Mode webhook on an HTTPS test deployment at `/api/v1/integrations/payment/webhook/` and set its signing secret as `RAZORPAY_WEBHOOK_SECRET` in the same environment. Store values in the service secret configuration or inject them into the PowerShell process that launches Django. Keep credentials out of Git. [Razorpay integration guide](https://razorpay.com/docs/payments/payment-gateway/quick-integration/integration-steps?locale=en-IN)
* **WhatsApp:** In Meta for Developers open the app, then **WhatsApp → API Setup**. Select the test sender, add and verify a recipient you control, and set `WHATSAPP_CLOUD_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` in the Django process environment. Use the test phone number ID, rather than the displayed telephone number. [Meta Cloud API](https://www.postman.com/meta/whatsapp-business-platform/collection/wlk6lh4/whatsapp-cloud-api)
* **Application wiring verified with mocked providers:** Razorpay Test Mode supports checkout, captured-payment verification and signed callbacks. WhatsApp test delivery uses `WHATSAPP_TEST_TRANSPORT_ENABLED=1` and the single verified recipient in `WHATSAPP_TEST_RECIPIENT_E164`. Configure `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET` for status callbacks at `/api/v1/integrations/whatsapp/webhook/`. Real provider acceptance remains open.
* **Browser fixtures verified at the login endpoint:** Set `VIDYAFLOWW_DEV_SQLITE_PATH` to a fresh SQLite file outside the repository, migrate it and use the [browser acceptance runbook](browser-acceptance-runbook.md) to seed login-capable synthetic identities. The backend tests exercise real login requests for the fixture roles. The full browser walkthrough remains open.

- [ ] Platform administrator creates or selects a synthetic school and confirms a second school's records are isolated.
- [ ] School administrator enrols a synthetic student, links a parent, assigns a class and publishes the timetable.
- [ ] School owner and principal verify their permitted branch views and approval actions independently.
- [ ] Teacher opens the timetable, marks attendance, publishes homework and records assessment results for the assigned class.
- [ ] Student sees the published schedule, submits homework and views released results.
- [ ] Parent sees only linked student records and starts a conversation. School administrator replies. Verify the conversation stays private across families and branches.
- [ ] Finance staff issues an invoice. Exercise sandbox payment success, failure, refund, and reconciliation. Verify the invoice balance and ledger after each action.
- [ ] Verify notification consent, retry behavior, and delivery status in each configured messaging provider sandbox.
- [ ] Repeat the critical paths through the actual HTTPS portal and module hosts before production sign-off.

### In review on the release checklist branch

| Workflow | Added in this branch | Acceptance still required |
| --- | --- | --- |
| Online exams | Reusable question bank and outcome fields | Verify the full author-to-student flow in a browser and add seating |
| Teaching and family engagement | Discussion board and moderation controls | Verify access and publishing across staff, family and school roles. Blog and gallery work remains |
| Accounting | Period closing, income and expenditure statement, and balance sheet | Reconcile against a sample ledger and validate external accounting connectors |
| Library | Barcode input, fines and settlement controls | Test physical scanners and confirm school fine policies |
| Purchasing and inventory | Stock issue and return, maintenance and disposal | Exercise the complete purchase-to-disposal flow with branch isolation |

Use the capability map above as the full list of remaining acceptance items. Record a result for each item before declaring the ERP ready for a school pilot.

| Check | Evidence to record |
| --- | --- |
| Local setup | Backend health, applied migrations, web build and login page |
| Portal access | Sign in as platform administrator, school owner or administrator, principal, teacher, student and parent. Verify navigation, permitted actions and denials for each role |
| School and branch separation | Exercise the same workflow with synthetic records in two schools and two branches. Verify that lists, detail views, writes and exports follow the active scope |
| School day | Follow enquiries through enrolment, scheduling, attendance, homework, assessment, publication and the family view |
| School operations | Exercise billing and collections, staff leave and payroll, library circulation, purchasing and inventory, hostel allocation, transport and front desk workflows |
| UI acceptance | Run each new workflow in English and Hindi using the existing portal shell. Check loading, empty, validation and error states with keyboard navigation |
| External services | Record sandbox evidence for payments, messaging and identity providers. Record device evidence for attendance readers and transport GPS |
| Deployment | Verify HTTPS, DNS, migrations and cross-host sessions on the applicable platform, school, staff, family and module hosts |
| Recovery | Restore a backup in a separate environment and record the recovery time and key record counts |

For each remaining workflow, capture a successful save and reload, validation failure, denial for an unauthorized role, isolation across schools and branches, and the corresponding audit event where applicable. Exercise both interface languages. For integrations, record provider sandbox evidence separately from local simulations. Never attach private school records or credentials to this checklist.
