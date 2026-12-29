<p align="center">
  <img src="./screenshots/VidyaFloww%20Banner.png" alt="VidyaFloww School Management Banner" width="100%" style="border-radius: 12px; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.12);" />
</p>

<div align="center">

# VidyaFloww — Enterprise School Management Platform

**A unified, multi-tenant digital operating system engineered for K-12 schools, colleges, and multi-campus educational networks.**

[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19.0-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript 5.6](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)](https://typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![TanStack Router](https://img.shields.io/badge/TanStack_Router-1.x-FF4154?logo=reacttable&logoColor=white)](https://tanstack.com/router)
[![Zustand](https://img.shields.io/badge/Zustand-5.0-brown?logo=zustand&logoColor=white)](https://github.com/pmndrs/zustand)

</div>

---

## About VidyaFloww

**VidyaFloww** is a full-stack multi-tenant educational ERP and campus command portal built as a Turborepo + pnpm monorepo paired with a modular Django REST backend.

### Core Design System Highlights
- **Dark-Mode Command Interface**: High-contrast dark palette with unified bilingual **Mukta** typography (`en` / `hi` via `useTranslation`).
- **Locked Header Geometry**: Unified `64px` height across `Header.tsx` and `Sidebar.tsx`.
- **Strict Geometric Sharp Corners**: Crisp `rounded-[4px]` / `rounded-sm` / `rounded-md` borders across cards, tables, dialogs, and controls.
- **Component Primitives (`@vidyafloww/ui`)**: Standardized `VFCard`, `VFDataTable`, `VFTable`, `VFTabs`, `VFPageToolbar`, `VFStatCard`, `VFButton`, `VFBadge`, `VFDialog`, and `VFDrawer`.

---

## Active Web Command Portal Routes (`apps/web`)

| Route | Module | Key Capabilities |
| :--- | :--- | :--- |
| `/` & `/dashboard` | **Dashboard** | Executive KPI telemetry slider, configurable quick actions, live audit & notification feed |
| `/students` | **Students** | Enrolled student directory, 360° profiles, custom dossier fields, certificate modals, batch promotion |
| `/academics` | **Academics** | Classes, sections, subjects, curriculum milestones, and syllabus progress |
| `/timetable` | **Timetable** | CSS Grid period schedules, proxy teacher substitutions, faculty & room workload |
| `/attendance` | **Attendance** | Daily roll call, bulk marking, biometric logs, leave approvals |
| `/teachers` | **Staff & HR** | Separated Sidebar sections for Staff (directory, departments, subjects, role access) and HR & Attendance (masters, punch, bulk updates, leave, HR reports) |
| `/payroll` | **Payroll** | Monthly payroll runs, payslips, and salary disbursements |
| `/teaching` | **Teaching** | Lesson planner, AI-assisted pacing, daily teaching schedule |
| `/homework` | **Homework** | Rich-text assignment authoring and class submission review |
| `/communication` | **Communication** | Unified hub for Circulars, Messages, Templates, Auto Alerts & Retries, and Consent (`/messages` redirects here) |
| `/operations` | **Campus Operations** | 8-tab hub: Inventory, Assets, Front Office Visitors, Events, Activities, Health, Counselling, Documents |
| `/complaints` | **Complaints** | Grievance redressal registry, SLA tracking, resolution workflow |
| `/surveys` | **Surveys** | Institutional polls, participation tracking, NPS/satisfaction analytics |
| `/reports` | **Reports** | Compliance audits and CSV/JSON/HTML data export builder (replaces retired `/statistics`) |
| `/settings` | **Settings** | School identity & branding, custom logo, campus/branch management |
| `/security` | **Security & Roles** | Role matrix, network/2FA/timeout policies, scoped staff responsibilities |
| `/audit` | **Audit Log** | Live system audit trail with filtering and CSV export |
| `/license` | **License** | Enterprise subscription status, payment method, billing invoices |
| `/shortcuts` | **Shortcuts** | Dashboard quick action configurator synced to user preferences |
| `/login` | **Authentication** | Multi-step login, registration, OTP verification, password reset, username recovery |

---

## Decoupled Standalone Subsystems

Heavy or high-traffic specialized modules are decoupled into standalone micro-frontends registered in `@vidyafloww/constants` (`SUBSYSTEMS` / `getSubsystemUrl`, ports `8010–8022` locally and `*.vidyafloww.com` in production). In particular, **AdarshFlow HOS** (`:8011`), **AdarshFlow TRN** (`:8012`), and **AdarshFlow LIB** (`:8014`) are permanently separated standalone projects outside `AdarshFlow ERP/apps/web` (never re-embed into ERP):

- **Design Lab** (`designlab.vidyafloww.com` / `:8010`)
- **AdarshFlow HOS — Hostel Management** (`hostel.vidyafloww.com` / `:8011`, standalone)
- **AdarshFlow TRN — Transport & Telematics** (`transport.vidyafloww.com` / `:8012`, standalone)
- **HR & Biometrics** (`hr.vidyafloww.com` / `:8013`)
- **AdarshFlow LIB — E-Library** (`elibrary.vidyafloww.com` / `:8014`, standalone)
- **E-Classroom** (`eclass.vidyafloww.com` / `:8016`)
- **Parent & Student Portal** (`portal.vidyafloww.com` / `:8017`)
- **Admissions** (`admissions.vidyafloww.com` / `:8018`)
- **LMS & Learning Cloud** (`learn.vidyafloww.com` / `:8019`)
- **Payments & Fee Engine** (`pay.vidyafloww.com` / `:8020`)
- **Examinations** (`exams.vidyafloww.com` / `:8021`)
- **Communication Hub** (`comms.vidyafloww.com` / `:8022`)

---

## Monorepo Architecture

```text
vidyamaxx/
├── apps/
│   ├── web/            # React 19 + Vite + TanStack Router Web Command Portal
│   ├── backend/        # Django 5 + DRF + SimpleJWT + Celery + Channels REST API
│   ├── desktop/        # Electron desktop shell (boilerplate scaffold)
│   └── mobile/         # Expo / React Native mobile shell (boilerplate scaffold)
├── packages/
│   ├── api/            # @vidyafloww/api — Axios client with JWT refresh & tenant headers
│   ├── constants/      # @vidyafloww/constants — API endpoints, navigation, subsystems, roles
│   ├── hooks/          # @vidyafloww/hooks — Shared React hooks
│   ├── types/          # @vidyafloww/types — Shared TypeScript domain interfaces
│   ├── ui/             # @vidyafloww/ui — Radix + Tailwind + Framer Motion UI library
│   ├── utils/          # @vidyafloww/utils — Formatters, DOMPurify sanitizer, export helpers
│   ├── validation/     # @vidyafloww/validation — Shared Zod schemas
│   ├── assets/         # @vidyafloww/assets — Shared brand assets
│   ├── config/         # @vidyafloww/config — Config package placeholder
│   ├── icons/          # @vidyafloww/icons — Icons package placeholder
│   └── themes/         # @vidyafloww/themes — Themes package placeholder
├── docs/               # Architecture (HLD/LLD/ADRs), database, deployment & OpenAPI spec
├── docker/             # Dockerfiles & docker-compose.yml
└── nginx/              # Production Nginx SPA & reverse proxy config
```

---

## Backend Architecture (`apps/backend`)

- **Framework**: Python 3.12+, Django 5.1+, Django REST Framework 3.15+, `drf-spectacular` (OpenAPI 3.1)
- **Auth & Multi-Tenancy**: SimpleJWT access tokens + `HttpOnly` refresh cookies (`vidyafloww_refresh`), `X-School-ID` / `X-Branch-ID` tenant scoping, and 30-division `StaffResponsibilityAssignment` RBAC.
- **Async & Realtime**: Celery 5.4+ (email, circular dispatch, scheduled reports, signed webhooks) and Django Channels 4.1+ ASGI setup.
- **42 Registered Django Apps**:
  - `core/`: `accounts`, `authentication`, `campuses`, `organizations`, `permissions`, `sessions`, `users`
  - `platform_services/`: `audit`, `forms`, `notifications`, `reports`, `settings`, `storage`
  - `modules/`: `academics`, `accounting`, `admissions`, `analytics`, `attendance`, `certificates`, `communication`, `discipline`, `documents`, `events`, `examinations`, `finance`, `homework`, `hostel`, `hr`, `inventory`, `library`, `lms`, `medical`, `students`, `timetable`, `transport`, `welfare`
  - `integrations/`: `biometric`, `email`, `payment`, `sms`, `webhook`, `whatsapp`
- **API Schema**: See [`docs/api/openapi.yaml`](./docs/api/openapi.yaml) or visit `/api/docs/swagger/` and `/api/docs/redoc/` when the backend is running.

---

## Getting Started

### Prerequisites
- **Node.js**: `>= 20.0.0`
- **pnpm**: `>= 9.0.0`
- **Python**: `>= 3.12` (for `apps/backend`)

### 1. Install Frontend Dependencies & Start Web Portal

```bash
pnpm install
pnpm --filter @vidyafloww/web dev
```

Runs at **`http://localhost:3000`** with `/api` and `/ws` proxied to `http://localhost:8000`.

### 2. Run Backend Server

```bash
cd apps/backend
python -m venv .venv
# Activate .venv, then:
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:8000
```

### 3. Verification Commands

```bash
pnpm type-check
pnpm lint
pnpm test
python apps/backend/manage.py check
```

---

## License

Proprietary Software. All rights reserved &copy; 2026 **VidyaFloww Team**.
