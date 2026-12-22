import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { userFacingError } from "@/shared/api/errors";
import { googleConnectionQueryKey, startGoogleFallbackLink, unlinkGoogleFallback } from "@/shared/api/google";
import { appPaths } from "@/shared/config/paths";
import { formatClockTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { GoogleFallbackClient } from "@/shared/types/google";

type GoogleFallbackClientsPanelProps = {
  clients: GoogleFallbackClient[];
  googleEmail: string | null;
};

function statusChip(client: GoogleFallbackClient, rateLimitedText: string | null) {
  if (rateLimitedText) {
    return <Chip size="small" color="warning" label={rateLimitedText} />;
  }

  if (client.isMain) {
    return <Chip size="small" color="primary" label="Main" />;
  }

  return client.linked ? (
    <Chip size="small" color="success" label="Linked" />
  ) : (
    <Chip size="small" label="Not linked" />
  );
}

export function GoogleFallbackClientsPanel({ clients, googleEmail }: GoogleFallbackClientsPanelProps) {
  const queryClient = useQueryClient();
  const timeZone = useTimeZone();
  const [error, setError] = useState<string | null>(null);

  const linkMutation = useMutation({
    mutationFn: (clientId: string) =>
      startGoogleFallbackLink(clientId, `${window.location.origin}${appPaths.settings}`),
    onSuccess: (result) => window.location.assign(result.authorizationUrl),
    onError: (caught) => setError(userFacingError(caught)),
  });

  const unlinkMutation = useMutation({
    mutationFn: (clientId: string) => unlinkGoogleFallback(clientId),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: googleConnectionQueryKey });
    },
    onError: (caught) => setError(userFacingError(caught)),
  });

  const fallbacks = clients.filter((client) => !client.isMain);
  if (fallbacks.length === 0) {
    return null;
  }

  const busy = linkMutation.isPending || unlinkMutation.isPending;

  return (
    <Stack spacing={1.5}>
      <Stack spacing={0.5}>
        <Typography variant="subtitle2" component="h3">
          Fallback clients
        </Typography>
        <Typography variant="body2" color="text.secondary">
          When a client runs out of Google Sheets quota, Flexis retries with the next linked client. Sign in
          with the same Google account{googleEmail ? ` (${googleEmail})` : ""} for each.
        </Typography>
      </Stack>
      {error ? (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {clients.map((client) => {
        const rateLimitedText = client.rateLimitedUntil
          ? `Rate limited until ${formatClockTime(client.rateLimitedUntil, timeZone)}`
          : null;
        return (
          <Stack
            key={client.clientCredentialId}
            direction="row"
            spacing={1.5}
            sx={{ alignItems: "center", justifyContent: "space-between" }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
              <Typography variant="body2" noWrap>
                {client.label}
              </Typography>
              {statusChip(client, rateLimitedText)}
            </Stack>
            {client.isMain ? null : client.linked ? (
              <Button
                size="small"
                variant="outlined"
                disabled={busy}
                loading={unlinkMutation.isPending && unlinkMutation.variables === client.clientCredentialId}
                onClick={() => unlinkMutation.mutate(client.clientCredentialId)}
              >
                Unlink
              </Button>
            ) : (
              <Button
                size="small"
                disabled={busy}
                loading={linkMutation.isPending && linkMutation.variables === client.clientCredentialId}
                onClick={() => linkMutation.mutate(client.clientCredentialId)}
              >
                Link
              </Button>
            )}
          </Stack>
        );
      })}
    </Stack>
  );
}
