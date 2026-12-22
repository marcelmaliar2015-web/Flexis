import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import { relativeTime, type ServiceState } from "@/features/dashboard/dashboardStats";
import { LinesSkeleton, Panel, PanelHeader, StatusBadge } from "@/features/dashboard/dashboardUi";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import { getMailCheckMailbox, mailCheckMailboxQueryKey } from "@/shared/api/mailCheck";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { appPaths } from "@/shared/config/paths";

type ConnectionCell = {
  id: string;
  name: string;
  state: ServiceState;
  stateLabel: string;
  detail: string;
  to: string;
  action: string;
};

/**
 * Connections, moved here from the header: the user's Google account (Sheets, Drive, Gmail), the admin OAuth
 * clients for Google and Microsoft, and each mailbox Mail Check reads.
 */
export function ConnectionsPanel({ now }: { now: number }) {
  const permissions = usePermissions();
  const isAdmin = permissions.canEdit("Integrations");
  const google = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
    enabled:
      permissions.canView("Integrations") ||
      permissions.canView("JobApplication") ||
      permissions.canView("MailCheck") ||
      permissions.canView("Automation"),
  });
  const mailbox = useQuery({
    queryKey: mailCheckMailboxQueryKey,
    queryFn: getMailCheckMailbox,
    enabled: permissions.canView("MailCheck") || permissions.canView("Integrations") || permissions.canView("Automation"),
  });

  const cells: ConnectionCell[] = [];
  const g = google.data;
  const clientPath = isAdmin ? appPaths.settingsGroupTab : appPaths.help;
  if (google.isError) {
    cells.push({ id: "google", name: "Google account", state: "warning", stateLabel: "Unknown", detail: "Status could not be loaded.", to: appPaths.jobApplication, action: "Job Application" });
  } else if (g) {
    cells.push(
      g.connected
        ? {
            id: "google",
            name: "Google account",
            state: "ok",
            stateLabel: "Connected",
            detail: `${g.googleEmail ?? "Connected"} · Sheets, Drive and Gmail`,
            to: appPaths.jobApplication,
            action: "Manage",
          }
        : {
            id: "google",
            name: "Google account",
            state: "error",
            stateLabel: g.configured ? "Not connected" : "Setup needed",
            detail: g.configured
              ? "Profile sheets, Drive and Financial stay empty until you connect."
              : "An admin must save the Google Cloud client first.",
            to: g.configured ? appPaths.jobApplication : clientPath,
            action: g.configured ? "Connect" : isAdmin ? "Settings" : "Help",
          },
    );
    const limited = g.fallbackClients.filter(
      (client) => client.rateLimitedUntil && new Date(client.rateLimitedUntil).getTime() > now,
    );
    const linked = g.fallbackClients.filter((client) => client.linked).length;
    cells.push({
      id: "google-client",
      name: "Google Cloud client",
      state: !g.configured ? "error" : limited.length > 0 ? "warning" : "ok",
      stateLabel: !g.configured ? "Not set up" : limited.length > 0 ? "Rate limited" : "Ready",
      detail: !g.configured
        ? "Needed before anyone can connect Google."
        : limited.length > 0
          ? `${limited.map((client) => client.label).join(", ")} limited; others are used meanwhile.`
          : g.fallbackClients.length > 1
            ? `${linked} of ${g.fallbackClients.length} clients linked`
            : "Used by Job Application and Gmail",
      to: clientPath,
      action: isAdmin ? "Settings" : "Help",
    });
  }

  if (mailbox.isError) {
    cells.push({ id: "microsoft", name: "Microsoft client", state: "warning", stateLabel: "Unknown", detail: "Status could not be loaded.", to: clientPath, action: isAdmin ? "Settings" : "Help" });
  } else if (mailbox.data) {
    cells.push({
      id: "microsoft",
      name: "Microsoft client",
      state: mailbox.data.outlookAvailable ? "ok" : "off",
      stateLabel: mailbox.data.outlookAvailable ? "Ready" : "Not set up",
      detail: mailbox.data.outlookAvailable ? "Outlook mailboxes can connect" : "Needed only for Outlook mailboxes",
      to: clientPath,
      action: isAdmin ? "Settings" : "Help",
    });
    if (mailbox.data.mailboxes.length === 0) {
      cells.push({
        id: "mailboxes",
        name: "Mailboxes",
        state: "off",
        stateLabel: "None",
        detail: "Connect Gmail or Outlook so Mail Check can label your mail.",
        to: `${appPaths.settings}?tab=mail-check`,
        action: "Connect",
      });
    }
    for (const box of mailbox.data.mailboxes) {
      cells.push({
        id: `mailbox-${box.id}`,
        name: box.provider === "outlook" ? "Outlook" : "Gmail",
        state: "ok",
        stateLabel: "Connected",
        detail: `${box.email} · checked ${relativeTime(box.lastScanAt, now)}`,
        to: appPaths.mailCheck,
        action: "Mail Check",
      });
    }
  }

  const loading = (google.isPending || mailbox.isPending) && cells.length === 0;
  return (
    <Panel>
      <PanelHeader title="Connections" caption="Accounts and apps Flexis uses to read sheets and mail" />
      {loading ? (
        <LinesSkeleton lines={2} />
      ) : (
        <Box
          role="list"
          aria-label="Connections"
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: 1.5,
          }}
        >
          {cells.map((cell) => (
            <Box
              key={cell.id}
              role="listitem"
              sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5, minWidth: 0 }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, justifyContent: "space-between" }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  {cell.name}
                </Typography>
                <StatusBadge state={cell.state} label={cell.stateLabel} />
              </Box>
              <Typography
                variant="body2"
                color="text.secondary"
                title={cell.detail}
                sx={{ mt: 0.5, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
              >
                {cell.detail}
              </Typography>
              <Link component={RouterLink} to={cell.to} underline="hover" variant="body2" sx={{ fontWeight: 500, mt: 0.5, display: "inline-block" }}>
                {cell.action} →
              </Link>
            </Box>
          ))}
        </Box>
      )}
    </Panel>
  );
}
