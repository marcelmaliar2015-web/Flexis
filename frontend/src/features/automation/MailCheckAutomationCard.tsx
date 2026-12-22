import Alert from "@mui/material/Alert";
import Link from "@mui/material/Link";
import Switch from "@mui/material/Switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Note } from "@/features/automation/automationUi";
import { userFacingError } from "@/shared/api/errors";
import {
  bumpMailCheckSettingsRevision,
  getMailCheckSettings,
  mailCheckSettingsQueryKey,
  updateMailCheckSettings,
} from "@/shared/api/mailCheck";
import { appPaths } from "@/shared/config/paths";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { CardSkeleton, ErrorState, SectionCard, SettingRow, SettingRows, StatusChip } from "@/ui/page";

/** Mail Check's server auto check, mirrored here so every trigger can be managed in one place. */
export function MailCheckAutomationCard() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const settingsQuery = useQuery({ queryKey: mailCheckSettingsQueryKey, queryFn: getMailCheckSettings });
  const settings = settingsQuery.data;
  const mutation = useMutation({
    mutationFn: (enabled: boolean) => updateMailCheckSettings({ autoCheckEnabled: enabled }),
    onSuccess: async () => {
      setError(null);
      bumpMailCheckSettingsRevision(queryClient);
      await queryClient.invalidateQueries({ queryKey: mailCheckSettingsQueryKey });
    },
    onError: (failure) => setError(userFacingError(failure) ?? "Could not save."),
  });

  if (settingsQuery.isPending) {
    return <CardSkeleton lines={3} />;
  }

  const mailboxes = settings?.mailboxes.length ?? 0;
  const blocker = !settings
    ? null
    : !settings.hasApiKey
      ? "Assign an API key to Mail Check on Settings → API keys."
      : mailboxes === 0
        ? "Connect a mailbox on Mail Check first."
        : null;
  const active = Boolean(settings?.autoCheckEnabled) && blocker === null;
  const interval = settings?.autoCheckIntervalSeconds ?? 20;

  return (
    <SectionCard
      title="Mail Check"
      icon={<Mail size={18} />}
      description={
        <>
          Classifies new mail in your connected mailboxes on the server. Labels, actions and the prompt are set on{" "}
          <Link component={RouterLink} to={appPaths.mailCheck}>
            Mail Check
          </Link>
          ; this switch is the same one as there.
        </>
      }
      actions={<StatusChip status={active ? "Watching" : "Off"} tone={active ? "green" : "gray"} />}
    >
      {settingsQuery.isError ? (
        <ErrorState compact message="Could not load the Mail Check settings." onRetry={() => void settingsQuery.refetch()} retrying={settingsQuery.isFetching} />
      ) : (
        <SettingRows>
          {error || blocker ? (
            <div>
              {error ? (
                <Alert severity="error" onClose={() => setError(null)} sx={{ mb: blocker ? 1.5 : 0 }}>
                  {error}
                </Alert>
              ) : null}
              {blocker ? <Alert severity="info">{blocker}</Alert> : null}
            </div>
          ) : null}
          <SettingRow
            title="Auto check"
            description={
              active
                ? `Runs every ${interval} seconds while on${mailboxes > 0 ? `, across ${mailboxes} mailbox${mailboxes === 1 ? "" : "es"}` : ""}.`
                : `Checks every ${interval} seconds while on.`
            }
            control={
              <Switch
                checked={settings?.autoCheckEnabled ?? false}
                disabled={!settings || mutation.isPending}
                onChange={(event) => mutation.mutate(event.target.checked)}
                slotProps={{ input: { "aria-label": "Auto check" } }}
              />
            }
          />
          <SettingRow
            title="Last check"
            description={
              <>
                {settings?.lastRunAt
                  ? `${formatDateTime(settings.lastRunAt, timeZone)}: labeled ${settings.lastLabeled}, trashed ${settings.lastTrashed}.`
                  : "No check has run yet."}
                {settings?.lastError ? <Note color="error.main">Last error: {settings.lastError}</Note> : null}
              </>
            }
          />
        </SettingRows>
      )}
    </SectionCard>
  );
}
