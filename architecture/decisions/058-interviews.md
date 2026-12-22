# Interviews

## Context

The user wants interviews tracked per application with a status, suggested from mails Mail Check labels
"scheduled", reminders once an interview's time has passed, and Financial/invoices to count only interviews that
actually took place.

## Decision

- Table `job_interviews`: profile, optional sheet row (listing key; company/position/link stored so it survives
  the row leaving the sheet), title, scheduled time, length (default 60 min), status **Not started / Finished /
  Cancelled**, notes, source (mail/manual, with the mail id).
- Table `job_interview_suggestions`: one per "scheduled" mail (unique per mailbox + message), Pending → Accepted
  (with the interview id) or Dismissed. `InterviewMailService` runs in the 2-minute mail tick: it adds suggestions,
  then reads company, job title, interview name, start, time zone and length with the user's Mail Check AI key
  (usage purpose "Read interview time from scheduled mail"). The stated zone (IANA, offset or common abbreviation)
  wins; otherwise the user's time zone. Without a key the suggestion still appears with blank details.
- Suggestions list the rows whose company matches (ApplicationCompanyMatcher: exact before close, then title
  similarity, Applied and main-tab rows first).
- "Needs outcome" = Not started and scheduled time + length has passed; the tab asks Finished / Cancelled.
  Job Application's Interviews tab shows a badge with suggestions + needs-outcome.
- Financial: interviews = **Finished** interview records per profile (archived when their row is only on an archive
  tab, today when their row is in the latest Update batch). Sheet Status "Interview" now counts as Applied.
  Statistics trends bucket finished interviews by scheduled time. Invoices follow the board, so cancelling or
  deleting a billed interview shows as a negative line on the next invoice.
- Mail job-details AI output limit raised from 300 to 1000 tokens (thinking counts toward it; it ran out twice).

## Addendum: duplicates (2026-12-22)

- Same interview = same application (same profile row, or same company by ApplicationCompanyMatcher with a similar
  title — word overlap ≥ 50 % — or either title unknown) **and** same slot (within 2 h, or either time unknown).
  Different times for the same role are separate rounds.
- `JobInterviewService.DedupAsync` runs every mail tick and on board load: duplicate interviews are merged
  (Finished > Not started > Cancelled, then the one tied to a row; blanks filled, notes joined); a pending suggestion
  for an interview already on the list at that slot is accepted into it; pending suggestions for the same application
  are reduced to the newest one with a time.
- Creating an interview that duplicates one on the list merges into it (`merged: true` in the response).
- A suggestion for the same role as an upcoming, undated or cancelled interview at a different time carries
  `sameAsInterviewId`; the card offers "Update that interview" (`POST suggestions/{id}/merge`) or "Add as another
  round".
