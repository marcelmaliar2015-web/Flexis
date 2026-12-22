# Permanent job IDs

## Context

The user wants every job that has a resume and a job link to carry an ID, to find it by that ID in Search, and to
see the resume link in search results.

## Decision

- New table `job_listing_identities`: per-user sequence `Number`, shown as **FX-00123**. Unique per
  (user, profile, listing key) and per (user, number). Numbers are never reused.
- A profile main or archive row gets an ID once both Link and Download (resume) are filled. Search-base rows have
  no profile, so they get none.
- New IDs are numbered in resume-creation order (latest generation per listing), rows without a generation last.
  Company, position, link and the latest resume link are stored with the ID, so an ID still resolves after its row
  left every sheet (Search shows it as "No longer on a sheet").
- `JobListingIdentityService.EnsureAsync` assigns (one assignment at a time per process). It runs on every Search
  and Applications load and in the 5-minute status pass, which then writes the **ID** column (K, after "Applied
  after posting") on profile main tabs, only cells that differ. The startup layout upgrade adds the column with the
  same safety checks as "Applied after posting". It is locked like the other non-Status/Issue columns.
- Search: new exact **ID** filter (accepts FX-00123, fx123, 123); results show ID and a Resume link.
  Applications tab: ID column (filterable, included in quick search) with a Resume link.
