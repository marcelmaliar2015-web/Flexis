# Job Application Profiles tab

## Context

Pipeline Operations and Financial already pair profiles with sources and rates, but there was no workspace table focused on profile detail and apply status. Users needed a clickable profile list and a dedicated profile page.

## Decision

Job Application adds a Profiles tab. It has one table with one row per profile (title, sheet URL, created, Edit/Delete). Its Pipeline column lists the profile's pipeline entries as source plus apply and bonus rate; each opens `/job-application/profiles/:entryId`. Profiles without pipeline entries show "Not paired". That page shows sheet link, editable rates, apply status (today / archived / lifetime Applied, Interview, listing totals, and price), profile info, and banned companies. `JobFinancialRowDto` includes `profileId` and `profileUrl` so the table does not join catalogs on the client.

## Consequences

Operations remains the place for Update, Forward, and pairing edits. Profiles is the read-and-detail surface for profile financial and catalog context. It is also where profiles, profile info, sources, and source location tabs are created, edited, and deleted (moved from Settings → Job Application, which keeps Gmail and default rates). `/job-application?tab=profiles` deep-links the tab. Help and architecture list Profiles beside Operations and Financial.
