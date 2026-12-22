# Financial invoices and Pay

## Context

Financial showed what Applied and Interview rows are worth (main, archived, lifetime), but not what is still owed
after paying, and kept no record of payments.

## Decision

- **Open invoice** at the top of Financial: per profile, `new applied = lifetime applied − applied on paid
  invoices` and the same for interviews, priced at the profile's current Apply / Bonus rates (first pipeline entry
  per profile; entries on the same profile share rows). Total = sum of lines. Lifetime counts come from the same
  cached board as the rest of Financial.
- **Pay** (`POST api/job-application/financial/invoice/pay {expectedTotal, note}`) stores a
  `job_financial_invoices` row: number (1, 2, 3… per user, never reused), period start (previous paid time, null for
  the first), paid time, amount, counts, lines JSON, note. The lines are the baseline for the next invoice, so the
  open invoice starts again from $0.00. The request carries the total the user saw; if the bill changed, 409 with
  the new amount. One payment at a time per user; nothing to pay → 400.
- **Undo** (`POST invoices/{id}/undo`): only the latest non-undone invoice; it is kept, marked Undone, and its rows
  return to the open invoice.
- **Invoice history** (`GET invoices`): every invoice, newest first, viewable in a dialog and printable / savable
  as PDF (print view in a new window).
- Rows billed earlier whose Status changed later (Applied → Interview, or cleared) show up as negative quantities
  on the next invoice, so totals always match lifetime pricing.
- Activity log entries `financial / invoice-paid` and `financial / invoice-undo`.

## Consequences

Rate changes apply only to work not invoiced yet. Snapshots and charts are unchanged (they track value, not
payments).
