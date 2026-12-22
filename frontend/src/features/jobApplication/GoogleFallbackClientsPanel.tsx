import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Link2, Unlink } from "lucide-react";
import { useState } from "react";
import { GroupLabel } from "@/features/jobApplication/jobApplicationUi";
import { StatusChip } from "@/ui/page";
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
    return <StatusChip status={rateLimitedText} tone="amber" />;
  }

  if (client.isMain) {
    return <StatusChip status="Main" tone="indigo" />;
  }

  return client.linked ? <StatusChip status="Linked" tone="green" /> : <StatusChip status="Not linked" tone="gray" />;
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
    <Box>
      <GroupLabel>Fallback clients</GroupLabel>
      <Typography variant="body2" sx={{ color: "text.secondary", mb: 1.5 }}>
        When a client runs out of Google Sheets quota, Flexis retries with the next linked client. Sign in with the same
        Google account{googleEmail ? ` (${googleEmail})` : ""} for each.
      </Typography>
      {error ? (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      ) : null}
      <Box sx={(theme) => ({ border: `1px solid ${theme.palette.divider}`, borderRadius: "10px", overflow: "hidden" })}>
        {clients.map((client, index) => {
          const rateLimitedText = client.rateLimitedUntil
            ? `Rate limited until ${formatClockTime(client.rateLimitedUntil, timeZone)}`
            : null;
          return (
            <Box
              key={client.clientCredentialId}
              sx={(theme) => ({
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.5,
                px: 1.75,
                minHeight: 48,
                py: 0.75,
                flexWrap: "wrap",
                borderTop: index === 0 ? 0 : `1px solid ${theme.palette.divider}`,
              })}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0, flex: "1 1 220px" }}>
                <KeyRound size={15} style={{ flexShrink: 0, opacity: 0.6 }} aria-hidden />
                <Typography variant="body2" noWrap sx={{ fontWeight: 550, minWidth: 0 }}>
                  {client.label}
                </Typography>
                {statusChip(client, rateLimitedText)}
              </Box>
              {client.isMain ? null : client.linked ? (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Unlink size={14} />}
                  disabled={busy}
                  loading={unlinkMutation.isPending && unlinkMutation.variables === client.clientCredentialId}
                  onClick={() => unlinkMutation.mutate(client.clientCredentialId)}
                >
                  Unlink
                </Button>
              ) : (
                <Button
                  size="small"
                  startIcon={<Link2 size={14} />}
                  disabled={busy}
                  loading={linkMutation.isPending && linkMutation.variables === client.clientCredentialId}
                  onClick={() => linkMutation.mutate(client.clientCredentialId)}
                >
                  Link
                </Button>
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
