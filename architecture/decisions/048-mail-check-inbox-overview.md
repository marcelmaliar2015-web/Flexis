# 048. Mail Check Inbox overview and reader

## Status

Accepted

## Context

The Inbox tab only listed pinned mail live from the mailbox. There was no way to see how much mail each label got
over time, or to read a mail without leaving Flexis. Flexis' record of labeled mail (`mail_check_processed_messages`)
kept only the message id and label.

## Decision

- Each labeled-mail record also keeps thread id, subject, sender, snippet and arrival time (`ReceivedAt`). Older rows
  got subject and sender from the Mail Check log; arrival times are filled from the mailbox in batches of 40 when the
  overview loads.
- `GET api/mail-check/insights` counts labeled mail per label in hour, day or month buckets in the viewer's time zone
  (range start aligned to a whole bucket), with the same-length period before for comparison, plus hour-of-day and
  weekday totals. `GET api/mail-check/messages` lists labeled mail (label, time range, search, paging).
- `GET api/mail-check/messages/{mailboxId}/view?id=` loads one mail live (full HTML, recipients, attachments; inline
  `cid:` images embedded up to 4 MB). The web app shows it in a sandboxed iframe (no scripts, no same-origin) with a
  CSP that blocks remote images until the reader chooses "Show images".
- Charts use one sequential hue (12 labels are too many for categorical colors): volume bars, a label bar list,
  a label × period heatmap (up to 62 periods), and hour/weekday rhythm bars.
- Outlook gives a message a new id when it moves folder. `ApplyLabelAsync` (junk → inbox) and `TrashAsync` now return
  the message's id after the move, and Flexis keeps that id. Records saved with a stale id are repaired by an exact
  subject + sender lookup; mails that are really gone keep their labeled time.

## Consequences

- Counts start when Mail Check started labeling; mail never labeled by Flexis is not counted.
- Reading a mail calls Gmail or Outlook each time (cached 5 minutes in the browser).
