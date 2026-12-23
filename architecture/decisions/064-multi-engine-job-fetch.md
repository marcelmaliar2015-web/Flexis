# 064 — Multi-engine job fetch: feeds, search presets, engines

Status: accepted (2026-12-23). Supersedes the run/target/filter parts of 044 and the jobright panel on
Job Application → Sources (046 keeps the Automation page layout).

## Context

Fetching was one engine (jobright.ai) configured in two places: session and filters on Job Application →
Sources, schedule on Automation → Sources. The settings were a single unnamed bundle tuned for U.S. remote
roles. The user wants several engines (Himalayas, Greenhouse, Lever, Ashby), named reusable setting
packages ("US remote", "LATAM remote"), several engines per source with dedup across them, and all of it
in Automation.

## Decision

### Concepts

| Concept | What it is | Table |
|---|---|---|
| **Search preset** | Named, reusable filter package: age window, remote, location, language, title/JD words, visa/clearance rules, one-per-company, history. Create, edit, duplicate, delete (blocked while a feed uses it). | `job_fetch_presets` |
| **Feed** | One target (source sheet · location tab) + one preset + an ordered list of engines + volume (new jobs per run, catch-up) + schedule. One feed per tab. | `job_fetch_feeds` |
| **Engine** | Adapter that reads jobs from one provider and offers them to the run pipeline. | code (`IJobFetchEngine`) |
| **Company board** | Greenhouse/Lever/Ashby board token. These ATSs have no global search, so boards are discovered from links already in the user's sheets, or added by URL. | `job_fetch_boards` |
| **Fetch history** | Keys of jobs a feed added, per feed, so deleted rows don't come back. | `job_fetch_history` (was `jobright_seen_jobs`) |
| **Run** | One finished run (or preview) with per-engine counts. | `job_fetch_runs` (was `jobright_fetch_runs`) |
| **jobright account** | The encrypted jobright session cookie plus the jobright-side filter fingerprint and scan bookmark. | `jobright_connections` (target, schedule and filter columns moved to the feed) |

### Engines

| Engine | Source | Paging / stop rule | Location & facts |
|---|---|---|---|
| jobright | `/swan/recommend/list/jobs` with the session | unchanged (full window, two old pages, overlap, bookmark) | jobright filter decides location; tags give H1B/citizen/clearance |
| Himalayas | `himalayas.app/jobs/api` (cursor, newest first) or `/jobs/api/search?q=…&sort=recent` per keyword | stop after two pages fully older than *Posted within*; 200-page cap | `locationRestrictions` (empty = worldwide); always remote |
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{token}/jobs`, then `/jobs/{id}` for survivors | whole board; cheap pre-filter before the content request | `location.name` text; remote from the text |
| Lever | `api.lever.co/v0/postings/{token}?mode=json` | whole board | `workplaceType`, `country`, `categories.location` |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{token}` | whole board | `workplaceType` (Hybrid ≠ remote), address country, secondary locations |

All engines produce one normalized `FetchedJob` (company, title, link, JD with the standard
`Location/Work model/…/Posted:` header so Statistics keeps working, facts). Facts that ATS boards don't
provide (no sponsorship, citizen only, clearance, work authorization) are inferred from the JD text.

Engines run in the feed's order. Each may add up to its own limit (default: the whole run). The feed stops
at *New jobs per run* (+ catch-up).

### Run pipeline (shared by every engine)

`offer(job)` → duplicate on the tab (normalized link, canonical ATS key, company+title) → fetch history →
preset filters → one per company (preferred titles may swap an unsaved row) → accept. Accepted rows are
written in batches of 100; history is written only after the sheet write succeeds. Because the dedup sets
are shared by the whole run, a job found by two engines (e.g. jobright and Greenhouse point at the same
`greenhouse:<id>`) is added once.

Canonical keys: `greenhouse:<id>` (boards/job-boards URLs and `gh_jid=`), `lever:<uuid>`, `ashby:<uuid>`,
else the normalized link. Company keys drop legal suffixes (Inc, LLC, Ltd…); titles drop trailing
"(Remote)" / "- Remote" / "- US".

**Preview** runs the same pipeline without writing to the sheet or history and keeps 25 sample jobs, so
a new engine or preset can be checked against live data safely.

### Location and language

Preset *Locations* are entries from a catalog (United States, Canada, Latin America, Europe, United
Kingdom, …). A job passes when its countries meet the list, or it is worldwide and *Accept worldwide* is
on, or it names no country and *Accept unspecified* is on. Engines that don't report location (jobright)
skip this rule. *English only* uses Greenhouse's `language` when present, otherwise a stop-word language
check on title + JD.

### Roles

Presets have *Role keywords* (title must contain one). They apply to every engine except jobright, whose own
filter already picks roles; the built-ins use the technical roles found in the user's sheets (engineer,
developer, architect, data, analyst, security, cloud, …). Without it, boards return every department
(sales, nursing, billing).

### Built-in presets (seeded; fully editable)

* **United States · Remote** — exactly the previous live settings, plus Locations = United States
  (only affects the new engines).
* **Latin America · Remote (English)** — fully remote, Latin America or worldwide, English postings,
  skips U.S.-citizen-only, clearance and U.S. work-authorization jobs and roles that require Spanish or
  Portuguese fluency.

A group with no presets gets both again on next load.

### Migration

The existing jobright connection becomes: preset "United States · Remote" (its filters + Locations) and a
feed on the same tab with the same volume, catch-up carry and schedule, engine list `jobright` (enabled)
followed by Himalayas, Greenhouse, Lever and Ashby (disabled until the user turns them on). History keys
become `jobright:<id>` on that feed; runs get the feed id.

### API

`/api/automation/fetch` (Automation area; session writes need Integrations): overview, presets CRUD +
duplicate, feeds CRUD + run + preview + clear history, jobright session, boards (list, add by URL,
enable/disable, remove, discover), runs, statistics.

## Consequences

* Job Application → Sources no longer shows jobright; everything fetch-related is on Automation → Sources.
* ATS boards cost one request per board per run (≈260 today, concurrency 4). Boards that return 404
  three runs in a row turn themselves off.
* Two feeds can't share a tab; only one feed can use jobright (one Recommended feed per account).
