import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import { alpha, useTheme } from "@mui/material/styles";
import { Check, Circle } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import {
  formatElapsedMs,
  mailCheckRunStages,
  type MailCheckRunStageId,
} from "@/features/mailCheck/mailCheckStages";
import { MiniStat, MiniStatGrid } from "@/features/mailCheck/mailCheckParts";
import { mailCheckTimingRows } from "@/features/mailCheck/mailCheckUi";
import type { MailCheckCheckSession } from "@/features/mailCheck/mailCheckRunSession";
import type { MailCheckRunProgress, MailCheckRunTiming } from "@/shared/types/mailCheck";
import { useChartColors } from "@/ui/charts";
import { cssTransition, duration, easing } from "@/ui/motion";
import { StatusChip } from "@/ui/page";

type MailCheckProgressPanelProps = {
  session: MailCheckCheckSession;
  checking: boolean;
  elapsedMs: number;
  serverWaitMs: number;
  liveProgress: MailCheckRunProgress | null;
  autoCheckLive?: boolean;
  interruptedByRefresh?: boolean;
};

const stageOrder = mailCheckRunStages.map((stage) => stage.id);

function parseLiveStage(stage: string): MailCheckRunStageId | null {
  return stageOrder.find((item) => item === stage) ?? null;
}

function stageState(
  stageId: MailCheckRunStageId,
  timing: MailCheckRunTiming,
  stage: (typeof mailCheckRunStages)[number],
  liveStage: MailCheckRunStageId | null,
  liveActive: boolean,
  finished: boolean,
): "pending" | "active" | "done" {
  const ms = stage.timingKey ? timing[stage.timingKey] : 0;
  if (ms > 0) {
    return "done";
  }

  if (finished) {
    const stageIndex = stageOrder.indexOf(stageId);
    const lastDoneIndex = stageOrder.reduce((last, _stageId, index) => {
      const key = mailCheckRunStages[index]?.timingKey;
      return key && timing[key] > 0 ? index : last;
    }, -1);
    if (stageIndex >= 0 && stageIndex <= Math.max(lastDoneIndex, 0)) {
      return "done";
    }

    return "pending";
  }

  if (!liveActive || !liveStage) {
    return "pending";
  }

  const liveIndex = stageOrder.indexOf(liveStage);
  const stageIndex = stageOrder.indexOf(stageId);
  if (stageIndex < liveIndex) {
    return "done";
  }

  if (stageIndex === liveIndex) {
    return "active";
  }

  return "pending";
}

export function MailCheckProgressPanel({
  session,
  checking,
  elapsedMs,
  serverWaitMs,
  liveProgress,
  autoCheckLive = false,
  interruptedByRefresh = false,
}: MailCheckProgressPanelProps) {
  const theme = useTheme();
  const colors = useChartColors();
  const reduced = useReducedMotion() ?? false;
  const timing = session.totals.timing;
  const rows = mailCheckTimingRows(timing);
  const visibleRows = rows.filter((row) => row.ms > 0);
  const maxMs = Math.max(...visibleRows.map((row) => row.ms), 1);
  const lockWaitActive = checking && Boolean(session.waitingForLock || liveProgress?.waitingForLock);
  const serverRoundActive = checking && Boolean(session.serverWaitStartedAt) && !lockWaitActive;
  const liveActive = Boolean(liveProgress?.active && !liveProgress.waitingForLock);
  const liveStage = liveProgress ? parseLiveStage(liveProgress.stage) : null;
  const liveMessage = liveProgress?.message ?? session.stageMessage ?? session.message;
  const blockingRun =
    liveProgress?.activeRunKind === "auto"
      ? "Auto-check"
      : liveProgress?.activeRunKind === "manual"
        ? "Manual check"
        : null;
  const sessionProcessed = session.totals.processed;
  const roundProcessed = liveActive ? liveProgress?.processed ?? 0 : 0;
  const roundScanned = liveActive ? liveProgress?.scanned ?? 0 : 0;
  const roundAlreadySeen = liveActive ? liveProgress?.alreadySeen ?? 0 : 0;
  const finished = !checking && (session.phase === "done" || session.phase === "cancelled");

  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      {interruptedByRefresh ? (
        <Alert severity="warning">
          This page was refreshed during a manual check. The banner reset, but auto-check may still be running when enabled. Run Check again to continue manually.
        </Alert>
      ) : null}

      <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 1.5, alignItems: { sm: "center" }, justifyContent: "space-between" }}>
        <Box sx={{ fontSize: 13.5, color: "text.secondary", minWidth: 0 }} aria-live="polite">
          {liveMessage ?? "Waiting to start…"}
        </Box>
        <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
          {checking ? <StatusChip status={`Elapsed ${formatElapsedMs(elapsedMs)}`} tone="indigo" /> : null}
          {serverRoundActive ? <StatusChip status={`Server round ${formatElapsedMs(serverWaitMs)}`} tone="sky" /> : null}
          {autoCheckLive ? <StatusChip status="Auto-check live" tone="violet" /> : null}
        </Box>
      </Box>

      {checking ? (
        <Box
          sx={{
            borderRadius: "10px",
            border: `1px solid ${liveActive ? alpha(theme.palette.primary.main, 0.45) : theme.palette.divider}`,
            bgcolor: liveActive ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.07 : 0.035) : theme.palette.surface.subtle,
            overflow: "hidden",
            transition: cssTransition("base", "border-color", "background-color"),
          }}
        >
          <Box sx={{ p: 2, display: "grid", gap: 1.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box sx={{ fontSize: 14, fontWeight: 650 }}>Current server round</Box>
              {liveStage ? <StatusChip status={mailCheckRunStages.find((s) => s.id === liveStage)?.label ?? liveStage} tone="indigo" /> : null}
            </Box>
            <Box sx={{ fontSize: 13, color: "text.secondary" }}>
              {liveActive
                ? liveMessage
                : lockWaitActive
                  ? liveMessage ??
                    (blockingRun ? `Waiting for server lock — ${blockingRun} is finishing its current round` : "Waiting for server lock — another Mail Check run is active")
                  : serverRoundActive
                    ? "Connecting to server…"
                    : "Starting manual check…"}
            </Box>
            <MiniStatGrid>
              <MiniStat label="Classified this round" value={roundProcessed} tone="primary" />
              <MiniStat label="Candidates scanned" value={roundScanned} tone="primary" />
              <MiniStat label="Already labeled" value={roundAlreadySeen} />
              <MiniStat label="Session total classified" value={sessionProcessed + roundProcessed} />
            </MiniStatGrid>
            {liveActive && liveStage === "scan" && roundScanned > 0 && roundProcessed === 0 ? (
              <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
                Scanning can take several minutes on a large inbox. Flexis is skipping mail that already has a Flexis label or was processed before.
              </Box>
            ) : null}
          </Box>
          {serverRoundActive ? <LinearProgress sx={{ height: 2 }} /> : null}
        </Box>
      ) : null}

      {lockWaitActive ? (
        <Alert severity="warning">
          <Box sx={{ display: "grid", gap: 0.5 }}>
            <span>
              {blockingRun
                ? `${blockingRun} still holds the server lock. Manual Check requests cancel, then waits up to 20 seconds per try.`
                : "Another Mail Check run still holds the server lock. Waiting up to 20 seconds per try."}
            </span>
            <Box sx={{ fontSize: 12.5, opacity: 0.85 }}>Need action and Pinned do not use this lock. Only classify runs share it.</Box>
          </Box>
        </Alert>
      ) : null}

      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" } }}>
        <Box>
          <SubHeading>Stages</SubHeading>
          <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, position: "relative" }}>
            {mailCheckRunStages.map((stage, index) => {
              const state = stageState(stage.id, timing, stage, liveStage, liveActive, finished);
              const ms = stage.timingKey ? timing[stage.timingKey] : 0;
              const last = index === mailCheckRunStages.length - 1;
              return (
                <Box component="li" key={stage.id} aria-current={state === "active" ? "step" : undefined} sx={{ display: "flex", gap: 1.5, position: "relative", pb: last ? 0 : 1.5 }}>
                  {!last ? (
                    <Box aria-hidden sx={{ position: "absolute", left: 11, top: 26, bottom: 2, width: 2, borderRadius: 1, bgcolor: state === "done" ? alpha(theme.palette.success.main, 0.4) : theme.palette.divider }} />
                  ) : null}
                  <StageDot state={state} />
                  <Box sx={{ minWidth: 0, opacity: state === "pending" ? 0.65 : 1, pt: "2px" }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                      <Box sx={{ fontSize: 13.5, fontWeight: state === "active" ? 650 : 600 }}>{stage.label}</Box>
                      {state === "active" ? <StatusChip status="Now" tone="indigo" /> : null}
                      {ms > 0 ? (
                        <Box sx={{ fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{formatElapsedMs(ms)}</Box>
                      ) : state === "done" ? (
                        <Box sx={{ fontSize: 12, color: "text.secondary" }}>done</Box>
                      ) : null}
                    </Box>
                    <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>{stage.description}</Box>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>

        <Box>
          <SubHeading>Time breakdown this session</SubHeading>
          <Box sx={{ fontSize: 12.5, color: "text.secondary", mt: -0.5, mb: 1.5 }}>
            Pipeline order, summed across server rounds. Wait for lock is only the time blocked before a round starts.
          </Box>
          {visibleRows.length === 0 ? (
            <Box sx={{ fontSize: 13, color: "text.secondary", py: 2, px: 1.5, borderRadius: "10px", border: "1px dashed", borderColor: "divider" }}>
              {checking ? "Step times appear after each server round finishes." : "Run Check to collect timing."}
            </Box>
          ) : (
            <Box sx={{ display: "grid", gap: 1.5 }}>
              {visibleRows.map((row, index) => (
                <Box key={row.label} title={row.hint}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, fontSize: 13 }}>
                    <Box sx={{ fontWeight: 550 }}>{row.label}</Box>
                    <Box sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{formatElapsedMs(row.ms)}</Box>
                  </Box>
                  <Box sx={{ mt: 0.75, height: 6, borderRadius: 99, bgcolor: colors.chrome.track, overflow: "hidden" }}>
                    <motion.div
                      initial={reduced ? false : { scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: duration.slow / 1000, ease: easing.emphasized, delay: Math.min(index, 7) * 0.03 }}
                      style={{ height: "100%", width: `${Math.max(4, (row.ms / maxMs) * 100)}%`, borderRadius: 99, background: colors.slot(0), transformOrigin: "0 50%" }}
                    />
                  </Box>
                  <Box sx={{ fontSize: 12, color: "text.secondary", mt: 0.5 }}>{row.hint}</Box>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}

function SubHeading({ children }: { children: string }) {
  return <Box sx={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary", mb: 1.5 }}>{children}</Box>;
}

function StageDot({ state }: { state: "pending" | "active" | "done" }) {
  const theme = useTheme();
  const success = theme.palette.success.main;
  return (
    <Box
      aria-hidden
      sx={{
        width: 24,
        height: 24,
        borderRadius: "50%",
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        position: "relative",
        zIndex: 1,
        bgcolor: state === "done" ? alpha(success, theme.palette.mode === "dark" ? 0.18 : 0.12) : state === "active" ? alpha(theme.palette.primary.main, 0.12) : theme.palette.surface.subtle,
        color: state === "done" ? success : state === "active" ? "primary.main" : "text.secondary",
        border: `1px solid ${state === "done" ? alpha(success, 0.35) : state === "active" ? alpha(theme.palette.primary.main, 0.4) : theme.palette.divider}`,
        transition: cssTransition("base", "background-color", "color", "border-color"),
      }}
    >
      {state === "done" ? <Check size={13} strokeWidth={2.6} /> : state === "active" ? <CircularProgress size={12} thickness={6} /> : <Circle size={6} fill="currentColor" />}
    </Box>
  );
}
