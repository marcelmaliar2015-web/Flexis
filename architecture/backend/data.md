# Backend data

## Persistence

Two stores, registered in `Flexis.Infrastructure.DependencyInjection`.

| Store | Use | Access |
| --- | --- | --- |
| PostgreSQL | Relational data, users, Google connections, Google Cloud client, Microsoft client, job catalog items, pipeline entries, banned companies, financial settings, financial snapshots, listing copy batches, listing status events, listing projections, sheet sync states, activity logs, Mail Check settings, processed messages, and action logs | EF Core `FlexisDbContext`, connection `ConnectionStrings:Postgres` |
| MongoDB | Document data | `IMongoClient` singleton, `IMongoDatabase` named `Mongo:Database` |

Local containers: `docker-compose.yml` (user `flexis`, password `flexis`, database `flexis`).

## Entities

`User` in `Flexis.Domain.Users`. Table `users`, unique email. `TimeZoneId` is an IANA zone string (max 64, empty until the user sets one). EF configuration: `Persistence/Postgres/Users/UserConfiguration.cs`.

`GoogleConnection` in `Flexis.Domain.Google`. Table `google_connections`, unique `UserId`, cascade from `users`. EF configuration: `Persistence/Postgres/Google/GoogleConnectionConfiguration.cs`. Refresh and access tokens are stored protected, not as plaintext. Drive folder IDs for `Flexis`, `Job Application`, `Profiles`, and `Sources` are stored on the same row.

`GoogleClientCredentials` in `Flexis.Domain.Google`. Table `google_client_credentials`. One or more Flexis Google Cloud web clients with `Label` and `Priority` (lowest is the main client). The secret is stored protected. `google_connections` and `mail_connections` store `GoogleClientCredentialId` (restrict delete). EF configuration: `Persistence/Postgres/Google/GoogleClientCredentialsConfiguration.cs`.

`GoogleFallbackGrant` in `Flexis.Domain.Google`. Table `google_fallback_grants`, unique (`GoogleConnectionId`, `GoogleClientCredentialId`), cascade from `google_connections` and `google_client_credentials`. Protected Sheets-only tokens for the same Google account under a fallback client. See [../decisions/038-google-client-quota-fallback.md](../decisions/038-google-client-quota-fallback.md).

`MicrosoftClientCredentials` in `Flexis.Domain.Microsoft`. Table `microsoft_client_credentials`. One Flexis Azure app for Mail Check Outlook. The secret is stored protected. EF configuration: `Persistence/Postgres/Microsoft/MicrosoftClientCredentialsConfiguration.cs`.

`JobCatalogItem` in `Flexis.Domain.JobApplication`. Table `job_catalog_items`. Kind is `Profile` or `Source`. Unique (`UserId`, `Kind`, `Title`), cascade from `users`. `SpreadsheetId` and `Url` store the Google Sheet Flexis created. EF configuration: `Persistence/Postgres/JobApplication/JobCatalogItemConfiguration.cs`. `createdAt` is set on create and is not editable. Source locations live as tabs in that spreadsheet, not as rows.

`JobPipelineEntry` in `Flexis.Domain.JobApplication`. Table `job_pipeline_entries`. Unique (`UserId`, `ProfileId`, `SourceId`, `LocationSheetId`), cascade from `users`. `ApplyRate` and `BonusRate` are per row. EF configuration: `Persistence/Postgres/JobApplication/JobPipelineEntryConfiguration.cs`.

`JobProfileBannedCompany` in `Flexis.Domain.JobApplication`. Table `job_profile_banned_companies`. Unique (`ProfileId`, `MatchKey`), cascade from `job_catalog_items` where kind is Profile. EF configuration: `Persistence/Postgres/JobApplication/JobProfileBannedCompanyConfiguration.cs`.

`JobFinancialSettings` in `Flexis.Domain.JobApplication`. Table `job_financial_settings`. Unique `UserId`, cascade from `users`. Default apply rate 0.06 and bonus rate 1.5. EF configuration: `Persistence/Postgres/JobApplication/JobFinancialSettingsConfiguration.cs`.

`JobFinancialSnapshot` in `Flexis.Domain.JobApplication`. Table `job_financial_snapshots`. Unique (`UserId`, `CapturedHour`) UTC hour, cascade from `users`. Concurrent Financial/Statistics loads upsert the current hour safely. `CapturedOn` is the UTC date of that hour. Stores today (last Update batch), main sheet, archived, and lifetime price and listing counts. EF configuration: `Persistence/Postgres/JobApplication/JobFinancialSnapshotConfiguration.cs`. See [028-financial-performance-snapshots.md](../decisions/028-financial-performance-snapshots.md).

`JobProfileStatisticsSnapshot` in `Flexis.Domain.JobApplication`. Table `job_profile_statistics_snapshots`. Unique (`UserId`, `ProfileId`, `CapturedHour`) UTC hour, cascade from `users` and `job_catalog_items`. Stores last-Update cohort applied, interviews, unapplied (blank Status), total, and price. EF configuration: `Persistence/Postgres/JobApplication/JobProfileStatisticsSnapshotConfiguration.cs`. See [033-job-application-statistics.md](../decisions/033-job-application-statistics.md).

`JobListingCopyBatch` / `JobListingCopyItem` in `Flexis.Domain.JobApplication`. Tables `job_listing_copy_batches` and `job_listing_copy_items`. Each Update replaces the profile batch with keys for every non-banned source listing from that Update (appended and skipped duplicates). Cascade from `users` and profile catalog items. EF configuration: `Persistence/Postgres/JobApplication/JobListingTrackingConfiguration.cs`.

`JobListingStatusState` / `JobListingStatusEvent` in `Flexis.Domain.JobApplication`. Tables `job_listing_status_states` and `job_listing_status_events`. State is last known Status per listing key; events record transitions to Applied or Interview with `OccurredAt`. Cascade from `users` and profile catalog items. Same EF configuration file as copy batches.

`JobListingProjection` in `Flexis.Domain.JobApplication`. Table `job_listing_projections`. Per-user mirrored listing rows with `Source` `profile_main` | `profile_archive` | `search_base`, optional `ProfileId`, `ArchiveTab`, listing fields, `ListingKey`, `RowNumber`, `ContentHash`, `SyncedAt`. Unique (`UserId`, `Source`, `ProfileId`, `ArchiveTab`, `ListingKey`). Cascade from `users`. EF configuration: `Persistence/Postgres/JobApplication/JobListingProjectionConfiguration.cs`. See [036-job-listing-projection.md](../decisions/036-job-listing-projection.md).

`JobSheetSyncState` in `Flexis.Domain.JobApplication`. Table `job_sheet_sync_states`. Unique (`UserId`, `SpreadsheetId`). Stores Drive `modifiedTime` and `LastSyncedAt` for dirty-pull gating. Cascade from `users`. Same EF configuration file as listing projections.

`JobResumeSettings` in `Flexis.Domain.JobApplication`. Table `job_resume_settings`. Unique `UserId`, cascade from `users`. Stores owner option list JSON and job-master spreadsheet id and url. EF configuration: `Persistence/Postgres/JobApplication/JobResumeSettingsConfiguration.cs`.

`JobProfileResumeSettings` in `Flexis.Domain.JobApplication`. Table `job_profile_resume_settings`. Unique `ProfileId`, cascade from `job_catalog_items`. Per-profile prompt, resume style (1–12), owner, generation `Method` (`ResumeGenerationMethod`, default `Generic`), `ApiKeyId` (nullable, `ai_api_keys`, set null on delete; assigned on Settings → API keys), and `Model` (empty = cost-effective default). `CareerPrompt` and `TwoStepResumePrompt` hold the Two step method's step 1 and step 2 prompts ([042](../decisions/042-resume-generation-two-step.md)). EF configuration: `Persistence/Postgres/JobApplication/JobProfileResumeSettingsConfiguration.cs`.

`JobResumeGeneration` in `Flexis.Domain.JobApplication`. Table `job_resume_generations`. One row per resume generation attempt: user, profile, run id, listing key, company, position, link, method, provider, model, style, success, Drive file id, URL, error or warning, prompt and completion tokens, estimated cost, created time. Indexes on (`ProfileId`, `CreatedAt`) and `RunId`; cascade from `users` and `job_catalog_items`. The latest row per listing key gives the failed status and the previous Drive file to trash. See [040](../decisions/040-resume-generation-generic.md).

`JobApplicationLog` in `Flexis.Domain.JobApplication`. Table `job_application_logs`. Cascade from `users`. Listed with server pagination and optional category or text filters. EF configuration: `Persistence/Postgres/JobApplication/JobApplicationLogConfiguration.cs`.

`MailCheckSettings` in `Flexis.Domain.MailCheck`. Table `mail_check_settings`. Unique `UserId`, cascade from `users`. `ApiKeyId` (nullable, `ai_api_keys`, set null on delete) is the key assigned on Settings → API keys; `Provider` int (`0` OpenAI, `1` Anthropic) mirrors that key's provider and picks the classifier and model. `Model` is the OpenAI model (default `gpt-4.1-mini`); `AnthropicModel` is the Claude model (default `claude-opus-5-5`). Auto-check eligibility needs an assigned key. See [041](../decisions/041-named-ai-api-keys.md). See [039-mail-check-claude-provider.md](../decisions/039-mail-check-claude-provider.md). Optional `ClassifierPrompt` text; empty uses the built-in default. `LabelActionsJson` text maps each classifier label slug to `pin`, `trash`, or `keep`. `NeedActionLabelsJson` text lists label slugs shown on the Need action tab. `AutoCheckEnabled` bool defaults true. EF configuration: `Persistence/Postgres/MailCheck/MailCheckSettingsConfiguration.cs`.

`MailConnection` in `Flexis.Domain.MailCheck`. Table `mail_connections`. Unique (`UserId`, `Provider`, `ExternalSubject`), cascade from `users`. Provider is `Gmail` or `Outlook`. Refresh and access tokens are stored protected. EF configuration: `Persistence/Postgres/MailCheck/MailConnectionConfiguration.cs`.

`MailCheckProcessedMessage` in `Flexis.Domain.MailCheck`. Table `mail_check_processed_messages`. `MessageId` is `varchar(512)` so Outlook Graph ids fit. `Label` stores the classifier label slug. Unique (`MailConnectionId`, `MessageId`), cascade from `users` and from `mail_connections`. EF configuration: `Persistence/Postgres/MailCheck/MailCheckProcessedMessageConfiguration.cs`.

`MailCheckScanState` in `Flexis.Domain.MailCheck`. Table `mail_check_scan_states`. One row per mailbox connection. `CheckedNewestAt` is the newest message date processed. `CheckedUntilAt` is the oldest message date processed in the current scan. `LastScanAt` is the last scan time. `ScanCaughtUp` is true when inbox and junk folders are exhausted. Unique `MailConnectionId`, cascade from `users` and from `mail_connections`. EF configuration: `Persistence/Postgres/MailCheck/MailCheckScanStateConfiguration.cs`.

`MailCheckActionLog` in `Flexis.Domain.MailCheck`. Table `mail_check_action_logs`. Cascade from `users`. Optional `MailConnectionId` set null on mailbox disconnect. Indexes on `(UserId, OccurredAt)`, source, action, mailbox, and `RunId`. Listed with server pagination. EF configuration: `Persistence/Postgres/MailCheck/MailCheckActionLogConfiguration.cs`. See [026-mail-check-action-log.md](../decisions/026-mail-check-action-log.md).

`MailCheckUsageHour` in `Flexis.Domain.MailCheck`. Table `mail_check_usage_hours`. One row per user per UTC hour (`CapturedHour`, unique with `UserId`). Stores classify call count, prompt/completion/total tokens, estimated USD cost, and last model. Cascade from `users`. EF configuration: `Persistence/Postgres/MailCheck/MailCheckUsageHourConfiguration.cs`. See [029-mail-check-openai-usage.md](../decisions/029-mail-check-openai-usage.md).

## Migrations

EF Core migrations in `Flexis.Infrastructure`. In Development the API runs `PostgresStartup.InitializeAsync` (migrate, then seed users if the table is empty).

## Related

- [overview.md](overview.md)
- [structure.md](structure.md)

`AiApiKey` in `Flexis.Domain.Ai`. Table `ai_api_keys`. Named Claude/OpenAI key per user: `Name` (unique per user), `Provider`, `KeyProtected` (AES-GCM), timestamps; cascade from `users`. Referenced by `mail_check_settings.ApiKeyId` and `job_profile_resume_settings.ApiKeyId` with `ON DELETE SET NULL`. EF configuration: `Persistence/Postgres/Ai/AiApiKeyConfiguration.cs`. See [041](../decisions/041-named-ai-api-keys.md).

`JobResumeGenerationPrompt` in `Flexis.Domain.JobApplication`. Table `job_resume_generation_prompts`, key `GenerationId` (one-to-one with `job_resume_generations`, cascade). Holds the system prompt, prompt, and raw AI reply of one attempt, plus the private Drive prompt file id and URL. Two step attempts also keep `CareerPrompt`, `CareerResponse`, and `CareerText` (empty for Generic). See [040](../decisions/040-resume-generation-generic.md) and [042](../decisions/042-resume-generation-two-step.md).
