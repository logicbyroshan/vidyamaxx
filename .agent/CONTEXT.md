# Project Context — VidyaFloww

## 1. Project Purpose & Scope

**VidyaFloww** is a multi-tenant school management platform (ERP & SaaS) engineered for K-12 institutions and multi-campus networks. The core web command portal (`apps/web`) pairs with a modular Django REST backend (`apps/backend`) and 12 decoupled standalone micro-frontends for heavy or high-traffic domains.

---

## 2. Technology Stack & Topology

* **Monorepo Management**: TurboRepo 2.x + pnpm 9.x workspaces (`pnpm-workspace.yaml`).
* **Frontend Web Command Portal (`apps/web`)**:
  * React 19 + TypeScript + Vite 5.4.
  * TanStack Router (file-based routing via `routeTree.gen.ts` — role-scoped command portal routes + `__root.tsx`, with `ROUTE_ACCESS_RULES` enforcing strict separation across Platform, Principal, Executive, Teacher, Student, and Parent workspaces).
  * TanStack Query 5.x + Zustand 5.x (`localStorage` UI prefs + in-memory JWT & `sessionStorage` tenant headers via `@vidyafloww/api`).
  * Tailwind CSS 3.4 + Radix UI + Framer Motion + Lucide React + Sonner.
  * Typography: **Mukta** (`--ui-font`) covering Latin and Devanagari (`en` / `hi` via `useTranslation`).
* **Decoupled Standalone Subsystems (`packages/constants/src/subsystems.ts`)**:
  * Registered in `SUBSYSTEMS` with `getSubsystemUrl()` resolving `localhost:8010–8022` in dev and `https://*.vidyafloww.com` in production:
    * **Permanently separated standalone projects** (outside `AdarshFlow ERP/apps/web`; never re-embed into ERP): **AdarshFlow HOS** (`:8011`), **AdarshFlow TRN** (`:8012`), **AdarshFlow LIB** (`:8014`).
    * Additional subsystems: Design Lab (`:8010`), HR & Biometrics (`:8013`), E-Class (`:8016`), Parent & Student Portal (`:8017`), Admissions (`:8018`), LMS (`:8019`), Payments (`:8020`), Examinations (`:8021`), Communication (`:8022`).
* **Backend API (`apps/backend`)**:
  * Python 3.12+, Django 5.1+, Django REST Framework 3.15+, SimpleJWT, Django Channels 4.1+, Celery 5.4+, `drf-spectacular`.
  * Database: PostgreSQL (`psycopg3`) configured in `base.py` / `production.py`; `development.py` defaults to SQLite (`USE_SQLITE=true`) unless overridden.
  * 42 local Django apps registered in `config/settings/base.py`, with 22 URL-mounted modules in `config/urls.py`, OpenAPI 3.1 schema at `docs/api/openapi.yaml`, and 10 phase-based pytest integration suites in `apps/backend/tests/`.
* **Shared Packages (`packages/*`)**:
  * Active packages: `@vidyafloww/ui`, `@vidyafloww/api`, `@vidyafloww/constants`, `@vidyafloww/utils`, `@vidyafloww/types`, `@vidyafloww/hooks`, `@vidyafloww/validation`.
  * Placeholder packages: `@vidyafloww/assets`, `@vidyafloww/config`, `@vidyafloww/icons`, `@vidyafloww/themes`.
* **Additional Applications (Scaffolded Boilerplate)**:
  * `apps/desktop`: Electron wrapper shell.
  * `apps/mobile`: React Native + Expo shell.

---

## 3. Architecture & Data Flow

* **Frontend Web Architecture**:
  * Routes live under `apps/web/src/routes/` and auto-generate `routeTree.gen.ts`.
  * Layout shell: `apps/web/src/layouts/AppShell.tsx` wraps authenticated routes with `Sidebar`, `Header`, `CommandPalette`, `AIChatDrawer` (`Shift+K` outside inputs), and `ToastContainer`.
  * Session bootstrap in `AppShell.tsx` calls `POST /api/v1/auth/token/refresh/` (HttpOnly cookie) -> `GET /api/v1/auth/me/`, then hydrates school profile, branches, academic sessions, and notifications.
* **Backend Layering**:
  * `apps/backend/core/` (7 apps): `accounts`, `authentication`, `campuses`, `organizations`, `permissions`, `sessions`, `users`.
  * `apps/backend/platform_services/` (6 apps): `audit`, `forms`, `notifications`, `reports`, `settings`, `storage`.
  * `apps/backend/modules/` (23 apps): `academics`, `accounting`, `admissions`, `analytics`, `attendance`, `certificates`, `communication`, `discipline`, `documents`, `events`, `examinations`, `finance`, `homework`, `hostel`, `hr`, `inventory`, `library`, `lms`, `medical`, `students`, `timetable`, `transport`, `welfare`.
  * `apps/backend/integrations/` (6 apps): `biometric`, `email`, `payment`, `sms`, `webhook`, `whatsapp`.
  * Multi-tenancy & RBAC: `TenantContextMiddleware`, `TenantScopedModel`, and 30-division `StaffResponsibilityAssignment`.

---

## 4. Source Directory Map (`apps/web/src/`)

```
src/
├── app/
│   └── App.tsx                   # Root React app: QueryClientProvider + RouterProvider + Preloader
├── components/
│   ├── AIChatDrawer.tsx          # AI Copilot slide-in drawer wired to AppShell & Header
│   └── Preloader.tsx             # First-visit animated preloader
├── hooks/
│   └── useTranslation.ts         # Bilingual translation hook (wraps i18n.ts + globalStore language)
├── layouts/
│   ├── AppShell.tsx              # Main layout shell, auth bootstrap, viewport gate, route guard
│   ├── CommandPalette.tsx        # Ctrl+K command palette + live student/staff search
│   ├── Header.tsx                # Top navbar (72px height), session/branch/language switchers
│   ├── Sidebar.tsx               # Left navigation sidebar (72px header), role-scoped links & school module toggles
│   ├── portalRouting.ts          # Optional multi-origin portal/module host redirect helper
│   └── ToastContainer.tsx        # Global Sonner toast renderer
├── lib/
│   └── i18n.ts                   # Bilingual translation dictionary (EN + HI)
├── pages/
│   └── ErrorPages.tsx            # Error boundary pages (Error404, Error500 mounted in __root.tsx)
├── routes/                       # TanStack Router file-based pages (20 files)
│   ├── __root.tsx                # Root route: AppShell + Error404 / Error500 boundaries
│   ├── index.tsx                 # Dashboard (/) — hero/KPI slider, configurable shortcuts, live feed
│   ├── dashboard.tsx             # /dashboard alias -> DashboardPage
│   ├── academics.tsx             # Curriculum, classes, sections, subjects, milestones
│   ├── attendance.tsx            # Daily/monthly attendance, leave approvals
│   ├── audit.tsx                 # Live audit log viewer + CSV export
│   ├── complaints.tsx            # Grievance redressal queue
│   ├── homework.tsx              # Assignment authoring and submission review
│   ├── license.tsx               # Left long-bar license summary, printable A4 certificate & tabbed invoice history
│   ├── login.tsx                 # Login, registration, OTP, and account recovery (bottom-right toasts)
│   ├── modules.tsx               # 3-tab Module Control: ON/OFF switches, add-on pricing store & permissions
│   ├── operations.tsx            # 8-tab Campus Operations & Welfare Hub
│   ├── reports.tsx               # Government & Statutory Reports Hub (10 live UDISE+, CBSE, MPBSE packs)
│   ├── school-profile.tsx        # Standalone school branding, board (CBSE/MPBSE), UDISE+ & school codes
│   ├── security.tsx              # Role matrix, security policies, scoped staff responsibilities
│   ├── settings.tsx              # School governance links and campus branch directory
│   ├── shortcuts.tsx             # Dashboard quick action configurator
│   ├── students.tsx              # Student 360° directory, custom fields, certificates
│   ├── surveys.tsx               # Institutional surveys & feedback
│   ├── teachers.tsx              # Staff directory, departments, subjects, HR & attendance views
│   ├── teaching.tsx              # Lesson planner and daily teaching schedule
│   └── timetable.tsx             # CSS Grid weekly timetable and proxy substitutions
├── stores/
│   └── globalStore.ts            # Zustand store: auth context, school branding, sessions, preferences
├── styles/
│   └── globals.css               # Tailwind base + design tokens + Mukta font + animations
├── tests/
│   ├── api_and_store.test.ts     # @vidyafloww/api & globalStore RBAC unit tests
│   └── app.test.ts               # @vidyafloww/utils & subsystem gateway unit tests
├── main.tsx                      # Vite entrypoint
└── routeTree.gen.ts              # Auto-generated by TanStack Router
```

---

## 5. Important Conventions, Design System & UI Tokens

1. **Desktop-Only Viewport Gate**: Minimum width **1000px** via `SmallScreenBlocker` in `AppShell.tsx`.
2. **Unified Header Metric & Uniform Control Heights**: `Header.tsx` and `Sidebar.tsx` header use `h-[56px]`, with uniform `h-[32px]` (`h-8`) control boxes across header icons, sidebar items/profile box, buttons, inputs, selects, search bars, and `VFBadge size="md"` toolbar badges. All `<Toaster />` instances (including `/login` and `ToastContainer.tsx`) are locked to `position="bottom-right"`.
3. **Bilingual Localization (i18n)**: `useTranslation` (`en` / `hi`) with unified **Mukta** font (`--ui-font`).
4. **Sharp Geometric Border Radius & Spacing Rule**: Never use `rounded-xl`, `rounded-2xl`, `rounded-3xl`, bubbly capsules, or top-only orange stripes on cards. Standard is `rounded-[4px]` / `rounded-[2px]`, uniform `p-2` / `gap-2` / `space-y-2` spacing, and clean `border border-border`.
5. **Component Library First**: Use `@vidyafloww/ui` primitives rather than bespoke duplicates; use `VFDrawer` for forms/details and `VFDialog`/`VFConfirmDialog` only for confirmations/sign-out/destructive actions.
6. **Zero Secrets & Credentials**: Never commit `.env` files, passwords, keys, or tokens.
7. **Inner-Scroll Only Workspaces**: Pages lock `VFPageContainer` with `overflow-hidden` and scroll content internally instead of scrolling the full page.
8. **Role-Scoped Workspaces (`@vidyafloww/constants`)**:
   - **Teacher (`STAFF`)**: Strictly teaching & classroom modules + common self-service (`/`, `/profile` with Staff ID Card & self-scoped My Salary, `/students`, `/attendance`, `/timetable`, `/academics`, `/teaching`, `/homework`, `/examinations`, `/online-exams`, `/communication`, `/leave`, `/tasks`, `/complaints`, `/surveys`, `/reports`).
   - **Executive (`SCHOOL_EXECUTIVE`)**: Common workspace modules (`/`, `/profile`, `/students`, `/attendance`, `/communication`, `/tasks`, `/complaints`, `/surveys`, `/reports`) + Executive operational modules (`/teachers`, `/admissions`, `/finance`, `/certificates`, `/integrations`, `/purchasing`, `/operations`, `/shortcuts`). Teacher-only classroom tools (`/timetable`, `/academics`, `/teaching`, `/homework`, `/examinations`, `/online-exams`), Principal-only accounting/payroll, and Platform governance are hidden in Executive mode. Library (`:8014`), Transport (`:8012`), and Hostel (`:8011`) live in their standalone projects (`AdarshFlow LIB`, `AdarshFlow TRN`, `AdarshFlow HOS`).
   - **Principal (`SCHOOL_ADMIN`)**: Full school management & oversight (no Platform governance).
   - **Unified Communication & Retired Statistics**: `/communication` is the single hub for `Circulars`, `Messages`, `Templates`, `Auto Alerts & Retries`, and `Consent` (`/messages` redirects to `/communication?view=messages`). `/statistics` is retired in favor of per-module Reports. `Staff` and `HR & Attendance` are separated in the Sidebar alongside `Payroll`.
9. **Mandatory Branching & GitHub CLI PR Workflow**: Never commit/push directly to `main`. Use `feature/*` or `fix/*`, verify, `gh pr create`, and `gh pr merge --merge`.

---

## 6. Development & Verification Commands

```bash
pnpm --filter @vidyafloww/web dev
pnpm type-check
pnpm lint
pnpm test
python apps/backend/manage.py check
```
