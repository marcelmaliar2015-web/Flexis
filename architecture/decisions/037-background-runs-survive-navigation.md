# Background runs survive navigation

## Context

Update All, Forward All, Delete All, and the manual Mail Check run are client-driven loops of API calls. Their state lived in hooks on `JobApplicationPage` and `MailCheckPage`. Leaving the page unmounted the progress UI while the loop kept calling the API. Returning showed no progress, re-enabled the buttons so a second run could overlap the first, and Mail Check reported the still-running check as "Interrupted by refresh". Per-row Update and Forward on the pipeline entry page lost their loading state the same way.

## Decision

- `PipelineBulkRunProvider` and `MailCheckRunProvider` (`app/providers`) own `usePipelineBulkRun` and `useMailCheckRun`. `AuthenticatedLayout` mounts them, so run state lives for the signed-in session, not the page. Pages read them with `usePipelineBulkRunState` / `useMailCheckRunState`.
- The bulk run keeps its finished-result notice, so it still shows after navigating back.
- Per-row Update and Forward use mutation keys under `jobPipelineRunMutationKey`. The entry page reads `useIsMutating` for its loading state, so it is restored on return.
- `shared/ui/BusyLabel` shows a small spinner next to the left-nav item (Job Application, Mail Check) and the page tab (Operations, Check) while a run is in progress.

## Consequences

Runs and their progress continue across page changes inside the signed-in shell. A full browser refresh still stops client-driven loops (Mail Check reports it as before). Signing out unmounts the providers.

## Related

- [010-job-application-pipeline.md](010-job-application-pipeline.md)
- [019-mail-check.md](019-mail-check.md)
- [027-mail-check-server-auto-check.md](027-mail-check-server-auto-check.md)
