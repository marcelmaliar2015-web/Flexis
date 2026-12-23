# 063. Profile sheet: "Time to lock" column

## Context

A profile row's Status is editable for 24 hours after its Added time (045), or longer while a temporary Status
unlock covers it. People could not see on the sheet how long they still had, so the "Applied after posting" column
(053) is replaced with that countdown.

## Decision

- Column J on profile main tabs is **Time to lock** (was "Applied after posting"). Values: "23 h 10 min", "45 min",
  "< 1 min", "2 d 4 h" (rounded down), then **Locked**. Rows without an Added time show Locked. Empty rows stay blank.
- One rule, `ProfileStatusLockRules.LocksAt`, gives the lock time: Added + 24 h, or the latest end of an active unlock
  that covers the row (all rows, Added between, or the row's job key). The sheet lock uses the same 24-hour window.
- `ProfileTimeToLockService` runs after each 5-minute status pass (`ApplicationTrackingWorker`). It reads the rows and
  Added times from the sheet and the active unlocks, then writes only cells that changed.
- Existing tabs: the startup layout upgrade (`EnsureProfileTrailingColumnAsync`, `legacyName`) renames the header
  in place and clears the old values; the next pass fills the countdown.
- The sheet lock is re-applied every 10 minutes, so a row can still be editable for a few minutes after it shows
  Locked; never the other way round.
