import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import { keyframes, useTheme } from "@mui/material/styles";
import { RefreshCw, Sheet } from "lucide-react";
import { useEffect, useState } from "react";
import { useGoogleSync } from "@/app/providers/GoogleSyncProvider";
import { DetailRow, StatusDotChip, StatusPill, TopBarPopover } from "@/app/layout/topbar/TopBarPopover";
import { formatRelativeUpdatedAgo, googleSyncIntervalMs, googleSyncLane } from "@/shared/api/googleSync";
import { reducedMotionQuery } from "@/ui/motion";

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

function shortAgo(lastSyncedAt: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - lastSyncedAt) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.max(1, Math.round(minutes / 60))}h ago`;
}

/** Google Sheets refresh status: colored dot + short text; details and "Refresh now" in the popover. */
export function GoogleSyncStatus() {
  const theme = useTheme();
  const sync = useGoogleSync();
  const [now, setNow] = useState(() => Date.now());
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const lane = googleSyncLane(sync.lastSyncedAt, now, sync.failed, sync.isSyncing);
  const laneColor = {
    busy: theme.palette.primary.main,
    fresh: theme.palette.success.main,
    aging: theme.palette.warning.main,
    stale: theme.palette.error.main,
  }[lane];
  const laneLabel = {
    busy: "Refreshing",
    fresh: "Up to date",
    aging: "Getting old",
    stale: sync.failed ? "Failed" : sync.lastSyncedAt ? "Out of date" : "Waiting",
  }[lane];
  const shortLabel = sync.isSyncing
    ? `Syncing ${Math.round(sync.syncProgress)}%`
    : sync.lastSyncedAt
      ? `Synced ${shortAgo(sync.lastSyncedAt, now)}`
      : "Sync waiting";
  const longLabel = sync.isSyncing
    ? "Refreshing sheets…"
    : sync.lastSyncedAt
      ? formatRelativeUpdatedAgo(sync.lastSyncedAt, now)
      : "Sheet refresh waiting";

  return (
    <>
      <StatusPill
        tooltip={`Sheets: ${longLabel}`}
        ariaLabel={
          sync.isSyncing
            ? `Sheet refresh in progress. ${sync.syncProgress} percent complete. Show details.`
            : `${longLabel}. Show sheet refresh details.`
        }
        expanded={Boolean(anchor)}
        onClick={(event) => {
          setNow(Date.now());
          setAnchor(event.currentTarget);
        }}
        accent={sync.isSyncing ? theme.palette.primary.main : null}
        icon={
          sync.isSyncing ? (
            <Box component="span" sx={{ display: "grid", animation: `${spin} 1s linear infinite`, [reducedMotionQuery]: { animation: "none" } }}>
              <RefreshCw size={15} />
            </Box>
          ) : (
            <Box component="span" sx={{ position: "relative", display: "grid" }}>
              <Sheet size={16} />
              <Box
                component="span"
                sx={{
                  position: "absolute",
                  right: -3,
                  bottom: -2,
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  bgcolor: laneColor,
                  boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
                }}
              />
            </Box>
          )
        }
        label={shortLabel}
      />
      <TopBarPopover
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        width={360}
        icon={Sheet}
        iconColor={theme.palette.success.main}
        title="Google Sheets sync"
        subtitle="Profile sheets and status boards"
        headerAside={<StatusDotChip color={laneColor} label={laneLabel} />}
        labelledBy="google-sync-title"
        footer={
          <Button
            size="small"
            startIcon={<RefreshCw size={14} />}
            disabled={sync.isSyncing}
            onClick={() => {
              void sync.refresh();
            }}
          >
            {sync.isSyncing ? "Refreshing…" : "Refresh now"}
          </Button>
        }
      >
        {sync.isSyncing ? (
          <Box sx={{ mb: 1 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "text.secondary", mb: 0.75 }}>
              <span>Refreshing sheets…</span>
              <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, color: "text.primary" }}>
                {Math.round(sync.syncProgress)}%
              </Box>
            </Box>
            <LinearProgress variant="determinate" value={Math.min(100, Math.max(0, sync.syncProgress))} sx={{ height: 6, borderRadius: 99 }} />
          </Box>
        ) : null}
        <DetailRow label="Last refresh">{sync.lastSyncedAt ? formatRelativeUpdatedAgo(sync.lastSyncedAt, now).replace(/^Updated /, "") : "Not yet"}</DetailRow>
        <DetailRow label="Schedule">Every {Math.round(googleSyncIntervalMs / 60_000)} min while open</DetailRow>
        {sync.failed && !sync.isSyncing ? (
          <Box sx={{ mt: 1, fontSize: 12.5, lineHeight: "18px", color: "error.main" }}>
            The last refresh failed. Check the Google connection in Settings, then refresh again.
          </Box>
        ) : null}
      </TopBarPopover>
    </>
  );
}
