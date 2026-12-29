# Historical Milestones & Changelog

Concise record of verified milestones and structural changes reconstructed from Git history and project release documentation.

---

## [Unreleased / Active] — December 2026

### UI Height/Spacing Lock, Module Store, License Redesign, Leave Class Cover & Statistics Fix (branch `priority` — 2026-12-27)
* **Uniform `32px` (`h-8`) Control Heights & `8px` (`p-2` / `gap-2` / `space-y-2`) Spacing**:
  * `@vidyafloww/ui`: Added `size="md"` (`h-8`) to `VFBadge`, standardized `VFButton` `sm`/`icon` to `h-8` / `h-8 w-8`, aligned `VFCard` header padding to `p-2`, and updated `VFSwitch` to sharp `rounded-[4px]` geometry respecting `disabled`.
  * Locked `Sidebar.tsx` bottom profile row to `h-[32px]` (matching nav items and header icon buttons); removed active orange selection dots from sidebar suboptions.
  * Standardized spacing and `size="md"` toolbar badges across `/settings`, `/school-profile`, `/audit`, `/security`, `/license`, `/modules`, and `/statistics`.
* **Module Control & Add-On Pricing Store (`/modules`, `modules/organizations`)**:
  * Rebuilt `ModuleControl.tsx` into a 3-tab folder interface (`School Modules (On/Off)`, `Get More Modules & Pricing`, `People & Permissions`) with `VFSwitch` ON/OFF toggles backed by `PATCH /api/v1/platform/module-schools/<id>/` (`PLATFORM_ADMIN` only).
  * Added `MODULE_ADDON_CATALOG` (13 optional ERP modules with EN/HI descriptions and INR monthly/annual pricing) to `SchoolModuleSettingsView` and added `POST /api/v1/platform/module-schools/<id>/request-addon/` (logs `MODULE_ADDON_REQUESTED` in Audit Logs without bypassing entitlements).
* **Software License Redesign (`/license`)**:
  * Exposed real `SubscriptionSerializer` fields (`tenant_name`, `tenant_gstin`, `tenant_contact_email`, `price_monthly_inr`, `price_annual_inr`, `max_schools`, `max_students`, `active_schools_count`, `active_students_count`).
  * Rebuilt `/license` with a clean left long-bar essentials panel (License ID copy, plan, validity bar, quotas, billing card, quick link to `/modules`) and right connected folder-tab panel (`Invoice History` | `Dual Admin`), printable A4 Certificate (`printHtmlViaIframe`), and removed the top-only orange card bar.
* **Staff Leave Substitute Class Handover (`/attendance?view=staff-leave`, `/leave`, `modules/welfare`)**:
  * Added `GET /api/v1/operations/leave/<id>/affected-classes/` (timetable slot lookup with busy-period conflict flags) and `POST /api/v1/operations/leave/<id>/assign-cover/` (upserts `ProxySubstitution` slips for timetable and manual covers).
  * Extended `POST /api/v1/operations/leave/<id>/decision/` to atomically approve leave and assign substitutes; batch-computed `affected_count` / `covered_count` with zero N+1 queries.
  * Rebuilt `Leave.tsx` with connected folder tabs, class-cover badges, bulk substitute assignment, busy/free conflict warnings, and manual class cover rows.
* **Statistics Fix & Toast Lock**:
  * Fixed `InstitutionalStatisticsView` session filtering (`Q(code__iexact=...) | Q(name__iexact=...)` and `examination__academic_session`, fixing a silent miss and `FieldError` on non-existent `cycle` FK).
  * Changed `login.tsx` `<Toaster />` from `top-right` to `bottom-right` so every toast notification site-wide appears bottom-right.
  * Earlier `priority` milestones: 5-minute idle auto-logout + token refresh fix, 10 live statutory report packs (`UDISE+`, `CBSE`, `MPBSE`), standalone `/school-profile` page, sharp square perimeter progress gauges (`VFCharts.tsx`), and full-stack security/DB-index/ESLint audit.

### Executive Role Scoping & Documentation Sync (2026-12-22)
* **Strict Executive (`SCHOOL_EXECUTIVE`) Workspace Scoping**: Removed teacher/classroom-only routes (`/timetable`, `/academics`, `/examinations`, `/online-exams` alongside existing `/teaching`, `/homework`, `/leave`) from `SCHOOL_EXECUTIVE` in `packages/constants/src/roles.ts`. Executive mode now shows only common workspace modules (`/`, `/profile`, `/students`, `/attendance`, `/communication`, `/tasks`, `/complaints`, `/surveys`, `/reports`) and Executive-unique operational modules (`/teachers`, `/admissions`, `/finance`, `/library`, `/transport`, `/hostel`, `/certificates`, `/integrations`, `/purchasing`, `/operations`, `/shortcuts`).
* **Tests & Documentation**: Updated `school_day_acceptance.test.ts` and `browser_acceptance_checklist.test.ts` to assert exact Executive vs. Teacher boundaries. Synced `.agent/CONTEXT.md` (72px header, inner-scroll rule, role-scoped workspaces) and logged ADR-013 in `.agent/DECISIONS.md`.

### Teacher Portal Deep Audit, Reports 403 Fix & Dev Seed Enrichment (PR #134 — 2026-12-22)
* **Fixed `/reports` 403 for Teachers**: Skipped `GET /api/v1/analytics/reports/` for `STAFF` (returns `403` without `REPORTS_ANALYTICS` division), scoped the table to `students` / `attendance` / `examinations`, wired row Download buttons to live teacher-scoped CSV exports (`handleTeacherClassExport`), and hid the admin custom-criteria drawer icon.
* **Verified End-to-End API & Static Audit**: Probed 27 live endpoints (`24/24` teacher `200 OK`, `3/3` admin-only `403 Forbidden`), audited all 16 teacher routes for dead buttons/stubs (0 found), and enriched local dev seed data across all sparse teacher modules.

### Tabbed Profile, Digital Staff ID Card & Self-Scoped Salary Payslips (PR #133 — 2026-12-22)
* **Backend (`apps/backend/modules/hr/`)**: Added strictly self-scoped `GET /api/v1/staff/my-profile/` returning only the authenticated staff member's own `StaffProfile` and `FINALIZED` payslips (blocks students/parents with `403`, ignores `?staff_id=` overrides, never leaks draft runs). Added `test_my_profile_and_payslips_strict_self_scope`.
* **Frontend (`/profile`)**: Upgraded to a full-width inner-scrolled workspace with `VFPageToolbar` segmented tabs (`Profile` | `Staff ID Card` | `My Salary`), printable front/back Staff ID Card with deterministic barcode/QR matrix (`StaffIdCardPanel.tsx`), and read-only payslips table + `VFDrawer` breakdown + hidden-iframe PDF printing (`MySalaryPanel.tsx`).

### Teacher Modules Consolidation & UI Polish (PR #88–#132 — 2026-12-22)
* Unified sharp geometric UI across all 16 Teacher routes (`overflow-hidden` inner scroll, `VFPageToolbar` `h-8` segmented tabs, no extra colored top card borders, Drawers for forms/details and Modals for confirmations).
* Completed Communication teacher announcements + embedded Jitsi Live Classes & formatted Notes PDF creator in `/teaching`; 3-step A4 Paper Format & Designer + scoped Marks Entry roster in `/examinations`; 2-level `/academics` drill-down with Class Teacher hub; Trello-style `/tasks` Kanban & detailed card drawer; Homework-only composer with live student preview; survey voting drawer in `/surveys`; balanced 2×2 dashboard layout; and school admin module visibility toggles.

---

## [Historical] — November 2026

### Production Recommendations Implementation: XSS Sanitization & Subsystem Gateway (2026-11-17)
* **XSS Sanitization & DOMPurify Integration**: Installed `dompurify` in `@vidyafloww/utils` and implemented `sanitizeHtml` with custom whitelist and script-stripping fallbacks. Integrated sanitizer into `notices.tsx` to secure all circular and preview HTML rendering against injection vulnerabilities.
* **Decoupled Subsystem Gateway & Port Resolution (ADR-012)**: Created `SUBSYSTEMS` registry and `getSubsystemUrl` resolver in `@vidyafloww/constants`. Standardized all 6 decoupled subsystems (`/transport`, `/elibrary`, `/e-class`, `/hostel`, `/hr-manage`, `/design-lab`, and `SubsystemLaunchpad.tsx`) with automatic environment variable override support and browser runtime fallback between localhost dev ports (8010–8015) and production HTTPS subdomains.
* **Package Exports & Typings**: Unified root and source exports in `@vidyafloww/constants` to cleanly export all routes, roles, status, API endpoints, and subsystem definitions. Added `apps/web/src/vite-env.d.ts` for typed `import.meta.env` access.
* **Automated Unit Tests**: Added vitest unit tests in `apps/web/src/tests/app.test.ts` covering HTML sanitization and dynamic subsystem URL resolution.

### Frontend Architecture Consolidation & Production Readiness Audit (2026-11-17)
* **Design System & Sharp Border Radius Finalization**: Completely eradicated all legacy `rounded-lg` instances across `admissions.tsx`, `attendance.tsx`, `portal.tsx`, `students.tsx`, `teachers.tsx`, `timetable.tsx`, `AppShell.tsx`, `Header.tsx`, `VFEmptyState.tsx`, `VFLoading.tsx`, and `App.tsx` (landing), achieving 100% monorepo compliance with the crisp `rounded-[4px]` geometric standard.
* **ESLint Error Resolution & Code Quality**: Resolved unused assignment errors in `fees.tsx`, unused arguments in `VFCard.tsx`, Fast Refresh export warnings in `LiveTransportMap.tsx`, and hook dependency warning in `AppShell.tsx`. Full monorepo `turbo run lint` now completes with 0 errors across all 15 packages.
* **Canonical Naming & CI Pipeline Synchronization**: Fixed legacy package filter and database credentials in `.github/workflows/ci.yml` to canonical `@vidyafloww/web` and `vidyafloww_test`.
* **Constants & Route Synchronization**: Updated `ROUTES` constant registry in `@vidyafloww/constants` to match the 37 active TanStack Router file routes.
* **Optimized Vendor Bundle Chunking**: Enhanced Rollup manual chunking in `apps/web/vite.config.ts` into isolated vendor chunks (`motion-vendor`, `icons-vendor`, `utils-vendor`, `router-vendor`, `query-vendor`), reducing index chunk size by ~300 KB.

### Component Architecture, Deep Consistency & Unified Toolbar (PR #31 — 2026-09-14)
* **Introduced `VFPageToolbar` in `@vidyafloww/ui`**: Added reusable top header toolbar primitive encapsulating the standard `#141414` container pattern (`p-3 rounded-[4px] bg-[#141414] border border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 shadow-xs`), eliminating repeated markup across 10+ modules (`teaching.tsx`, `complaints.tsx`, `design-lab.tsx`, `hostel.tsx`, `transport.tsx`, `elibrary.tsx`, `e-class.tsx`, `hr-manage.tsx`, `security.tsx`, `audit.tsx`, `resources.tsx`, `lms.tsx`, `learning.tsx`).
* **Sleek Grey Hover Polish**: Audited all interactive elements to ensure strict adherence to subtle grey hover borders (`hover:border-zinc-700`, `hover:bg-[#181818]`), eliminating remaining orange hover borders on dashboard shortcut tiles and login institutional badges.
* **Strict Geometric Sharp Border Enforcement**: Standardized leftover `rounded-lg` elements across `shortcuts.tsx`, `learning.tsx`, and `security.tsx` to explicit sharp `rounded-[4px]`.

### Single-Page Subsystems UI Harmonization (PR #30 — 2026-09-14)
* **Harmonized 8 Single-Page Subsystem Modules**: Cleaned up styling, typography hierarchy, and borders across `/teaching`, `/design-lab`, `/hostel`, `/transport`, `/elibrary`, `/e-class`, `/hr-manage`, `/security`, and `/audit`.
* **Eliminated Orange Glows & Swatch Geometry**: Replaced orange selection outlines on presets/wings with crisp `border-zinc-500 bg-[#1c1c1c]`, and replaced `rounded-full` color swatches with sharp `rounded-[3px]`.
* **Fixed Duplicate Button Icon in Teaching**: Corrected the New Lesson Plan button to display a single `+` icon without duplicate text.
* **Preserved Route Isolation**: Kept all subsystems fully decoupled on their respective single routes without merging them.

### Subtle Grey Hover System & Complaints Toolbar Modernization (PR #29 — 2026-09-14)
* **Global Hover Color Refinement**: Replaced bright orange hover states (`hover:border-primary/50`, `hover:border-orange-500`) across tables and buttons with subtle, muted grey tones (`hover:bg-[#1a1a1a]`, `hover:border-zinc-700`).
* **Complaints Module Toolbar Modernization**: Consolidated duplicate filter bars into a single unified top toolbar with tab switchers, department dropdowns, expandable search icon, and single `+ Lodge Grievance` action.

### Clean In-Bar Metrics & 6-Section Navigation on Statistics (PR #28 — 2026-09-14)
* **In-Bar Progress Metrics**: Embedded numerical percentage labels directly inside horizontal progress bars, eliminating excessive text below bars.
* **Streamlined Academic Section Links**: Replaced multi-page button rows with 6 dedicated, clean navigation cards linking directly to `/attendance`, `/examinations`, `/academics`, `/homework`, `/students`, and `/timetable`.

### Responsive Table Layout Engine & Column Alignment Standardization (PR #27 — 2026-09-14)
* **Universal Full-Width Table Layout**: Updated `VFTable.tsx` and custom tables to stretch `w-full min-w-full`, expanding intelligently with viewport size and scrolling horizontally without visible scrollbars.
* **Max-Width Column Truncation**: Standardized column text truncation (`max-w-[180px] truncate`) with native `title="..."` tooltips so wide text does not blow out column widths.
* **Strict Column Alignment Standard**: Aligned text and identity columns (names, emails, subjects) to the left, and centered codes, counts, statuses, and action buttons for visual balance.

### Complete Platform Rebranding to VidyaFloww (2026-09-13)
* **Comprehensive Rebrand Across Entire Monorepo**: Rebranded platform from VidyaFloww to VidyaFloww across all packages, frontend apps, backend settings/configuration, documentation, routes, tests, and configuration files.
* **Workspace Package Renaming**: Updated all 11 monorepo packages to `@vidyafloww/*` (`@vidyafloww/api`, `@vidyafloww/ui`, `@vidyafloww/utils`, etc.), updated `pnpm-lock.yaml` and all dependencies.
* **Backend Rebrand**: Renamed Celery app and logger namespace to `vidyafloww`, updated database defaults and production deployment configurations.
* **UI & Brand Consistency**: Synchronized header, preloader, sidebar, and landing page wordmarks and metadata.

### Architectural Decoupling, Overview Dashboards & Backend Audit (2026-09-08)

#### Mandatory Branching & GitHub CLI PR Workflow (PR #1)
* **Added Rule 8 & Section 5 to `AGENTS.md`**: Enforced strict prohibition against direct commits or pushes to `main`. Every new task or fix must be developed on an isolated branch (`feature/*` or `fix/*`), tested, audited for zero credentials, pushed to `origin`, and proposed via GitHub CLI (`gh pr create`).
* **Logged ADR-011 in `.agent/DECISIONS.md`**.

#### Hostel Management 4-Tab Workflow Refactor (PR #2)
* **Refactored `apps/web/src/routes/hostel.tsx`**: Replaced fragmented views with a structured 4-tab institutional workflow:
  * **Tab 1 "Rooms & Beds"**: Dormitory block selector, floor breakdown, room status grid, bed occupancy badges.
  * **Tab 2 "7-Day Food Timetable"**: Weekly nutrition timetable with 3 daily courses (Breakfast, Lunch, Dinner), calorie markers, and vegetarian/allergen tags.
  * **Tab 3 "Leave Ledger"**: Student outpass and leave request register with days granted, parent approvals, and status badges.
  * **Tab 4 "Night Attendance"**: Bed-to-bed night roll call register with Present / Absent / Leave status and biometric gate sync.

#### Subsystem Decoupling & Standalone Repository Architecture (PR #3 & #4)
* **Decoupled 5 heavy operational modules**:
  * `Design-Lab` (Target: `designlab.vidyafloww.com`)
  * `Hostel Management` (Target: `hostel.vidyafloww.com`)
  * `Transport Management` (Target: `transport.vidyafloww.com`)
  * `HR Management` (Target: `hr.vidyafloww.com`)
  * `Library Management` (Target: `library.vidyafloww.com`)
* **Scaffolded full standalone repository infrastructure** for each subsystem with dedicated Vite configs, Tailwind design systems, Mukta font typography, sharp border radii, package scripts, `.husky`, `turbo.json`, and developer documentation. Decoupled folders were then cleanly separated into their own dedicated repositories.

#### In-Portal Integrated Overview Dashboards (PR #5)
* **Preserved integrated command center experience in `apps/web`**: Rather than generic launchpad placeholders, designed 5 high-density, interactive single-page overview dashboards matching the core ERP look and feel:
  * **`/design-lab`**: 24 document template presets (CBSE marksheets, CR80 student ID cards, sports certificates, admit cards), live template preview modal, recent export batches, and jump link to `designlab.vidyafloww.com`.
  * **`/hostel`**: Dormitory room occupancy matrix, real-time headcounts (156 Inside, 24 Outside, 4 Unaccounted), today's 3-course meal cards (Breakfast, Lunch, Dinner), active leave outpasses, and jump link to `hostel.vidyafloww.com`.
  * **`/transport`**: Live GPS route telematics cards with speed indicators, arrival ETAs, driver quick call action buttons, vehicle compliance audit ledger (fitness, insurance, pollution), and jump link to `transport.vidyafloww.com`.
  * **`/hr-manage`**: Support staff operational stats, 5 departmental shift rosters (Housekeeping, Security, Transport, Dining, Maintenance), live biometric turnstile punch feed, statutory payroll breakdown, and jump link to `hr.vidyafloww.com`.
  * **`/elibrary`**: NCERT digital curriculum catalog, protected DRM chapter preview modal, active reader telemetry, circulation ledger, and jump link to `library.vidyafloww.com`.

#### Backend Architecture Deep Audit & Documentation Synchronization (PR #6)
* **Executed deep audit of `apps/backend`**:
  * Analyzed Django 5.1, DRF 3.15, SimpleJWT, Celery 5.4, Channels 4.1, and PostgreSQL/Redis stack.
  * Ran `manage.py check` (0 system issues identified).
  * Evaluated migration state (`showmigrations` confirms default Django migrations applied; 0 custom app migrations).
  * Documented actual implementation level: 100% infrastructure/scaffold readiness; 4 models drafted; 0 custom views/serializers; ~5-10% domain completion.
* **Updated project documentation suite**: Synchronized `.agent/CONTEXT.md`, `.agent/DECISIONS.md` (ADR-012), `.agent/CHANGELOG.md`, `README.md`, `API_DOCUMENTATION.md`, and `docs/`.

### UI Redesigns & Module Completions (September 2026 Sprint)

#### Notices Module (`/notices`) — Tabbed Wizard Redesign
* **Replaced** single-page modal form with a 2-tab layout:
  * **Tab 1 "Compose"**: Multi-step wizard — Step 1 selects audience (class/role/school-wide), channel, and urgency; Step 2 presents a rich-text editor (Bold, Italic, Lists, H1-H3 headings) with subject field. Step 2 is gated until Step 1 is complete.
  * **Tab 2 "Board"**: Read-only notice archive with search and status filters.
* Simplified over-verbose label text across the module ("Assignment Title & Topic" → "Title", etc.).

#### Examinations Module (`/examinations`) — 3-Tab Architecture
* **Tab 1 "Timetable"**: Compact exam cards + active date sheet table with search and type filters.
* **Tab 2 "Marks Scheme"**: Editable subject-wise marks allocation per exam, with **Lock/Unlock Scheme** toggle. Board-level classes (10, 12) default to locked. Editable CBSE Grading Scale section below.
* **Tab 3 "Marks Register"**: Per-student marks ledger with **Lock/Unlock Register** toggle. When locked: amber READ-ONLY banner, all inputs become plain text, Save Marks button disabled.
* Editable grading scale: `Edit Scale` → inline min/max/description inputs per tier → `Save Scale` re-grades the entire register.

#### Homework Module (`/homework`) — Single-Header, 2-Tab Redesign
* **Merged two header bars** into one unified toolbar: tab switcher + class selector + contextual controls.
* Removed "Term 1 Active" session badge (not needed in workflow).
* **Tab 1 "Assign"**: Class selector in header. Subject / Due date / Publish-now-or-draft meta bar. Rich-text `contenteditable` editor with toolbar (Bold, Italic, Lists, Quote, H1/H2/H3, Photo attach). `onPaste` handler — pasted clipboard images are read as `data:` URLs and injected inline. Send/Save Draft button in the toolbar.
* **Tab 2 "Review"**: Full-width table of **all classes' homework** (Code, Title, Class, Due, Submitted progress bar, Status, View). Clicking View transitions to a full-page submission roster showing Submitted / Late / Pending counts + student table. Breadcrumb navigation back to the list. Single search bar in the header (no duplicate).

#### Deep Audit & Documentation Pass (2026-09-07)
* **Identified orphaned components**: `AIChatDrawer.tsx` and `ErrorPages.tsx` are defined but not yet imported. Documented in CONTEXT.md Known Limitations. No deletion — these are planned integration targets.
* **Fixed stale CSS comment**: `globals.css` line 140 incorrectly referenced "Poppins" — corrected to "Mukta".
* **Corrected DECISIONS.md**: Decision 8 incorrectly stated "Sofia Sans + Baloo 2" — updated to reflect actual production font (Mukta).
* **Updated CONTEXT.md**: Complete source directory map, full 28-route status table, Known Limitations section, font clarification.

#### New Sidebar Modules Integration (2026-09-07)
* **Teaching (`/teaching`)**: Added directly above Homework in the Academics navigation group. Includes assigned faculty sections, workload KPI cards, AI-assisted 45-minute lesson planner, CBSE/NEP 2020 syllabus completion tracker, and daily period routine.
* **E-Class (`/e-class`)**: Simplified label to "E-Class" (removed "(Online Class)" wording). Integrated WebRTC HD live virtual classroom studio, scheduled lectures timetable with platform engines (VidyaClass Live, Zoom, Google Meet), interactive classroom launcher with screen share and participant management, and recorded lecture vault.
* **Transport (`/transport`)**: Added to dedicated Facilities group in the sidebar. Fleet management with live GPS bus telematics, active routes, driver and vehicle compliance registry, and student commute allocation rosters.
* **Hostel (`/hostel`)**: Added to Facilities group. Dormitory room and bed matrix (Block A Boys, Block B Girls, Block C Junior), resident student directory, biometric gate outpass registry, and weekly 4-meal nutritional dining hall menu.
* **Complaints (`/complaints`)**: Dedicated separate module in Admin group. Full Grievance Redressal registry with status filtering (All, Open, In Progress, Resolved), department tags, severity badges, actionable queue, and departmental SLA analytics.
* **Surveys (`/surveys`)**: Dedicated separate module in Admin group. Institutional feedback collection, community polls, participation progress bars, Net Promoter Score (NPS) sentiment analytics, historical survey archive, and survey creator wizard.
* **Shortcuts & Localization**: Registered all modules independently in `shortcuts.tsx` and added bilingual translation keys in `i18n.ts`. All interfaces strictly adhere to sharp geometric borders (`rounded-md`, `rounded-sm`).

---

## [Pre-September 2026] — August 2026 Sprint

### Added & Enhanced
* **Comprehensive Bilingual Localization (i18n)**:
  * Integrated full English & Hindi translation coverage across all 18+ primary route modules via `useTranslation`.
  * Adopted Mukta as the unified bilingual font covering Latin and Devanagari script.
  * Added instant language switcher toggle in the top Navbar and Settings page.
* **Landing Application (`apps/landing`)**:
  * Introduced dedicated institutional marketing and product discovery site.
* **Timetable Grid Engine**:
  * Converted period matrix to CSS Grid for uniform slot dimensions across screen resolutions.
  * Added period configuration drawer, dynamic class switching, and faculty substitution matcher.
* **360° Dossier Drawers**:
  * Added slide-in profiles for Students and Faculty with academic history, fee records, attendance logs, and export actions.
* **VidyaFloww AI Assistant Drawer** (`AIChatDrawer.tsx`):
  * Component built and available in `apps/web/src/components/`. Pending wiring into `AppShell.tsx`.

---

## [v2.8.0] — 2026-08-11

### Added
* **28-Module Institutional ERP Infrastructure**:
  * Connected all primary institutional modules into the unified AppShell and routing registry:
    * Core: `Dashboard`, `Students`, `Admissions`, `Attendance`, `Academics`, `Timetable`.
    * Academic & Learning: `Examinations`, `Homework`, `Learning (LMS)`, `Library`, `E-Library`.
    * Operations: `Parent Portal`, `Notices`, `Reports`, `Statistics`, `Shortcuts`.
    * Finance & HR: `Fees`, `Salary`, `Scholarships`.
    * Governance: `Security`, `Audit Log`, `Settings`, `License`.
    * Auth: `Login`.
  * Embedded global `VidyaFloww AI` assistant drawer (pending AppShell integration).

### Fixed & Refactored
* **Viewport & Spacing Standardization**:
  * Enforced vertical spacing standard via `VFSection` / `space-y-3` in `@vidyafloww/ui`.
  * Removed nested vertical scrollbars on sub-navigation tabs to establish a single unified vertical scroll container.
  * Standardized KPI stat cards to render exclusively on primary dashboard views.

---

## [v0.1.0] — 2026-07-02

### Added
* Initial monorepo foundation with TurboRepo and pnpm workspaces.
* Backend skeleton: Django 5, Django REST Framework, Celery, Channels, and PostgreSQL/Redis Docker Compose configurations.
* Frontend skeleton: React 19, Vite, TypeScript, and Tailwind CSS.
* Shared packages foundation (`@vidyafloww/ui`, `@vidyafloww/types`, `@vidyafloww/api`, `@vidyafloww/constants`, `@vidyafloww/validation`).
* Project architecture and standards documentation suite (`docs/01-13`).
