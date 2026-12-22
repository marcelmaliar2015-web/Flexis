# Salary range column on profile sheets

## Context

jobright sends a salary text with most jobs (`salaryDesc`, e.g. `$92K/yr - $164K/yr`, `Up to $180K/yr`,
`$75/hr - $85/hr`). The fetch already wrote it into the JD text ("Salary: …" in the facts block at the top),
but it was hard to see on the profile sheet.

## Decision

- Profile main tabs get a **Salary range** column right after JD and before Download:
  `Company Name, Position, Link, JD, Salary range, Download, Status, Issue, Added` (A–I).
- The value is read from the JD's facts block (`JobSalary.FromJd`: the first lines up to the first blank line,
  line starting `Salary:`), so it works for rows already on the source tab and needs no source-sheet change.
  Listings from other sources without that line get an empty cell.
- It is locked like every column except Status and Issue (the Flexis lock leaves only those editable).
- Upgrade of existing tabs (`EnsureProfileSalaryColumnAsync`, run first inside `EnsureProfileAddedColumnAsync`,
  by every pipeline run and once at startup by `ProfileSheetLayoutWorker`): when the header has JD in D followed by
  Download, insert one column at E (`insertDimension`, Google shifts data, table, protections, dropdowns and
  conditional formats with it), rename the table columns, set the header and width, and fill E from each row's JD.
  Any other header order is refused with a message instead of guessing.
- Reads of profile tabs find columns by header name (`ProfileLayout`), because archive tabs keep the layout they
  were made with (no Salary range). Writers that go by position (Download link, Status) first check the header
  of their column and refuse if it isn't the expected one.
- The Added column moved from H to I; its index is derived from the column list, not a constant.

## Consequences

The search-base workbook layout is unchanged. Archive tabs made before this keep 8 columns.
