# 054 — Statistics as its own page, with tabs and jobright statistics

Date: 2026-12-22 · Status: accepted

## Context
Statistics was a tab inside Job Application (Workspace), one long scroll mixing today's numbers, period
trends and mail confirmation. The user wanted it as a separate page in the left navigation, split into tabs,
plus statistics about the jobright fetch: jobs added over time, graphs, and listing status.

jobright fetch runs were only recorded as free-text activity-log lines (`job_application_logs`, action
`jobright-fetch*`), so run counts and filter reasons could not be charted reliably.

## Decision
- New route `/statistics` (`appPaths.statistics`) with a "Statistics" nav item under Job Application. The
  Workspace's Statistics tab is removed; an old `/job-application?tab=statistics` link redirects to `/statistics`.
- Tabs (kept in `?tab=`): **Overview** (today's Update batch and all-time tiles, today by profile),
  **Trends** (hourly/daily/weekly/monthly; Applied + Interviews chart and a separate Price chart — no dual
  axis — and the period table), **Applications** (mail confirmation and added→applied timing, unchanged),
  **jobright** (below). One profile filter and one Refresh button at page level.
- New table `jobright_fetch_runs` (one row per finished run: start, finish, trigger, status, read, added,
  already there, filtered, filter-reason counts as JSON, summary message). `JobrightService.LogRunAsync`
  writes it next to the activity-log line. The migration backfills earlier runs by parsing the activity log
  (only the finish time is known for those, so start = finish).
- `GET /api/job-application/jobright/statistics` returns the runs (last 366 days) and every jobright listing
  on profile main tabs (rows whose JD has the jobright "Posted:" line): profile, posted time, Status, whether it
  counts as applied, and the first tracked Applied time.
- jobright tab (range 24 h / 7 / 30 / 90 days / all; hourly buckets up to 48 h, otherwise daily, in the
  user's time zone, empty periods included):
  - Fetch tiles: jobs added, runs (and how many weren't fully successful), added per run, jobs read per run,
    last run.
  - Jobs added over time, stacked scheduled vs manual.
  - What happened to the jobs read — from the latest completed run only, because every run re-reads the
    whole time window and summing reasons across runs would double count.
  - Run outcomes (succeeded / stopped early / failed / session expired).
  - Listings tiles: listings, applied, waiting (blank Status), median and average posted → applied.
  - Posted vs applied per period; current Status breakdown; posted → applied delay bands.
  - Run history table with the full summary on hover.
- Shared chart primitives in `shared/ui/charts.tsx` (Panel, StatTile, ColumnChart with hover tooltip and
  legend, BarList), using the fixed categorical palette order. The old dual-scale `StatisticsChart` is removed.

## Consequences
- Run history is structured from now on; backfilled rows have zero duration.
- Listings only count rows still on the profile main tab, and only jobright rows (Posted line).
