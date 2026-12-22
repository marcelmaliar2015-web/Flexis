import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, History, Play, Rss, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { userFacingError } from "@/shared/api/errors";
import {
  jobApplicationLogsQueryKey,
  jobApplicationLogsRootQueryKey,
  listJobApplicationLogs,
} from "@/shared/api/jobApplicationLogs";
import {
  jobCatalogQueryKey,
  listJobCatalogItems,
  listSourceLocations,
  sourceLocationsQueryKey,
} from "@/shared/api/jobCatalog";
import {
  clearJobrightHistory,
  getJobright,
  jobrightQueryKey,
  runJobright,
  saveJobrightSettings,
} from "@/shared/api/jobright";
import { appPaths } from "@/shared/config/paths";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { JobApplicationLog } from "@/shared/types/jobApplication";
import type { JobrightFilters, JobrightStatus } from "@/shared/types/jobright";
import { Inset, Note, SetupLine, SubSection } from "@/features/automation/automationUi";
import {
  CardSkeleton,
  EmptyState,
  ErrorState,
  Field,
  LabeledControl,
  SaveBar,
  SectionCard,
  SettingRow,
  SettingRows,
  StatusChip,
  TableEmptyRow,
  TableSkeleton,
} from "@/ui/page";
import type { StatusTone } from "@/ui/status";

export function scheduleLabel(hours: number): string {
  if (hours === 0) return "Off (Fetch now only)";
  return hours === 1 ? "Every hour" : `Every ${hours} hours`;
}

export function rememberDaysValid(days: number): boolean {
  return Number.isInteger(days) && days >= 1 && days <= 365;
}

const historyQuery = { page: 1, pageSize: 50, category: "sources" } as const;

/** Run settings edited here; connection and filters stay on Job Application → Sources. */
type RunDraft = {
  sourceId: string;
  locationSheetId: string;
  maxNewJobs: string;
  sort: JobrightFilters["sort"];
  catchUp: boolean;
  rememberChecked: boolean;
  rememberDays: number;
};

function draftFrom(status: JobrightStatus): RunDraft {
  return {
    sourceId: status.sourceId ?? "",
    locationSheetId: status.locationSheetId === null ? "" : String(status.locationSheetId),
    maxNewJobs: String(status.maxNewJobs),
    sort: status.filters.sort,
    catchUp: status.filters.catchUpShortfall,
    rememberChecked: status.filters.rememberChecked,
    rememberDays: status.filters.rememberDays,
  };
}

function sameDraft(a: RunDraft, b: RunDraft): boolean {
  return (
    a.sourceId === b.sourceId
    && a.locationSheetId === b.locationSheetId
    && a.maxNewJobs.trim() === b.maxNewJobs
    && a.sort === b.sort
    && a.catchUp === b.catchUp
    && a.rememberChecked === b.rememberChecked
    && a.rememberDays === b.rememberDays
  );
}

/** Saves everything the endpoint needs, taking the unchanged parts from the saved status. */
function settingsWrite(status: JobrightStatus, patch: { intervalHours?: number; draft?: RunDraft }) {
  const draft = patch.draft;
  return {
    sourceId: draft ? (draft.sourceId === "" ? null : draft.sourceId) : status.sourceId,
    locationSheetId: draft
      ? draft.locationSheetId === ""
        ? null
        : Number(draft.locationSheetId)
      : status.locationSheetId,
    maxNewJobs: draft ? Number(draft.maxNewJobs) : status.maxNewJobs,
    intervalHours: patch.intervalHours ?? status.intervalHours,
    filters: draft
      ? {
          ...status.filters,
          sort: draft.sort,
          catchUpShortfall: draft.catchUp,
          rememberChecked: draft.rememberChecked,
          rememberDays: draft.rememberDays,
        }
      : status.filters,
  };
}

function outcomeOf(log: JobApplicationLog): { label: string; color: "success" | "info" | "warning" | "error" } {
  switch (log.action) {
    case "jobright-fetch":
      return /added 0 jobs/.test(log.summary) ? { label: "No new jobs", color: "info" } : { label: "OK", color: "success" };
    case "jobright-fetch-partial":
      return { label: "Stopped early", color: "warning" };
    case "jobright-fetch-expired":
      return { label: "Session expired", color: "warning" };
    default:
      return { label: "Failed", color: "error" };
  }
}

/** Source triggers: when and how the jobright fetch runs, live progress and run history. */
export function SourceAutomationCard() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<RunDraft | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const statusQuery = useQuery({
    queryKey: jobrightQueryKey,
    queryFn: getJobright,
    refetchInterval: (query) => (query.state.data?.running ? 2_000 : 60_000),
  });
  const sourcesQuery = useQuery({
    queryKey: jobCatalogQueryKey("sources"),
    queryFn: () => listJobCatalogItems("sources"),
  });
  const logsQuery = useQuery({
    queryKey: jobApplicationLogsQueryKey(historyQuery),
    queryFn: () => listJobApplicationLogs(historyQuery),
  });
  const status = statusQuery.data;
  const savedDraft = status ? draftFrom(status) : null;
  const form = draft ?? savedDraft;
  const dirty = draft !== null && savedDraft !== null && !sameDraft(draft, savedDraft);

  const locationsQuery = useQuery({
    queryKey: sourceLocationsQueryKey(form?.sourceId ?? ""),
    queryFn: () => listSourceLocations(form?.sourceId ?? ""),
    enabled: Boolean(form?.sourceId),
  });

  // When a run ends, refresh the run history and the tab row counts.
  const wasRunning = useRef(false);
  useEffect(() => {
    const running = Boolean(status?.running);
    if (wasRunning.current && !running) {
      void queryClient.invalidateQueries({ queryKey: jobApplicationLogsRootQueryKey });
      if (status?.sourceId) {
        void queryClient.invalidateQueries({ queryKey: sourceLocationsQueryKey(status.sourceId) });
      }
    }
    wasRunning.current = running;
  }, [status?.running, status?.sourceId, queryClient]);

  function apply(next: JobrightStatus) {
    queryClient.setQueryData(jobrightQueryKey, next);
    setError(null);
  }

  const scheduleMutation = useMutation({
    mutationFn: (intervalHours: number) => saveJobrightSettings(settingsWrite(status!, { intervalHours })),
    onSuccess: apply,
    onError: (failure) => setError(userFacingError(failure) ?? "Could not save the schedule."),
  });
  const settingsMutation = useMutation({
    mutationFn: (next: RunDraft) => saveJobrightSettings(settingsWrite(status!, { draft: next })),
    onSuccess: (next) => {
      apply(next);
      setDraft(null);
      setSavedNotice(true);
    },
    onError: (failure) => setError(userFacingError(failure) ?? "Could not save the run settings."),
  });
  const runMutation = useMutation({
    mutationFn: runJobright,
    onSuccess: apply,
    onError: (failure) => setError(userFacingError(failure) ?? "Could not start the fetch."),
  });
  const clearMutation = useMutation({
    mutationFn: clearJobrightHistory,
    onSuccess: (next) => {
      apply(next);
      setConfirmClear(false);
    },
    onError: (failure) => {
      setConfirmClear(false);
      setError(userFacingError(failure) ?? "Could not clear the history.");
    },
  });

  if (!status || !form) {
    return statusQuery.isError ? (
      <SectionCard title="jobright.ai fetch" icon={<Rss size={18} />}>
        <ErrorState compact message="Could not load the jobright status." onRetry={() => void statusQuery.refetch()} retrying={statusQuery.isFetching} />
      </SectionCard>
    ) : (
      <Box sx={{ display: "grid", gap: 3 }}>
        <CardSkeleton lines={3} />
        <CardSkeleton lines={4} />
      </Box>
    );
  }

  function update(patch: Partial<RunDraft>) {
    setSavedNotice(false);
    setDraft({ ...(draft ?? savedDraft!), ...patch });
  }

  const sources = (sourcesQuery.data ?? []).filter((item) => item.spreadsheetId.length > 0);
  const sourceTitle = sources.find((item) => item.id === status.sourceId)?.title ?? "the source";
  const sessionOk = status.hasSession && status.sessionState === "connected";
  const targetSaved = status.sourceId !== null && status.locationSheetId !== null;
  const ready = sessionOk && targetSaved;
  const scheduled = status.intervalHours > 0;
  const running = status.running;
  const maxNumber = Number(form.maxNewJobs);
  const maxValid = Number.isInteger(maxNumber) && maxNumber >= 1 && maxNumber <= status.maxNewJobsLimit;
  const targetChosen = form.sourceId !== "" && form.locationSheetId !== "";
  const canSave = dirty && maxValid && rememberDaysValid(form.rememberDays) && (form.sourceId === "" || targetChosen);
  const fetchBlocker = !status.hasSession
    ? "Connect your jobright session first."
    : status.sessionState === "expired"
      ? "The jobright session expired. Paste a fresh one on Job Application → Sources."
      : !targetSaved
        ? "Choose and save where new jobs go (below) first."
        : dirty
          ? "Save your run settings first."
          : null;
  const runs = (logsQuery.data?.items ?? []).filter((log) => log.action.startsWith("jobright-fetch")).slice(0, 15);

  const lastRunSeverity = !status.lastRun
    ? "info"
    : status.lastRun.status === "ok"
      ? status.lastRun.added > 0
        ? "success"
        : "info"
      : status.lastRun.status === "failed"
        ? "error"
        : "warning";

  const scheduleChip = running
    ? { label: "Fetching…", tone: "sky" as const }
    : scheduled
      ? ready
        ? { label: scheduleLabel(status.intervalHours), tone: "green" as const }
        : { label: `${scheduleLabel(status.intervalHours)} · paused`, tone: "amber" as const }
      : { label: "Not scheduled", tone: "gray" as const };

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      {/* 1. Schedule and run */}
      <SectionCard
        title="jobright.ai fetch"
        icon={<Rss size={18} />}
        description={
          <>
            Reads your jobright feed and adds new jobs that pass your filters to a source tab. Rows already in the tab
            are never changed. The jobright session and the job filters are on{" "}
            <Link component={RouterLink} to={appPaths.jobApplicationSourcesTab}>
              Job Application → Sources
            </Link>
            .
          </>
        }
        actions={<StatusChip status={scheduleChip.label} tone={scheduleChip.tone} />}
      >
        <Box sx={{ display: "grid", gap: 2.5 }}>
          <Box
            sx={{
              display: "grid",
              gap: 1,
              gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" },
              p: 1.5,
              borderRadius: "10px",
              bgcolor: "surface.subtle",
              border: 1,
              borderColor: "divider",
            }}
          >
            <SetupLine
              ok={sessionOk}
              label={!status.hasSession ? "jobright not connected" : sessionOk ? "Session connected" : "Session expired"}
            />
            <SetupLine
              ok={targetSaved}
              label={targetSaved ? `Target: ${sourceTitle} · ${status.locationName}` : "Target tab not chosen"}
            />
            <SetupLine ok label={status.filterName ? `jobright filter: ${status.filterName}` : "Filters set"} />
          </Box>

          {error ? (
            <Alert severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          ) : null}
          {!sessionOk ? (
            <Alert
              severity="warning"
              action={
                <Button color="inherit" size="small" variant="outlined" component={RouterLink} to={appPaths.jobApplicationSourcesTab}>
                  {status.hasSession ? "Paste session" : "Connect"}
                </Button>
              }
            >
              {status.hasSession
                ? "The jobright session expired, so scheduled fetches are paused until you paste a fresh one."
                : "Connect your jobright session first. Scheduled fetches start once it is connected."}
            </Alert>
          ) : null}

          <SubSection title="Schedule">
            <Box
              sx={{
                display: "grid",
                gap: 2,
                gridTemplateColumns: { xs: "1fr", md: "minmax(220px, 280px) minmax(0, 1fr) auto" },
                alignItems: "start",
              }}
            >
              <LabeledControl label="Fetch automatically" htmlFor="jobright-interval" helper="Saved as soon as you change it.">
                <TextField
                  select
                  id="jobright-interval"
                  size="small"
                  value={status.intervalHours}
                  disabled={scheduleMutation.isPending}
                  onChange={(event) => scheduleMutation.mutate(Number(event.target.value))}
                  fullWidth
                >
                  {status.intervalOptions.map((hours) => (
                    <MenuItem key={hours} value={hours}>
                      {scheduleLabel(hours)}
                    </MenuItem>
                  ))}
                </TextField>
              </LabeledControl>
              <Box sx={{ display: "grid", gap: 0.5, pt: { md: "26px" }, minWidth: 0 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 14, fontWeight: 550 }}>
                  <CalendarClock size={16} aria-hidden style={{ flexShrink: 0 }} />
                  {!scheduled
                    ? "No schedule. Jobs are fetched only when you click Fetch now."
                    : !ready
                      ? "Paused until setup is complete."
                      : status.nextRunAt
                        ? `${scheduleLabel(status.intervalHours)}. Next fetch about ${formatDateTime(status.nextRunAt, timeZone)}.`
                        : `${scheduleLabel(status.intervalHours)}. Next fetch within a minute.`}
                </Box>
                <Note>
                  {scheduled
                    ? "Counted from the start of the last fetch, so Fetch now also pushes the next one back."
                    : "Pick an interval to fetch on its own, even with this page closed."}
                </Note>
              </Box>
              <Box sx={{ display: "grid", gap: 0.5, justifyItems: { md: "end" }, pt: { md: "26px" } }}>
                <Button
                  startIcon={<Play size={15} />}
                  disabled={fetchBlocker !== null || Boolean(running) || runMutation.isPending}
                  loading={runMutation.isPending}
                  onClick={() => runMutation.mutate()}
                >
                  Fetch now
                </Button>
                {fetchBlocker && !running ? <Note>{fetchBlocker}</Note> : null}
              </Box>
            </Box>

            {running ? (
              <Inset tone="info">
                <LinearProgress aria-label="Fetch progress" />
                <Typography variant="body2">
                  {running.trigger === "schedule" ? "Scheduled fetch: " : "Fetch now: "}
                  {running.message}
                </Typography>
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                  <StatusChip status={`New ${running.added} of ${status.nextRunTarget || status.maxNewJobs}`} tone="green" />
                  <StatusChip plain status={`Read ${running.read}`} tone="gray" />
                  <StatusChip plain status={`Already in tab ${running.skipped}`} tone="gray" />
                  <StatusChip plain status={`Filtered out ${running.filtered}`} tone="gray" />
                  {running.checked > 0 ? <StatusChip plain status={`Added before, row removed ${running.checked}`} tone="gray" /> : null}
                </Box>
              </Inset>
            ) : status.lastRun ? (
              <Alert severity={lastRunSeverity}>
                <strong>Last fetch {formatDateTime(status.lastRun.at, timeZone)}:</strong> {status.lastRun.message}
              </Alert>
            ) : (
              <Note>No fetch has run yet.</Note>
            )}
          </SubSection>
        </Box>
      </SectionCard>

      {/* 2. Run settings */}
      <SectionCard title="Each fetch" icon={<SlidersHorizontal size={18} />} description="Where new jobs go and how many each fetch adds.">
        <Box sx={{ display: "grid", gap: 2.5 }}>
          <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
            <LabeledControl
              label="Source"
              htmlFor="jobright-source"
              helper={sources.length === 0 ? "Create a source on Job Application → Sources." : "Source sheet to add to."}
            >
              <TextField
                select
                id="jobright-source"
                size="small"
                value={form.sourceId}
                onChange={(event) => update({ sourceId: event.target.value, locationSheetId: "" })}
                fullWidth
              >
                <MenuItem value="">
                  <em>Not chosen</em>
                </MenuItem>
                {sources.map((item) => (
                  <MenuItem key={item.id} value={item.id}>
                    {item.title}
                  </MenuItem>
                ))}
              </TextField>
            </LabeledControl>
            <LabeledControl
              label="Location tab"
              htmlFor="jobright-location"
              helper={
                form.sourceId === ""
                  ? "Choose a source first."
                  : locationsQuery.isPending
                    ? "Loading tabs…"
                    : "New jobs go at the bottom of this tab."
              }
            >
              <TextField
                select
                id="jobright-location"
                size="small"
                value={locationsQuery.data ? form.locationSheetId : ""}
                onChange={(event) => update({ locationSheetId: event.target.value })}
                disabled={form.sourceId === "" || locationsQuery.isPending}
                fullWidth
              >
                {(locationsQuery.data ?? []).map((location) => (
                  <MenuItem key={location.sheetId} value={String(location.sheetId)}>
                    {location.name}
                    {typeof location.rows === "number" ? ` (${location.rows} rows)` : ""}
                  </MenuItem>
                ))}
              </TextField>
            </LabeledControl>
            <Field
              label="New jobs per fetch"
              size="small"
              type="number"
              value={form.maxNewJobs}
              onChange={(event) => update({ maxNewJobs: event.target.value })}
              error={maxValid ? undefined : `Enter 1 to ${status.maxNewJobsLimit}.`}
              helper="Counts only jobs that pass your filters and get added."
              inputProps={{ min: 1, max: status.maxNewJobsLimit, step: 1 }}
            />
            <LabeledControl
              label="Read the feed"
              htmlFor="jobright-sort"
              helper={form.sort === "recent" ? "Newest first; stops early. Recommended." : "jobright's best-match ranking."}
            >
              <TextField
                select
                id="jobright-sort"
                size="small"
                value={form.sort}
                onChange={(event) => update({ sort: event.target.value as JobrightFilters["sort"] })}
                fullWidth
              >
                <MenuItem value="recent">Most recent first</MenuItem>
                <MenuItem value="recommended">jobright Recommended</MenuItem>
              </TextField>
            </LabeledControl>
          </Box>

          <Box sx={{ borderTop: 1, borderColor: "divider", pt: 2 }}>
            <SettingRows>
              <SettingRow
                title="Catch up on short fetches"
                description={
                  <>
                    When a fetch adds fewer than {maxValid ? maxNumber : "New jobs per fetch"}, the shortfall is added to
                    the next fetch. Example: target {maxValid ? maxNumber : 100}, a fetch adds{" "}
                    {maxValid ? Math.floor(maxNumber / 2) : 50}, so the next one may add up to{" "}
                    {maxValid ? maxNumber + (maxNumber - Math.floor(maxNumber / 2)) : 150}. At most one extra fetch&apos;s
                    worth carries over (never more than double). Failed or stopped fetches count as short too.
                  </>
                }
                control={
                  <Switch
                    checked={form.catchUp}
                    onChange={(event) => update({ catchUp: event.target.checked })}
                    slotProps={{ input: { "aria-label": "Catch up on short fetches" } }}
                  />
                }
              >
                {status.filters.catchUpShortfall ? (
                  <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {status.carryOverJobs > 0
                      ? `Carried over: ${status.carryOverJobs}. Next fetch may add up to ${status.nextRunTarget}.`
                      : `Nothing carried over. Next fetch may add up to ${status.nextRunTarget}.`}
                  </Typography>
                ) : null}
                {form.catchUp && !status.filters.catchUpShortfall ? <Note>Save fetch settings to turn it on.</Note> : null}
                {!form.catchUp && status.filters.catchUpShortfall && status.carryOverJobs > 0 ? (
                  <Note color="warning.main">Saving with this off drops the {status.carryOverJobs} carried-over job(s).</Note>
                ) : null}
              </SettingRow>
              <SettingRow
                title="Don't re-add jobs whose rows I delete"
                description={
                  <>
                    Jobs a fetch added are remembered, so deleting a row doesn&apos;t bring the job back. Filtered-out jobs
                    are never remembered: every fetch checks them again, so reposts and filter changes are picked up.
                    With &quot;Most recent first&quot; and a Posted within limit, every fetch reads the whole time window, so
                    no job in it is missed.
                  </>
                }
                control={
                  <Switch
                    checked={form.rememberChecked}
                    onChange={(event) => update({ rememberChecked: event.target.checked })}
                    slotProps={{ input: { "aria-label": "Don't re-add jobs whose rows I delete" } }}
                  />
                }
              >
                <Box sx={{ display: "flex", gap: 2, alignItems: { xs: "stretch", sm: "flex-start" }, flexDirection: { xs: "column", sm: "row" } }}>
                  <Box sx={{ width: { xs: "100%", sm: 190 } }}>
                    <Field
                      label="Remember for (days)"
                      size="small"
                      type="number"
                      value={Number.isNaN(form.rememberDays) ? "" : form.rememberDays}
                      onChange={(event) =>
                        update({ rememberDays: event.target.value === "" ? Number.NaN : Number(event.target.value) })
                      }
                      disabled={!form.rememberChecked}
                      error={!rememberDaysValid(form.rememberDays) ? "Enter 1 to 365." : undefined}
                      inputProps={{ min: 1, max: 365, step: 1 }}
                    />
                  </Box>
                  <Box sx={{ display: "grid", gap: 1, pt: { sm: "26px" }, flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                      <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums" }}>
                        {status.historyCount === 0
                          ? "No jobs remembered yet."
                          : `${status.historyCount.toLocaleString()} job${status.historyCount === 1 ? "" : "s"} remembered.`}
                        {!status.filters.rememberChecked && status.historyCount > 0 ? " History is off, so fetches ignore it." : ""}
                      </Typography>
                      <Button
                        variant="outlined"
                        color="error"
                        size="small"
                        startIcon={<History size={14} />}
                        disabled={Boolean(running) || status.historyCount === 0}
                        loading={clearMutation.isPending}
                        onClick={() => setConfirmClear(true)}
                      >
                        Clear history
                      </Button>
                    </Box>
                    <Note>Changed your filters and want jobs that were filtered out before to be checked again? Clear the history.</Note>
                  </Box>
                </Box>
              </SettingRow>
            </SettingRows>
          </Box>

          <Note color={savedNotice && !dirty ? "success.main" : "text.secondary"}>
            {dirty
              ? form.sourceId !== "" && form.locationSheetId === ""
                ? "Choose a location tab to save."
                : "You have unsaved changes."
              : savedNotice
                ? "Saved."
                : "No unsaved changes."}
          </Note>
        </Box>
      </SectionCard>

      {/* 3. History */}
      <SectionCard
        title="Recent fetches"
        icon={<History size={18} />}
        description="Scheduled and manual fetches. Tip: schedule the pipelines a little after the fetch so new jobs flow straight onto profile sheets."
        actions={
          <Button size="small" variant="text" component={RouterLink} to={appPaths.logs} endIcon={<ArrowRight size={14} />}>
            All logs
          </Button>
        }
        flush
      >
        {logsQuery.isPending ? (
          <TableSkeleton rows={4} columns={4} />
        ) : logsQuery.isError ? (
          <ErrorState compact message="Could not load the fetch history." onRetry={() => void logsQuery.refetch()} retrying={logsQuery.isFetching} />
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>When</TableCell>
                  <TableCell align="left">Trigger</TableCell>
                  <TableCell align="left">Result</TableCell>
                  <TableCell align="left">Details</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {runs.length === 0 ? (
                  <TableEmptyRow colSpan={4}>
                    <EmptyState compact animated={false} icon={History} title="No fetches recorded yet" description="New fetches show up here, scheduled and manual." />
                  </TableEmptyRow>
                ) : (
                  runs.map((log) => {
                    const outcome = outcomeOf(log);
                    return (
                      <TableRow key={log.id} hover>
                        <TableCell align="left" sx={{ whiteSpace: "nowrap", verticalAlign: "top", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                          {formatDateTime(log.occurredAt, timeZone)}
                        </TableCell>
                        <TableCell align="left" sx={{ verticalAlign: "top" }}>
                          {log.summary.includes("(scheduled)") ? "Schedule" : "Manual"}
                        </TableCell>
                        <TableCell align="left" sx={{ verticalAlign: "top" }}>
                          <Box sx={{ display: "grid", gap: 0.5, justifyItems: "start" }}>
                            <StatusChip status={outcome.label} tone={outcomeTones[outcome.color]} />
                            <Typography variant="caption" color="textSecondary" sx={{ whiteSpace: "nowrap" }}>
                              {log.summary.replace(/^jobright \([^)]*\): /, "")}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell align="left" sx={{ verticalAlign: "top" }}>
                          <Typography variant="body2" color="textSecondary">
                            {log.detail}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Box>
        )}
      </SectionCard>

      <SaveBar
        open={dirty}
        message={form.sourceId !== "" && form.locationSheetId === "" ? "Choose a location tab to save" : "Unsaved fetch settings"}
        saveLabel="Save fetch settings"
        saving={settingsMutation.isPending}
        saveDisabled={!canSave || settingsMutation.isPending}
        onSave={() => settingsMutation.mutate(form)}
        onDiscard={() => setDraft(null)}
      />

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} fullWidth maxWidth="xs">
        <DialogTitle>Clear fetch history?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="textSecondary">
            Flexis forgets the {status.historyCount.toLocaleString()} job(s) earlier fetches checked. The next fetch
            looks at the whole time range again, so jobs that were filtered out before are checked with your current
            filters. Jobs already in your sheet are still skipped as duplicates. Rows in your sheet are not touched.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={() => setConfirmClear(false)} disabled={clearMutation.isPending}>
            Cancel
          </Button>
          <Button
            color="error"
            loading={clearMutation.isPending}
            disabled={clearMutation.isPending}
            onClick={() => clearMutation.mutate()}
          >
            Clear history
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

const outcomeTones: Record<"success" | "info" | "warning" | "error", StatusTone> = {
  success: "green",
  info: "sky",
  warning: "amber",
  error: "red",
};
