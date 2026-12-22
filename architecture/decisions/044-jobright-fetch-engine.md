# 044. jobright.ai fetch engine

Date: 2026-12-18

## Status

Accepted

## Context

Listings for source sheets come from jobright.ai. The user signs in to jobright with Google, so the
server cannot log in itself. jobright's web app loads jobs from JSON endpoints under `/swan/`.

## Decision

- One `JobrightConnection` per user (`jobright_connections`): the browser `Cookie` header value,
  encrypted with the same protector as Google tokens and AI keys; session state; the target source
  and location tab (by sheet id, name refreshed on each run); new jobs per run (1-500, default 50);
  schedule (off, 1, 2, 3, 4, 6, 8, 12, 24 hours); and the last run result.
- `JobrightClient` calls `GET /swan/recommend/list/jobs?refresh=…&sortCondition=0&position=N&count=20`
  (the Recommended feed, which follows the filter active on jobright) and `GET /swan/filter/saved/list`
  (to validate the session and show the active filter name). HTTP 401/403 or error code 41xxx means
  the session is gone (an anonymous call returns 401 with 41001 "Cookie not found").
- jobright does not send the employer's raw JD. The JD cell is built from the structured fields:
  location, work model, seniority, employment, salary, experience, posted time, summary,
  responsibilities, required and preferred qualifications, education, benefits.
- Link is `applyLink`, then `originalUrl`, then the jobright job page.
- A run reads pages of 20 with 1.5 s between pages, at most 30 pages, until it has the requested
  number of new jobs. A job is skipped when its link (case-insensitive, no fragment or trailing
  slash) or its company + position is already on the tab or earlier in the run.
- New rows are appended after the last filled row with `AppendSourceRowsAsync` (typed cells: text
  for A-D so nothing is parsed as a formula, a date-time for Added). Existing rows are never changed.
  Banding and the basic filter are widened when the rows pass their end.
- `JobrightRunRegistry` (singleton, in memory) allows one run per user; `JobrightFetchWorker` runs the
  queue one at a time and queues due scheduled runs every minute. A restart drops a queued run; the
  schedule picks it up again. An expired session stops the run before anything is written, marks the
  session expired, and pauses the schedule until a new session is saved.
- Filters are edited on jobright itself; Flexis only shows the active filter's name.

## Consequences

- The session ends when jobright expires it or the user logs out in the browser; the Sources tab
  shows that and asks for a fresh cookie.
- If jobright changes its endpoints or fields, fetching stops with a clear error instead of writing rows.

## Update 2026-12-18: rate limit is not expiry, keep partial results

The first real run read 20 pages (400 jobs) and then got HTTP 403 in 78 ms. That was treated as an
expired session and the 338 collected jobs were dropped. Now:

- Only HTTP 401 or error code 41xxx means the session expired. 403, 429 and 5xx are "jobright stopped
  answering" (`JobrightRequestException.Limited`); the session stays Connected.
- If a page after the first fails, the run stops paging, still appends everything already collected,
  and records status `partial` with the reason (shown as a warning on the card).
- Pages are 3-5.5 s apart (random), not 1.5 s. Non-success answers are logged with a 300-character body
  snippet (no request headers) so the next block can be diagnosed.

## Update 2026-12-18: Flexis-side filters and advanced auto check

`JobrightFilterSettings` (JSON in `jobright_connections.FiltersJson`, "" = defaults) is checked for each
job after the duplicate check and before adding:

- Basic: remote only (`isRemote`, `workModel`, or any `jobLocationWorkModels` entry with Remote);
  posted within 0/6/12/24/48/72/168 hours (`publishTime`, which is UTC); skip titles containing
  any listed word; skip jobs tagged "No H1B", U.S. citizen only (`isCitizenOnly` or tag), clearance
  required (`isClearanceRequired`), work authorization required (`isWorkAuthRequired`, off by default);
  extra tags to skip.
- Advanced auto check (one checkbox), generalised from the user's Apps Script cleanup but for all
  roles and without the Status logic: title must include one of (empty = any role); skip if the JD
  contains a word; skip listed companies; skip links to listed sites (default linkedin.com,
  indeed.com, jobright.ai, subdomains included); one job per company (skip companies already in the
  tab; within a run keep the job whose title matches the earliest Preferred title, else jobright's
  order).
- Word lists match whole words, case-insensitively, with letter/digit boundaries so "C++" and ".NET"
  work and "EU" does not match "Europe".
- The check only decides which new jobs are added. Unlike the Apps Script it never deletes rows.
- The run summary lists filtered counts by reason, largest first.

## Update 2026-12-18: one job per company within N days

`OnePerCompanyDays` (default 6, 0 = any time, max 365): only tab rows whose Added time is within that
many days block their company. `ReadSourceCompaniesAsync` reads A and E unformatted (serial numbers)
and converts Added from the spreadsheet's time zone to UTC. Rows with no readable Added time still
block (the run stamps blank Added cells first, so this is rare). The one-per-company rule inside a
single run is unchanged.

## Update 2026-12-18: newest-first order

`JobrightFilterSettings.Sort`: "recent" (default) sends `sortCondition=1`, which the user confirmed is
jobright's newest-first order; "recommended" sends `sortCondition=0` (jobright's ranking, mixed dates).
With newest first and a Posted within limit, a run stops paging once every job on a page is older than
the limit, and the summary says so.

## Update: New jobs per run counts filtered results, no small read cap

- New jobs per run is the number of jobs that pass every filter and are added. A run keeps reading
  pages until it reaches that number, jobs get older than Posted within (newest first), the feed ends,
  or jobright stops answering. The old 30-page cap was replaced by a 500-page (10,000 jobs) last-resort
  guard; the summary says which condition ended the run.
- Long runs write to the sheet in batches of 100, so a block, error or restart keeps what was already
  saved (the run is recorded as "partial" with the saved count). Jobs already written can no longer be
  swapped for a better title of the same company; later jobs from those companies are skipped.

## Update: fetch history

- Every job a run checks (added, already in the tab, or filtered out) is stored in `jobright_seen_jobs`
  (user, jobright job id, seen at) and skipped by later runs, so deleting a row does not bring the job back.
  Entries older than "Remember for" days (default 30, 1–365) are pruned at the start of each run. History is
  written only after the matching sheet batch was written, so a failed write never hides jobs.
- Newest-first bookmark on the connection (`ScanAnchorJobId`, `ScanAnchorDepth`, `ScanComplete`): the job
  at the top of the feed in the last run and how far below it that run checked. When the next run meets
  that job: if the last scan was complete (caught up, age limit or feed end) the run stops ("Caught up with
  jobs checked in earlier runs"); if the last run stopped at New jobs per run, the run jumps past the part
  already checked (half a page of overlap). If the bookmarked job left the feed, a whole page of remembered
  jobs ends a complete scan instead. Recommended order uses only the id skip.
- Settings live in the filter JSON (`rememberChecked`, `rememberDays`); `DELETE
  api/job-application/jobright/history` clears the history and the bookmark (409 while a run is active).
  The status carries `historyCount`; progress and the summary report jobs "checked in earlier runs".

## Update: catch-up on short fetches

A fetch can add fewer jobs than *New jobs per fetch* (the feed ran out of fresh matches, or the run stopped early).
With **Catch up on short fetches** on (Automation → Sources, stored as `catchUpShortfall` in the filter JSON),
the shortfall is stored in `jobright_connections.CarryOverJobs` and the next run's target becomes
`MaxNewJobs + CarryOverJobs`. The carry is recomputed after every run as `target - added`, clamped to
`0..MaxNewJobs`, so a run never aims for more than double the normal amount and a run of bad luck cannot pile
up an unbounded backlog. Failed, expired and restart-stopped runs settle the carry too. Turning the option off
clears the carry.

## Update: full-window fetch (supersedes parts of "fetch history")

Problem found on real runs: every hourly run stopped at the bookmark, and history hid every job ever checked.
That lost jobs in three ways: jobs jobright adds late with an older posted time land below the bookmark and
were never read; a job rejected for a temporary reason ("company added recently", "another job at the same
company") and then reposted under the same jobright id was skipped as "already checked" (runs showed 2–25
already-checked jobs back at the top of the feed every run, so same-id reposts are common); and jobs rejected
under old Flexis filters stayed hidden after the filters changed.

- **Full window.** With *Most recent first* and a *Posted within* limit, every run reads the whole window and
  the bookmark is not used (it is cleared). A run ends only at the feed end, at *New jobs per run*, or after
  **two pages in a row** that are entirely older than the limit (one page could end early if a few jobs are out
  of order). Pages overlap by 4 jobs and duplicates are dropped by job id, so a feed that shifts while it is read
  (jobs removed above) can't make a job slip between two pages.
- **History holds only added jobs.** `jobright_seen_jobs` now records only jobs a run wrote to the sheet, so
  deleting a row still doesn't bring the job back. Filtered-out jobs are never remembered and are checked again
  every run (a local check, no extra jobright reads), so reposts and filter changes are picked up. The sheet
  check runs first; the summary reports "added before (row since removed)" for history hits. Migration
  `JobrightHistoryAddedOnly` cleared the old mixed history once (old rows could not be told apart).
- **Self-check.** Each run counts jobs that are clearly newer (> 5 min) than the job before them and in-window
  jobs seen after an all-old page. Both should be 0; when not, the summary says so ("Order check: …"), which
  would mean jobright's recent order isn't strict and the stop margin must widen.
- Without a time window (or in Recommended order) the feed has no natural end, so the bookmark is kept there.
- Cost: a run reads the whole 24 h window instead of only the part above the bookmark, so roughly 10–20
  pages per run instead of 1–4, with the usual 3–5.5 s pause between pages.
- Still out of scope: jobs jobright doesn't put in your Recommended feed, and, once *New jobs per run* is reached,
  the rest of the window waits for the next run (catch-up raises that run's target).
