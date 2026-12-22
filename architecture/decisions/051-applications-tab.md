# Applications tab: sheet rows checked against applied mails

## Context

The user wants to see how applications go in a sheet-like view, and to verify each Applied Status against the
"applied" mail (Mail Check label) actually received: when the row became Applied, when the mail arrived, and
which rows or mails are missing their counterpart. Company names in mails rarely equal the sheet's name
("Acme, Inc." / "ACME Technologies"), mails sometimes name no company or no role, and roles are often worded
differently.

## Decision

- **Job Application → Applications** tab: one sheet-style grid (row number gutter, sticky header) with Company
  (links to the job), Position, Salary range, Status, Marked Applied, Applied mail received, Check. One filter row:
  All rows · Confirmed · Applied, no mail · Mail, not marked Applied · Mails with no row; search; archived tabs
  toggle. Clicking a mail time opens it in the mail reader.
- **Check**: `confirmed` (Status is Applied or a later stage and a mail matches), `no-mail` (Applied, no mail),
  `not-marked` (mail matches, Status not Applied). Invalid / Expired / Other / blank are not "applied".
- **Marked Applied** = first `job_listing_status_events` "Applied" event for the row. A 5-minute tick
  (`ApplicationTrackingWorker` → `JobStatusTrackingService`) pulls changed workbooks (`SyncDirtyAsync`, a cheap
  Drive check when nothing changed) and records Status changes, so the time is accurate to ~5 minutes. Rows that
  were Applied before tracking began say "Before tracking".
- **Company and role from mails**: `MailJobDetailsService` asks the Mail Check AI key/model once per applied mail
  (structured JSON `{company, jobTitle}`; ATS / job boards are not the company; "" when the mail names none) and
  stores `JobCompany`, `JobTitle`, `JobExtractedAt` on `mail_check_processed_messages`. Body is read from the mailbox
  (6,000 chars); deleted mails fall back to sender, subject and preview. Respects the daily AI limit; usage is
  recorded under Mail Check ("Find company in applied mail"). Runs every 2 minutes, 25 mails per user per tick.
- **Matching** (`ApplicationCompanyMatcher`, whole words only, tested on 25 tricky pairs):
  - Exact: equal after case, accents, punctuation, spacing, "&"/"and" and trailing legal suffixes (Inc, LLC…).
  - Close: equal without generic words (Technologies, Labs, Group…), or a whole-word extension where the shorter
    name is distinctive (2+ words, or one 5+ letter word that isn't an everyday word like Capital / General), or
    one typo (including a swap) in a 7+ letter name.
  - Never: substrings ("Meta"/"Metabase"), shared everyday words ("Capital One"/"Capital Group").
  - No company in the mail → the sender's domain is tried (exact only; ATS, job-board and mail-service domains
    ignored) and labeled "Company from sender's address".
  - Among rows at the matched company: best company fit, then role similarity (meaningful title words), then rows
    marked Applied, rows without a mail yet, main tab. When several rows fit equally (e.g. no role in the mail) the
    UI says "N rows at this company fit; check".
  - The grid states every caveat under the mail time: close name (what the mail said), no role in mail, similar or
    different role (what the mail said), sender-domain match. Unmatched mails list the reason: no company named,
    no row for the company, or still being read.

## Consequences

Matching runs over all profiles' main and archive rows. One mail matches one row; a row can have several mails
("+N more"). Gmail and Outlook both work (Outlook moved-ID repair from ADR 048 applies to opening mails).

## Update: column filters

Every column header in the Applications grid has a filter button (sheet-style):

- Text columns (Company, Position, Platform, Salary range, Status, Check): a "Contains" box and a value list
  with counts (find, Select all / none, "Only these"); blanks show as "(Blanks)". The list is built from the
  rows left after the view and the *other* columns' filters.
- Date columns (Marked Applied, Applied mail received): all / only with a date / only empty, plus a From–To
  day range in the user's time zone and Today / Yesterday / Last 7 / Last 30 days.
- Active filters show as removable chips with "Showing X of Y rows" and "Clear all filters". The view
  buttons' counts follow the column filters, so e.g. "Platform: Greenhouse" shows Greenhouse's confirmed count.

## Update: Added → Applied timing

- Rows carry `AddedAt`, read live from each tab's **Added** column found by header
  (`ReadProfileAddedByTabAsync`, so archive tabs with older layouts work), for the selected profile only, cached
  3 minutes per user + spreadsheet. If the read fails the board still loads, without Added times.
- No Added column in the grid; Marked Applied shows "(N after added)".
- Statistics → "Applied rows confirmed by mail" has **Avg. added → Applied** per day (day the Status became
  Applied) and in total, with the number of rows averaged. Rows Applied before tracking began, rows without an
  Added time, and rows whose Applied time is earlier than Added are left out.
