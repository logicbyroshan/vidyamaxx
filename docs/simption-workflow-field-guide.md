# Simption School Software workflow field guide

## Evidence and scope

This guide describes Simption as seen in the existing signed-in Chrome demo. It covers all 60 visible module routes. **57 showed readable menus.** Representative input forms, filters, and list columns were inspected in a second, smaller browser pass. No demo record, setting, permission, credential, or financial transaction was changed. A date-based RFID report action was attempted, but no result rows were verified.

Each entry uses one of three evidence labels:

- **Screen** means an underlying form, filter or list was inspected. The inputs listed are examples observed on that screen.
- **Menu** means the named screens and actions were visible. The sequence is an operator path inferred from those labels. Exact fields, required-field rules, and save results still need confirmation.
- **Unverified** means the route opened without readable panel content.

The signed-in account was a broad school-office demo. I did not sign in as other roles or change the current user's access. This guide omits demo records, credentials, session URLs, and personal identifiers. [Simption's public module directory](https://simption.com/school-software-plans)

## How the interface is organized

1. **School context.** The shell shows session, shift, medium and font controls, plus service and messaging status. Confirm the academic session and shift before opening a register or report.
2. **Navigation.** The Home screen is a grid of colored module tiles. The sidebar exposes the same module routes. The workspace also shows Home, Back, Forward, breadcrumbs, recent panel tabs and a panel picker.
3. **Task panels.** Large modules open another grid of actions. Attendance separates student, staff, device, bus and hostel tasks. Finance separates cashier, dues, arrears, reports and accounting. Most screens expose one operation with a name such as Add, List, Fill, Report or Download.
4. **Registers.** The recurring workflow is **choose filters → Get List or View → work on the loaded table**. Registers commonly expose sortable headings, search, entries-per-page controls and row actions. On Hostel Rooms and Transport Routes, the entry form appears above the existing list.
5. **Reports.** Filter panels come first. Fee collection also exposes report groupings and column choices. A separate reporting action often exists for each time period or grouping, such as teacher-wise timetable or monthly day-wise attendance.

## User viewpoints

These are roles or audiences visible in screens and menus, with likely entry points. They are not a verified permission matrix.

| Viewpoint | Work surfaced in this session | What remains unverified |
| --- | --- | --- |
| School administrator or principal | Principal Desk aggregates attendance, admissions, tests and financial summaries. School Info, Session Management, User Right and Backup & Security are distinct admin areas. | Which actions are exclusive to a principal and which require further approval. |
| Admissions and front office | Enquiry creation and call history, student registration, visitor passes, department contacts and record downloads. | Access limits by school, shift, or role, and whether a visitor pass is printable immediately after save. |
| Teacher and academic office | Student attendance, homework/classwork, subject-wise marks, timetable reports, question banks and learning resources. Staff/teacher app settings have separate entries. | Actual teacher login, assigned-class visibility, approval requirements and accessible exports. |
| Cashier and accountant | Quick Fees Pay begins with a counter selector; fee verification has a separate admin label. Accounting has vouchers, approvals and reconciliation panels. | Cashier versus accountant permission enforcement, cash settlement, and who can authorize a refund. |
| HR and payroll | Staff records and letters, staff attendance, duty rules, leave balances, salary advances, loans and bulk generation. | Which attendance rules actually affect pay and which staff can authorize payment. |
| Librarian, transport and hostel staff | Dedicated card and loan lists, routes and stops, bed assignments, and bus/hostel attendance. | Real scoped logins, device behavior, borrowing limits and payment permissions. |
| Student and parent | The office can configure student app rights, alerts and blocking. Homework, classwork, marks and attendance offer messaging actions. | Native app UX, parent-versus-student views, and whether each account can only see linked records. |
| Delegated users and attendance operators | User List had designation, time restriction and Access Control columns. A separate Attendance App User panel is visible. | Actual permission rules, denied-action behavior, and separate operator sign-in. |

## Observed workflows with form and report detail

| Screen | Visible controls and operator sequence |
| --- | --- |
| **Student Attendance Fill** | Attendance → Student Attendance Fill → choose **Class, Section and Date** → **Fill Attendance** or **View Attendance** → Attendance Detail. Extra selectors were visible but their labels were not clear in the captured state. No attendance submission was made. |
| **Not Marked Student List** | Attendance → Not Marked Student List → **Class, Section, Date** and additional selectors → Attendance Detail. The report is a separate entry point from the daily register. A cross-class completeness summary was not verified. |
| **Student Attendance Monthly Daywise** | Attendance → Student Attendance Monthly Daywise → **Class, Section, Month** and additional selectors → **Get List**. Output rows and export options were not tested. |
| **Staff Attendance Rules** | Attendance → Attendance Rules Setting → General Settings includes **Time-wise Deduction** and a **Save Settings** action. The slab editor exposes **From Minute** and **To Minute**. Its searchable table has **Applies To, From, To, Deduction %, Label, Edit, Delete**. This establishes the configuration UI, not the payroll result. |
| **RFID Machine Data** | Attendance → Data Received From RFID Machine → **Date** → **View Data** → Attendance Detail. No report rows were verified. School Info separately exposes machine lists and sync actions. |
| **New Enquiry** | Enquiry → New Enquiry → student name, father and mother names, date of birth, occupations, gender, and further selectors/contact fields → **Submit**. Call history and enquiry download are separate menu actions. |
| **Student Registration** | Student Management → Registration → Personal Details. Visible inputs included date, class, section, student and guardian names, gender, date of birth, age calculation date, communication numbers and email, identity fields and existing/new student status. The panel also displayed computed age fields. Registration, Admission List, Photo & Document Update and Class Info Update are separate actions. |
| **Quick Fees Pay** | Fees → Quick Fees Pay → **Select Counter** → **Submit**. Only the counter selection step was inspected. Student lookup, amount entry, tender selection and receipt issuance were not run. |
| **Complete Collection Report** | Fees Reports → Complete Collection Report → **Class, Section, dates, Payment Status, Status** and other selectors → **Get List**. Visible output choices include payment mode, identifiers, payment/account information, received and verified fields, date-wise, month-wise, payment-mode-wise and student-wise views, and total collection. |
| **Bulk Salary Generate** | Payroll → Bulk Salary → **From Date, To Date**, plus three selectors → **Get List**. Bulk Salary Pay and Salary Paid List are separate actions. No payroll was generated or paid. |
| **Subject-wise Marks** | Examination → Fill Marks (SubjectWise) → **Class, Section, Subject** and one more selector → **Get List**. Related panels cover admit cards, exam attendance, marksheet printing and sending marks. No mark was entered. |
| **Timetable Add** | Time Table → Time Table Add → **Class, Section** → **Get List** → Time Table Detail. Class Period setup and teacher/class/day reports are separate. The timetable grid was not edited. |
| **Library Book Issue List** | Library → Book Issue → **Add More** or use the loan register. Columns include book, card holder type/ID, card number, issue date, renewal date, expected return and actual return. Row actions are **Edit, Renew, Return, Delete**. No loan was changed. |
| **Hostel Rooms** | Hostel → Room Details → **Hostel, Room Category** and room controls → **Submit Details**. The list immediately below shows **Hostel, Room No, Bed Type, Floor, Facilities, Attached Washroom, Category** and row actions. |
| **Transport Route Add** | Bus Management → Add Routes → **Route Name, Route Description** → **Submit**. The searchable list below shows the route and description. Stop creation, stop-to-route assignment, bus assignment and student assignment are separate linked tasks. |
| **Visitor Pass** | Front Office → Entry Pass Visitor → selectors and text fields, **Date, Time, Reason for Entry** → **Submit**. I inspected the form and left it empty. The visitor pass list is separate. |
| **Session Copy Student** | Session Management → Copy Student → **source session, class, section and fee category**, then matching destination controls → **Get List**. This is a selection/preview step; no record was copied. |
| **Government Mapping List** | Government Requirement → Mapping List → **Class, Section** and another selector → **Get List**. Visible column choices include gender, date of birth, category, religion, caste, blood group, contacts and new/existing status. No data was exported or submitted. |
| **User Directory** | User Right → User List → search, sort and page a register showing **name, designation, time restriction and time window**, with edit/access actions. I did not open or change another user's access or capture record values. |
| **Login History** | Backup & Security → Login Details → searchable, sortable table with **user, login date, login time, IP and location** fields. No login rows were copied. |

## All 60 module workflows

The steps below are the principal routes surfaced by the operator interface. They describe screen navigation and intended actions. They do not assert that a transaction would save, a report would return records, or an integration would deliver.

| # | Module | Evidence | Operator path, inputs and outputs |
| --- | --- | --- | --- |
| 1 | Student Management | Screen | Register a pupil with session/class, identity and guardian data → review registration/admission lists → manage documents or class changes → use promotion, leaving or student-strength reports. RFID/face assignment, QR, roll-number generation and sibling mapping are separate actions. |
| 2 | Attendance Management | Screen | Choose register type (student, staff, RFID, bus or hostel) → filter by available context and date → fill or view → open unmarked, graph, daily, monthly or annual reports. Staff duty time and deduction slabs have separate editors. |
| 3 | Staff Management | Menu | Add employee → verify Employee List or Dropped List → update profile, photo/documents or salary information → use RFID/face/QR assignment, attendance register or letter panels. Visible letters include offer, joining, experience and appreciation. |
| 4 | Payroll Management | Screen | Set salary information → record advance/loan/repayment if applicable → open Salary Generate or Bulk Salary → filter dates and load candidates → separate Pay/Bulk Pay → check Paid List and Salary List Download. |
| 5 | Fees | Screen | Configure counters, categories, heads and discounts → select counter in Quick Fees Pay or open regular Fees Pay → use paid/pending/verification panels → choose refund, demand note, online status, challan or post-dated cheque as needed. |
| 6 | Fees Transport | Menu | Open transport fee payment → review student or installment lists → use pending/admin verification or refund list → inspect transport dues and discount/demand-note actions. |
| 7 | Fees Combine | Menu | Open Combine Fees Pay or Combined Challan → review paid/challan lists → reconcile with the combined collection report. Tender and allocation fields were not inspected. |
| 8 | Fees Hostel | Menu | Set hostel fee heads and room category → apply student discount if needed → pay → review pending/verification or hostel demand note. |
| 9 | Fees Other | Menu | Choose registration, admission, transfer-certificate or other fees → use the corresponding entry and list. Exact charge fields and receipt behavior are unverified. |
| 10 | Fees Reports | Screen | Choose complete collection, dues, balance or related report → set class/section/date/status filters → select output columns and date/month/mode/student grouping → Get List. Discount, scholarship and previous-fee reports have separate panels. |
| 11 | Dues Management & SMS | Menu | Choose complete, transport, previous-fee or class-wise dues → use due-date, print, SMS or WhatsApp variants. Sending and delivery were not tested. |
| 12 | Fees Previous | Menu | Add earlier-year school or transport fees → check list → open previous-fee payment → review paid, due and collection registers. |
| 13 | Account Management | Menu | Set chart of accounts, vendor/donor and tax masters → choose payment/receipt/contra/journal voucher or vendor invoice → inspect approvals, ledger, trial balance, P&L and balance sheet → use cheque, reconciliation and period-close panels. |
| 14 | Front Office | Screen | Choose visitor/student/staff gate pass → enter visit context, date/time and reason → review relevant pass list. Call management, contacts and school documents are separate. |
| 15 | ID Card Management | Menu | Choose student, guardian, staff, hostel or bus card → use the matching generator; Badge Print is separate. No print run was performed. |
| 16 | Text and WhatsApp SMS | Menu | Choose holiday/birthday SMS, app message, student WhatsApp or staff WhatsApp → use delivery and Meta delivery reports. Message composition fields and provider outcomes were not verified. |
| 17 | Enquiry | Screen | Enter candidate and guardian details → submit enquiry → follow up through call management/history → inspect enquiry list/download. Conversion to a registered student was not tested. |
| 18 | Examination | Screen | Set exam type/info, exam syllabus and rooms → generate admit cards → record exam attendance or load class/section/subject for marks → print marksheet or use Send Marks. |
| 19 | Examination Monthly | Menu | Use the separate monthly examination hub → set exam information and attendance → fill marks → use monthly marksheet or send-marks actions. |
| 20 | Weekly/Surprise Test | Menu | Add a test → open test list and Fill Marks → use marks download, teacher-wise, student-wise or test-wise report. |
| 21 | Examination Result Sheet | Menu | Open the class-wise result hub → choose the appropriate grade's result sheet. Exact output columns and print format were not checked. |
| 22 | Certificate Management | Menu | Choose transfer, character, study, fee, birth or event certificate → open its Form → use corresponding List for review. Document layouts and issuance requirements remain unverified. |
| 23 | Donation & Scholarship | Menu | Add donor or donation → define scholarship or link a student → use donor, donation or scholarship list/download. |
| 24 | Time Table | Screen | Configure Class Period → Time Table Add → choose class and section → Get List → use class-wise, teacher-wise, day-wise or teacher-by-day reports. |
| 25 | Penalty & Caution Money | Menu | Choose penalty form and check outstanding penalties, or add a caution deposit → review deposit list → use refund action and refund list. |
| 26 | Principal Desk | Menu | Review admissions, fees, monthly income/expense graphs, birthdays, tests and attendance in a single dashboard. Independent role sign-in was not verified. |
| 27 | Student Info | Menu | Open the separate Student Info panel for record lookup. Its detail-level field list was not captured. |
| 28 | Homework | Menu | Open Homework Add → list assigned work → use Teacherwise Homework Report or Send WhatsApp Homework. |
| 29 | Classwork | Menu | Open Classwork Add → check Classwork List → optional WhatsApp action. |
| 30 | Bus Management | Screen | Create route with name/description → add stop and assign to route → assign bus, driver and students → use route/stop/bus/class reports and bus documents. |
| 31 | Library Management | Screen | Set subject/publication/type/rack/vendor → add book → issue card → issue title → review due dates → renew or return → use returned list or catalog download. |
| 32 | Hostel Management | Screen | Set hostel and room category → enter room details → check availability → allocate or mark student left → use staff, hostel expenses, mess categories/routine/menu/fees and hostel reports. |
| 33 | Events & Sports Management | Menu | Choose event or sports track → create event/activity → add participants → record expenses → use participant lists or reports. |
| 34 | Government Requirement | Screen | Filter by class/section → view mapped student data and choose relevant fields → use the separate Mapping Data Update action if authorized. External submission was not tested. |
| 35 | Gallery | Menu | Choose Photo Gallery or Video Gallery. Upload forms and publication visibility were not verified. |
| 36 | School Calendar | Menu | Add holiday, event or parent–teacher meeting → inspect Meeting List → use holiday, event or academic calendar download. |
| 37 | Session Management | Screen | Create or set default session → select source/destination for student copy → Get List → use distinct copy panels for staff, subjects, exam types and fee setup. Nothing was copied. |
| 38 | Stock Management | Menu | Set vendors/items/categories → record purchase → review purchase/payment lists → use item sale or class-wise sale → reconcile dues/payment, return or destroyed stock. |
| 39 | Assets Management | Menu | Set category/store → record purchase → review asset list → assign custody → inspect assignment list, destroyed assets and asset report. |
| 40 | Reminder Management | Menu | Add reminder or to-do → review lists/Task Management → use Goal Add. Delivery and recurrence controls were not inspected. |
| 41 | Exam Paper Setter | Menu | Add paper/questions or manage chapters → use Paper Set → review Paper List/Result. The dashboard also advertises a separate AI generator; it was not run. |
| 42 | Leave Management | Menu | Choose Student Leave or Staff Leave → use corresponding list → staff balance appears in two separate panels. Approval/deny steps were not verified. |
| 43 | Student Activity | Menu | Add activity → review Student Activity List. Participant fields and reporting were not inspected. |
| 44 | Complaint Management | Menu | Open staff/student complaint, query or feedback list → use student complaint, feedback and notice forms → separate performance month, parameter and marks actions. |
| 45 | Study Material | Menu | Add material → review list. File types, access rules and mobile display were not checked. |
| 46 | Android App | Menu | Configure student and teacher app rights → use app alerts/posters or student app blocking as authorized. Credential-management actions were visible and left untouched. |
| 47 | Video Lecture | Menu | Open Video Lecture Add → review lecture list. Hosting, upload limits and playback were untested. |
| 48 | Notification | Menu | Open Notification Add → review Notification List. Recipient filtering and delivery behavior were unverified. |
| 49 | Online Exam | Menu | Create paper → add or select questions and chapters → set paper → review questions/results. Student attempt and grading were not exercised. |
| 50 | Live Class | Menu | Schedule from Add Live Class → review Live Class List. Provider linking, joining and recording were not tested. |
| 51 | Recycle Bin | Menu | Choose discarded registration, admission or staff list. Restore controls themselves and recovery outcome were not tested. |
| 52 | Student Name Slip | Menu | Open Student Name Slip Generate. Exact selection fields and output layout were unverified. |
| 53 | Software Backup & Security | Screen | Inspect Login Details for audit context. Separate actions list backup, security code, IP/location/time restrictions and OTP. I did not run a backup or change access settings. |
| 54 | Download Management | Menu | Choose student/staff lists, birthday lists, documents, main fee structure or medical fitness export. No file or personal data was downloaded. |
| 55 | User Right | Screen | Add user or open User List → inspect designation and time restriction information → authorized operators can use Access Control. Attendance App User Add/List is separate. No access was changed. |
| 56 | School Info | Menu | Set school information and masters for house, class, section, stream, subject, designation and leave type → device list, machine data, sync and RFID card setup appear in their own group. |
| 57 | Software Setting | Menu | Choose dashboard type, panel visibility/arrangement, fees, banner, chatbot or automatic absence configuration. No setting was saved. |
| 58 | Software Training Videos | Unverified | Route opened without readable content. Video topics and access were not established. |
| 59 | Software Support | Unverified | Route opened without readable content. Ticket, chat and SLA workflows were not established. |
| 60 | Website Management | Unverified | Route opened without readable content. Site editor, pages, publication and permissions were not established. |

## Reports by operating question

| Question | Report paths seen in the demo |
| --- | --- |
| Who has not submitted or been marked today? | Not Marked Student List, daily class-wise attendance, section graphs. |
| How does attendance vary across the month? | Student monthly day-wise and monthly with time, student-wise and annual figures, staff monthly with time and annual views. |
| Is device data reaching the office? | RFID Machine Data by date, student/staff machine attendance lists, School Info machine and sync menus. |
| Which money was received, verified or remains due? | Complete Collection filter, date/month/mode/student grouping, dues and balances, previous-year collection, discount and scholarship reports. |
| Do fee totals reconcile with the accounts? | Voucher lists and approvals, day book, trial balance, ledger, bank/cheque and reconciliation sections, financial statements. A reconciliation was not run. |
| What is due for the next school day? | Teacher-wise/day-wise/class-wise timetables, holidays/events/PTMs, homework/classwork and attendance reports. |
| Where are pupils, books and assets assigned? | Bus routes/stops and student lists, hostel availability and student list, library due/return registers, asset assignment and destroyed-asset lists. |
| What can be printed or exported? | Result sheets and marksheets, fee collection and dues, attendance registers, timetable reports, academic calendar, student/staff lists, documents, certificates, ID cards and name slips. Individual formats remain unverified unless described in the observed screens above. |

## Architecture and permissions review

### What the browser establishes

The authenticated workspace uses a shared `main.php` entry page. Visible navigation links call a JavaScript content loader in the form `get_content('module/action')`. The URL fragment follows that route when a panel is opened. The header, session/shift context, left navigation, quick picker, breadcrumbs and recent-panel tabs remain the common frame. This supports a PHP-entry, JavaScript-driven workspace interpretation. The browser evidence does not identify the private PHP controllers, database, framework, persistence layer, deployment topology, or source tree.

The hierarchy usually has three levels:

1. **Module** — a route such as `attendance_management/attendance_management`, linked from both Home and the sidebar.
2. **Task group** — a section heading within the module, such as Student Attendance, Staff Attendance, RFID or Reports. These headings organize the menu. A heading is not evidence of its own application or permission boundary.
3. **Action panel** — a specific screen such as `attendance_management/student_attendance_fill`, `attendance_management/student_attendance_not_mark`, or `attendance_management/report_student_attendance_monthly`. The screen can be a filter plus register, a form plus list, a configuration table, or a report.

| Module | Distinct action links observed | How it is stacked |
| --- | ---: | --- |
| Attendance Management | 39 | Student and staff entry, duty timing and rules, device inbox, reports, bus and hostel attendance. Two graph tiles lead to distinct overall and section-wise screens. |
| Fees | 30 | Counter collection, verification, refunds, online/challan/cheque paths, discount and fee setup. Transport, hostel, prior-year and combined fees also have their own top-level panels. |
| Account Management | 36 | Masters → transactions/vouchers → pending approvals → reports → bank/cheque → controls and compliance. |
| School Info | 23 | School/HR masters → classes and sections → subjects → machine setup/data sync → RFID cards. Attendance uses separate operator-facing entry and reporting screens for those devices. |
| Session Management | 20 | Create/default session → roster and subject copy → exam setup copy → fee setup copy. Copy Student asks for source and destination context before loading the candidate list. |
| User Right | 6 | User creation/list/download and a separate Attendance App User area. User List presents per-row access management. |
| Backup & Security | 11 | Login history, complete backup, code and OTP login, IP/location/time controls, and a login-stop setting. |
| Software Setting | 8 | Dashboard type, visibility and arrangement, fees, chatbot, banner and automatic absence. |

Counts are unique internal navigation targets exposed on the sampled page, excluding common navigation. They are screen counts, not counts of backend endpoints, independent services, or permissions.

### How access is presented

| Layer | Observed evidence | What remains unknown |
| --- | --- | --- |
| Accounts | **User Right → User List** shows designation, time restriction/start/end, edit and per-user Access Control. **Attendance App User Add** begins by selecting a user. | How an account becomes an attendance operator, how designations map to rights, effective access with overlapping roles, and default rights for new accounts. |
| Menu visibility | **Software Setting → Dashboard Panel Hide/Show** has a list of panel names and visibility controls. | Whether visibility is per user or school, and how it combines with account rights and licensed modules. A hidden tile does not establish that the corresponding records or operations are denied. |
| Module and action rights | The product describes configuring what roles can see, add, edit and delete. The demo exposes action-level UI, including an explicitly admin-labeled fee verification step. | The exact role/action matrix, who can grant rights, whether the server enforces each action, and whether export, bulk and background operations use the same rules. |
| Login controls | The IP protection screen shows a status control and managed address list. A dedicated Time Restriction page plus location and OTP options are visible. Login history has account, date/time, IP and location columns. | Which options are enabled on a given deployment, when existing sessions are checked, and password storage, session expiry, revoke/logout and OTP enforcement. |
| Record scope | Session, class and section selectors are present in student attendance, marks, timetable and reports. The audit used one broad office demo account. | Whether teacher, parent, student, or school accounts are limited by server checks to their assigned records. Filters alone are not evidence of authorization. |
| Audit and recovery | Login Details, accounting Audit Log, recycle-bin lists and a complete database backup entry point are visible. | Audit completeness and retention, whether logs can be modified, backup encryption/access controls and actual restore behavior. |

The permission screen for editing another user and every policy modification were left untouched. I did not inspect credentials or inspect the private backend. The vendor also says security arrangements depend on hosting and backup choices. [Simption FAQ](https://simption.com/faq)

### Safety assessment and evidence to request

The demo shows a **substantial administrative control surface**. It does not establish that the controls are enforced consistently. The strongest next evidence would be a vendor-provided permission matrix and a supervised demonstration using separate synthetic accounts.

- **Role and record scope:** Ask for a principal, finance operator, teacher, student and parent view of the same synthetic school. Demonstrate normal allowed and denied screens, branch/class scope and the parent-to-child view. Include lists, details, reports and exports.
- **Sensitive operations:** Ask a vendor operator to demonstrate the separation of fee entry, verification and refunds, and of payroll generation and payment. Confirm which actor and time are captured in the audit history.
- **Login and revocation:** Ask the vendor to demonstrate configured OTP, restricted login hours and the behavior after account access is removed, using a separate demo account and an agreed test setup.
- **Export and recovery:** Ask for evidence on who can export pupil/staff documents, who can create backups, retention and encryption settings, and a restore demonstration in a disposable environment.
- **Private architecture:** Request a vendor security or architecture statement describing hosting, data isolation, backups, support access and update policy. The browser cannot answer these questions from route names or UI labels.

