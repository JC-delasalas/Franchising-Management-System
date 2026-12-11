---
name: enterprise-ui
description: Senior-level UI/UX rules for FranchiseHub (React + Tailwind + shadcn/ui). Use before building or restyling ANY screen, component, table, form, dashboard, empty/loading/error state, navigation item, or user-facing copy in this repo. Triggers on: redesign, UI, UX, layout, dashboard, table, form, page, component, styling, Tailwind, shadcn, looks vibecoded, looks AI, professional, polish, navigation, sidebar.
---

# Enterprise UI for FranchiseHub

Product UI, not a marketing site. Two audiences, one system:
**Head office** (dense, cross-network, approve/monitor/bill) and **franchisees**
(simple, one branch, report/reorder/get help). Credibility beats novelty: a finance
lead should trust every number on screen.

Synthesized from Anthropic `frontend-design`, Vercel `web-interface-guidelines`,
Rauno Freiberg `interfaces`, `ui-ux-pro-max`, Emil Kowalski `emil-design-eng`/`break-ui`,
`pbakaus/impeccable` (operate mode), `guessproof/enterprise-ui` — plus gaps none of them
cover (marked **[gap]**) for approval workflows, finance UI, franchise RBAC and PH context.
Domain rules (royalty, BIR, copy tone) live in `franchise-control-tower`; load it too
whenever a screen touches sales, royalty, billing, compliance or franchisee copy.

---

## 0. Before writing code

1. Name the **role** and the **1–3 tasks** (verbs) the screen serves. If you can't, stop.
2. Reuse what exists — never add a second component library or icon set:
   - Shell & scaffolding: `src/components/app-shell/AppShell.tsx` (`PageHeader`, `PageBody`)
   - Building blocks: `src/components/app-shell/primitives.tsx` (`Kpi`, `Panel`, `EmptyState`, `ErrorState`, `RowsSkeleton`, `Segmented`)
   - Status: `src/components/app-shell/StatusBadge.tsx` (DB status → label + tone)
   - Numbers/dates: `src/lib/format.ts` (`peso`, `pesoWhole`, `pesoCompact`, `integer`, `date`, `dateTime`, `relative`, `pctChange`, `formatPct`, `plural`)
   - Navigation IA: `src/components/app-shell/nav-config.ts`
   - shadcn primitives in `src/components/ui/*`, icons from `lucide-react` only.
3. Charts: load the `dataviz` skill before writing chart code.

## 1. Layout and shell

- Every authenticated route renders **inside `AppShell`** (layout route in `App.tsx`).
  Pages must not render their own navbar, sidebar, logo header or "Back to dashboard"
  button — the shell owns navigation; breadcrumbs come from `nav-config.ts`.
- Page anatomy: `<PageHeader title description actions meta />` then `<PageBody>`.
  One `h1` per page. Max content width 1440px; forms ≤ 720px, left-aligned.
- Spacing on a 4px base: 4/8/12/16/24/32. Sections `space-y-6`; panel padding 16px
  (`px-4 py-3` headers). More space above a heading than below.
- Group by proximity first, borders second, shadows last. Cards are `Panel`
  (1px border + `shadow-xs`). **No nested cards. No coloured bar down a card's side.**
- Radius: controls `rounded-md` (6px), panels `rounded-lg` (8px). Never ≥16px in-app.

## 2. Navigation & IA (role-based) **[gap]**

- Groups follow the user's **job**, not the schema. Head office: Overview · Operations ·
  Finance · Supply chain · Administration. Franchisee: Home · Sales · Ordering ·
  Resources · Help. Account pages live in the user menu, never the main nav.
- Max ~6 items per group; ≤ 5 groups. Labels are nouns in sentence case.
- Badges only for **actionable counts** (pending approvals, cart, unread). Never vanity counts.
- Franchisee nav stays short. If a franchisee can't use a feature (RLS hides it), don't
  show it. For head-office features a user lacks permission for, show disabled + reason.
- `⌘/Ctrl K` reaches every nav destination; add `keywords` for synonyms.

## 3. Typography

- One family: Inter Variable (self-hosted). Mono (JetBrains Mono) only for IDs,
  document numbers and codes — never as a "technical" costume.
- Scale (px): 11 (`text-2xs` meta) · 12 (`text-xs`) · 13 (dense UI) · 14 (`text-sm`, body
  default in-app) · 16 · 20–22 (page title) · 26 (KPI value). Weights 400/500/600 only.
- Sentence case everywhere. **No ALL-CAPS eyebrow labels**, no emoji, no "→" in buttons.
- Every number a human compares gets `.num` (tabular figures).

## 4. Colour

- Tokens only (`bg-primary`, `text-muted-foreground`, `bg-success-soft`…). No raw hex,
  no `blue-600`/`gray-900` in new code.
- Neutral canvas (`bg-background`), white surfaces (`bg-card`), one brand hue (`primary`)
  used for primary action, selection and focus only. Dark ink sidebar.
- Status tones are semantic: success / warning / info / danger (+ `-soft` fills). Never use
  a status colour for decoration or a chart series. Colour never carries meaning alone —
  pair with a word or icon (`StatusBadge` does this).
- **Banned:** gradients on surfaces/text, purple-blue washes, glass, glows, blobs, hero
  banners inside the app, decorative illustrations on work screens.
- Contrast ≥ 4.5:1 text, ≥ 3:1 controls/focus/data marks.

## 5. Tables (the core of a B2B app) **[gap]**

- shadcn `Table` inside a `Panel`. Header row `h-10`, cells `px-4 py-3` (compact lists:
  `py-2`). Text left; **numbers right-aligned with unit/currency in the header**
  ("Amount (₱)") and `.num`.
- First column identifies the row (name/number) and links to its detail.
- IDs/document numbers: `font-mono text-xs whitespace-nowrap`, never wrapped.
- Empty cell = "—" (unknown), `0` only when it is truly zero.
- Totals go in `TableFooter`, `font-semibold`. Subtotals before grand totals.
- Row actions right-aligned, max two visible (secondary `outline` + one primary); more →
  `DropdownMenu` with `…` labels for anything that opens a dialog ("Return…").
- Status column uses `StatusBadge`. Dates `date()`; full timestamp in `title`.
- Filters/sort/period/tab state lives in the URL (`useSearchParams`).
- Distinct states: loading (`RowsSkeleton` mirroring rows), empty (offer the primary
  action), no results (offer "Clear filters"), error (`ErrorState` with retry).
- > 200 rows: paginate. > 6 columns: hide low-value ones under `lg:`.

## 6. Dashboards & KPIs

- 3–6 KPIs, each with a **period** and, where honest, a **comparison** (`Kpi change=`).
  No fake trend arrows, no sparkline filler, no "hero metric" template.
- Every panel answers a named question; title it as the answer's subject
  ("Approved sales per day"), describe scope in the description line
  ("Last 30 days · all branches · approved reports only").
- Show freshness ("Updated 11:23 AM") and units/timezone in `PageHeader meta`.
- Action first: things needing the user (approvals, reviews) sit above charts.
- Charts: single axis, thin marks (2px lines), recessive grid (horizontal only), compact
  axis labels (`pesoCompact`) with exact values in tooltips, zero-filled time series.
  One series → no legend. Animations off for functional charts.

## 7. Finance UI credibility **[gap]**

- Money: `peso()` (2 decimals) in tables/documents, `pesoWhole()` in KPI tiles — never mix
  precisions inside one table. Negative = "−₱1,234.00" with a label, not red alone.
- **Show the basis of every computed fee**: sales basis → rate → fee → total. Never one
  opaque total (royalty disputes come from this).
- Estimates are labelled as estimates and say who finalizes them ("Pending finance
  review"). The UI never declares final liability, penalties or compliance status.
- Internal billing documents carry the footer: *"Internal billing document — for
  franchisor/franchisee royalty reconciliation. Not a BIR Official Receipt or Sales
  Invoice."* Call them "billing documents", not "official receipts".
- Payments show method + reference number (GCash/Maya/bank transfer are normal).
- Exports (CSV) match what's on screen, including the estimate disclaimer.

## 8. Approval workflows **[gap]**

- Status vocabulary (see `StatusBadge`): Awaiting approval → Approved / Returned;
  sales: Needs review → Approved / Returned. "Returned", not "Rejected", toward franchisees.
- Approve is one click; **returning/declining requires a reason** in a dialog that names
  the object (branch · date · amount) and says the action is audited and what happens next.
- Show who acts next and how long it has waited (`relative()`), oldest first in queues.
- Never auto-escalate or auto-finalize. Overrides need a reason field.
- After an action: toast that states the consequence ("It now counts toward the royalty
  estimate"), invalidate the relevant queries, keep focus on the queue.

## 9. States (design all of them)

loading (skeleton after first paint, mirrors layout) · empty first-use (explain + primary
action) · no results (clear filters) · partial · error (what happened + retry, `role="alert"`)
· no permission (explain who can grant it) · success (toast with consequence).
No centered spinners inside content. Buttons in flight keep their label + "…" ("Saving…").

## 10. Forms

One column, label above (`Label htmlFor`), help text below, errors inline under the field
and focus the first error on submit. Validate on blur/submit, not per keystroke. One primary
button named verb + object ("Submit sales report"). Don't pre-disable submit without saying
what's missing. Money inputs: `inputMode="decimal"`, ₱ prefix, right-aligned digits.

## 11. Copy & voice (PH franchise context)

- Sentence case, active voice, user's vocabulary ("branch", "sales report", "head office").
- Non-shaming: "Overdue", "Needs review", "Please submit", "Returned with a note".
  Never "violation", "non-compliant", "offender", "failed to".
- Errors: what happened + how to fix. No apologies, no exclamation marks, no "seamless",
  "supercharge", "unlock". Leave ~30% room for Filipino translations.
- Brand/product names get `translate="no"`.

## 12. Interaction & motion

- Motion 100–200ms, `transform`/`opacity` only, ease-out; no page-load choreography, no
  per-section fade-ups. Don't animate actions done dozens of times a day. Respect
  `prefers-reduced-motion` (global rule in `index.css`).
- Hover/active/focus each visibly distinct; `:focus-visible` ring from `--ring`.
- Hit targets ≥ 24px desktop, ≥ 44px touch.

## 13. Accessibility

Every interactive element has an accessible name (icon buttons: `aria-label`); links are
`<Link>`, actions are `<button>`; `aria-current="page"` on active nav; `aria-live`/toasts for
async results; dialogs trap and return focus (shadcn does); skip link and focus-to-main on
route change (shell does). Check at 200% zoom and 375px width.

## 14. Stress-test before calling it done

Long branch names, a count of 1 ("1 report"), zero rows, ₱12,345,678.90, 1,000 rows,
missing relations (null joins → "—"). Then **screenshot it** (Playwright, 1440×900 and
375×812) and look: alignment, wrapping, truncation, contrast.

## Anti-pattern checklist (reject on sight)

- [ ] Gradient backgrounds / gradient text / glass / glow
- [ ] Identical icon-in-circle card grids, nested cards, coloured side bars
- [ ] Raw DB enums on screen (`pending_approval`) — use `StatusBadge`
- [ ] Inconsistent money (`₱8,500.8`) — use `format.ts`
- [ ] A page rendering its own navbar/sidebar inside the shell
- [ ] KPIs without a period; trend arrows without a real comparison
- [ ] Hardcoded demo strings ("Siomai Shop - Makati Branch") or fake numbers
- [ ] `NaN`, `undefined`, `Invalid Date` reachable on screen
- [ ] Floating chat bubbles/FABs covering content on work screens
- [ ] Shaming copy toward franchisees
