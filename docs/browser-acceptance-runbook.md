# Browser Acceptance Runbook (Dev-Only Synthetic Fixture)

This runbook provides step-by-step instructions to seed the isolated, dev-only synthetic dataset (`acceptance-testing-trust`) and verify all 7 canonical role types, multi-school/multi-branch isolation, and core ERP workflows in the browser in both **English (`en`)** and **Hindi (`hi`)**.

> **Safety Guard:** `seed_browser_acceptance` refuses to run when `DEBUG=False` (unless `TESTING=True`) and requires `--dev-password` on the CLI. Never use real credentials or run this command against a production database.

---

## 1. Seed the Isolated Acceptance Dataset

From the repository root (`c:\Users\roshan\vidyamaxx`), run:

```powershell
python apps/backend/manage.py migrate
python apps/backend/manage.py seed_browser_acceptance --dev-password "<your-local-password>"
```

The command is **idempotent** and strictly isolated under tenant `acceptance-testing-trust` (`ACC-NORTH`, `ACC-SOUTH`) so it never collides with `seed_foundation`.

---

## 2. Start Local Dev or Ephemeral HTTPS Staging

### Option A — Ephemeral Local HTTPS Staging (`https://localhost:3443`)

To test over HTTPS with staging cookie/header behavior using an isolated temporary TLS certificate and separate browser profile (without modifying your OS trust store or regular Chrome profile):

```powershell
node scripts/staging-https-bootstrap.mjs --dev-password "<your-local-password>"
```

Open `https://localhost:3443` in the isolated browser session launched by the bootstrap script. Pass `--restricted-plan` to verify module entitlement gating.

### Option B — Standard Local Dev Servers

In two separate terminals from the repository root:

```powershell
# Terminal 1 — Django API (http://127.0.0.1:8000)
python apps/backend/manage.py runserver
```

```powershell
# Terminal 2 — React Web App (http://localhost:5173)
pnpm --filter @vidyafloww/web dev
```

---

## 3. Synthetic Acceptance Accounts (7 Canonical Roles)

All accounts use the password you passed to `--dev-password`.

| Canonical Role (`UserType`) | Email (`@acceptance.vidyafloww.local`) | School / Branch Scope | Primary Purpose |
| :--- | :--- | :--- | :--- |
| `PLATFORM_ADMIN` | `acc.superadmin@acceptance.vidyafloww.local` | Tenant-wide (`acceptance-testing-trust`) | Licensing, Settings, Security, Audit |
| `PLATFORM_EXECUTIVE` | `acc.superexec@acceptance.vidyafloww.local` | Tenant-wide (`acceptance-testing-trust`) | Platform Analytics & Reports |
| `SCHOOL_ADMIN` | `acc.principal@acceptance.vidyafloww.local` | `ACC-NORTH` / `ACC-N-MAIN` | Full School Operations & Accounting |
| `SCHOOL_ADMIN` (Control) | `acc.south.principal@acceptance.vidyafloww.local` | `ACC-SOUTH` / `ACC-S-MAIN` | Cross-School Isolation Verification |
| `SCHOOL_EXECUTIVE` | `acc.exec@acceptance.vidyafloww.local` | `ACC-NORTH` / `ACC-N-MAIN` | School Operations (no Accounting/Payroll) |
| `TEACHER` (Scoped + `SCHOOL_EXECUTIVE`) | `acc.teacher@acceptance.vidyafloww.local` | `ACC-NORTH` / `ACC-N-MAIN` | 3 teaching WorkDivisions (`attendance`, `homework`, `examinations`) on `TEACHER`; switch to secondary `SCHOOL_EXECUTIVE` membership for operational tasks (`library`, `inventory`, `communication`, `fees_finance`) |
| `TEACHER` (Unscoped Control) | `acc.unscoped@acceptance.vidyafloww.local` | `ACC-NORTH` / `ACC-N-MAIN` | Zero WorkDivisions (`403` / route denial check) |
| `STUDENT` | `acc.student@acceptance.vidyafloww.local` | `ACC-NORTH` / `ACC-N-MAIN` (`ACC-STU-101`) | Student Portal, Homework, Online Exams |
| `PARENT` | `acc.parent@acceptance.vidyafloww.local` | `ACC-NORTH` / `ACC-N-MAIN` (linked to `ACC-STU-101`) | Parent Portal, Checkout, Discussions, Consent |

---

## 4. Browser Acceptance Walkthrough

### A. Bilingual Toggle (`EN` / `HI`)
1. On the login screen and after signing in, toggle the language switcher between **English (`EN`)** and **Hindi (`HI`)** in the top header.
2. Confirm sidebar navigation, page headings, table headers, and action buttons render cleanly in both Latin and Devanagari scripts without layout overflow.

### B. Platform Tier (`PLATFORM_ADMIN` & `PLATFORM_EXECUTIVE`)
1. Sign in as `acc.superadmin@acceptance.vidyafloww.local` (`PLATFORM_ADMIN`) and `acc.superexec@acceptance.vidyafloww.local` (`PLATFORM_EXECUTIVE`).
2. Verify access to `/license`, `/settings`, `/security`, `/audit`, `/statistics`, and `/reports`.
3. Confirm school-level clutter (`/homework`, `/library`, `/accounting`) is hidden from navigation and blocked by route guards.

### C. School-Day, Library, Inventory, Question Bank & Accounting (`SCHOOL_ADMIN` / `SCHOOL_EXECUTIVE` / `TEACHER`)
1. Sign in as `acc.principal@acceptance.vidyafloww.local` (`SCHOOL_ADMIN`), repeat teaching division checks (`attendance`, `homework`, `examinations`) as `acc.teacher@acceptance.vidyafloww.local` (`TEACHER`), and verify operational divisions via `acc.exec@acceptance.vidyafloww.local` (`SCHOOL_EXECUTIVE`) or by switching `acc.teacher` to its secondary `SCHOOL_EXECUTIVE` membership.
2. **Admissions (`/admissions`)**: Verify enquiry `ACC-ENQ-001` and pending application `ACC-APP-001` appear under `ACC-N-MAIN`.
3. **Attendance & Homework (`/attendance`, `/homework`)**: Verify `ACC-STU-101` attendance record and active assignment `ACC-HW-001`.
4. **Library (`/library`)**: Verify `ACC-LIB-101`, active overdue `BookLoan` for `ACC-STU-101`, and unpaid `LibraryFine` (`₹25.00`). Test fine settlement / return workflows.
5. **Inventory & Assets (`/operations`)**: Verify consumable `ACC-INV-001` (`40 Units`) and fixed asset `ACC-AST-001`.
6. **Question Bank & Online Exams (`/examinations`, `/online-exams`)**: Verify published cycle `ACC-EXAM-PUB-2026` (with locked mark for `ACC-STU-101`), scheduled cycle `ACC-EXAM-SCH-2026`, `QuestionBankItem`, and `OnlineExam` (`Acceptance Diagnostic Quiz — Class 10`).
7. **Accounting (`/accounting`, `SCHOOL_ADMIN` only)**: Verify all 5 `ChartOfAccount` types (`ACC-1001` through `ACC-5001`), `OPEN` period `Acceptance FY 2026-27`, and balanced journal `ACC-JE-2026-001` (`₹25,000.00` Dr / Cr).

### D. Student (`STUDENT`) & Parent (`PARENT`) Portals, Discussions, Consent & Payment Sandbox
1. Sign in as `acc.student@acceptance.vidyafloww.local` (`STUDENT`):
   - Verify `/attendance`, `/timetable`, `/homework`, `/online-exams`, and `/messages` load `ACC-STU-101` data.
   - Confirm `/students`, `/accounting`, and `/audit` are denied.
2. Sign in as `acc.parent@acceptance.vidyafloww.local` (`PARENT`):
   - **Payment Sandbox / Razorpay Test Checkout (`/finance` or Parent Fee view)**: Locate unpaid invoice `ACC-INV-STU-101` (`due_amount_inr = ₹12,500.00`) for `ACC-STU-101` and run the test checkout flow.
   - **Discussions (`/messages`)**: Create or reply to a family discussion thread.
   - **Messaging & Consent (`/communication` / Notification Preferences)**: Verify `NotificationConsentPreference` defaults (`in_app_enabled=True`, `email_enabled=True`, `sms_enabled=False`, `whatsapp_enabled=False`) and toggle opt-in consent.

### E. Authorization Denials & Multi-Tenant Isolation
1. **Unscoped `TEACHER` (`403` Control)**: Sign in as `acc.unscoped@acceptance.vidyafloww.local` (`TEACHER` with zero `WorkDivision` grants) and verify division-gated routes (`/library`, `/finance`, `/examinations`, `/operations`, `/admissions`) are denied.
2. **Branch Isolation**: While signed in as `acc.principal@acceptance.vidyafloww.local` (`SCHOOL_ADMIN`) on branch `ACC-N-MAIN`, confirm `ACC-N-EAST` control records (`ACC-STU-201`, `ACC-INV-EAST-001`, `ACC-LIB-EAST-101`) do not bleed into `ACC-N-MAIN` queries; switch branch to `ACC-N-EAST` and confirm they appear.
3. **School Isolation**: Sign in as `acc.south.principal@acceptance.vidyafloww.local` (`SCHOOL_ADMIN` for `ACC-SOUTH`) and verify only South Campus records (`ACC-STU-301`, `ACC-INV-SOUTH-001`, `ACC-LIB-SOUTH-101`) are visible—never `ACC-NORTH` records.
