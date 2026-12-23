# Profile sheet: "Applied after posting" column

## Context

The user wants the profile sheet itself to show how long after a job was posted they applied.

## Decision

- New last column **Applied after posting** (J, after Added) on profile main tabs, locked like the others (the
  whole-tab owner lock already covers it; only Status/Issue are unprotected). Existing tabs get it from the
  startup layout upgrade (`EnsureProfileAddedColumnAsync` → `EnsureProfileAppliedAfterColumnAsync`), which refuses
  if J holds anything but a blank or a table placeholder header.
- Value = first tracked "Applied" status event − the JD's "Posted: yyyy-MM-dd HH:mm:ss" (UTC, from jobright's
  `publishTime`), as text: "45 min", "3 h 10 min", "2 d 4 h".
- Blank when the Status isn't Applied or later, the JD has no Posted line (not from jobright), the row was
  Applied before Status tracking began, or Applied is earlier than Posted.
- `ProfileAppliedTimingService` runs after each 5-minute status pass (`ApplicationTrackingWorker`), reads the
  column and writes only cells that differ. Row compaction copies every column, so values move with their rows.

## Superseded (2026-12-23)

Column J is now **Time to lock** — see [063-time-to-lock-column.md](063-time-to-lock-column.md). The layout upgrade
renames an existing "Applied after posting" header in place and clears its old values.
