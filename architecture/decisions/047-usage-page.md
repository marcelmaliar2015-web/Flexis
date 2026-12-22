# 047: Usage page and per-request AI usage log

## Context
AI cost was only visible in pieces: Mail Check kept hourly totals (no key), resume generation kept a cost per
listing. There was no way to see spend per API key, per purpose, or over time across features.

## Decision
- New table `ai_usage_events`: one row per AI request with user, key id and key name (snapshot), provider, model,
  feature (`mail-check`, `resume`), purpose ("Classify mail", "Resume (one step)", "Resume step 1: career",
  "Resume step 2: resume"), profile, subject (mailbox · subject, or company · position), tokens and estimated cost.
- `AiUsageService.RecordAsync` is called after every successful model call in Mail Check and resume generation.
  It never throws, so tracking can't break a feature.
- History from before this change was imported once by the migration (resume generations and Mail Check hourly
  totals), marked `Imported`, with no key (the key wasn't recorded then).
- API: `GET api/usage/summary` (totals for today, this month, all time and the chosen range; breakdowns by key,
  purpose, model and profile; a series per hour, day or month in the user's time zone) and `GET api/usage/events`
  (paged log with search). Both accept `range` (today, yesterday, 24h, 7d, 30d, 90d, month, last-month, year) or
  from/to, and filters key, feature, purpose, model and profileId.
- New left-bar page **Usage**.
- Costs are estimates at list prices from `OpenAiTokenPricing`, which now also covers older Claude models and the
  Haiku 5.5 long-context rate. Model dropdowns show each model's price from the same table (`price unknown` when
  the table has none).

## Update: daily spend limit per API key

- Each key has `DailyLimitEnabled` and `DailyLimitUsd`, set on Settings → API keys (switch + amount; saved through
  `PUT api/ai-keys/{id}` with `dailyLimitEnabled` / `dailyLimitUsd`). The key list shows today's spend.
- "Today" is midnight to midnight in the user's time zone (UTC when none is set), summed from `ai_usage_events`.
- `AiDailyLimitService` is checked before work starts: Mail Check before each message (the run stops with the limit
  message, the message stays unprocessed), resume generation when a run is started (`400` with the message) and
  before each listing (remaining listings become `skipped`, not failed, so they stay "not generated").
- The check runs before a request, so the request that crosses the limit still completes: a day can go over the
  limit by about one request's cost.
