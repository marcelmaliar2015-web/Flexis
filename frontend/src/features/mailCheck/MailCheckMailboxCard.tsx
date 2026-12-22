import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useTheme } from "@mui/material/styles";
import { Copy, Inbox, Mail, Plus, Unplug } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { formatMailboxScanStatus, providerLabel } from "@/features/mailCheck/mailCheckUi";
import { copyText } from "@/features/help/helpUi";
import { ConfirmDialog } from "@/features/jobApplication/jobApplicationUi";
import {
  disconnectMailCheckMailbox,
  getMailCheckMailbox,
  mailCheckMailboxQueryKey,
  mailCheckSettingsQueryKey,
  startMailCheckGmail,
  startMailCheckOutlook,
} from "@/shared/api/mailCheck";
import { appPaths } from "@/shared/config/paths";
import { formatDateTimeMedium } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { MailCheckMailboxItem } from "@/shared/types/mailCheck";
import { Bone, SectionCard, StatusChip } from "@/ui/page";

function mailboxNotice(
  result: string | null,
  reason: string | null,
): { severity: "success" | "info" | "error"; text: string } | null {
  if (result === "connected") {
    return { severity: "success", text: "Mailbox connected." };
  }
  if (result === "denied") {
    return { severity: "info", text: "Mailbox access was not granted." };
  }
  if (result === "error") {
    return {
      severity: "error",
      text: reason?.trim() || "Mailbox connect did not complete.",
    };
  }
  return null;
}

export function MailCheckMailboxCard() {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [notice, setNotice] = useState<ReturnType<typeof mailboxNotice>>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<{ id: string; label: string } | null>(null);

  const mailboxQuery = useQuery({
    queryKey: mailCheckMailboxQueryKey,
    queryFn: getMailCheckMailbox,
  });

  useEffect(() => {
    const result = searchParams.get("mailbox");
    const reason = searchParams.get("mailboxReason");
    const nextNotice = mailboxNotice(result, reason);
    if (!nextNotice) {
      return;
    }

    setNotice(nextNotice);
    void queryClient.invalidateQueries({ queryKey: mailCheckMailboxQueryKey });
    void queryClient.invalidateQueries({ queryKey: mailCheckSettingsQueryKey });
    navigate({ pathname: appPaths.settings, search: "?tab=mail-check" }, { replace: true });
  }, [navigate, queryClient, searchParams]);

  const connectGmailMutation = useMutation({
    mutationFn: () => startMailCheckGmail(`${window.location.origin}${appPaths.settings}`),
    onSuccess: (result) => {
      window.location.assign(result.authorizationUrl);
    },
  });

  const connectOutlookMutation = useMutation({
    mutationFn: () => startMailCheckOutlook(`${window.location.origin}${appPaths.settings}`),
    onSuccess: (result) => {
      window.location.assign(result.authorizationUrl);
    },
  });

  const copyGmailUrlMutation = useMutation({
    mutationFn: async () => {
      const result = await startMailCheckGmail(`${window.location.origin}${appPaths.settings}`);
      await copyText(result.authorizationUrl);
    },
    onSuccess: () => {
      setNotice({ severity: "success", text: "Gmail connect URL copied. Paste it in another browser." });
    },
  });

  const copyOutlookUrlMutation = useMutation({
    mutationFn: async () => {
      const result = await startMailCheckOutlook(`${window.location.origin}${appPaths.settings}`);
      await copyText(result.authorizationUrl);
    },
    onSuccess: () => {
      setNotice({ severity: "success", text: "Outlook connect URL copied. Paste it in another browser." });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => disconnectMailCheckMailbox(id),
    onMutate: (id) => {
      setDisconnectingId(id);
    },
    onSuccess: async () => {
      setNotice(null);
      await queryClient.invalidateQueries({ queryKey: mailCheckMailboxQueryKey });
      await queryClient.invalidateQueries({ queryKey: mailCheckSettingsQueryKey });
    },
    onSettled: () => {
      setDisconnectingId(null);
    },
  });

  const mailboxes = mailboxQuery.data?.mailboxes ?? [];
  const outlookAvailable = mailboxQuery.data?.outlookAvailable === true;

  const providerCard = { border: `1px solid ${theme.palette.divider}`, borderRadius: "10px", p: 2, display: "grid", gap: 1.25, alignContent: "start", flex: 1, minWidth: 0 } as const;

  return (
    <>
      <SectionCard
        icon={<Inbox size={17} />}
        title="Mailboxes"
        description="Connect any number of Gmail and Outlook accounts. Check all and Pinned use every connected mailbox; Job Application Gmail stays separate."
        actions={mailboxes.length > 0 ? <StatusChip status={`${mailboxes.length} connected`} tone="green" /> : mailboxQuery.isPending ? null : <StatusChip status="None connected" tone="gray" />}
      >
        <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
          {notice ? <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.text}</Alert> : null}
          {mailboxQuery.isPending ? (
            <Bone height={56} radius={10} />
          ) : mailboxes.length > 0 ? (
            <Box component="ul" aria-label="Connected mailboxes" sx={{ listStyle: "none", m: 0, p: 0, border: `1px solid ${theme.palette.divider}`, borderRadius: "10px", "& > li + li": { borderTop: `1px solid ${theme.palette.divider}` } }}>
              {mailboxes.map((mailbox: MailCheckMailboxItem) => (
                <Box component="li" key={mailbox.id} sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.5, flexWrap: "wrap" }}>
                  <Box aria-hidden sx={{ width: 32, height: 32, borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: theme.palette.surface.subtle, color: "text.secondary", flexShrink: 0 }}>
                    <Mail size={16} />
                  </Box>
                  <Box sx={{ minWidth: 0, flex: { xs: "1 1 calc(100% - 48px)", sm: 1 } }}>
                    <Box sx={{ fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {providerLabel(mailbox.provider)} · {mailbox.email}
                    </Box>
                    <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
                      Connected {formatDateTimeMedium(mailbox.connectedAt, timeZone)} · {formatMailboxScanStatus(mailbox, timeZone)}
                    </Box>
                  </Box>
                  <Button
                    variant="outlined"
                    size="small"
                    color="error"
                    startIcon={<Unplug size={14} />}
                    disabled={disconnectMutation.isPending}
                    loading={disconnectingId === mailbox.id}
                    onClick={() => setConfirmDisconnect({ id: mailbox.id, label: `${providerLabel(mailbox.provider)} · ${mailbox.email}` })}
                  >
                    Disconnect
                  </Button>
                </Box>
              ))}
            </Box>
          ) : null}
          <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 1.5 }}>
            <Box sx={providerCard}>
              <Box sx={{ fontSize: 14, fontWeight: 650 }}>Gmail</Box>
              <Box sx={{ fontSize: 13, color: "text.secondary" }}>Uses Gmail labels and stars. Add another Gmail account any time.</Box>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button size="small" startIcon={<Plus size={15} />} disabled={connectGmailMutation.isPending} loading={connectGmailMutation.isPending} onClick={() => connectGmailMutation.mutate()}>
                  Add Gmail
                </Button>
                <Button size="small" variant="outlined" startIcon={<Copy size={14} />} disabled={copyGmailUrlMutation.isPending} loading={copyGmailUrlMutation.isPending} onClick={() => copyGmailUrlMutation.mutate()}>
                  Copy URL
                </Button>
              </Box>
            </Box>
            <Box sx={{ ...providerCard, opacity: outlookAvailable ? 1 : 0.75 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Box sx={{ fontSize: 14, fontWeight: 650 }}>Outlook</Box>
                {!outlookAvailable ? <StatusChip status="Setup needed" tone="gray" /> : null}
              </Box>
              <Box sx={{ fontSize: 13, color: "text.secondary" }}>
                {outlookAvailable
                  ? "Uses Outlook categories and inbox pin. Add Microsoft 365 or Outlook.com accounts."
                  : "An admin must save the Microsoft client on Settings before Add Outlook is available."}
              </Box>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button size="small" startIcon={<Plus size={15} />} disabled={!outlookAvailable || connectOutlookMutation.isPending} loading={connectOutlookMutation.isPending} onClick={() => connectOutlookMutation.mutate()}>
                  Add Outlook
                </Button>
                <Button size="small" variant="outlined" startIcon={<Copy size={14} />} disabled={!outlookAvailable || copyOutlookUrlMutation.isPending} loading={copyOutlookUrlMutation.isPending} onClick={() => copyOutlookUrlMutation.mutate()}>
                  Copy URL
                </Button>
              </Box>
            </Box>
          </Box>
        </Box>
      </SectionCard>
      <ConfirmDialog
        open={confirmDisconnect !== null}
        title="Disconnect mailbox?"
        description={confirmDisconnect ? `${confirmDisconnect.label} stops being checked. Mail already in it is not changed, and you can connect it again any time.` : undefined}
        confirmLabel="Disconnect"
        pending={disconnectMutation.isPending}
        onClose={() => setConfirmDisconnect(null)}
        onConfirm={() => {
          if (!confirmDisconnect) return;
          disconnectMutation.mutate(confirmDisconnect.id, { onSettled: () => setConfirmDisconnect(null) });
        }}
      />
    </>
  );
}
