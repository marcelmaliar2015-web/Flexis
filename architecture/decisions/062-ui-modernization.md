# ADR 062: UI modernization, floating search and AI job assistant

Status: proposed (implementation starts after ADR 061, groups and roles, is deployed)

## Context

The web app grew feature by feature. The result works, but it looks dated and is harder to use than it should be:

- The left menu is a plain text list: no icons, no grouping, no sense of where you are; the new Flexis Desktop card
  is the only element with a clear visual identity.
- The top bar is a row of unrelated widgets (clock, sync status, bell, user menu) without hierarchy.
- Pages have no common header, spacing, or card style; long forms and dense tables dominate; empty and loading
  states differ from page to page.
- Search lives deep inside Job Application → Search as a six-field form.

Goal: a clean, modern, consistent product UI that matches the visual language of the Desktop download card
(deep indigo → violet, soft glass surfaces, crisp white type, gentle motion), easier for everyday use, plus a global
floating assistant with fast search and an AI chat that finds jobs.

## Principles

1. **One look everywhere.** Every page uses the same shell, header, card, table, and form building blocks.
2. **Content first.** Neutral, quiet surfaces; color only for brand accents, status and actions.
3. **Obvious next step.** Each page has at most one primary action; destructive actions are always confirmed.
4. **Fast to scan.** Clear hierarchy (title → summary → detail), consistent status colors, numbers right-aligned.
5. **Every state designed.** Loading (skeletons, never blank), empty (explain + action), error (what happened + retry),
   view-only (ADR 061) and impersonation states.
6. **Accessible.** WCAG AA contrast, visible focus rings, keyboard reachable, `prefers-reduced-motion` respected.

## Design tokens (MUI theme, single source: `frontend/src/app/theme/`)

### Color

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| brand.900 | #1e1b4b | — | sidebar card, hero gradients |
| brand.700 | #312e81 | — | gradients |
| primary.main | #4f46e5 (indigo 600) | #818cf8 | primary buttons, links, active nav |
| secondary.main | #7c3aed (violet 600) | #a78bfa | accents, AI features |
| accent.sky | #38bdf8 | #38bdf8 | highlights in illustrations only |
| background.default | #f6f7fb | #0b0d17 | app canvas |
| background.paper | #ffffff | #12142a | cards, sidebar |
| surface.subtle | #f1f2f8 | #191c35 | table headers, inputs, hovered rows |
| divider | #e6e8f0 | #262a48 | borders (1px) |
| text.primary | #0f1222 | #eceefa | |
| text.secondary | #5b6078 | #a3a8c3 | |
| success / warning / error / info | #16a34a / #d97706 / #dc2626 / #0284c7 | lighter steps | status only, always with icon or label |

Brand gradient (`brand.gradient`): `linear-gradient(150deg, #1e1b4b 0%, #312e81 45%, #4c1d95 100%)` plus the two
radial glows used in the Desktop card. Used sparingly: sidebar promo card, assistant button, assistant header,
sign-in page hero, empty-state illustrations.

Status palette (one mapping, `shared/ui/status.ts`, used by every chip, row marker and chart):
Applied = indigo, Interview/Schedule = violet, Availability = sky, Offer = green, Rejected = red,
Invalid/Archived = gray, Need action = amber.

### Typography

Font: **Inter** (variable, self-hosted, `font-display: swap`), tabular numbers for tables and KPIs.

| Role | Size / line / weight |
| --- | --- |
| Page title | 24 / 32 / 700, letter-spacing -0.2 |
| Section title | 16 / 24 / 650 |
| Body | 14 / 20 / 400 |
| Secondary / table | 13 / 18 / 400 |
| Caption / overline | 12 / 16 / 500, overline uppercase + 0.6 spacing |
| KPI number | 28 / 32 / 700 tabular |

### Shape, elevation, spacing, motion

- Radius: 8 inputs/buttons/chips, 12 cards/menus, 16 dialogs/panels, 999 pills.
- Elevation: borders instead of shadows for cards (`1px divider`); shadows only for floating layers
  (menus `0 8px 24px -8px rgba(15,18,34,.18)`, panel `0 24px 48px -16px rgba(15,18,34,.35)`).
- Spacing scale 4 px; page padding 32 (desktop) / 16 (narrow); card padding 20; gaps 16 / 24.
- Motion: see Motion system below.

## Motion system

Animation is used widely, but only where it explains something: where an element came from, what changed, or that
the app is working. Nothing loops in a user's field of view except progress and the subtle decorative card.
Implementation: CSS transitions/keyframes for simple cases, `motion` (Framer Motion) for layout, presence and
shared-element transitions. One file of presets (`shared/ui/motion.ts`) so timings stay consistent.

### Tokens

| Token | Duration | Easing | Used for |
| --- | --- | --- | --- |
| instant | 80 ms | linear | color/opacity of hover and press |
| fast | 140 ms | `cubic-bezier(.2,.8,.2,1)` (standard) | buttons, chips, toggles, tooltips, menus out |
| base | 200 ms | standard | menus/popovers in, tabs indicator, row expand |
| emphasized | 280 ms | `cubic-bezier(.16,1,.3,1)` (spring-like out) | drawers, dialogs, assistant panel, page enter |
| slow | 420 ms | emphasized | counters, chart draw-in, first-load stagger |
| exit | ~70% of enter | `cubic-bezier(.4,0,1,1)` (accelerate) | anything leaving |

Rules: distances are small (4–16 px); opacity + transform only (GPU-friendly, no layout thrash); stagger ≤ 30 ms
per item and capped at 8 items; nothing blocks input (interactions are never delayed by an animation);
`prefers-reduced-motion: reduce` swaps every movement for a 120 ms fade and disables loops, counters and draw-ins.

### Where (the full catalog)

**App shell**
- Sidebar collapse/expand: width animates (emphasized), labels fade out first and in last, icons stay fixed.
- Active nav item: the highlight pill slides between items (shared layout animation), indicator bar grows from
  center. Hover: background fades in (instant).
- Group switch: content area cross-fades (base) with a thin top progress bar while data loads.
- Busy dot on nav items: soft pulse (1.6 s), the only allowed loop in the shell.
- Top bar: gains a hairline border and blur when the page scrolls (fast).
- Notification bell: one 300 ms wiggle when a new notification arrives, badge pops (scale .6 → 1) on change;
  never repeats while the user is idle.
- Impersonation banner: slides down from under the top bar on start, slides up on exit.

**Pages and navigation**
- Route change: new page fades in with 8 px rise (emphasized); old page fades out quickly (exit). No horizontal
  slides between unrelated pages.
- Tabs: underline indicator slides to the selected tab (base); tab content cross-fades (fast), height animates
  instead of jumping.
- First load of a page: sections stagger in (header → KPI tiles → cards), only on first visit per session.
- Skeletons: a slow, low-contrast shimmer (1.4 s) replaced by content with a fade (fast), never a flash.

**Data**
- KPI tiles: numbers count up from the previous value (slow, tabular figures so widths don't jitter); delta arrow
  fades in after.
- Charts: lines draw in left→right, bars grow from the baseline (slow), once per data change; tooltips/crosshair
  follow the pointer without easing lag.
- Tables: new rows highlight with a 1.5 s background fade (e.g. after a pipeline run or a new mail); removed rows
  collapse height + fade (base); sorting re-orders with a layout animation when ≤ 50 rows, otherwise instant;
  row expand/drawer open animates height (base).
- Status change (e.g. Applied → Interview): chip color cross-fades and gives one subtle scale pulse.
- "Load more": new items fade/stagger in below, the scroll position stays put.

**Feedback**
- Buttons: press scale .98 (instant); loading state morphs label into spinner without width change; success shows a
  check for 1.2 s then returns.
- Toasts: slide in from bottom-left with a slight spring, stack reflows smoothly, progress hairline for auto-hide.
- Form save bar: slides up when there are unsaved changes, shakes once (6 px) if the user tries to leave with
  invalid fields.
- Inline validation messages: height-animate in, never shift other fields abruptly.
- Copy buttons: icon morphs to a check for 1.2 s.
- Switches, checkboxes, radio: native-feeling thumb slide and check-mark draw (fast).

**Overlays**
- Menus/popovers/selects: scale .96 → 1 + fade from their anchor origin (base in, fast out).
- Tooltips: 400 ms delay, fade + 4 px offset (fast); instant when moving between adjacent tooltips.
- Dialogs: backdrop fades, dialog rises 12 px + scale .98 → 1 (emphasized); destructive confirm buttons don't animate.
- Drawers (mail reader, row details): slide from the right (emphasized) with backdrop fade; content inside staggers
  lightly once.

**Floating assistant**
- Button: entrance after page load (scale + fade, once); hover lift and glow; on open the button morphs into the
  panel (shared-element: circle → rounded panel growing from the bottom-right corner, emphasized); closing reverses.
- Search | Ask AI switch: segmented thumb slides; panels cross-fade with a 6 px horizontal shift in the switch
  direction.
- Search results: cards stagger in (30 ms, max 8); keyboard selection moves a highlight with layout animation;
  query changes cross-fade results instead of blanking.
- Chat: user message slides up from the composer; assistant "thinking" shows three soft dots; tool activity line
  ("Searching Stripe…") fades in/out; answer text streams token by token with a blinking caret only while
  streaming; result cards appear after the text with a stagger; citation chip click smoothly scrolls to and
  briefly highlights its card.
- Expand-to-wide: width animates (emphasized), content reflows with layout animation.

**Moments**
- Sign-in: brand panel's gradient glows drift very slowly (20 s), form fields stagger in once.
- Empty states: illustration floats gently (5 s) like the Desktop card; only one per screen.
- Success milestones (first device paired, pipeline run finished): a short check-mark draw with a soft glow, no
  confetti.

### Where not

No animation on: typing in inputs, table cell edits, scrolling (no scroll-jacking or parallax), logs streaming,
large tables (>50 rows re-order instantly), data refresh polling (only changed values highlight), and nothing
that plays on every render. Never animate layout of the mail reader body or the sheet-like tables while the user
reads them.

## App shell

```
┌──────────────┬────────────────────────────────────────────────────────────────────┐
│ ◆ Flexis   ⟨⟩│  Mail Check / Need action            ⌕ Search…  ⌘K   ⟳ Synced  🔔  (KC)│  ← top bar 56px
│ [Group ▾]    ├────────────────────────────────────────────────────────────────────┤
│              │  ▌Viewing as Dana (Acme) — Exit impersonation       (only when active)│
│ WORKSPACE    │                                                                    │
│ ⌂ Dashboard  │  Page header: title · description · [secondary] [Primary]          │
│ ▣ Applications│  Tabs (underline)                                                  │
│ ✉ Mail Check •│  Content cards …                                                   │
│ ▤ Statistics │                                                                    │
│ AUTOMATE     │                                                                    │
│ ⚙ Automation │                                                                    │
│ INSIGHTS     │                                                                    │
│ ◔ Usage      │                                                                    │
│ ☰ Logs       │                                                                    │
│              │                                                              ( ✦ ) │ ← assistant button
│ [Desktop card]│                                                                    │
│ ⚙ Settings  ? │                                                                    │
└──────────────┴────────────────────────────────────────────────────────────────────┘
```

### Sidebar (264 px, collapsible to 72 px icon rail; state remembered)

- Header: Flexis logo mark (gradient rounded square + wordmark) and a collapse button.
- Group switcher (ADR 061) directly under the logo when the user has more than one group: avatar initials,
  group name, role chip; menu lists groups with search when more than 6.
- Sections with overlines: **Workspace** (Dashboard, Job Application, Mail Check, Statistics), **Automate**
  (Automation), **Insights** (Usage, Logs). Settings and Help sit at the bottom, above the user row.
- Nav item: 36 px high, 20 px outline icon + label, radius 8. Hover: surface.subtle. Active: primary tint background
  (`primary.main` at 10%), primary text, 3 px left indicator bar, filled icon. Busy state (existing BusyLabel) becomes
  a small animated dot at the right; counts (e.g. Need action) as a compact pill.
- Hidden areas (ADR 061 permissions) are not shown; view-only areas show a small lock icon on hover tooltip.
- Collapsed rail: icons only with tooltips; the Desktop card becomes the compact icon button.
- Bottom: Desktop card (existing component), then user row (avatar, name, role) opening the user menu.

### Top bar (56 px, sticky, translucent `background.default` at 80% + blur)

- Left: breadcrumb of the current page (`Job Application / Applications`), so the page header can focus on content.
- Center-right: search trigger field ("Search jobs, companies, IDs… ⌘K") that opens the assistant panel on the
  Search tab (same as the floating button).
- Right cluster, 8 px gaps, all 36 px icon buttons with tooltips: sync status (icon + short text, details in popover),
  time zone clock (compact, popover for others), notification bell with count badge, user avatar menu
  (profile, theme light/dark/system, sign out).
- Impersonation banner (ADR 061) is a full-width 40 px strip under the top bar in error-tinted gradient with the
  person and group name and an "Exit" button; it cannot be dismissed.

## Page template (`shared/ui/page/`)

- `PageHeader`: title, one-line description, optional status chip, actions (max one primary). Optional KPI strip
  (3–5 `StatTile`s) right under the header on overview pages.
- `PageTabs`: underline tabs, 44 px, with counts; scrollable on narrow screens; URL `?tab=` kept as today.
- `SectionCard`: title + optional description + right-aligned actions in the header, 20 px body.
- `DataTable` conventions: sticky header on surface.subtle, 44 px rows, hover highlight, first column bold, numbers
  right-aligned and tabular, status as `StatusChip`, row actions in a trailing kebab menu, column filter popovers
  (existing), pagination or "Load more" with total count; empty state inside the table frame.
- `EmptyState`: small gradient illustration, title, one sentence, primary action.
- `LoadingState`: skeletons matching the final layout (table rows, cards, KPI tiles).
- `ErrorState`: icon, plain-language message, Retry; technical detail collapsible.
- Forms: labels above fields, helper text below, sections in cards with a sticky save bar ("Unsaved changes ·
  Discard · Save") instead of per-field save buttons; switches for booleans; inline validation.
- Feedback: toasts bottom-left (bottom-right belongs to the assistant), max 3, success auto-hide 4 s, errors stay.
- Dialogs: 16 radius, title + description, actions right, destructive button red and labeled with the verb
  ("Delete group").

## Page-by-page

- **Dashboard**: greeting + date; KPI tiles (applied today / this week, interviews upcoming, need-action mails,
  automation status); "Up next" list (interviews, mails needing action) and a 14-day applications sparkline chart;
  quick actions (Run pipeline, Check mail, Open sheet).
- **Job Application**: tabs regrouped: Applications · Interviews · Pipeline · Profiles · Resume · Sources ·
  Financial · Logs · Settings. Applications table gets the DataTable treatment with status chips and a row drawer
  (details, timeline, links) instead of navigating away. The old Search tab is replaced by the assistant panel
  (kept as a deep link that opens the panel).
- **Mail Check**: three-column reading layout on wide screens: label/tab list · message list (sender avatar,
  subject, snippet, label chips, time) · reader; on narrower screens the reader stays a drawer (existing).
  Need action shows a progress header ("12 to handle").
- **Statistics**: chart cards with the shared status palette (validated with the dataviz checks: CVD separation,
  contrast, no dual axes), period selector as segmented control, tables collapsed under charts.
- **Automation**: schedule as a readable sentence ("Runs weekdays at 09:00 and 14:00, Asia/Seoul") with an Edit
  dialog; run history timeline.
- **Usage / Logs**: filters in one row above content; logs as a virtualized table with level chips and a detail drawer.
- **Settings**: left sub-navigation (Profile, Appearance, Notifications, Integrations, AI keys, AI assistant, Members,
  Devices, Administration*) instead of a long tab bar; each section a SectionCard with sticky save bar.
- **Help**: searchable articles with a table of contents; role descriptions updated for ADR 061.
- **Sign in**: see Landing page and sign-in below.

Dark mode: a selected palette (not an automatic inversion), toggle in the user menu (light / dark / system).

## Floating assistant

### Button

56 px circle bottom-right (24 px from edges), brand gradient, white sparkle-search icon, soft shadow; hover lift and
glow; tooltip "Search & Ask AI (⌘K)". Keyboard: `Ctrl/⌘+K` opens Search, `Ctrl/⌘+J` opens Ask AI, `Esc` closes.
Hidden while printing and on the sign-in page; shifts up when a sticky save bar is visible.

### Panel

Anchored bottom-right, 440 × min(720, 100vh-96) px, radius 16, elevated; on narrow screens a full-height sheet.
Header with brand gradient: title "Flexis Assistant", segmented control **Search | Ask AI**, expand-to-wide
(720 px) and close buttons. State (tab, query, chat) persists while navigating; "New chat" clears it.

### Search tab (fast, no AI)

- One smart input with placeholder "Company, position, job ID (FX-00123), link…". Detects job IDs and URLs and
  searches the right field; otherwise searches company + position + JD (existing `JobListingSearchService`,
  debounced 250 ms, cancels stale requests).
- Filter chips row: Profile ▾, Status ▾, Source ▾ (profile / search base / archive) — chips instead of form fields.
- Results as compact cards: company (bold) + position, status chip, profile, job ID (copy button), relative date;
  actions on the card: Open posting, Resume, Open in sheet, Copy ID. Keyboard ↑/↓ to move, Enter opens posting.
- Empty input shows recent searches and recently viewed jobs; no results shows tips and a one-click
  "Ask AI instead" that carries the query over.
- Respects permissions (ADR 061): requires View on Job Application.

### Ask AI tab (chat)

User asks in natural language ("Did I already apply to Stripe?", "Senior backend roles in fintech added this week
that I haven't applied to", "Show the resume I used for job FX-00412").

**Backend** `POST /api/assistant/chat` (Server-Sent Events stream), group-scoped, needs View on Job Application:

- The server runs a tool-use loop with the group's configured AI key and model. Tools (read-only, server-side,
  permission-checked, result size-capped):
  - `search_jobs(query?, company?, position?, status?, profile?, source?, added_after?, added_before?, limit≤20)`
    → existing search service.
  - `get_job(listing_id)` → one listing with status history, resume link, interview info.
  - `job_stats(period, group_by)` → counts for questions like "how many did I apply to last week".
- Only job-listing fields are sent to the model (company, position, status, profile, dates, short JD excerpt);
  never mail bodies, tokens or personal contact data.
- Stream events: `delta` (answer text), `tool` (what is being searched, shown as a subtle "Searching Stripe…"
  line), `results` (structured job cards from tool output), `done` (usage), `error`.
- Links and job cards come **only from tool results**, never from model-written text, so the assistant cannot
  invent URLs. The model refers to results by number (`[1]`), rendered as inline citation chips that scroll to the
  matching card.
- Usage is recorded in the existing AI usage tables and counts toward the daily limit; stopped requests cancel the
  upstream call.

**Answer rendering**

- Assistant message: short answer first (1–3 sentences, markdown subset: bold, lists, inline code; rendered safely,
  no raw HTML), then a result block: "5 matching jobs" with the same cards as the Search tab, collapsed after 5
  ("Show all 12"), and an "Open in Search" button that applies the equivalent filters in the Search tab.
- Single-job answers show a detail card (status timeline, resume, links).
- Counts/stats answers show a small stat row or mini bar chart.
- Each message has Copy and Retry; suggested follow-up chips under the last answer.
- Empty chat shows 4 example prompts as chips and a one-line privacy note.
- Errors in plain language ("The AI key for this group hit its daily limit. Change it in Settings → AI assistant.").

**Settings → AI assistant** (group setting, editable by Integrations Edit permission):

- Enable assistant (on/off).
- AI key: choose one of the group's keys (existing AI keys page); provider follows the key (Anthropic or OpenAI).
- Model: list per provider, default the newest general model for that provider; for Anthropic `claude-opus-5-5`.
- Answer style: Concise / Detailed. Max results per answer (5–20, default 10).
- Daily message limit per member (optional).
- "Test assistant" button that runs a sample question and shows latency and cost estimate.

## Landing page and sign-in (public)

Built last, with the finished design system, so screenshots and product visuals show the real modernized app.

### Landing page (`/` for visitors; signed-in users go straight to the Dashboard)

Enterprise-grade product page: calm, confident, fast. Static content, no tracking, no third-party scripts, loads in
under 1 s (code-split from the app bundle; images as optimized WebP/AVIF with explicit sizes).

1. **Sticky header**: logo, anchor links (Product, How it works, Security, Desktop), "Sign in" (text) and
   "Get started" (primary). Transparent over the hero, turns solid with blur on scroll.
2. **Hero**: brand gradient with the two soft radial glows; headline ("Your job search, on autopilot."), one-line
   subhead (applications, inbox triage, interviews and insights in one workspace), primary "Sign in" + secondary
   "See how it works". Right side: a layered product mock built from real UI components (Applications table
   card, a Mail Check "Schedule" toast like the Desktop card, a KPI tile), slightly tilted with depth and a slow
   float; elements enter in sequence once.
3. **Trust strip**: integrations shown as clean monochrome marks with names (Google Sheets, Gmail, Outlook,
   Jobright, OpenAI, Anthropic) — names and generic icons only, no claims of partnership.
4. **Feature grid** (6 cards, icon + title + two lines + "Learn more" reveal): Pipeline automation, Mail Check
   labeling, Interview tracking, Statistics, AI assistant, Flexis Desktop alerts. Cards lift on hover.
5. **How it works**: 3 numbered steps (Connect your sheets and inbox → Flexis tracks and labels automatically →
   Act on what matters) with a connecting line that draws in as you scroll into view (once).
6. **Product deep-dives**: 2–3 alternating rows (text ↔ screenshot) for Applications, Mail Check, Statistics; real
   screenshots captured from the redesigned app with demo data (never real user data).
7. **AI assistant spotlight**: a looping-once, pre-scripted chat demo in the assistant panel style (question →
   "Searching…" → answer with result cards).
8. **Desktop app band**: dark gradient band reusing the sidebar card visual; "Download for Windows" (newest stable
   from `/api/desktop/download`), version and "auto-updates".
9. **Security & roles**: four tiles: groups with Admin/User/Viewer, per-area permissions, audited impersonation,
   encrypted credentials and signed desktop updates; plain statements of what the product does, no certifications
   claimed.
10. **Final CTA** band + **footer** (product links, Help, sign in, © year). No fake testimonials, customer logos,
    metrics or pricing.

Responsive at 1440 / 1024 / 768 / 390 widths; dark section contrast checked; every animation follows the Motion
system (scroll reveals play once, 12 px rise + fade, reduced-motion = static).

### Sign-in page (`/sign-in`)

- Split layout: left 55% brand panel (gradient + glows drifting slowly, logo, one headline, three short value
  bullets with check icons, a small floating product card); right 45% a centered 400 px form card.
- Form: "Welcome back" title, email and password with labels above, show/hide password toggle, Caps Lock
  warning, "Remember me", primary full-width "Sign in" with loading state, clear error message placement under the
  title (generic "Email or password is incorrect" — no account enumeration), rate-limit message when throttled.
- Keyboard first: autofocus email, Enter submits, proper `autocomplete` attributes (username / current-password) so
  password managers work.
- Session notices as a slim banner above the form (signed out, session expired, impersonation ended).
- Footer links: back to home, Help. On narrow screens the brand panel collapses into a compact gradient header.
- Fields stagger in once; error shakes the card once (6 px); success morphs the button into a check before routing.

## Implementation plan

1. Theme and tokens (`app/theme`), Inter font, light/dark palettes, status mapping, motion presets (`shared/ui/motion.ts`, `motion` library).
2. Shell: sidebar (icons via a small icon set, e.g. `@mui/icons-material` outlined or lucide-react), top bar,
   breadcrumbs, impersonation banner slot, toasts position.
3. Shared building blocks: PageHeader, PageTabs, SectionCard, StatTile, StatusChip, DataTable conventions,
   EmptyState, LoadingState, ErrorState, sticky SaveBar.
4. Pages migrated one by one (Dashboard → Job Application → Mail Check → Statistics → Automation → Usage/Logs →
   Settings → Help), no behavior changes besides layout.
5. Assistant: panel + Search tab; then backend chat endpoint with tools + SSE; then Ask AI tab and settings.
6. Landing page and sign-in page (section above), with demo-data screenshots.
7. Verification for every page: light and dark screenshots at 1440 and 1024 widths reviewed, keyboard pass, tsc +
   build, backend tests for the assistant tools (permission checks, size caps, no links outside tool output).

## Consequences

- Large but mechanical frontend change; done page by page so the app stays usable between steps.
- New dependency for icons (tree-shaken) and the Inter font (self-hosted, ~100 KB woff2).
- The assistant adds AI cost per question, bounded by the group's key, limit and max results; it is off until
  enabled in settings.
