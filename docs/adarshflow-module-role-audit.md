# AdarshFlow module structure and role audit

Baseline: local `priority` at `271aca5`. This is a direct source and automated-test audit, with no Antigravity delegation and no application or UI changes. The Simption comparison uses the signed-in observations in the [workflow field guide](simption-workflow-field-guide.md). Simption's authenticated server-side policies were not available for comparison.

## Structure comparison

Simption uses **Home or sidebar → module hub → task group → action screen**. Its Attendance hub exposes separate actions for classes, staff, devices, bus, hostel and reports. AdarshFlow uses **sidebar group → module accordion → subview**, often within the same page. A subview can be native to its parent page or can display a separate module through a compatibility mapping.

| Area | Simption organization | AdarshFlow organization |
| --- | --- | --- |
| People and admissions | Student master, registration, enquiries and office actions are distinct panels. | Students groups overview, profiles, classes, promotion, transfer, ID cards and reports. Admissions groups applications, enquiries, form setup, designer and reports. Staff groups registration, salary, reports and role access. |
| Attendance | Student, staff, RFID, bus, hostel and report action panels. | Attendance groups overview, student and staff registers, student and staff leave, reports and parent alerts. Staff leave renders a separate module inside Attendance. |
| Timetable | Period setup, timetable entry and separate teacher/day/class reports. | Timetable nests academic year, yearly calendar, syllabus, class subjects, teacher allocation and load, grid, Auto Build and reports. Calendar, syllabus and Auto Build retain distinct legacy permission paths. |
| Assessments | Main, monthly, weekly tests, result sheets, paper setter and online exams have separate hubs. | Examinations groups configuration, schedule, marks, grading, report cards, analytics and reports. Promotion is a cross-link to Students. Online Exams is distinct. |
| Finance and campus | Multiple fee-purpose panels plus accounting; campus hubs expose action tiles. | Fees groups structure, allocation, collection, refunds and reports. Accounting is separate. Transport, Library and Hostel group related subviews. Operations collects additional school services. |

The design advantage is that AdarshFlow can keep a single presentation for related work. The permission implication is that the parent accordion label, the child screen, and the API authorization are three separate decisions today. [Sidebar](../apps/web/src/layouts/Sidebar.tsx) · [Merged view mapping](../apps/web/src/lib/mergedModuleViews.ts) · [AppShell](../apps/web/src/layouts/AppShell.tsx)

## Seven-role matrix

The UI column describes the **declared route rules**, before school licensing, disabled modules, teacher-module preferences and per-screen controls. The backend column describes representative scope/action rules inspected in code and covered where applicable by the cited suites. A route being visible does not imply edit, approval, export, or access to all records.

| Role | What the UI exposes by default | What backend access depends on |
| --- | --- | --- |
| **Platform Admin** | Platform dashboard, modules, license, settings, security, audit, statistics, reports, and school profile. School workflows are available in the UI when the account also has the appropriate school membership. | Platform-only endpoints distinguish role requirements. License activation and cancellation use admin-only guards. School endpoints resolve a school context and enforce module policy. Same-scope membership combinations affect capabilities. |
| **Platform Executive** | The platform route map is broadly the same as Platform Admin. A visible platform page may contain actions reserved for the Admin. | Platform user endpoints allow executive access where declared; admin-only state changes are separately guarded. The selected school context and action policy still matter for school APIs. |
| **School Admin** | School operations and academics, including Accounting, Scheduler, Alumni, staff action screens and family-facing administration. Platform license/security/audit routes are excluded from the standalone role. | School-scoped management is broad. Some endpoints explicitly require School Admin, including accounting and timetable configuration/mutations. Module entitlement and school policies still apply. |
| **School Executive** | Operational modules include Students, Staff, Admissions, Attendance, Fees, Library, Hostel, Transport, Certificates, Operations, Payroll and Reports. The parent Timetable route and teaching/exams are excluded, while the separately permitted Yearly Calendar can appear inside Timetable. | School operations use school/branch context, role policy and endpoint-specific actions. Delegated class scope applies where implemented. Principal-only timetable writes and accounting remain separately guarded. |
| **Teacher** | Students, Attendance, Timetable, Academics, Teaching, Homework, Exams, Online Exams, Leave, Tasks, Communication, Complaints, Surveys and Reports, subject to teacher-module preferences. Operational modules normally require an additional Executive membership. | Staff responsibilities can require a division, action, submodule and scope. Attendance returns row-level marking capability. Teacher timetable reads use the teacher's schedule, with timetable mutation reserved to School Admin. An allowed page may still contain ungranted operations. |
| **Student** | Personal and classroom routes include Attendance, Timetable, Calendar, Academics, Homework, Online Exams, Forms, Messages, Complaints and Surveys. No institutional Students directory, payroll or accounting route. | Family endpoints handle self records separately from institutional work divisions. Existing attendance and timetable tests check self-scope and institutional denial. Student-specific actions such as exam attempts depend on the endpoint and eligibility. |
| **Parent** | Attendance, Timetable, Calendar, Homework, Forms, Messages, Complaints and Surveys. No institutional Students directory, Online Exams route, or accounting route. | Family endpoints resolve linked pupils. Tests cover linked attendance and timetable scope. Family mutations are limited to purpose-built endpoints such as eligible form/leave flows; ordinary staff actions remain separately authorized. |

An additional **Demo** role is explicit in the web route map and allowed on all declared routes. Keep its rules and test fixtures separate from normal school or family memberships.

[Route policy](../packages/constants/src/roles.ts) · [Backend role and scope policy](../apps/backend/common/permissions/__init__.py) · [Platform and school settings](../apps/backend/core/organizations/views.py)

### How policy is evaluated

1. The frontend derives effective roles from the active membership and eligible related memberships. Sidebar and AppShell each evaluate role access, school disabled modules and teacher-module preferences. Some screens then narrow their own controls.
2. The backend resolves the authenticated membership, school and branch and checks entitlement. API prefixes are mapped to a module, with specialized prefixes checked before shared ones.
3. Endpoint permissions apply role or work-division/action rules. The shared work-division permission defaults to an HTTP-method-to-action mapping unless an explicit action is declared. Teachers can also have assignments limited by time, branch, grade, section, subject, student and submodule.
4. Querysets and services apply resource scope. Attendance, timetable, admissions, students and accounting use different endpoint-specific layers, so role access must be verified alongside row isolation and the operation being performed.

[Role rules](../packages/constants/src/roles.ts) · [School entitlement mapping](../apps/backend/core/organizations/entitlements.py) · [Attendance views](../apps/backend/modules/attendance/views.py) · [Timetable views](../apps/backend/modules/timetable/views.py) · [Admissions views](../apps/backend/modules/admissions/views.py) · [Accounting views](../apps/backend/modules/accounting/views.py)

## What needs fixing

| Priority | Finding or verification gap | Fix while keeping the current UI |
| --- | --- | --- |
| High | **Family Attendance and Timetable children inherit broader parent route allowlists.** The Sidebar checks the parent route for ordinary query subviews. Attendance has a separate family rendering path and Timetable forces a scoped grid, so menu affordances for staff or school-management subviews can resolve to a different family screen. This is a UI policy mismatch; the reviewed backend scope checks remain separate. | Give each child a capability. Show the existing personal attendance and linked-class timetable views for student/parent, plus explicitly permitted shared calendar. Hide non-applicable child links and make the route resolve the same capability. |
| High | **Admissions Enquiries has inconsistent module resolution.** Its sidebar child uses the `enquiries` entitlement. The Admissions route treats it as an internal subview, and the generic shell resolves the parent `admissions` unless a merged mapping exists. The API maps Enquiries separately. | Define one descriptor for the Enquiries subview and use it in menu, page access, quick actions and backend entitlement tests. Cover opposite license combinations independently. |
| High | **Report Cards has a frontend/backend entitlement split.** The child and merged page identify `report-cards`, while the backend report-card endpoint currently falls under the general exams prefix. | Decide whether Report Cards is independent or inherits Examinations, then map the same identifier in all layers and cover both enabled/disabled combinations with a defensive contract test. |
| High | **Page access and sensitive operations use different policy mechanisms.** For example, the Timetable route uses role-based edit controls; the backend has an explicit School Admin guard. Admissions and other modules also use work-division actions and school policy overrides. | Provide API-derived capabilities to the existing action buttons and drawers for approve, mark, export and edit. Keep the backend authoritative. Add standard deny and non-mutation assertions for each sensitive action. |
| High | **Delegated class scope needs consistency across all access paths.** Existing tests cover selected school-day, attendance, timetable and delegation cases. There is no tested contract here for every dashboard, child view, detail, export and batch action with the same delegated scope. | For each delegated division, define one scoped selector and verify list/count/detail/export/bulk views use it with synthetic data. Repeat for standalone and combined memberships. |
| Medium | **Default handling for unmapped route paths is permissive in the frontend helper.** This is a maintenance issue for future registered protected screens. It does not establish that an existing protected server endpoint is accessible. | Explicitly register protected pages and child views; make the protected-shell default restrictive, with dedicated public/compatibility entries. Add a route-tree coverage test. |
| Medium | **Quick actions and command navigation do not all use the same child lookup as Sidebar and AppShell.** CommandPalette calls the route-role helper, while QuickActions has its own module checks. | Share the same capability/entitlement lookup for sidebar, direct navigation, search, dashboard shortcuts and legacy aliases. Preserve the existing controls and styling. |
| Medium | **Platform Admin and Executive share much of the visible platform navigation, even where API writes differ.** | Keep the same navigation but render view-only controls wherever the current actor cannot activate a license, cancel a subscription or make another admin-only change. |
| Medium | **Report and drill-down parity with Simption is incomplete.** AdarshFlow Attendance Reports routes to staff absences. Missing or unverified counterparts include a school-level not-submitted queue, device-punch reconciliation, bus/hostel registers, and clearer operator-specific report scopes. | Add those capabilities within the current Attendance accordion, only for the correct roles. Reuse the existing report table, filters and drawers. |

### Suggested implementation order

1. Establish a shared child-view descriptor for role, entitlement, required action and record scope. Start with Attendance, Admissions, Timetable and Report Cards.
2. Make Sidebar, AppShell, command navigation and screen controls consume the descriptor. Preserve layout, labels, routes and visual style where the policy permits.
3. Confirm the backend matches that descriptor through ordinary allowed/denied functional tests, including separate student and parent records, delegated sections, and licensed children.
4. Run a browser acceptance matrix after the changes using all seven roles. Include mixed memberships, one restricted school plan, and read, save, reload, export and expected permission-denial workflows.

## Verification

- Frontend: **17 passed** across `school_day_acceptance.test.ts`, `mergedModuleViews.test.ts` and `browser_acceptance_checklist.test.ts`. These exercised route and store policy, not a new browser session.
- Backend: **14 passed** across `test_school_day_acceptance.py`, `test_p0_attendance_leave_absence.py`, `test_p0_academics_timetable_exams_accounting.py` and `test_delegation_scoping.py`, using local test settings.
- The mismatch list distinguishes source observations from gaps needing verification. No live production role accounts or unrelated school records were used.
