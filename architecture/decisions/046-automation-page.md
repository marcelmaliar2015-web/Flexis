# 046. Automation page and pipeline update + generate

## Status

Accepted

## Context

Updating pipelines and generating resumes were separate manual steps, and the only schedule (jobright
fetch) lived on Job Application → Sources. The user wanted one action that updates and generates, the
same thing on a schedule per pipeline, and every trigger in one place.

## Decision

- New left-nav page **Automation** (`/automation`) with three cards: Sources (jobright fetch schedule,
  Fetch now; setup and filters stay on Sources), Pipelines (per-row schedule), and Mail Check (the same
  auto-check switch as on Mail Check). The Sources tab shows the jobright schedule read-only with a link.
- `pipeline_automations` (one per pipeline row, cascade-deleted with it): Enabled, IntervalHours
  (1, 2, 3, 4, 6, 8, 12, 24), GenerateResumes, NextRunAt, last run status/message. Turning a schedule on,
  or changing the interval, starts the countdown from now; Run now runs immediately.
- A run (`PipelineAutomationService`, queued in the in-memory `AutomationRunRegistry`, executed by
  `PipelineAutomationWorker`, one run per user at a time) updates each pipeline row with the existing
  `JobPipelineService.ApplyAsync`, then for each profile with generation on reads the resume listing and
  queues a normal resume run for rows with status `none` that are not locked (no resume, not failed
  before, not queued), at most `MaxItemsPerRun` (200) per profile. The worker queues due schedules every
  minute, grouping a user's due rows into one run.
- `JobPipelineLocks` serialises Update and Forward per user, so a scheduled run and a manual Update never
  append to the same tab at once.
- Operations gets **Update + Generate** (all rows) and a per-row **Update + generate**; both start the same
  server run, with a confirmation that shows how many rows are waiting for a resume. Turning on a schedule
  with generation for a profile that already has rows waiting asks for confirmation (AI cost).
- API: `GET api/automation/pipelines`, `PUT api/automation/pipelines/{pipelineId}`,
  `POST api/automation/pipelines/run` (409 while a run is active). Activity log category `automation`.

## Consequences

- Runs survive closing the browser; an API restart drops a queued or running automation run (schedules
  run again when due; resume runs already queued follow the resume worker's rules).
- Rows whose generation failed are not retried automatically; retry them from the listing.

## Update: tabs and the full source trigger

- The Automation page has three tabs, kept in the URL (`/automation?tab=sources|pipelines|mail`).
- All jobright fetch run settings moved from Job Application → Sources to Automation → Sources:
  schedule, Fetch now, target source and location tab, new jobs per fetch, feed order, fetch history
  (remember switch, days, Clear history), live progress, last result and recent fetches.
- Job Application → Sources keeps only the jobright session and the job filters, plus a read-only
  summary of the fetch setup with a link to Automation.
- Both pages save through the same settings endpoint. Each sends the fields it doesn't edit from the
  saved status, so neither page overwrites the other's settings.
- Every jobright run now writes one activity entry, whatever the outcome (category `sources`; action
  `jobright-fetch`, `jobright-fetch-partial`, `-failed` or `-expired`; summary marks scheduled or manual).
  Recent fetches is built from these entries.
