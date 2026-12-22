# Backend API

## Style

ASP.NET Core controllers. JSON camelCase. Enums as strings. Route prefix `api/`. CORS policy `Frontend` allows `Frontend:Origins`. OpenAPI mapped in Development at `/openapi/v1.json` (anonymous). Application exceptions map to Problem Details (`401`, `400`, `404`, `409`, `500`).

## Endpoints

| Method | Path | Access | Response |
| --- | --- | --- | --- |
| GET | `/api/health` | Anonymous | `200` or `503` + `HealthStatusDto` |
| POST | `/api/auth/sign-in` | Anonymous | `200` + `SignInResultDto` |
| GET | `/api/auth/me` | Authenticated | `200` + `UserDto` |
| PUT | `/api/auth/me` | Authenticated | `200` + `UserDto` |
| GET | `/api/users` | Admin | `200` + `UserDto[]` |
| POST | `/api/users` | Admin | `201` + `UserDto` |
| PUT | `/api/users/{id}` | Admin | `200` + `UserDto` |
| DELETE | `/api/users/{id}` | Admin | `204` |
| GET | `/api/google/client` | Admin | `200` + `GoogleClientSettingsDto` |
| GET | `/api/google/clients` | Admin | `200` + `GoogleClientItemDto[]` (priority order; first is main) |
| POST | `/api/google/clients` | Admin | `200` + `GoogleClientItemDto` |
| PUT | `/api/google/clients/{id}` | Admin | `200` + `GoogleClientItemDto` (blank secret keeps current) |
| DELETE | `/api/google/clients/{id}` | Admin | `204`; `400` while connections use it |
| POST | `/api/google/clients/{id}/move` | Admin | `200` + `GoogleClientItemDto[]`; body `{ direction: "Up" \| "Down" }` |
| POST | `/api/google/connections/fallback-clients/{clientId}/start` | User | `200` + `GoogleConnectStartDto` |
| DELETE | `/api/google/connections/fallback-clients/{clientId}` | User | `204` |
| GET | `/api/microsoft/client` | Admin | `200` + `MicrosoftClientSettingsDto` |
| PUT | `/api/microsoft/client` | Admin | `200` + `MicrosoftClientSettingsDto` |
| GET | `/api/google/connections` | Authenticated | `200` + `GoogleConnectionStatusDto` |
| POST | `/api/google/connections/start` | Authenticated | `200` + `GoogleConnectStartDto` |
| GET | `/api/google/connections/callback` | Anonymous | `302` to the Job Application return URL |
| DELETE | `/api/google/connections` | Authenticated | `204` |
| GET | `/api/job-application/profiles` | Authenticated | `200` + `JobCatalogItemDto[]` from PostgreSQL |
| POST | `/api/job-application/profiles` | Authenticated | `201` + `JobCatalogItemDto` |
| PUT | `/api/job-application/profiles/{id}` | Authenticated | `200` + `JobCatalogItemDto` |
| DELETE | `/api/job-application/profiles/{id}` | Authenticated | `204` |
| GET | `/api/job-application/profiles/{id}/info` | Authenticated | `200` + `ProfileInfoDto` |
| PUT | `/api/job-application/profiles/{id}/info` | Authenticated | `200` + `ProfileInfoDto` |
| GET | `/api/job-application/profiles/{id}/banned-companies` | Authenticated | `200` + `ProfileBannedCompanyDto[]` |
| POST | `/api/job-application/profiles/{id}/banned-companies` | Authenticated | `201` + `ProfileBannedCompanyDto` |
| PUT | `/api/job-application/profiles/{id}/banned-companies/{companyId}` | Authenticated | `200` + `ProfileBannedCompanyDto` |
| DELETE | `/api/job-application/profiles/{id}/banned-companies/{companyId}` | Authenticated | `204` |
| GET | `/api/job-application/profiles/{id}/banned-matches` | Authenticated | `200` + `ProfileBannedMatchesDto` |
| GET | `/api/job-application/sources` | Authenticated | `200` + `JobCatalogItemDto[]` from PostgreSQL |
| POST | `/api/job-application/sources` | Authenticated | `201` + `JobCatalogItemDto` |
| PUT | `/api/job-application/sources/{id}` | Authenticated | `200` + `JobCatalogItemDto` |
| DELETE | `/api/job-application/sources/{id}` | Authenticated | `204` |
| GET | `/api/job-application/jobright` | Authenticated | `200` + `JobrightStatusDto` (session state, active filter, target, max new jobs, schedule, next run, last run, running progress) |
| PUT | `/api/job-application/jobright/session` | Authenticated | `200` + `JobrightStatusDto`; body `{ session }` (Cookie header value); checked with jobright before saving, `400` if rejected |
| POST | `/api/job-application/jobright/session/check` | Authenticated | `200` + `JobrightStatusDto` (marks connected or expired, refreshes filter name) |
| DELETE | `/api/job-application/jobright/session` | Authenticated | `200` + `JobrightStatusDto` |
| PUT | `/api/job-application/jobright/settings` | Authenticated | `200` + `JobrightStatusDto`; body `{ sourceId, locationSheetId, maxNewJobs, intervalHours }` |
| POST | `/api/job-application/jobright/run` | Authenticated | `200` + `JobrightStatusDto` with `running`; `409` if a run is already going |
| DELETE | `/api/job-application/jobright/history` | Authenticated | `200` + `JobrightStatusDto`; clears fetch history and the newest-first bookmark; `409` while a fetch runs |
| GET | `/api/automation/pipelines` | Authenticated | `200` + `AutomationPipelinesDto` (per pipeline row schedule, interval options, running and last run) |
| PUT | `/api/automation/pipelines/{pipelineId}` | Authenticated | `200` + `AutomationPipelinesDto`; body `{ enabled, intervalHours, generateResumes }` |
| POST | `/api/automation/pipelines/run` | Authenticated | `200` + `AutomationPipelinesDto`; body `{ pipelineIds?, generateResumes }` (empty = all rows); `409` while a run is active |
| GET | `/api/usage/summary` | Authenticated | `200` + `AiUsageSummaryDto`; query `range`, `from`, `to`, `key` (id or `none`), `feature`, `purpose`, `model`, `profileId`, `granularity` (hour, day, month), `tz` |
| GET | `/api/usage/events` | Authenticated | `200` + `AiUsageEventPageDto`; same filters plus `q`, `page`, `pageSize` |
| GET | `/api/job-application/sources/{id}/locations` | Authenticated | `200` + `SourceLocationDto[]` (also adds the Added column to older tabs and stamps blank Added cells; returns `rows`, `lastAdded`, `addedColumn`) |
| POST | `/api/job-application/sources/{id}/locations` | Authenticated | `201` + `SourceLocationDto` |
| PUT | `/api/job-application/sources/{id}/locations/{sheetId}` | Authenticated | `200` + `SourceLocationDto` |
| DELETE | `/api/job-application/sources/{id}/locations/{sheetId}` | Authenticated | `204` |
| GET | `/api/job-application/pipeline` | Authenticated | `200` + `JobPipelineBoardDto` |
| POST | `/api/job-application/pipeline` | Authenticated | `201` + `JobPipelineEntryDto` |
| PUT | `/api/job-application/pipeline/{id}` | Authenticated | `200` + `JobPipelineEntryDto` |
| DELETE | `/api/job-application/pipeline` | Authenticated | `204` |
| DELETE | `/api/job-application/pipeline/{id}` | Authenticated | `204` |
| POST | `/api/job-application/pipeline/update-all` | Authenticated | `200` + `JobPipelineUpdateResultDto` |
| POST | `/api/job-application/pipeline/forward-all` | Authenticated | `200` + `JobPipelineBatchForwardResultDto` |
| POST | `/api/job-application/pipeline/{id}/update` | Authenticated | `200` + `JobPipelineUpdateResultDto` |
| POST | `/api/job-application/pipeline/{id}/forward` | Authenticated | `200` + `JobPipelineForwardResultDto` |
| GET | `/api/job-application/financial` | Authenticated | `200` + `JobFinancialBoardDto` |
| GET | `/api/job-application/financial/history` | Authenticated | `200` + `JobFinancialSnapshotDto[]` |
| GET | `/api/job-application/financial/statistics` | Authenticated | `200` + `JobStatisticsBoardDto` |
| PUT | `/api/job-application/financial/defaults` | Authenticated | `200` + `JobFinancialDefaultsDto` |
| PUT | `/api/job-application/financial/rows/{entryId}/rates` | Authenticated | `200` + `JobFinancialRowDto` |
| GET | `/api/job-application/resume` | Authenticated | `200` + `JobResumeBoardDto` |
| PUT | `/api/job-application/resume/owner-options` | Authenticated | `200` + `JobResumeBoardDto` |
| PUT | `/api/job-application/resume/profiles/{profileId}` | Authenticated | `200` + `JobResumeBoardDto` |
| GET | `/api/ai-keys` | Authenticated | `200` + `AiApiKeyBoardDto` |
| POST | `/api/ai-keys` | Authenticated | `200` + `AiApiKeyBoardDto` |
| PUT | `/api/ai-keys/{id}` | Authenticated | `200` + `AiApiKeyBoardDto` |
| DELETE | `/api/ai-keys/{id}` | Authenticated | `200` + `AiApiKeyBoardDto` |
| GET | `/api/ai-keys/{id}/models` | Authenticated | `200` + `AiModelsDto` (Test) |
| PUT | `/api/ai-keys/assignments/mail-check` | Authenticated | `200` + `AiApiKeyBoardDto`; body `{ apiKeyId, model? }` (null model keeps the saved one) |
| PUT | `/api/ai-keys/assignments/resume-profiles/{profileId}` | Authenticated | `200` + `AiApiKeyBoardDto`; body `{ apiKeyId, model? }` (empty model = default) |
| GET | `/api/job-application/resume/summary` | Authenticated | `200` + `JobResumeProfileSummaryDto[]` |
| GET | `/api/job-application/resume/profiles/{profileId}/listings` | Authenticated | `200` + `JobResumeListingsDto` |
| GET | `/api/job-application/resume/profiles/{profileId}/listings/content?listingKey=` | Authenticated | `200` + `JobResumeContentDto` (prompt sent and AI reply of the latest attempt; Two step adds `method`, `careerPrompt`, `careerResponse`, `careerText`); `404` when none saved |
| POST | `/api/job-application/resume/profiles/{profileId}/generate` | Authenticated | `200` + `JobResumeRunDto`; `409` if a run is active for the profile |
| GET | `/api/job-application/resume/runs` | Authenticated | `200` + `JobResumeRunDto[]` |
| POST | `/api/job-application/resume/runs/{runId}/cancel` | Authenticated | `200` + `JobResumeRunDto` |
| GET | `/api/job-application/resume/styles/{styleId}/preview` | Anonymous | `200` PNG (sample resume, no user data) |
| GET | `/api/job-application/search` | Authenticated | `200` + `JobSearchMetaDto` |
| POST | `/api/job-application/search` | Authenticated | `200` + `JobSearchResultDto` |
| POST | `/api/job-application/listings/sync` | Authenticated | `200` + `JobListingSyncResultDto` |
| POST | `/api/job-application/listings/reindex` | Authenticated | `200` + `JobListingSyncResultDto` |
| GET | `/api/job-application/logs` | Authenticated | `200` + `JobApplicationLogPageDto` |
| GET | `/api/mail-check/settings` | Authenticated | `200` + `MailCheckSettingsDto` |
| PUT | `/api/mail-check/settings` | Authenticated | `200` + `MailCheckSettingsDto` |
| GET | `/api/mail-check/models` | Authenticated | `200` + `MailCheckModelsDto` |
| POST | `/api/mail-check/run` | Authenticated | `200` + `MailCheckRunDto` |
| GET | `/api/mail-check/inbox` | Authenticated | `200` + `MailCheckInboxDto` |
| GET | `/api/mail-check/need-action` | Authenticated | `200` + `MailCheckInboxDto` |
| GET | `/api/mail-check/logs` | Authenticated | `200` + `MailCheckActionLogPageDto` |
| GET | `/api/mail-check/usage` | Authenticated | `200` + `MailCheckUsageDto` |
| GET | `/api/mail-check/mailbox` | Authenticated | `200` + `MailMailboxStatusDto` |
| POST | `/api/mail-check/mailbox/gmail/start` | Authenticated | `200` + `MailConnectStartDto` |
| POST | `/api/mail-check/mailbox/outlook/start` | Authenticated | `200` + `MailConnectStartDto` |
| GET | `/api/mail-check/mailbox/outlook/callback` | Anonymous | Redirect to Settings (or legacy Mail Check) with `?mailbox=` |
| DELETE | `/api/mail-check/mailbox/{id}` | Authenticated | `204` |
| POST | `/api/diagnostics/events` | Authenticated | `204` |

`UserDto`: `id`, `email`, `displayName`, `role`, `isActive`, `timeZoneId`, `createdAt`. Role values: `Admin`, `User`, `Viewer`. `timeZoneId` is an IANA zone id or empty (UI then uses the device zone). `PUT /api/auth/me` body: `displayName`, `timeZoneId`, `password` (omit or blank to keep the current password). Email, role, and active cannot change on that path. Admin user PUT body: `displayName`, `role`, `isActive`, `password` (optional).

`GoogleClientSettingsDto`: `clientId`, `hasSecret`. PUT body: `clientId`, `clientSecret` (omit or blank to keep the stored secret). The secret is never returned.

`MicrosoftClientSettingsDto`: `clientId`, `hasSecret`. PUT body: `clientId`, `clientSecret` (omit or blank to keep the stored secret). The secret is never returned.

`GoogleConnectionStatusDto`: `configured`, `connected`, `googleEmail`, `connectedAt`, `capabilities`. `configured` is true when an admin has saved the Google Cloud client (or config fallback is set) and `Google:RedirectUri` is set. `GoogleConnectStartDto`: `authorizationUrl`. Start body: `returnUrl` (origin must be in `Frontend:Origins`, path `/settings` or legacy `/job-application`).

`JobCatalogItemDto`: `id`, `title`, `createdAt`, `url`, `spreadsheetId`. Write body: `title`. Create makes a Google Sheet in `Flexis` / `Job Application` / `Profiles` or `Sources`; `url` is that spreadsheet. Duplicate title per kind for that user: `409`. Missing item: `404`. Gmail must be connected to create, rename a sheet, delete a sheet, manage locations, or edit profile info. Profile title cannot be `Profile` (reserved for the info tab). Profile main tab name is the title. Each profile workbook also has a `Profile` info tab (Field / Value) for optional Name, Address, Mail, Password, LinkedIn, Phone, Sex, Target Rate (Monthly), Race, and Veteran Status. That tab is fully locked for invited editors (view only). `ProfileInfoDto` / PUT body use those fields as optional strings. Source first tab is `US`. Tabs use a fixed 21 pixel row height (Profile info tab uses 28). Body cells use black text and wrap with no overflow. The header keeps navy background and light text. The connected owner can edit every cell. Invited editors can edit only Status and Issue on the named profile main tab. Numbered profile log tabs, the Profile info tab, and source tabs are owner-only to edit.

`SourceLocationDto`: `sheetId`, `name`. Write body: `name`. Locations are source spreadsheet tabs. Duplicate name: `409`. Last location cannot be deleted: `409`.

`JobPipelineBoardDto`: `entries`, `profiles`, `sources` (each source includes `locations`). `JobPipelineEntryDto`: `id`, `profileId`, `sourceId`, `locationSheetId`, `locationName`, `createdAt`. Write body: `profileId`, `sourceId`, `locationSheetId`. Duplicate profile and source location: `409`. Delete All removes every pipeline entry for that user. Listings already on profile sheets stay. Update copies Company Name, Position, Link, and JD from that source tab onto the named profile main tab immediately after the last filled listing row, after removing blank rows between filled listings, and skips rows already present (`added`, `skipped`) or banned (`banned`). Each Update replaces that profile's Today copy batch with keys for every non-banned source listing in that Update (appended and skipped duplicates — never the full main sheet). Bans are per profile. Update All does that for every pipeline entry. After Update, invited editors can edit Status and Issue only on rows still present in the current source; other listing rows are fully locked. Forward renames the current main tab to the next unused number (`1`, `2`, `3`, …) and creates a new empty main tab with the original name (`archivedSheetName`, `mainSheetName`). Forward All does that once per distinct profile (`forwarded`). Then it reapplies owner lock; invited editors can still edit Status and Issue on the new named main tab. Numbered log tabs stay owner-only.

`ProfileBannedCompanyDto`: `id`, `companyName`, `createdAt`. Write body: `companyName`. Duplicate after name folding: `409`. Too-generic name: `400`. `ProfileBannedMatchesDto`: `matches` array of `companyName`, `position`, `link`, `matchedBan`. Matches are scanned from that profile's `profile_main` projection rows. Each matching row gets Status `Banned` on the sheet and in the projection. See [012-pipeline-banned-companies.md](../decisions/012-pipeline-banned-companies.md) and [036-job-listing-projection.md](../decisions/036-job-listing-projection.md).

`JobFinancialBoardDto`: `defaults` (`applyRate`, `bonusRate`), `rows`, main totals (`allPrice`, `allTotal`, `allReady`, `allNotReady`, `allApplied`, `allInterviews`, `allUnapplied`), today totals (`todayAll*`), archived totals (`archivedAll*`), lifetime totals (`lifetimeAll*`), `history` (`JobFinancialSnapshotDto[]`, oldest first, up to 14 days of UTC hours). Loading the board reads listing counts from the projection, upserts this hour's snapshot, and syncs listing Status state/events. Board cache TTL is 10 minutes. `JobFinancialSnapshotDto`: `capturedOn`, `capturedHour`, `capturedAt`, today (last Update) / main / archived / lifetime `price`, `total`, `applied`, `interviews`. `JobFinancialRowDto`: `entryId`, `profileId`, `profileTitle`, `profileUrl`, `sourceLabel`, main / today / archived / lifetime fields including `ready`, `notReady`, `applied`, `interviews`, `unapplied`, `price`, plus `applyRate`, `bonusRate`. Ready means Download is filled (Status ignored). Not ready means Download and Status are both blank; a filled Status is not not-ready. Applied, Interview, and Unapplied (blank Status) count only among ready rows. `JobStatisticsBoardDto`: `profiles` (main and today counts including ready/not ready, plus rates), `history` (status-event volumes per profile UTC hour), `all*` (main), `todayAll*` (last Update). Loading statistics upserts per-profile hourly last-Update snapshots. Price is `applied * applyRate + interviews * bonusRate` per period. Defaults PUT and row rates PUT body: `applyRate`, `bonusRate` (0 to 10000). Missing pipeline row: `404`. See [013-job-application-financial-logs.md](../decisions/013-job-application-financial-logs.md), [028-financial-performance-snapshots.md](../decisions/028-financial-performance-snapshots.md), [033-job-application-statistics.md](../decisions/033-job-application-statistics.md), and [036-job-listing-projection.md](../decisions/036-job-listing-projection.md).

`JobResumeBoardDto`: `jobMasterUrl`, `ownerOptions`, `profiles` (`profileId`, `title`, `url`, `method`, `prompt`, `resumeStyle`, `owner`, `apiKeyId`, `apiKeyName`, `provider`, `model`, `modelIsDefault`, `careerPrompt`, `twoStepResumePrompt`), `methods` (`id`, `name`, `description`), `styles` (`id`, `name`, `description`), `modelDefaults` (`openAiDefaultModel`, `anthropicDefaultModel`). Owner options PUT body: `ownerOptions` (string array). Profile resume PUT body: optional `prompt`, `resumeStyle` (1 to 12), `owner` (must be in saved owner options when set), `method` (`generic` or `two-step`), `careerPrompt` and `twoStepResumePrompt` (Two step prompts; omitted keeps the saved ones), `model` (empty for the cost-effective default; must match the provider of the key assigned on Settings → API keys). `JobResumeListingsDto`: `profileId`, `profileTitle`, `listings` (`rowNumber`, `listingKey`, `companyName`, `position`, `link`, `jd` preview, `downloadUrl`, `status` none/generated/failed/queued/running, `error`, `generatedAt`, `hasContent`), `generatedCount`, `ready`, `notReadyReason`, `provider`, `model`, `styleId`, `activeRun`. `AiApiKeyBoardDto`: `keys` (`id`, `name`, `provider`, `hint`, `warning`, `usedBy`, `createdAt`, `updatedAt`), `mailCheck` and `resumeProfiles` assignments (`feature`, `profileId`, `apiKeyId`, `status` ready/unassigned/problem, `detail`, `model`). Create body: `name`, `provider` (`anthropic`/`openai`), `key`. Update body: optional `name`; `key` with optional `provider` replaces the secret. Assign body: `apiKeyId` (null unassigns). See [041](../decisions/041-named-ai-api-keys.md). `JobResumeProfileSummaryDto`: `profileId`, `profileTitle`, `totalRows` (non-empty main-tab rows), `generated` (Download holds a URL), `toGenerate`, `error` (set when that profile's sheet could not be read). Generate body: `items` (`rowNumber`, `listingKey`; at most 200). `JobResumeRunDto`: `runId`, `profileId`, `profileTitle`, `state` (running/completed/cancelled), `total`, `completed`, `succeeded`, `failed`, `provider`, `model`, `startedAt`, `finishedAt`, `items` (`listingKey`, `rowNumber`, `companyName`, `position`, `state`, `url`, `error`, `startedAt`, `finishedAt`, `steps` (`key`, `label`, `state`, `startedAt`, `finishedAt`, `detail`)). See [040-resume-generation-generic.md](../decisions/040-resume-generation-generic.md). Saving syncs the `job-master` spreadsheet in the Flexis Drive root with a `Profile Management` tab. Rows include profiles with any of prompt, resume style, or owner set. Gmail must be connected to save. See [024-resume-generation-job-master.md](../decisions/024-resume-generation-job-master.md).

`JobSearchMetaDto`: `profiles` (`profileId` nullable, `title`), `statuses`, `searchBaseUrl`, `searchBaseSpreadsheetId`. Ensures Drive workbook `search-base` under Job Application with Main columns Company Name, Position, Link, JD, Download, Status, Issue, Profile. `JobSearchRequest` body: optional `profile`, `companyName`, `position`, `link`, `jd`, `status`. `JobSearchResultDto`: `items` (`rank`, `score`, listing fields, `source` `profile`|`profile-archive`|`profile-archive:{tab}`|`search-base`, `spreadsheetUrl`, `profileId`), `scanned`, `searchBaseUrl`. Profile and Status are exact filters when set; text fields use weighted fuzzy ranking against the listing projection (main, archive, and search-base). `JobListingSyncResultDto`: `checked`, `pulled`. Sync pulls only spreadsheets whose Drive `modifiedTime` changed; reindex force-pulls every profile workbook and search-base. See [035-job-application-listing-search.md](../decisions/035-job-application-listing-search.md) and [036-job-listing-projection.md](../decisions/036-job-listing-projection.md).

`JobApplicationLogDto`: `id`, `occurredAt`, `category`, `action`, `summary`, `detail`. `JobApplicationLogPageDto`: `items`, `page`, `pageSize`, `totalCount`, `totalPages`. Query: `page`, `pageSize` (default 50, max 100), optional `category`, optional `q`. Categories: `pipeline`, `catalog`, `financial`, `resume`, `account`.

`MailCheckSettingsDto`: `hasApiKey` (active provider has a key), `model` (OpenAI model), `provider` (`openai`|`anthropic`), `hasOpenAiApiKey`, `hasAnthropicApiKey`, `anthropicModel`, `classifierPrompt`, `defaultClassifierPrompt`, `labelActions`, `defaultLabelActions`, `needActionLabels`, `defaultNeedActionLabels`, `autoCheckEnabled`, `autoCheckIntervalSeconds` (20), last-run counts, `mailboxes` (`id`, `provider`, `email`, `connectedAt`, `checkedNewestAt`, `checkedUntilAt`, `lastScanAt`, `scanCaughtUp`), `outlookAvailable`. PUT body: optional `provider` (`openai`|`anthropic`), `apiKey` (OpenAI; omit or blank to keep), `clearApiKey`, optional `model` (OpenAI model), optional `anthropicApiKey` (must start with `sk-ant-`; omit or blank to keep), optional `clearAnthropicApiKey`, optional `anthropicModel` (must start with `claude-`), optional `classifierPrompt`, optional `labelActions` (all twelve label slugs required when sent), optional `needActionLabels` (at least one slug when sent), optional `autoCheckEnabled`. Keys are never returned. `MailMailboxStatusDto`: `outlookAvailable`, `mailboxes` (same item shape). `POST /api/mail-check/mailbox/gmail/start` body: `returnUrl` (must be `/settings` or legacy `/mail-check` on an allowed origin). Returns `authorizationUrl`. OAuth callback redirects with `?mailbox=connected|denied|error`. `DELETE /api/mail-check/mailbox/{id}` disconnects that Mail Check mailbox. `MailCheckModelsDto`: `models` (`id`, `recommended`) from the provider in optional query `provider` (`openai`|`anthropic`; default the active provider) with that provider's stored key. `MailCheckRunDto`: `busy`, `processed`, `labeled`, `trashed`, `skipped`, `errors`, `hasMore`, `scanned`, `alreadySeen`, `mailboxId`, `mailboxEmail`, `mailboxProvider`, `items` (each item includes `messageId`, classified `label`, mailbox action `action`, mailbox id/email/provider). Each run classifies one new message per mailbox. Run body: `force`, optional `mailboxId` (one mailbox; omit for all), `resetCursor` (restart candidate scan). `MailCheckInboxDto`: pinned messages from every connected mailbox; each item includes mailbox id/email/provider. Query `label` is a pin-configured classifier slug. `GET /api/mail-check/need-action` returns labeled mail whose label is in `needActionLabels` (pin or keep). `GET /api/mail-check/logs` query: `page`, `pageSize` (default 50, max 100), optional `source` (`auto`|`manual`), optional `action`, optional `mailboxId`, optional `q`. Returns `MailCheckActionLogPageDto`: `items`, `page`, `pageSize`, `totalCount`, `totalPages`. Each `MailCheckActionLogDto`: `id`, `runId`, `occurredAt`, `source`, `mailboxId`, `mailboxEmail`, `mailboxProvider`, `messageId`, `subject`, `from`, `action`, `label`, `detail`, `durationMs`. Actions include `pin`, `trash`, `keep`, `already_checked`, `error`, and `run_completed`. `GET /api/mail-check/usage` returns `MailCheckUsageDto`: `lifetime` and `today` totals (`callCount`, `promptTokens`, `completionTokens`, `totalTokens`, `estimatedCostUsd`) plus `history` (up to 14 days of hourly points, oldest first: `capturedOn`, `capturedHour`, `updatedAt`, same counters, `lastModel`). Cost is estimated from OpenAI and Claude list rates. No mailbox connected or missing key for the active provider: `400`. See [019-mail-check.md](../decisions/019-mail-check.md), [023-multi-mailbox-mail-check.md](../decisions/023-multi-mailbox-mail-check.md), [026-mail-check-action-log.md](../decisions/026-mail-check-action-log.md), [029-mail-check-openai-usage.md](../decisions/029-mail-check-openai-usage.md), and [039-mail-check-claude-provider.md](../decisions/039-mail-check-claude-provider.md).

`DiagnosticsEventRequest`: `severity` (`error` or `warning`), `source`, `message`, optional `method`, `path`, `status`, `detail`. Appends one JSON line to `.flexis/issue-log.jsonl`. See [020-issue-notifications.md](../decisions/020-issue-notifications.md).

## Contracts and errors

Unknown routes: framework 404. Invalid sign-in: `401`. Duplicate email: `409`. Last active admin cannot be demoted, deactivated, or deleted: `409`. Google start with a missing client or a bad return URL: `400`. Invalid catalog title or location: `400`. Sheets calls without a connected Gmail: `400`. Google Sheets errors: `400`. Mail Check without a connected mailbox or an OpenAI key: `400`. OpenAI errors: `400`. Health does not throw to the client; failed checks become unhealthy entries. API exceptions and client diagnostic events are appended to `.flexis/issue-log.jsonl`. Development 500 Problem Details use the exception message.

## Related

- [overview.md](overview.md)
- [security.md](security.md)
- [../frontend/state.md](../frontend/state.md)
- [../decisions/006-google-oauth-job-application.md](../decisions/006-google-oauth-job-application.md)
- [../decisions/008-job-catalog-google-sheets.md](../decisions/008-job-catalog-google-sheets.md)
- [../decisions/009-google-client-in-settings.md](../decisions/009-google-client-in-settings.md)
- [../decisions/010-job-application-pipeline.md](../decisions/010-job-application-pipeline.md)
- [../decisions/012-pipeline-banned-companies.md](../decisions/012-pipeline-banned-companies.md)
- [../decisions/013-job-application-financial-logs.md](../decisions/013-job-application-financial-logs.md)
- [../decisions/017-signed-in-account-profile.md](../decisions/017-signed-in-account-profile.md)
- [../decisions/019-mail-check.md](../decisions/019-mail-check.md)
- [../decisions/020-issue-notifications.md](../decisions/020-issue-notifications.md)
- [../decisions/026-mail-check-action-log.md](../decisions/026-mail-check-action-log.md)
- [../decisions/028-financial-performance-snapshots.md](../decisions/028-financial-performance-snapshots.md)
- [../decisions/029-mail-check-openai-usage.md](../decisions/029-mail-check-openai-usage.md)
- [../decisions/035-job-application-listing-search.md](../decisions/035-job-application-listing-search.md)
- [../decisions/036-job-listing-projection.md](../decisions/036-job-listing-projection.md)
