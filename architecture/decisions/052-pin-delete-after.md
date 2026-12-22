# Mail Check: delete pinned mail after a chosen time

## Context

Pinned mail (Schedule, Assessment, Code, …) stays pinned at the top of the inbox forever. The user wants each
Pin label to be able to clean itself up after a chosen time.

## Decision

- **Settings → Mail Check → Label actions** gets a third column, **Delete pinned mail after**. It shows only
  for labels whose action is Pin ("—" for others): Never, 30 min, 1/6/12 hours, 1/3/7/14/30/90 days, or
  Custom (separate days / hours / minutes / seconds boxes, 1 second – 365 days).
- Stored as `mail_check_settings."PinDeleteAfterJson"` (label slug → seconds; missing = never). The server keeps
  only times for Pin labels when it applies them, so switching a label away from Pin turns it off.
- Every Mail Check run, after trash-label enforcement, `EnforcePinExpiryAsync` lists each such label's mail
  **received before now − time** (`IMailMailbox.ListLabeledAsync(..., receivedBefore)`: Gmail `before:` query
  without trash; Outlook `receivedDateTime lt` oldest first, paging past Deleted Items), re-checks the date
  locally (a mail with no readable date is never deleted), and moves it to trash.
- Each deletion is a run item / message log `trash` with "Pinned mail deleted after N days", counted in
  Trashed, and shares the run's batch size.
- Age is measured from when the mail was **received**, not when it was pinned.
- Precision is one Mail Check run (auto-check runs about every 20 s), so a mail can be deleted up to one run
  after its exact time.
