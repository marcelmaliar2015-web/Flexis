import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { alpha, useTheme } from "@mui/material/styles";
import { Clock3, Gauge, ListChecks, Mail, Play, Square, Timer } from "lucide-react";
import { useMailCheckAuto } from "@/app/providers/MailCheckProvider";
import { MailCheckProgressPanel } from "@/features/mailCheck/MailCheckProgressPanel";
import { MiniStat, MiniStatGrid, mailLabelTone } from "@/features/mailCheck/mailCheckParts";
import type { MailboxCheckStats } from "@/features/mailCheck/mailCheckRunSession";
import { actionLabel, formatMailboxScanStatus, providerLabel } from "@/features/mailCheck/mailCheckUi";
import type { MailCheckRunState } from "@/app/providers/MailCheckRunProvider";
import { formatDateTimeSeconds } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { usePermissions } from "@/shared/auth/AuthProvider";
import type { MailCheckMailboxItem, MailCheckSettings } from "@/shared/types/mailCheck";
import { cssTransition } from "@/ui/motion";
import { EmptyState, SectionCard, StatusChip } from "@/ui/page";

type MailCheckCheckTabProps = {
  settings: MailCheckSettings | undefined;
  mailCheckRun: MailCheckRunState;
};

export function MailCheckCheckTab({ settings, mailCheckRun }: MailCheckCheckTabProps) {
  const timeZone = useTimeZone();
  const autoCheck = useMailCheckAuto();
  const {
    session,
    runError,
    activeMailboxId,
    cancelling,
    checking,
    elapsedMs,
    serverWaitMs,
    liveProgress,
    interruptedByRefresh,
    cancelCheck,
    startCheck,
  } = mailCheckRun;
  const mailboxes = settings?.mailboxes ?? [];
  // View-only members (ADR 061, or View on this tab, ADR 066) can watch a check but not start one.
  const canEdit = usePermissions().canEditTab("MailCheck", "check");
  const ready = canEdit && Boolean(mailboxes.length > 0 && settings?.hasApiKey);
  const hasMailbox = mailboxes.length > 0;
  const totals = session?.totals;
  const items = totals?.items ?? [];
  const showSessionBanner = Boolean(
    session?.message && !checking && (session.phase === "done" || session.phase === "cancelled"),
  );
  const showProgress = Boolean(
    session &&
      (checking ||
        interruptedByRefresh ||
        session.totals.processed > 0 ||
        session.totals.scanned > 0 ||
        session.phase === "done" ||
        session.phase === "cancelled"),
  );
  const sessionTotals = session?.totals;
  const activeMailboxKey =
    session?.activeMailboxId ?? (activeMailboxId === "all" ? null : activeMailboxId);

  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      {!hasMailbox ? <Alert severity="info">Connect a mailbox on Settings before checking mail.</Alert> : null}
      {hasMailbox && !settings?.hasApiKey ? (
        <Alert severity="info">Save an OpenAI or Claude API key on Settings. That is the only paid piece.</Alert>
      ) : null}
      {runError ? <Alert severity="error">{runError}</Alert> : null}

      {autoCheck.isLive ? (
        <Alert severity="info" icon={<Clock3 size={18} />}>
          Auto-check runs on the API every {autoCheck.intervalSeconds} seconds while it stays enabled
          {autoCheck.isRunning ? " and is classifying mail now" : ""}. It continues even if this tab or browser is closed; the top bar shows live
          status. Manual Check takes the server lock ahead of the background auto-check.
        </Alert>
      ) : null}

      {showProgress && session && sessionTotals ? (
        <SectionCard icon={<Gauge size={17} />} title={checking ? "Manual check in progress" : "Last manual check"}>
          <Box sx={{ display: "grid", gap: 2.5 }}>
            <MailCheckProgressPanel
              session={session}
              checking={checking}
              elapsedMs={elapsedMs}
              serverWaitMs={serverWaitMs}
              liveProgress={liveProgress}
              autoCheckLive={autoCheck.isLive}
              interruptedByRefresh={interruptedByRefresh}
            />
            <Box sx={{ pt: 2, borderTop: "1px solid", borderColor: "divider" }}>
              <SessionStatsRow
                processed={sessionTotals.processed + (liveProgress?.active && !liveProgress.waitingForLock ? liveProgress.processed : 0)}
                labeled={sessionTotals.labeled}
                trashed={sessionTotals.trashed}
                skipped={sessionTotals.skipped}
                alreadySeen={sessionTotals.alreadySeen + (liveProgress?.active && !liveProgress.waitingForLock ? liveProgress.alreadySeen : 0)}
                errors={sessionTotals.errors}
              />
            </Box>
          </Box>
        </SectionCard>
      ) : null}

      <SectionCard
        icon={<ListChecks size={17} />}
        title="Manual check"
        description="Newest unprocessed message first, no date limit. Each server round handles up to three messages; Check all repeats until caught up."
        actions={
          <Button
            variant={checking ? "outlined" : "contained"}
            size="small"
            disabled={!ready && !checking}
            loading={checking && cancelling}
            startIcon={checking ? <Square size={13} /> : <Play size={14} />}
            onClick={() => {
              if (checking) {
                cancelCheck();
                return;
              }

              startCheck(null);
            }}
          >
            {checking ? "Cancel" : "Check all"}
          </Button>
        }
      >
        <Box sx={{ display: "grid", gap: 2 }}>
          {!checking && showSessionBanner && session?.message ? (
            <Alert severity={session.phase === "cancelled" ? "warning" : "success"}>{session.message}</Alert>
          ) : null}
          <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
            Outlook sorts by received time; Gmail skips mail that already has a Flexis label. Trashed moves mail to Gmail Trash or Outlook Deleted Items. Left in inbox keeps mail in
            place with a Flexis label or category.
          </Box>
          <Box sx={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary" }}>Per mailbox · this check session</Box>
          <Box sx={{ display: "grid", gap: 1.5 }}>
            {mailboxes.map((mailbox) => (
              <MailboxRunCard
                key={mailbox.id}
                mailbox={mailbox}
                timeZone={timeZone}
                stats={session?.mailboxStats[mailbox.id]}
                active={checking && activeMailboxKey === mailbox.id}
                checking={checking}
                isTarget={checking && (activeMailboxId === "all" || activeMailboxId === mailbox.id)}
                canRun={ready}
                showCancel={checking && (activeMailboxId === mailbox.id || (activeMailboxId === "all" && activeMailboxKey === mailbox.id))}
                cancelling={cancelling}
                onRun={() => startCheck(mailbox.id)}
                onCancel={cancelCheck}
              />
            ))}
          </Box>
        </Box>
      </SectionCard>

      {settings?.lastRunAt ? (
        <SectionCard
          icon={<Timer size={17} />}
          title="Last background check"
          description={`Ran at ${formatDateTimeSeconds(settings.lastRunAt, timeZone)} · up to three messages per auto-check call (every ${settings.autoCheckIntervalSeconds ?? 20} seconds).`}
        >
          <Box sx={{ display: "grid", gap: 1.5 }}>
            <SessionStatsRow
              processed={settings.lastProcessed}
              labeled={settings.lastLabeled}
              trashed={settings.lastTrashed}
              skipped={settings.lastSkipped}
              alreadySeen={0}
              errors={settings.lastErrors}
            />
            <Box sx={{ fontSize: 12.5, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
              Lifetime pinned {settings.totalLabeled.toLocaleString()} · trashed {settings.totalTrashed.toLocaleString()}. Trashed mail is in Gmail Trash or Outlook Deleted Items; left
              in inbox mail keeps a Flexis label or category.
            </Box>
          </Box>
        </SectionCard>
      ) : null}

      {items.length > 0 ? (
        <SectionCard icon={<Mail size={17} />} title="Recent decisions" description="Newest first, this check session." flush>
          <Box sx={{ overflow: "auto", maxHeight: 520 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Mailbox</TableCell>
                  <TableCell align="left">From</TableCell>
                  <TableCell align="left">Subject</TableCell>
                  <TableCell align="left">Label</TableCell>
                  <TableCell align="left">Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items
                  .slice()
                  .reverse()
                  .map((item, index) => (
                    <TableRow key={`${item.mailboxId}-${item.messageId}-${index}`} hover>
                      <TableCell align="left" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                        {item.mailboxEmail}
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 220, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {item.from}
                      </TableCell>
                      <TableCell align="left" sx={{ fontWeight: 600, maxWidth: 360, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {item.subject || "(no subject)"}
                      </TableCell>
                      <TableCell align="left">{item.label ? <StatusChip status={item.label} tone={mailLabelTone(item.label.trim().toLowerCase().replace(/\s+/g, "_"))} /> : "—"}</TableCell>
                      <TableCell align="left">
                        <StatusChip status={actionLabel(item.action)} tone="gray" plain />
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </Box>
        </SectionCard>
      ) : (
        <Box sx={{ bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: "12px" }}>
          <EmptyState
            compact
            animated={!checking}
            icon={ListChecks}
            title={checking ? "Classifying…" : "No decisions yet"}
            description={checking ? "Decisions appear here as each message is classified." : "Run a check to see per-mailbox results and recent decisions."}
          />
        </Box>
      )}
    </Box>
  );
}

type MailboxRunCardProps = {
  mailbox: MailCheckMailboxItem;
  timeZone: string;
  stats: MailboxCheckStats | undefined;
  active: boolean;
  checking: boolean;
  isTarget: boolean;
  canRun: boolean;
  showCancel: boolean;
  cancelling: boolean;
  onRun: () => void;
  onCancel: () => void;
};

function MailboxRunCard({ mailbox, timeZone, stats, active, checking, isTarget, canRun, showCancel, cancelling, onRun, onCancel }: MailboxRunCardProps) {
  const theme = useTheme();
  const values = stats ?? {
    processed: 0,
    labeled: 0,
    trashed: 0,
    skipped: 0,
    alreadySeen: 0,
    errors: 0,
  };

  return (
    <Box
      sx={{
        border: `1px solid ${active ? alpha(theme.palette.primary.main, 0.5) : theme.palette.divider}`,
        borderRadius: "10px",
        bgcolor: active ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.07 : 0.035) : "background.paper",
        transition: cssTransition("base", "border-color", "background-color"),
        overflow: "hidden",
      }}
    >
      <Box sx={{ p: 2, display: "grid", gap: 1.75 }}>
        <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 1.5, alignItems: { sm: "center" }, justifyContent: "space-between" }}>
          <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", minWidth: 0 }}>
            <Box aria-hidden sx={{ width: 32, height: 32, borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: theme.palette.surface.subtle, color: "text.secondary", flexShrink: 0 }}>
              {active ? <CircularProgress size={15} thickness={5} /> : <Mail size={16} />}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <Box sx={{ fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {providerLabel(mailbox.provider)} · {mailbox.email}
                </Box>
                {active ? (
                  <StatusChip status="Working" tone="sky" />
                ) : checking && isTarget ? (
                  <StatusChip status="Queued" tone="gray" />
                ) : values.processed > 0 ? (
                  <StatusChip status={`${values.processed} processed`} tone="green" />
                ) : null}
              </Box>
              <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>{formatMailboxScanStatus(mailbox, timeZone)}</Box>
            </Box>
          </Box>
          <Button
            variant="outlined"
            size="small"
            disabled={checking ? !showCancel : !canRun}
            loading={showCancel && cancelling}
            onClick={() => {
              if (showCancel) {
                onCancel();
                return;
              }

              onRun();
            }}
            sx={{ alignSelf: { xs: "flex-start", sm: "center" } }}
          >
            {showCancel ? "Cancel" : "Check"}
          </Button>
        </Box>
        <MiniStatGrid>
          <MiniStat label="Processed" value={values.processed} tone={active ? "primary" : undefined} />
          <MiniStat label="Pinned" value={values.labeled} tone={active ? "primary" : undefined} />
          <MiniStat label="Trashed" value={values.trashed} tone={active ? "primary" : undefined} />
          <MiniStat label="Left in inbox" value={values.skipped} tone={active ? "primary" : undefined} />
          <MiniStat label="Already labeled" value={values.alreadySeen} tone={active ? "primary" : undefined} />
          <MiniStat label="Errors" value={values.errors} tone="error" />
        </MiniStatGrid>
      </Box>
      {active ? <LinearProgress sx={{ height: 2 }} /> : null}
    </Box>
  );
}

function SessionStatsRow({
  processed,
  labeled,
  trashed,
  skipped,
  alreadySeen,
  errors,
}: {
  processed: number;
  labeled: number;
  trashed: number;
  skipped: number;
  alreadySeen: number;
  errors: number;
}) {
  return (
    <MiniStatGrid>
      <MiniStat label="Processed" value={processed} />
      <MiniStat label="Pinned" value={labeled} />
      <MiniStat label="Trashed" value={trashed} />
      <MiniStat label="Left in inbox" value={skipped} />
      <MiniStat label="Already labeled" value={alreadySeen} />
      <MiniStat label="Errors" value={errors} tone="error" />
    </MiniStatGrid>
  );
}
