# 043. Sources tab and source Added column

Date: 2026-12-18

## Status

Accepted

## Context

Sources and their location tabs were managed on Job Application → Profiles, next to profiles.
Source sheets had no record of when a row arrived, and a fetch engine that writes listings into
source sheets is planned.

## Decision

- Job Application gets a **Sources** tab (`?tab=sources`) holding the Sources catalog panel and the
  Locations panel. Profiles keeps profiles and profile info only.
- Source location tabs get a fifth column, **Added** (E), formatted `yyyy-mm-dd hh:mm` in the
  spreadsheet's own time zone.
- `IGoogleSheetsWorkspace.StampSourceRowsAsync` upgrades older tabs (header, width, number format,
  and widens banding and the basic filter to A:E so sorting keeps Added with its row) and writes the
  current time into blank Added cells of rows that have data in A:C. If E1 already holds another
  header, the tab is left alone and reported with `addedColumn = false`.
- It runs when the Sources tab lists locations (all tabs of that source, one metadata read, one
  batchGet of A:C and E, at most one batchUpdate) and before pipeline Update reads a location.
  Failures there never block the list or Update.
- A row pasted by hand gets the time Flexis first sees it, not the paste time: Sheets keeps no per-row
  creation time without Apps Script. Rows written by the future fetch engine will carry their exact time.

## Consequences

- Listing locations on the Sources tab writes to the sheet when there is something to stamp.
- Reads of source listings stay on A:D; Added is not copied to profile sheets.
