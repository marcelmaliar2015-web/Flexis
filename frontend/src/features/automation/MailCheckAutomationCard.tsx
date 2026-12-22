import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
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

  const mailboxes = settings?.mailboxes.length ?? 0;
  const blocker = !settings
    ? null
    : !settings.hasApiKey
      ? "Assign an API key to Mail Check on Settings → API keys."
      : mailboxes === 0
        ? "Connect a mailbox on Mail Check first."
        : null;
  const active = Boolean(settings?.autoCheckEnabled) && blocker === null;

  return (
    <Card>
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Typography variant="h6" component="h2">
              Mail Check
            </Typography>
            <Chip
              size="small"
              color={active ? "success" : "default"}
              variant={active ? "filled" : "outlined"}
              label={active ? "Watching" : "Off"}
            />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 820 }}>
            Classifies new mail in your connected mailboxes on the server, every{" "}
            {settings?.autoCheckIntervalSeconds ?? 20} seconds while on. Labels, actions and the prompt are set on{" "}
            <Link component={RouterLink} to={appPaths.mailCheck}>
              Mail Check
            </Link>
            ; this switch is the same one as there.
          </Typography>
          {error ? (
            <Alert severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          ) : null}
          {blocker ? <Alert severity="info">{blocker}</Alert> : null}
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            sx={{ alignItems: { sm: "center" }, border: 1, borderColor: "divider", borderRadius: 1, p: 2 }}
          >
            <FormControlLabel
              disabled={!settings || mutation.isPending}
              control={
                <Switch
                  checked={settings?.autoCheckEnabled ?? false}
                  onChange={(event) => mutation.mutate(event.target.checked)}
                />
              }
              label="Auto check"
            />
            <Typography variant="body2" color="text.secondary">
              {mailboxes > 0 ? `${mailboxes} mailbox${mailboxes === 1 ? "" : "es"} connected. ` : ""}
              {settings?.lastRunAt
                ? `Last check ${formatDateTime(settings.lastRunAt, timeZone)}: labeled ${settings.lastLabeled}, trashed ${settings.lastTrashed}.`
                : "No check has run yet."}
              {settings?.lastError ? ` Last error: ${settings.lastError}` : ""}
            </Typography>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
