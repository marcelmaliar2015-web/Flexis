# Dashboard redesign: a daily overview with action items first

## Context

The old dashboard had a lot on it but didn't answer the questions the user opens it with. It showed:

- price per pipeline;
- a "pipeline contribution" table;
- a users directory, for admins;
- weekly log counts.

None of those change what the user does next. It also left out things the user did need:

- mail waiting for a reply;
- a jobright session that had expired;
- failed runs;
- AI spend.

The user asked for a dashboard that is "detailed but clear", at an enterprise level. It should show only what is worth checking every day.

## Decision

The page is rebuilt in `features/dashboard/` and reads from top to bottom in order of urgency. Every block links to the page that holds the full detail.

1. **Needs attention.** This lists only things the user must act on, most severe first, each with one button.
   - It reuses the data of the other pages: health, Google connection and rate-limited fallback clients, Need-action mail count, jobright session or failed fetch, failed pipeline run, Mail Check without an AI key or with an error, resumes that failed in the last 24 h, confirmation mails for rows not marked Applied, and the missing-setup steps.
   - When nothing is wrong it shows a single "All clear" line.
   - Healthy states are not listed here; they appear in Automation status.
2. **Today.** Six KPI tiles; the whole tile is the link:
   - Rows added, compared with yesterday;
   - Applied, compared with yesterday;
   - Waiting to apply (ready rows with a blank Status);
   - Interviews;
   - Mail needing action;
   - AI spend today, with this month as the caption.
   - Added and Applied are real calendar days in the user's time zone. They come from the Applications board: each row's Added time and its first tracked Applied time.
   - They do not use the financial "today" counts, because those cover the last Update batch, not the calendar day.
3. **Progress.**
   - A 14-day grouped bar chart of rows added and rows marked Applied, with hover tooltips, a legend, one axis and fixed categorical colors.
   - A profile-sheet status mix: one stacked bar plus a table of counts and shares. Its slices are Applied, Interview, Ready not applied, Not ready, and Other.
   - The mail-confirmation rate: Applied rows that have a confirmation mail.
4. **Operations.**
   - **Automation status:** one table covering jobright fetch, pipeline updates, resume generation and Mail Check, with columns for state, last result and next run.
   - **Mail that needs you:** the 5 newest Need-action mails.
   - **Earnings and AI spend:** sheet price for the latest batch, the main sheets and lifetime, next to AI cost for today, this month and all time.
   - **Recent activity:** the last 8 log entries.

### Data and behavior

- Every query uses the same key as its detail page, so the caches are shared. No new fetchers and no backend change.
- Each section loads, errors and shows its empty state on its own, with skeletons while loading.
- **Never claim "All clear" on missing data.**
  - Needs attention shows "All clear" only when every source it checks has loaded. Those sources are health, Google, Mail Check settings, Need-action mail, jobright and automation, plus pipeline, sheets, applications and resume runs when Google is connected.
  - When a source fails, a critical item names the sources that failed and offers Retry.
  - A tile whose source failed shows "—" with "Couldn't load", never 0. Without Google the sheet tiles show "—" with "Connect Google first".
  - An automation service whose status failed gets an "Unavailable" row instead of disappearing.
- Polling matches the detail pages: 2 s while jobright, automation or resume runs are active, otherwise 60 s. The Applications board, the heaviest call, has a 60 s staleTime.
- The page links to Statistics with the literal path `/statistics` (ADR 054).

### Removed

- Price-by-pipeline bars and the pipeline contribution table. These live on Financial.
- The users directory. This lives on Settings.
- The weekly log-count chart. Recent activity and Logs replace it.
- The "Workspace is live" success card. "All clear" replaces it.
