import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Eye, History, Pencil, Play, SlidersHorizontal, Square, Target, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Note } from "@/features/automation/automationUi";
import { FeedProgress } from "@/features/automation/fetch/FeedProgress";
import { engineName, runSeverity, scheduleLabel } from "@/features/automation/fetch/fetchUi";
import { ConfirmDialog } from "@/features/jobApplication/jobApplicationUi";
import {
  cancelFetchFeedRun,
  clearFetchFeedHistory,
  deleteFetchFeed,
  fetchErrorMessage,
  jobFetchOverviewQueryKey,
  jobFetchRootQueryKey,
  previewFetchFeed,
  runFetchFeed,
  updateFetchFeed,
} from "@/shared/api/jobFetch";
import { formatDateTime } from "@/shared/time/formatTime";
import type { FetchEngineInfo, FetchFeed, FetchFeedWrite, FetchOverview } from "@/shared/types/jobFetch";
import { RowActionsMenu, StatusChip } from "@/ui/page";

export function feedWrite(feed: FetchFeed, patch: Partial<FetchFeedWrite> = {}): FetchFeedWrite {
  return {
    name: feed.name,
    enabled: feed.enabled,
    sourceId: feed.sourceId,
    locationSheetId: feed.locationSheetId,
    presetId: feed.presetId,
    engines: feed.engines,
    maxNewJobs: feed.maxNewJobs,
    catchUpShortfall: feed.catchUpShortfall,
    intervalHours: feed.intervalHours,
    learnCompanies: feed.learnCompanies,
    companyLookups: feed.companyLookups,
    ...patch,
  };
}

function EngineChips({ feed, engines }: { feed: FetchFeed; engines: FetchEngineInfo[] }) {
  const on = feed.engines.filter((engine) => engine.enabled);
  const off = feed.engines.length - on.length;
  return (
    <Box component="ol" aria-label="Engines, in run order" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", gap: 0.75, flexWrap: "wrap", alignItems: "center" }}>
      {on.length === 0 ? (
        <Box component="li" sx={{ fontSize: 13, color: "warning.main" }}>
          No engine turned on
        </Box>
      ) : null}
      {on.map((engine, index) => {
        const info = engines.find((item) => item.key === engine.engine);
        const ready = info?.ready ?? true;
        const limit = engine.maxNewJobs !== null ? ` ≤${engine.maxNewJobs}` : "";
        const terms = engine.engine === "himalayas" && (engine.keywords?.length ?? 0) > 0 ? ` · ${engine.keywords!.length} terms` : "";
        return (
          <Box component="li" key={engine.engine} title={info ? `${info.name}: ${info.status}` : undefined}>
            <StatusChip status={`${index + 1}. ${engineName(engine.engine)}${limit}${terms}${ready ? "" : " · not ready"}`} tone={ready ? "green" : "amber"} />
          </Box>
        );
      })}
      {off > 0 ? (
        <Box component="li" sx={{ fontSize: 12.5, color: "text.secondary" }}>
          +{off} off
        </Box>
      ) : null}
    </Box>
  );
}

/** One feed: target, preset, engines, volume, schedule, last run or live progress, and actions. */
export function FeedCard({
  feed,
  overview,
  sourceTitle,
  readOnly,
  timeZone,
  onEdit,
  onEditPreset,
}: {
  feed: FetchFeed;
  overview: FetchOverview;
  sourceTitle: string | null;
  readOnly: boolean;
  timeZone: string;
  onEdit: () => void;
  onEditPreset: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"clear" | "delete" | null>(null);

  function apply(next: FetchFeed) {
    queryClient.setQueryData<FetchOverview>(jobFetchOverviewQueryKey, (current) =>
      current ? { ...current, feeds: current.feeds.map((item) => (item.id === next.id ? next : item)) } : current,
    );
    setError(null);
  }

  const runMutation = useMutation({ mutationFn: () => runFetchFeed(feed.id), onSuccess: apply, onError: (failure) => setError(fetchErrorMessage(failure, "Could not start the run.")) });
  const previewMutation = useMutation({ mutationFn: () => previewFetchFeed(feed.id), onSuccess: apply, onError: (failure) => setError(fetchErrorMessage(failure, "Could not start the preview.")) });
  const stopMutation = useMutation({ mutationFn: () => cancelFetchFeedRun(feed.id), onSuccess: apply, onError: (failure) => setError(fetchErrorMessage(failure, "Could not stop the run.")) });
  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => updateFetchFeed(feed.id, feedWrite(feed, { enabled })),
    onSuccess: apply,
    onError: (failure) => setError(fetchErrorMessage(failure, "Could not save the feed.")),
  });
  const clearMutation = useMutation({
    mutationFn: () => clearFetchFeedHistory(feed.id),
    onSuccess: (next) => {
      apply(next);
      setConfirm(null);
    },
    onError: (failure) => {
      setConfirm(null);
      setError(fetchErrorMessage(failure, "Could not clear the history."));
    },
  });
  const deleteMutation = useMutation({
    mutationFn: () => deleteFetchFeed(feed.id),
    onSuccess: async () => {
      setConfirm(null);
      await queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
    },
    onError: (failure) => {
      setConfirm(null);
      setError(fetchErrorMessage(failure, "Could not delete the feed."));
    },
  });

  const running = feed.running;
  const busy = Boolean(running) || runMutation.isPending || previewMutation.isPending;
  const anyEngine = feed.engines.some((engine) => engine.enabled);
  const targetSet = feed.sourceId !== null && feed.locationSheetId !== null;
  const runBlocker = !targetSet ? "Choose the target tab first (Edit)." : !anyEngine ? "Turn on an engine first (Edit)." : null;
  const scheduled = feed.intervalHours > 0;
  const statusChip = running
    ? { label: running.trigger === "preview" ? "Previewing…" : "Running…", tone: "sky" as const }
    : !feed.enabled
      ? { label: "Disabled", tone: "gray" as const }
      : scheduled
        ? { label: scheduleLabel(feed.intervalHours), tone: "green" as const }
        : { label: "Manual only", tone: "gray" as const };

  return (
    <Box
      component="article"
      aria-label={`Feed ${feed.name}`}
      sx={{ border: 1, borderColor: "divider", borderRadius: "12px", p: { xs: 1.75, md: 2.25 }, display: "grid", gap: 1.75, bgcolor: "background.paper", minWidth: 0 }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
        <Switch
          checked={feed.enabled}
          disabled={readOnly || toggleMutation.isPending || Boolean(running)}
          onChange={(event) => toggleMutation.mutate(event.target.checked)}
          slotProps={{ input: { "aria-label": `${feed.name} enabled` } }}
        />
        <Typography component="h3" sx={{ fontSize: 16, fontWeight: 680, m: 0, flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
          {feed.name}
        </Typography>
        <StatusChip status={statusChip.label} tone={statusChip.tone} />
      </Box>

      <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, fontSize: 13.5 }}>
        <Fact icon={<Target size={15} />} label="Target">
          {targetSet ? `${sourceTitle ?? "Source"} · ${feed.locationName}` : <Box component="span" sx={{ color: "warning.main" }}>Not chosen</Box>}
        </Fact>
        <Fact icon={<SlidersHorizontal size={15} />} label="Preset">
          <Chip size="small" variant="outlined" label={feed.presetName} onClick={onEditPreset} sx={{ maxWidth: "100%" }} />
        </Fact>
        <Fact icon={<CalendarClock size={15} />} label="Schedule">
          {!scheduled
            ? "Off (Run now only)"
            : !feed.enabled
              ? `${scheduleLabel(feed.intervalHours)} · paused (feed disabled)`
              : feed.nextRunAt
                ? `${scheduleLabel(feed.intervalHours)} · next about ${formatDateTime(feed.nextRunAt, timeZone)}`
                : `${scheduleLabel(feed.intervalHours)} · next within a minute`}
        </Fact>
        <Fact icon={<Play size={15} />} label="Volume">
          {feed.maxNewJobs} new jobs per run
          {feed.catchUpShortfall
            ? feed.carryOverJobs > 0
              ? ` · catch-up: ${feed.carryOverJobs} carried, next up to ${feed.nextRunTarget}`
              : " · catch-up on"
            : ""}
        </Fact>
      </Box>

      <EngineChips feed={feed} engines={overview.engines} />

      {error ? (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {running ? (
        <FeedProgress running={running} fallbackTarget={feed.nextRunTarget || feed.maxNewJobs} />
      ) : feed.lastRun ? (
        <Alert severity={runSeverity(feed.lastRun.status, feed.lastRun.added)} sx={{ py: 0.25 }}>
          <strong>Last run {formatDateTime(feed.lastRun.at, timeZone)}:</strong> {feed.lastRun.message}
        </Alert>
      ) : (
        <Note>No run yet.</Note>
      )}

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        {running ? (
          <Button
            size="small"
            variant="outlined"
            color="error"
            startIcon={<Square size={13} />}
            disabled={readOnly || running.stopping || stopMutation.isPending}
            loading={stopMutation.isPending}
            onClick={() => stopMutation.mutate()}
            title={running.trigger === "preview" ? "Stops the preview" : "Stops the run; jobs already found are kept"}
          >
            {running.stopping ? "Stopping…" : running.trigger === "preview" ? "Stop preview" : "Stop run"}
          </Button>
        ) : null}
        <Button size="small" startIcon={<Play size={15} />} disabled={readOnly || busy || runBlocker !== null} loading={runMutation.isPending} onClick={() => runMutation.mutate()}>
          Run now
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<Eye size={15} />}
          disabled={readOnly || busy || runBlocker !== null}
          loading={previewMutation.isPending}
          onClick={() => previewMutation.mutate()}
          title="Runs the same checks without writing to the sheet or the history"
        >
          Preview
        </Button>
        <Button size="small" variant="outlined" startIcon={<Pencil size={15} />} onClick={onEdit}>
          {readOnly ? "View" : "Edit"}
        </Button>
        <Box sx={{ flex: 1 }} />
        {runBlocker && !running ? <Note>{runBlocker}</Note> : null}
        <Typography variant="caption" color="textSecondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
          {feed.historyCount.toLocaleString()} remembered
        </Typography>
        <RowActionsMenu
          label={`More actions for ${feed.name}`}
          actions={[
            { id: "clear", label: `Clear history (${feed.historyCount.toLocaleString()})`, icon: History, onSelect: () => setConfirm("clear"), disabled: readOnly || Boolean(running) || feed.historyCount === 0 },
            { id: "delete", label: "Delete feed", icon: Trash2, danger: true, onSelect: () => setConfirm("delete"), disabled: readOnly || Boolean(running) },
          ]}
        />
      </Box>

      <ConfirmDialog
        open={confirm === "clear"}
        icon={History}
        title="Clear fetch history?"
        description={`Flexis forgets the ${feed.historyCount.toLocaleString()} job(s) this feed added before. Jobs whose rows you deleted may come back on the next run. Jobs already in the sheet are still skipped as duplicates; rows are not touched.`}
        confirmLabel="Clear history"
        pending={clearMutation.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => clearMutation.mutate()}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title={`Delete "${feed.name}"?`}
        description="The feed, its schedule and its fetch history are removed. Rows already in your sheet and the search preset stay."
        confirmLabel="Delete feed"
        pending={deleteMutation.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </Box>
  );
}

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "18px 76px minmax(0, 1fr)", alignItems: "center", gap: 0.75, minWidth: 0 }}>
      <Box component="span" aria-hidden sx={{ display: "inline-flex", color: "text.secondary" }}>
        {icon}
      </Box>
      <Box component="span" sx={{ color: "text.secondary", fontSize: 12.5 }}>
        {label}
      </Box>
      <Box component="span" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
        {children}
      </Box>
    </Box>
  );
}
