# School ERP module coverage

The table records the baseline after PR 73. The following changes supersede the matching baseline entries. A route alone does not establish production readiness, a deployed subdomain or full equivalence to another product.

## Campus workflow updates

| Area | Implemented | Remaining acceptance work |
| --- | --- | --- |
| Library | Issue, return, overdue filtering, renewals and queued holds against active students | Fines and barcode scanner support |
| Hostel | Bed inventory, vacancy, occupancy constraints, checkout and family room details | Reconcile legacy room records before allocating beds. Verify transfers and boarding fees |
| Transport | Named student passes, stops, releases, capacity checks and family route details | Reconcile existing reservations. Live tracking, trip history and pickup notifications need provider testing |
| Leave | Staff requests, overlapping date checks and principal decisions | Verify leave balances and attendance reconciliation |
| Payroll | Administrator ledger, earnings, deductions, printable payslips and finalization | Validate local payroll rules, exports and external integrations. No bank transfer is initiated |
| Alumni | Graduation, directory and placement outcomes | Consent, engagement, job postings and applications |
| Tasks | Private staff tasks, due dates and completion | Delegation, scheduled notifications and moderated publishing |

Deploy the seven Django migrations before serving these workflows. The new payroll, leave, alumni and tasks hosts require the shared web build, HTTPS, DNS and explicit API origin configuration. Verify authorized and denied accounts across schools and branches before production rollout.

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
| Enquiries, registration and admissions | V F A E | /admissions, admissions approval and enrolment APIs | Track follow-ups, conversion and duplicate handling |
| Student profiles, history, remarks and documents | V F A E | /students, dossier fields, promotion, withdrawal, readmission | Verify custom remarks, file access and longitudinal history |
| Certificates and ID cards | V F | /certificates, templates, issued records and batch printable cards at /id-cards | Add revocation and independent verification |
| Departments, courses, classes and batches | V F A | /academics, sessions, grades, subjects | Add or verify department and year controls, cross-department faculty assignments and NEP versus traditional curricula |
| Calendar, activities and timetable | V F A E | /timetable, substitutions, branch-scoped schedule generation and [events APIs](../apps/backend/modules/events/urls.py) | Publish calendars to families and enforce working days |
| Attendance | V F A E | /attendance, bulk marking and records | Verify session, subject and hourly calculations, threshold alerts and period-level teacher and time history |
| Teacher planning, lessons and digital resources | V E | /teaching, LMS plans, diary, materials and online class sessions | Verify experiential activities, learning outcomes, resource sharing and live class participation |
| Homework and submissions | F A | /homework, assignments and submissions | Verify year targeting, notifications, submission feedback and grade transfer |
| Assessment, gradebook and progress reports | V F A E | /examinations, cycles, locking, marks and family overview | Verify weighted continuous evaluation, semester trends, holistic cards and published results |
| Online exams and question banks | V F E | Timed attempts, answer saving, server-side scoring and result release at /online-exams | Add a standalone question bank, outcome mapping and seating |
| Staff records, leave and payroll | V F A | /teachers, HR staff records, leave requests and decisions | Verify employee self-service, salary runs, deductions, payslips and payroll export |
| Billing, immediate fees, advance payments and collections | V F A E | /finance, invoices, collection, reversals and scholarships | Verify fee schedules, prepayments, reconciliation, refunds and fee imports |
| Accounting and finance connectors | V F | Chart of accounts, balanced journals, ledger, reversal and trial balance at /accounting | Add close periods, statements and Tally, QuickBooks and Paybooks interoperability |
| Online payments | V F A E | Payment orders and webhook routes, /integrations | Verify provider sandbox checkout, failure recovery, reconciliation and refunds |
| News, messages, notifications and parent alerts | V F A E | /communication, circulars, notifications and private family-school messaging at /messages | Verify reminders and SMS, email and WhatsApp delivery with consent and retries |
| Surveys, polls and forms | F E | /surveys, voting, enquiry workflows and a family form designer with validation and CSV response export at /forms | Add public contact forms and verify custom validation coverage |
| Complaints, conduct and wellbeing | V F E | /complaints, grievance, infirmary and counselling APIs | Verify confidential incident histories, interventions, medical follow-up and authorized access |
| Front desk and gate | V F | Operations visitor passes | Verify approvals, pickup authorization, check-out and gate device events |
| Library | V F E | /library, book and copy register, circulation, renewals and holds | Add fines and barcode scanning |
| Residential facilities | V F | /hostel, room allocation register | Verify capacity, bed assignment, transfers, vacancy and checkout |
| Transport | V F E | /transport, route register | Verify stops, riders, capacity, live GPS, pickup alerts and trip history |
| Assets, inventory and purchasing | V F E | /operations, stock and asset APIs, plus purchase orders, receiving and cancellation at /purchasing | Add issue, maintenance and disposal ledgers |
| Alumni and placement | V F | No workflow found | Build consent-based alumni records, engagement, vacancies, applications and placement outcomes |
| Reporting, audit and compliance | V F A E | /reports, /audit, /statistics, analytics filings | Verify custom reports, scoped department exports, accreditation evidence and audit retention |
| Imports, exports and document management | F A | Compliance records and storage API | Verify custom mapping, batch migration, duplicate rejection, export permissions and versioned files |
| Tasks, blogs, discussions and gallery | F E | No unified publishing or task workflow found | Verify assignment, reminders, moderation, media consent and publication controls |
| Public website, branding and embedded applications | F E | Portal themes and web shell | Verify accessible responsive public pages, navigation, search indexing, media, performance and trusted embeds |
| SSO and productivity integrations | F | Local authentication and LMS session records | Verify Google sign-in, Azure identity, Google Docs, Meet and BigBlueButton |
| Attendance hardware | V | Biometric punch endpoint | Verify device provisioning, UHF and barcode readers, replay rejection and offline synchronization |
| Mobile clients | V A E | [Mobile workspace](../apps/mobile) and desktop web | Verify mobile attendance, approvals, transport, welfare, academic records, payments and push delivery |
| AI-assisted school administration | V E | Analytics assistant endpoint | Evaluate actual scheduling, admissions, billing, accounting, transport, inventory, attendance and alumni assistance with approval controls |
| AI teaching and leadership | V E | Lesson and statistics records | Evaluate lesson and content generation, recommendations, personalized paths, grading, originality checks, chatbot accuracy, performance forecasts and conduct analysis |
| Operational safeguards | A E | /security, permission checks and test suites | Verify encryption configuration, availability monitoring, backup retention and a timed restore exercise |

## Release evidence

For each remaining workflow, capture a successful save and reload, validation failure, denial for an unauthorized role, isolation across schools and branches, and the corresponding audit event where applicable. Exercise both interface languages. For integrations, record provider sandbox evidence separately from local simulations. Never attach private school records or credentials to this checklist.
