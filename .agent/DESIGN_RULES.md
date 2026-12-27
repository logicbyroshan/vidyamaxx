# VidyaFloww SaaS UI Design Rules

Permanent UI engineering rules derived from open-source SaaS design systems (`carbon-design-system/carbon`, `atlassian/atlassian-frontend-monorepo`, `shopify/polaris`, `shadcn-ui/ui`, and agent UI rulesets `jakubkrehel/skills` & `bergside/awesome-design-skills`), tailored to VidyaFloww's sharp geometric design system.

---

## 1. Spacing Scale & Proximity Math (4px / 8px Grid)

Use strict multiples of **4px** (micro) and **8px** (structural) — avoid arbitrary odd values (`5px`, `7px`, `13px`, `15px`):

| Token | Value | Tailwind | Usage |
| :--- | :---: | :--- | :--- |
| `--space-1` | `4px` | `1` | Tight icon-to-label gap, label-to-input margin (`mb-1`), badge gap |
| `--space-2` | `8px` | `2` | Dense toolbar/tile gaps, compact card row gaps, tab bar padding |
| `--space-3` | `12px` | `3` | Default page padding (`p-3`), section gap (`space-y-3`), card body padding (`p-3`) |
| `--space-4` | `16px` | `4` | Comfortable modal/form section separation, wide-screen grid gutters |
| `--space-6` | `24px` | `6` | Empty-state breathing room & major document print margins |

**Law of Proximity Formula:**
$$\text{gap}_{\text{inner}} \le \text{padding}_{\text{container}} \le \text{gap}_{\text{outer}}$$
- Related items inside a block (e.g. title + value): `2px–4px` (`gap-0.5` / `gap-1`).
- Items inside a card/grid (e.g. Quick Action tiles): `8px` (`gap-2`), container padding `8px`–`12px` (`p-2` / `p-3`).
- Distinct sibling cards/sections: `8px–12px` (`gap-2` / `gap-3` / `space-y-3`).
- Never make inner padding larger than the outer section gap.

---

## 2. Surface Nesting Limit (Max 2 Levels)

**Never build 3-level box-in-box-in-box UIs.**

| Level | Surface | Allowed Styling |
| :---: | :--- | :--- |
| **0** | Page Canvas (`VFPageContainer`) | `bg-background` — no border |
| **1** | Section Surface (`VFCard`, `VFPageToolbar`, `VFTable`) | `bg-card border border-border rounded-[4px]` |
| **2** | Items inside Level 1 | Use **whitespace or `divide-y divide-border` / subtle `bg-muted/40`** — avoid adding a second heavy outer border + nested shadow |

- **Tables inside Cards:** Do **not** wrap a bordered `<VFTable>` inside a padded `<VFCard>` (`p-3`). Use `bodyClassName="p-0"` with `border-0 rounded-none` on the table.
- **Lists inside Cards:** Prefer `divide-y divide-border` rows over individually bordered mini-cards unless each row is an independent status item (e.g. read vs unread notifications).
- **Dialogs/Drawers:** Treat the modal surface as Level 1; group fields with headings & horizontal rules (`border-t`), not nested bordered boxes.

---

## 3. Concentric Border Radius Formula

Maintain VidyaFloww's strict **sharp geometric corners** (never `rounded-xl`, `rounded-2xl`, `rounded-3xl`):

$$R_{\text{inner}} = \max(0,\; R_{\text{outer}} - \text{padding})$$

| Outer Element | Padding | Inner Element Radius |
| :--- | :---: | :--- |
| `VFCard` / `VFDialog` (`rounded-[4px]`) | `8px–16px` | `rounded-[2px]` or `rounded-[4px]` (controls) |
| `VFTabs` pill container (`rounded-[4px]`) | `2px` (`p-0.5`) | `rounded-[2px]` (`4 - 2 = 2px`) |
| `VFTable` column popover (`rounded-[4px]`) | `4px` (`p-1`) | `rounded-[2px]` (`4 - 2 = 2px` / flush) |
| Full-bleed child (table header / footer) | `0px` | `0px` (clipped by `overflow-hidden`) |

---

## 4. Width Conservation & Responsive Rules (`1000px` – `2560px+`)

- **Always set `min-w-0`** on flex/grid children that contain text, inputs, or tables — prevents horizontal overflow bugs.
- **Fluid grid tracks:** Use `grid-cols-[repeat(auto-fit,minmax(220px,1fr))]` or Tailwind responsive columns (`sm:grid-cols-2 lg:grid-cols-4`) so the same component adapts smoothly from `1000px` laptops to `2560px` ultrawides.
- **Typography:** Unified variable **`Anek Devanagari`** (`font-stretch: 90%`, `font-weight: 480` base) loaded via explicit `@font-face` rules with optically balanced metrics (`ascent-override: 98%`, `descent-override: 38%`, `line-gap-override: 0%`) so English & Hindi text align dead-center with icons. `font-mono` maps to the exact same `Anek Devanagari` family with `tabular-nums` so zero mismatched monospace fonts appear. Balanced root scale is `clamp(15px, 13.8px + 0.14vw, 17.5px)` (`15.5px` at `1280px` → `17.5px` at `2560px`) with `>= 11px` floor.
- **Transient Confirmations via Bottom Toast:** Show save/submit/success/error confirmations via `showToast({ title, description, type })` (`ToastContainer.tsx`, bottom-right auto-dismissing toast) instead of inline green/red bars that consume vertical space and shift tables.
- **Dynamic Fit-Content Sidebar:** Expanded width is measured live from the widest visible brand/nav/child/profile label in the active language (`en`/`hi`) and role tier (`document.fonts.ready` + resize aware), clamped to `156px–264px` so unused rail width is returned to the main workspace. Collapsed width stays symmetric (`58px` = `12px + 32px + 12px` interior + `2px` border).
- **Tabular numbers:** `font-variant-numeric: tabular-nums` on all table cells (`td`, `th`), KPI values, fees, and dates.
- **Sticky headers & single-row toolbars:** Keep table toolbars on 1 crisp row (`flex-wrap` fallback), keep primary actions right-aligned, and let tables scroll internally inside `overflow-auto min-h-0`.
- **Single-height controls:** Standard toolbar buttons & inputs share exact `h-8` (`32px`); compact `sm` buttons share `h-7` (`28px`); Header utility buttons share `h-9 w-9` (`36px`).

---

## 5. Micro-Interactions & Motion

Every animation must provide immediate functional feedback and stay compositor-only (`transform`, `opacity`, `border-color`, `box-shadow` — avoid `transition-all` on layout properties):

| Interaction | Duration | Curve | Effect |
| :--- | :---: | :--- | :--- |
| Button press (`VFButton`) | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `active:scale-[0.97]` tactile click |
| Card / Stat hover (`VFCard`, `VFStatCard`) | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | Border sharpen + elevation shadow (no `-translate-y-*` lift inside clipped containers) |
| Icon focus / toggle | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `group-hover:scale-105` / `rotate-180` chevron |
| Dialog / Drawer / Dropdown | `160ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | Opacity + `scale(0.97 → 1)` + `y(4 → 0)` |
| Route transition / Sidebar | `280ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | Smooth slide / width interpolation |

- Always honor **`@media (prefers-reduced-motion: reduce)`** (collapses non-essential durations to `0.01ms`).

---

## 6. Layout-Matched Skeleton Loading

**Never show bare `Loading...` text or centered spinners when the incoming layout shape is known.**

- Match the skeleton's exact outer bounds, row height, padding, and sharp corner radius (`rounded-[4px]` / `rounded-[2px]`) to the real content so zero layout shift (CLS) occurs on resolve.
- Reuse `@vidyafloww/ui` primitives from `packages/ui/src/VFLoading.tsx`:
  - `VFLoadingAppShell`: Session-verification shell matching Sidebar + `56px` Header + Dashboard.
  - `VFLoadingDashboard`: KPI row + `72%` / `28%` split workspace.
  - `VFLoadingStatRow`: Matches `VFStatCard` (`min-h-[66px]`, title + value + `h-8 w-8` icon box).
  - `VFLoadingList`: Compact list rows matching timetable, homework, tasks, leave, and notification panels.
  - `VFLoadingTable` / `VFLoadingTableRows`: Matches `VFTable` header/row padding; use `VFLoadingTableRows` inside an existing `<tbody>` to keep sticky headers visible.
  - `VFLoadingDetail`: Matches Detail Profile archetype (back toolbar + identity strip + tabs + 2-column divided card).
  - `VFLoadingPage`: Generic route `Suspense` fallback matching toolbar + stat row + table.
- Include `role="status"` and a concise `aria-label` on skeleton wrappers for screen readers.

---

## 7. Feature Layout Archetypes (Use These Blueprints)

| Feature Type | Required Layout Structure |
| :--- | :--- |
| **1. Directory / Data Table** (Students, Teachers, Audit, Admissions) | `VFPageContainer` → `VFPageToolbar` (title + count + primary CTA) → optional compact filter strip → `VFDataTable` (`flex-1 min-h-0`, sticky header, horizontal scroll inside table only). |
| **2. Executive Dashboard** (`/`, `/dashboard`) | `VFPageContainer` → Hero/KPI banner (`min-w-0`) → asymmetric grid (`75%` Quick Actions / primary focus + `25%` Notifications / secondary panel) with equal card header heights & matching `gap`/`padding`. |
| **3. Detail Profile / Record** (`/students/$id`, `/teachers/$id`) | `VFPageContainer` → Back toolbar + identity strip → open underline `VFTabs` → 2-column grid (`minmax(0, 2fr) minmax(0, 1fr)`) with `divide-y` field rows. |
| **4. Settings & Configuration** (`/settings`, `/security`, `/license`) | `VFPageContainer` → Toolbar + tabs → stacked `VFCard` sections (`max-w-4xl` for single-column forms, 2-col for paired inputs) with sticky Save/Cancel footer inside card. |
| **5. Split-Pane / Master-Detail** (Messages, Timetable, Teaching) | `VFPageContainer` → Toolbar → `grid lg:grid-cols-[280px_minmax(0,1fr)]` filling remaining viewport height (`flex-1 min-h-0`), independent pane scrolling. |
| **6. Designer / Print Studio** (Certificates, ID Cards, Report Cards, Paper) | Full-height split: compact scrollable control rail (`w-[300px]–[340px] shrink-0`) + centered scaled canvas preview (`flex-1 min-w-0 bg-slate-100`). |

---

## 8. Checklist Before Merging Any UI PR
- [ ] All spacing values sit on the `4px`/`8px` scale and satisfy `gap_inner <= padding_container <= gap_outer`.
- [ ] Zero 3-level nested bordered boxes (`Page → Surface → Divided Rows`).
- [ ] Nested border radii obey `R_inner = max(0, R_outer - padding)` with max `4px`–`6px`.
- [ ] Every flex/grid child holding text or tables has `min-w-0`.
- [ ] Expanded sidebar uses dynamic fit-content width (`156px–264px`) without clipping in EN or HI.
- [ ] Hover states never use upward `-translate-y-*` lifts flush against `overflow-hidden`/scroll container edges.
- [ ] Skeletons match final layout dimensions (zero layout shift, no bare `Loading...` text or spinners).
- [ ] Works cleanly at both `1000px` and `1920px+` without horizontal overflow or unreadable text.
