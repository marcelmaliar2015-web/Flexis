import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { Check, CircleCheck, Copy, Mail, Unplug } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import {
  disconnectGoogleConnection,
  getGoogleConnection,
  googleConnectionQueryKey,
  startGoogleConnection,
} from "@/shared/api/google";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { appPaths } from "@/shared/config/paths";
import { GoogleFallbackClientsPanel } from "@/features/jobApplication/GoogleFallbackClientsPanel";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import { ConfirmDialog, GroupLabel } from "@/features/jobApplication/jobApplicationUi";
import { userFacingError } from "@/shared/api/errors";
import { CardSkeleton, SectionCard, StatusChip } from "@/ui/page";

function copyText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value);
  }

  return new Promise((resolve, reject) => {
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (copied) {
      resolve();
      return;
    }

    reject(new Error("Copy failed."));
  });
}

function googleNotice(result: string | null): { severity: "success" | "info" | "error"; text: string } | null {
  if (result === "connected") {
    return { severity: "success", text: "Gmail is connected." };
  }
  if (result === "denied") {
    return { severity: "info", text: "Google access was not granted." };
  }
  if (result === "error") {
    return { severity: "error", text: "Google connect did not complete." };
  }
  if (result === "fallback-linked") {
    return { severity: "success", text: "Fallback client linked." };
  }
  if (result === "fallback-mismatch") {
    return {
      severity: "error",
      text: "That was a different Google account. Link the fallback client with the same account as your Gmail connection.",
    };
  }
  return null;
}

export function JobApplicationGmailCard() {
  const theme = useTheme();
  const permissions = usePermissions();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [notice, setNotice] = useState<ReturnType<typeof googleNotice>>(null);

  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
  });

  useEffect(() => {
    const result = searchParams.get("google");
    const nextNotice = googleNotice(result);
    if (!nextNotice) {
      return;
    }

    setNotice(nextNotice);
    void queryClient.invalidateQueries({ queryKey: googleConnectionQueryKey });
    void refreshJobApplicationWorkspace(queryClient);
    navigate({ pathname: appPaths.settings, search: "?tab=job-application" }, { replace: true });
  }, [navigate, queryClient, searchParams]);

  const connectMutation = useMutation({
    mutationFn: () => startGoogleConnection(`${window.location.origin}${appPaths.settings}`),
    onSuccess: (result) => {
      window.location.assign(result.authorizationUrl);
    },
  });

  const copyUrlMutation = useMutation({
    mutationFn: async () => {
      const result = await startGoogleConnection(`${window.location.origin}${appPaths.settings}`);
      await copyText(result.authorizationUrl);
    },
    onSuccess: () => {
      setNotice({ severity: "success", text: "Connect URL copied. Paste it in another browser." });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: disconnectGoogleConnection,
    onSuccess: async () => {
      setNotice(null);
      await queryClient.invalidateQueries({ queryKey: googleConnectionQueryKey });
      await refreshJobApplicationWorkspace(queryClient);
    },
  });

  const status = connectionQuery.data;
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  return (
    <Stack spacing={2}>
      {notice ? (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      ) : null}
      {connectionQuery.isPending && !status ? (
        <CardSkeleton lines={4} />
      ) : (
        <SectionCard
          icon={<Mail size={17} />}
          title="Gmail"
          description="The same Google consent covers Sheets and Drive. Flexis keeps its files under Flexis / Job Application / Profiles and Sources. Drive access stays limited to files this app creates or you open with Flexis."
          actions={status?.connected ? <StatusChip status="Connected" tone="green" /> : <StatusChip status="Not connected" tone="gray" />}
          footer={
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "flex-end" }}>
              {status?.connected ? (
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<Unplug size={15} />}
                  disabled={disconnectMutation.isPending}
                  loading={disconnectMutation.isPending}
                  onClick={() => setConfirmDisconnect(true)}
                >
                  Disconnect
                </Button>
              ) : null}
              <Button
                variant="outlined"
                startIcon={<Copy size={15} />}
                disabled={!status?.configured || status.connected || copyUrlMutation.isPending}
                loading={copyUrlMutation.isPending}
                onClick={() => copyUrlMutation.mutate()}
              >
                Copy URL
              </Button>
              <Button
                startIcon={<Mail size={15} />}
                disabled={!status?.configured || status.connected || connectMutation.isPending}
                loading={connectMutation.isPending}
                onClick={() => connectMutation.mutate()}
              >
                Connect Gmail
              </Button>
            </Box>
          }
        >
          <Stack spacing={2.5}>
            {connectionQuery.isError && !status ? (
              <Alert severity="error">{userFacingError(connectionQuery.error) ?? "Could not load the Gmail connection."}</Alert>
            ) : null}
            {status && !status.configured ? (
              <Alert severity="info">
                An Admin of your group must save the Google Cloud client in Settings → Group first. That
                is one client for the group, not each person's Gmail.{" "}
                {permissions.canEdit("Integrations") ? (
                  <Link component={RouterLink} to={appPaths.settingsGroupTab}>
                    Open Settings
                  </Link>
                ) : (
                  <Link component={RouterLink} to={appPaths.help}>
                    Open Help
                  </Link>
                )}
              </Alert>
            ) : null}
            {status?.connected && status.googleEmail ? (
              <Box sx={(theme) => ({ display: "flex", alignItems: "center", gap: 1.25, p: 1.5, borderRadius: "10px", bgcolor: theme.palette.surface.subtle, border: `1px solid ${theme.palette.divider}`, minWidth: 0 })}>
                <Box sx={(theme) => ({ width: 32, height: 32, borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0, color: "success.main", bgcolor: alpha(theme.palette.success.main, 0.12) })}>
                  <CircleCheck size={16} />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 12, color: "text.secondary", fontWeight: 550 }}>Connected account</Typography>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                    {status.googleEmail}
                  </Typography>
                </Box>
              </Box>
            ) : null}
            {status?.connected ? (
              <GoogleFallbackClientsPanel
                clients={status.fallbackClients}
                googleEmail={status.googleEmail}
              />
            ) : null}
            {(status?.capabilities ?? []).length > 0 ? (
              <Box>
                <GroupLabel>What Flexis can do</GroupLabel>
                <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 1 }}>
                  {(status?.capabilities ?? []).map((capability) => (
                    <Box component="li" key={capability} sx={{ display: "flex", alignItems: "flex-start", gap: 1, fontSize: 14 }}>
                      <Check size={16} style={{ flexShrink: 0, marginTop: 2 }} color={theme.palette.success.main} aria-hidden />
                      {capability}
                    </Box>
                  ))}
                </Box>
              </Box>
            ) : null}
          </Stack>
        </SectionCard>
      )}
      <ConfirmDialog
        open={confirmDisconnect}
        title="Disconnect Gmail?"
        description="Flexis stops reading mail and editing your sheets until you connect again. Your sheets and data stay."
        confirmLabel="Disconnect Gmail"
        pending={disconnectMutation.isPending}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={() => disconnectMutation.mutate(undefined, { onSettled: () => setConfirmDisconnect(false) })}
      />
    </Stack>
  );
}
