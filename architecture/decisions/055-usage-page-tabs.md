# Usage page: tabs, and Mail Check usage moved into it

## Context

There were two places for AI usage: the Usage page (one long scroll: totals, filters, chart, breakdown, log) and a
Usage tab on Mail Check (today/lifetime plus an hourly chart from the older `mail_check_usage_hours` aggregate).
Every Mail Check request is also an `ai_usage_events` row (older ones were imported), so the Mail Check tab only
repeated a subset of the Usage data. The user asked for one clean, well-organised Usage page and for the Mail
Check tab to go.

The only usage Flexis tracks is AI requests (`ai_usage_events`: key, provider, model, feature, purpose, profile,
tokens, estimated cost), plus each key's optional daily spend limit (`ai_api_keys`). Google, Microsoft and jobright
calls are not metered.

## Decision

- Usage page is split into tabs, kept in the URL (`/usage?tab=…`):
  - **Overview**: KPI tiles (Today, This month, selected period, All time), cost over time stacked by feature,
    then By feature, Top purposes and API keys today (spend against the daily limit).
  - **Mail Check** and **Resume generation**: the same KPIs and chart pinned to that feature, By purpose, By model
    (Mail Check) or By profile (Resume), and an Efficiency panel (average cost and tokens per request, per active
    day, mails classified).
  - **Breakdown**: full table by purpose, model, API key or profile with share of cost. Clicking a row filters the page.
  - **API keys & limits**: each key with what uses it, today's spend against its limit (meter plus a text status,
    never color alone), period cost, requests and last use. Deleted or unrecorded keys are listed separately.
    Links to Settings → API keys.
  - **Request log**: per-request table (When, Used for, About, Key · model, Cost · tokens, so it fits a 1024px
    screen) with search, pagination and CSV export of the filtered list (up to 5,000 rows).
- One filter bar (Period, API key, Used for, Model, Profile) applies to every tab. Feature tabs pin the feature;
  the Mail Check tab hides and ignores Profile (mail has no profile). Empty filters read "All …". Loading,
  failed and genuinely-empty states have their own wording (failed shows "—" and a Retry).
- Text columns are left-aligned and numbers right-aligned (the app theme centers table cells by default).
- The quick totals (Today, This month, All time) now follow the non-date filters (`TotalsAsync` takes the filter),
  so a feature tab or a key filter shows that slice instead of the whole account. Tiles say "filtered" when a
  filter is on.
- Features keep fixed colors everywhere (Resume = slot 1 blue, Mail Check = slot 2 orange). The chart has one
  axis, rounded 2px-separated segments, hover readouts, and a legend only when two or more features are shown.
- Mail Check's Usage tab, its chart component and the frontend client for `/api/mail-check/usage` are removed.
  The backend endpoint and `mail_check_usage_hours` stay for now (no migration).

## Consequences

- No database change. The backend change is only how quick totals are filtered.
- Anyone who relied on Today/This month ignoring the filters now sees filtered numbers. The labels say so.
