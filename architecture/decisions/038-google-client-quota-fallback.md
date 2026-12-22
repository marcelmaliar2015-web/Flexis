# Google client quota fallback

## Context

Free Google Cloud projects have small Sheets API quotas (per project and per user per minute). Job Application Update, Forward, and boards hit them. Flexis stored one Google Cloud client, and a refresh token only works with the client that issued it, so a second project cannot simply be swapped in.

## Decision

- `google_client_credentials` holds several clients with `Label` and `Priority`. The lowest priority is the main client: new Job Application and Mail Check Gmail connections sign in with it. Admin manages the list on Settings (`/api/google/clients`).
- `google_connections` and `mail_connections` record `GoogleClientCredentialId`, the client that issued their tokens, so reordering or adding clients never breaks existing refresh tokens. The migration backfills existing rows with the single saved client. A null id means the client from configuration.
- Each person can link fallback clients for their Job Application Gmail (`google_fallback_grants`, Sheets-only scopes, same Google account enforced by subject).
- `GoogleSheetsQuotaFallbackHandler` on the Sheets typed `HttpClient` resends a request with the next linked client's token when Google answers 429, or 403 with a rate-limit reason. Each client is tried at most once per request, with a hard cap of 8; when all are exhausted the original quota response is returned. `GoogleClientCooldown` (in memory) skips an exhausted client for its `Retry-After` (default 60 s, clamped 15 s – 15 min). `GoogleAccessTokenRegistry` maps issued tokens (hashed) to their connection.
- Callers still receive the main client's token. Drive requests are never switched: `drive.file` only covers files the creating project made.

## Consequences

Sheets throughput scales with the number of linked projects. Each person consents once per fallback client. Drive and Gmail calls stay on the main client. Cooldowns reset when the API restarts. A client cannot be removed or have its Client ID changed while connections use it.

## Related

- [015-google-workspace-sync.md](015-google-workspace-sync.md)
- [036-job-listing-projection.md](036-job-listing-projection.md)
