# Notifications (header bell)

## Context

The user wants a bell in the header that shows suggestions (such as interviews found in mail) and reports
conditions like an AI key that used up its daily limit, covering everything in Flexis worth acting on. The existing
"Issues" button is a per-tab technical error log and stays as it is.

## Decision

- Notifications are **derived, not stored**: `NotificationService.GetAsync` rebuilds them from the current state of
  each feature on every request (polled every 60 s by the bell). Nothing has to be emitted from the workers, and a
  notification disappears by itself once its cause is gone.
- Sources (category, severity):
  - interviews: pending mail suggestion (warning), past interview still Not started (warning), interview within
    24 h (info);
  - mail: mailboxes connected but no Mail Check AI key (critical), Mail Check LastError (warning), mail on the
    Need action tab (warning, one summary item; the live mailbox list, cached per user for 2 minutes, dropped
    when the user acts on a mail in the reader or a check finishes, so handled mail leaves the bell);
  - ai: key at the daily limit (critical) or at >= 80 % (warning), per day in the key's zone;
  - jobright: session expired (critical), last fetch failed (warning) / partial (info);
  - automation: last pipeline run failed (warning);
  - resume: runs finished in the last 24 h (success, or warning with failures);
  - integrations: Google client missing or not connected (critical), fallback client rate limited (info);
  - sheets: Status temporarily unlocked (info).
  Each source is isolated; a failing source is reported in `Unavailable` instead of failing the bell.
- Each notification has a stable **key** and a **fingerprint** of its content. `user_notification_states` keeps
  read/dismissed per key; a new fingerprint (for example a new day at the AI limit, or a rescheduled interview)
  shows it unread again. States of notifications that have been gone for a week are pruned.
- `user_notification_preferences` mutes whole categories; critical items are always shown.
- API: `GET api/notifications`, `POST api/notifications/read|dismiss` with `{items:[{key,fingerprint}]|null}`
  (null = all shown), `PUT api/notifications/preferences` with `{muted:[...]}`.
- UI: `NotificationBell` in the header (right side: bell, Issues, clock, account; left beside the logo: Mail Check auto status and sheet refresh; connection statuses moved to the Dashboard Connections panel): unread badge (red when a critical item is unread),
  Unread/All, action link that navigates and marks read, Mark read, dismiss, Mark all read, a settings view with
  per-category mutes and optional browser desktop alerts (stored in localStorage; once per notification version,
  critical/warning only, while Flexis is open). Mail Check now honours `?tab=` so links can open Need action.

## Consequences

- No delivery outside the open app (no e-mail/push); desktop alerts need a Flexis tab open.
- Each poll runs several cheap queries plus the Google status check; acceptable at one user per minute.
