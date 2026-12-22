# 045. Locked rows in resume generation

## Status

Accepted

## Context

After a pipeline update, Flexis re-applies the "Flexis owner lock" on the profile main tab: only rows still
present in the source location keep editable Status and Issue cells; every other row is fully locked.
Resume generation checked every listing by default, including those locked rows.

## Decision

- The resume listing read (`GET api/job-application/resume/profiles/{id}/listings`) also reads the tab's
  Flexis lock (`protectedRanges.unprotectedRanges`) and marks each row `locked` when its Status cell is not
  in an unprotected range. A tab with no Flexis lock has no locked rows; a lock that cannot be read never
  blocks the listing.
- The listing panel shows a "Locked" chip, greys the row, leaves it unchecked by default, and skips it in
  "Select not generated" and the select-all checkbox. A locked row can still be ticked by hand. The Status
  filter gains "Locked", and "Not generated" excludes locked rows.
- The per-profile summary counts not-generated locked rows separately (`locked`); `toGenerate` excludes
  them and the Operations table shows "+N locked" under To generate.

## Consequences

- One extra metadata read per profile when the listing or summary loads.
- The sheet stays the source of truth: changing or removing the lock in Google Sheets is reflected on the
  next load.

## Update: 24-hour Status lock and the Added column on profile sheets

- Profile main tabs have an eighth column, **Added** (H). Update copies each job's Added time from the source row
  (column E). Rows copied before this column existed get the source time when they still match a source row
  (backfill); other rows stay blank.
- The "Flexis owner lock" on a profile main tab now leaves **Issue editable on every row** and **Status editable
  only on rows whose Added time is less than 24 hours old**. The old rule (editable while still in the source) is gone.
  Rows with no Added time are locked.
- Every profile lock change goes through `ProtectWorkbookAsync`, which computes the rule itself and skips tabs whose lock
  already matches. A background tick (`ProfileStatusLockService`, every 10 minutes, inside `PipelineAutomationWorker`)
  re-applies it, so rows lock when they pass 24 hours even with no pipeline update.
- Resume generation's "Locked" flag reads the same protection, so a row now shows as Locked 24 hours after Added.

## Update: temporary Status unlocks

- Automation → **Status unlock** opens Status cells past the 24-hour window for a chosen time (15 minutes to 30 days):
  pick a profile, then **row numbers** (e.g. `2-40, 55`), an **Added between** range, or **all rows**.
- Unlocks live in `profile_status_unlocks`. Row-number unlocks store each row's listing key (company, position, link),
  not the row number, so they follow the job if rows move.
- `ProtectWorkbookAsync` reads active unlocks for the workbook (`IStatusUnlockSource`, own DB scope) every time it runs,
  so a pipeline Update or the 10-minute refresh never re-locks an unlocked row early.
- A one-minute tick (`ProfileStatusUnlockService.SyncSheetsAsync`) writes unlocks that could not be applied right away
  (a pipeline update held the sheet) and re-applies the lock once an unlock ends. "Lock now" ends one immediately;
  "+1 hour" / "+1 day" add to the current end.
- Resume generation's Locked flag reads the same protection, so unlocked rows show as not locked while the unlock lasts.
