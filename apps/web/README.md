# @vidyafloww/web

React 19 + TypeScript web command portal for **VidyaFloww — Enterprise School Management Platform**.

## Tech Stack

- **React 19** + **TypeScript 5.6+**
- **Vite 5.4** — Build tool and dev server (`localhost:3000`, proxies `/api` and `/ws` to `:8000`)
- **TanStack Router** — Type-safe file-based routing (`src/routes/`)
- **TanStack Query 5** + **Zustand 5** — Server state and persistent UI preferences
- **Tailwind CSS 3.4** + **`@vidyafloww/ui`** — Dark-mode geometric design system

## Active Routes (`src/routes/`)

- `/` & `/dashboard` — Executive KPI slider, configurable quick actions, live notifications & audit feed
- `/students` — Student directory, 360° profiles, custom dossier fields, certificate modals
- `/academics` — Classes, sections, subjects, curriculum milestones
- `/timetable` — Weekly period schedule grid, substitutions, faculty & room load
- `/attendance` — Daily roll call, biometric records, leave approvals
- `/teachers` — Faculty directory, workload, class allocations
- `/teaching` — Lesson planner, AI-assisted lesson generation, daily schedule
- `/homework` — Rich-text assignment composer and submission review
- `/operations` — 8-tab campus operations & welfare hub (Inventory, Assets, Visitors, Events, Activities, Health, Counselling, Documents)
- `/complaints` — Grievance redressal queue and SLA tracking
- `/surveys` — Institutional polls and satisfaction analytics
- `/statistics` — Institutional BI telemetry across departments
- `/reports` — Report builder and CSV/JSON/HTML export suite
- `/settings` — School branding, logo, and campus management
- `/security` — Role matrix, perimeter policies, scoped staff responsibilities
- `/audit` — System audit log viewer and CSV export
- `/license` — Subscription status, billing method, and invoices
- `/shortcuts` — Dashboard quick action configurator
- `/login` — Authentication, registration, OTP, and recovery flows

## Development

```bash
pnpm --filter @vidyafloww/web dev
pnpm --filter @vidyafloww/web type-check
pnpm --filter @vidyafloww/web lint
pnpm --filter @vidyafloww/web test
pnpm --filter @vidyafloww/web build
```
