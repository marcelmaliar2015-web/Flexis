import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
    return (
      <Card>
        <CardContent>
          <Typography variant="body2" color="text.secondary">
            {statusQuery.isError ? "Could not load the jobright status." : "Loading…"}
          </Typography>
        </CardContent>
      </Card>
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

  return (
    <Card>
      <CardContent>
        <Stack spacing={3}>
          {/* Header */}
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={2}
            sx={{ justifyContent: "space-between", alignItems: { md: "flex-start" } }}
          >
            <Stack spacing={0.5}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
                <Typography variant="h6" component="h2">
                  jobright.ai fetch
                </Typography>
                <Chip
                  size="small"
                  color={running ? "info" : scheduled && ready ? "success" : "default"}
                  variant={running || (scheduled && ready) ? "filled" : "outlined"}
                  label={
                    running
                      ? "Fetching…"
                      : scheduled
                        ? ready
                          ? scheduleLabel(status.intervalHours)
                          : `${scheduleLabel(status.intervalHours)} · paused`
                        : "Not scheduled"
                  }
                />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 860 }}>
                Reads your jobright feed and adds new jobs that pass your filters to a source tab. Rows already in the
                tab are never changed. The jobright session and the job filters are on{" "}
                <Link component={RouterLink} to={appPaths.jobApplicationSourcesTab}>
                  Job Application → Sources
                </Link>
                .
              </Typography>
            </Stack>
            <Stack spacing={0.5} sx={{ minWidth: 220 }}>
              <SetupLine ok={sessionOk} label={
                !status.hasSession ? "jobright not connected" : sessionOk ? "Session connected" : "Session expired"
              } />
              <SetupLine
                ok={targetSaved}
                label={targetSaved ? `Target: ${sourceTitle} · ${status.locationName}` : "Target tab not chosen"}
              />
              <SetupLine ok label={status.filterName ? `jobright filter: ${status.filterName}` : "Filters set"} />
            </Stack>
          </Stack>

          {error ? (
            <Alert severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          ) : null}
          {!sessionOk ? (
            <Alert
              severity="warning"
              action={
                <Button color="inherit" size="small" component={RouterLink} to={appPaths.jobApplicationSourcesTab}>
                  {status.hasSession ? "Paste session" : "Connect"}
                </Button>
              }
            >
              {status.hasSession
                ? "The jobright session expired, so scheduled fetches are paused until you paste a fresh one."
                : "Connect your jobright session first. Scheduled fetches start once it is connected."}
            </Alert>
          ) : null}

          {/* 1. Schedule and run */}
          <Section title="1. Schedule">
            <Stack
              direction={{ xs: "column", md: "row" }}
              spacing={2}
              sx={{ alignItems: { md: "center" }, flexWrap: "wrap", rowGap: 1.5 }}
            >
              <TextField
                select
                size="small"
                label="Fetch automatically"
                value={status.intervalHours}
                disabled={scheduleMutation.isPending}
                onChange={(event) => scheduleMutation.mutate(Number(event.target.value))}
                sx={{ minWidth: 220 }}
                helperText="Saved as soon as you change it."
              >
                {status.intervalOptions.map((hours) => (
                  <MenuItem key={hours} value={hours}>
                    {scheduleLabel(hours)}
                  </MenuItem>
                ))}
              </TextField>
              <Stack spacing={0.25} sx={{ pb: { md: 2.5 } }}>
                <Typography variant="body2">
                  {!scheduled
                    ? "No schedule. Jobs are fetched only when you click Fetch now."
                    : !ready
                      ? "Paused until setup is complete."
                      : status.nextRunAt
                        ? `Next fetch about ${formatDateTime(status.nextRunAt, timeZone)}`
                        : "Next fetch within a minute."}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {scheduled
                    ? "Counted from the start of the last fetch, so Fetch now also pushes the next one back."
                    : "Pick an interval to fetch on its own, even with this page closed."}
                </Typography>
              </Stack>
              <Box sx={{ flexGrow: 1 }} />
              <Stack spacing={0.5} sx={{ alignItems: { md: "flex-end" }, pb: { md: 2.5 } }}>
                <Button
                  disabled={fetchBlocker !== null || Boolean(running) || runMutation.isPending}
                  loading={runMutation.isPending}
                  onClick={() => runMutation.mutate()}
                >
                  Fetch now
                </Button>
                {fetchBlocker && !running ? (
                  <Typography variant="caption" color="text.secondary">
                    {fetchBlocker}
                  </Typography>
                ) : null}
              </Stack>
            </Stack>

            {running ? (
              <Stack spacing={1} sx={{ border: 1, borderColor: "info.main", borderRadius: 1, p: 1.5 }}>
                <LinearProgress />
                <Typography variant="body2">
                  {running.trigger === "schedule" ? "Scheduled fetch: " : "Fetch now: "}
                  {running.message}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
                  <Chip size="small" color="success" label={`New ${running.added} of ${status.nextRunTarget || status.maxNewJobs}`} />
                  <Chip size="small" variant="outlined" label={`Read ${running.read}`} />
                  <Chip size="small" variant="outlined" label={`Already in tab ${running.skipped}`} />
                  <Chip size="small" variant="outlined" label={`Filtered out ${running.filtered}`} />
                  {running.checked > 0 ? (
                    <Chip size="small" variant="outlined" label={`Added before, row removed ${running.checked}`} />
                  ) : null}
                </Stack>
              </Stack>
            ) : status.lastRun ? (
              <Alert severity={lastRunSeverity}>
                <strong>Last fetch {formatDateTime(status.lastRun.at, timeZone)}:</strong> {status.lastRun.message}
              </Alert>
            ) : (
              <Typography variant="body2" color="text.secondary">
                No fetch has run yet.
              </Typography>
            )}
          </Section>

          <Divider />

          {/* 2. Run settings */}
          <Section title="2. Each fetch">
            <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
              <TextField
                select
                size="small"
                label="Source"
                value={form.sourceId}
                onChange={(event) => update({ sourceId: event.target.value, locationSheetId: "" })}
                sx={{ minWidth: 220 }}
                helperText={sources.length === 0 ? "Create a source on Job Application → Sources." : "Source sheet to add to."}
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
              <TextField
                select
                size="small"
                label="Location tab"
                value={locationsQuery.data ? form.locationSheetId : ""}
                onChange={(event) => update({ locationSheetId: event.target.value })}
                disabled={form.sourceId === "" || locationsQuery.isPending}
                sx={{ minWidth: 220 }}
                helperText={
                  form.sourceId === ""
                    ? "Choose a source first."
                    : locationsQuery.isPending
                      ? "Loading tabs…"
                      : "New jobs go at the bottom of this tab."
                }
              >
                {(locationsQuery.data ?? []).map((location) => (
                  <MenuItem key={location.sheetId} value={String(location.sheetId)}>
                    {location.name}
                    {typeof location.rows === "number" ? ` (${location.rows} rows)` : ""}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                label="New jobs per fetch"
                type="number"
                value={form.maxNewJobs}
                onChange={(event) => update({ maxNewJobs: event.target.value })}
                error={!maxValid}
                slotProps={{ htmlInput: { min: 1, max: status.maxNewJobsLimit, step: 1 } }}
                sx={{ width: 240 }}
                helperText={
                  maxValid
                    ? "Counts only jobs that pass your filters and get added."
                    : `Enter 1 to ${status.maxNewJobsLimit}.`
                }
              />
              <TextField
                select
                size="small"
                label="Read the feed"
                value={form.sort}
                onChange={(event) => update({ sort: event.target.value as JobrightFilters["sort"] })}
                sx={{ minWidth: 220 }}
                helperText={form.sort === "recent" ? "Newest first; stops early. Recommended." : "jobright's best-match ranking."}
              >
                <MenuItem value="recent">Most recent first</MenuItem>
                <MenuItem value="recommended">jobright Recommended</MenuItem>
              </TextField>
            </Stack>

            <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 2 }}>
              <Stack spacing={0.5}>
                <FormControlLabel
                  control={
                    <Switch checked={form.catchUp} onChange={(event) => update({ catchUp: event.target.checked })} />
                  }
                  label="Catch up on short fetches"
                />
                <Typography variant="body2" color="text.secondary">
                  When a fetch adds fewer than {maxValid ? maxNumber : "New jobs per fetch"}, the shortfall is added to the
                  next fetch. Example: target {maxValid ? maxNumber : 100}, a fetch adds{" "}
                  {maxValid ? Math.floor(maxNumber / 2) : 50}, so the next one may add up to{" "}
                  {maxValid ? maxNumber + (maxNumber - Math.floor(maxNumber / 2)) : 150}. At most one extra fetch's worth
                  carries over (never more than double). Failed or stopped fetches count as short too.
                </Typography>
                {status.filters.catchUpShortfall ? (
                  <Typography variant="body2">
                    {status.carryOverJobs > 0
                      ? `Carried over: ${status.carryOverJobs}. Next fetch may add up to ${status.nextRunTarget}.`
                      : `Nothing carried over. Next fetch may add up to ${status.nextRunTarget}.`}
                  </Typography>
                ) : null}
                {form.catchUp && !status.filters.catchUpShortfall ? (
                  <Typography variant="caption" color="text.secondary">Save fetch settings to turn it on.</Typography>
                ) : null}
                {!form.catchUp && status.filters.catchUpShortfall && status.carryOverJobs > 0 ? (
                  <Typography variant="caption" color="warning.main">
                    Saving with this off drops the {status.carryOverJobs} carried-over job(s).
                  </Typography>
                ) : null}
              </Stack>
            </Box>

            <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 2 }}>
              <Stack spacing={1.5}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.rememberChecked}
                      onChange={(event) => update({ rememberChecked: event.target.checked })}
                    />
                  }
                  label={
                    <Stack spacing={0}>
                      <Typography variant="body2">Don't re-add jobs whose rows I delete</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Jobs a fetch added are remembered, so deleting a row doesn't bring the job back. Filtered-out
                        jobs are never remembered: every fetch checks them again, so reposts and filter changes are
                        picked up. With "Most recent first" and a Posted within limit, every fetch reads the whole time
                        window, so no job in it is missed.
                      </Typography>
                    </Stack>
                  }
                />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" } }}>
                  <TextField
                    size="small"
                    type="number"
                    label="Remember for (days)"
                    value={Number.isNaN(form.rememberDays) ? "" : form.rememberDays}
                    onChange={(event) =>
                      update({ rememberDays: event.target.value === "" ? Number.NaN : Number(event.target.value) })
                    }
                    disabled={!form.rememberChecked}
                    error={!rememberDaysValid(form.rememberDays)}
                    helperText={!rememberDaysValid(form.rememberDays) ? "Enter 1 to 365." : " "}
                    slotProps={{ htmlInput: { min: 1, max: 365, step: 1 } }}
                    sx={{ width: 190 }}
                  />
                  <Typography variant="body2" sx={{ pb: { sm: 2.5 } }}>
                    {status.historyCount === 0
                      ? "No jobs remembered yet."
                      : `${status.historyCount.toLocaleString()} job${status.historyCount === 1 ? "" : "s"} remembered.`}
                    {!status.filters.rememberChecked && status.historyCount > 0 ? " History is off, so fetches ignore it." : ""}
                  </Typography>
                  <Box sx={{ pb: { sm: 2.5 } }}>
                    <Button
                      variant="outlined"
                      color="warning"
                      size="small"
                      disabled={Boolean(running) || status.historyCount === 0}
                      loading={clearMutation.isPending}
                      onClick={() => setConfirmClear(true)}
                    >
                      Clear history
                    </Button>
                  </Box>
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  Changed your filters and want jobs that were filtered out before to be checked again? Clear the history.
                </Typography>
              </Stack>
            </Box>

            <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
              <Button
                disabled={!canSave || settingsMutation.isPending}
                loading={settingsMutation.isPending}
                onClick={() => settingsMutation.mutate(form)}
              >
                Save fetch settings
              </Button>
              {dirty ? (
                <Button variant="text" onClick={() => setDraft(null)} disabled={settingsMutation.isPending}>
                  Undo changes
                </Button>
              ) : null}
              <Typography variant="body2" color="text.secondary">
                {dirty
                  ? form.sourceId !== "" && form.locationSheetId === ""
                    ? "Choose a location tab to save."
                    : "You have unsaved changes."
                  : savedNotice
                    ? "Saved."
                    : "No unsaved changes."}
              </Typography>
            </Stack>
          </Section>

          <Divider />

          {/* 3. History */}
          <Section
            title="3. Recent fetches"
            action={
              <Button size="small" variant="text" component={RouterLink} to={appPaths.logs}>
                All logs
              </Button>
            }
          >
            {logsQuery.isPending ? (
              <Typography variant="body2" color="text.secondary">
                Loading…
              </Typography>
            ) : runs.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No fetches recorded yet. New fetches show up here, scheduled and manual.
              </Typography>
            ) : (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>When</TableCell>
                      <TableCell>Trigger</TableCell>
                      <TableCell>Result</TableCell>
                      <TableCell>Details</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {runs.map((log) => {
                      const outcome = outcomeOf(log);
                      return (
                        <TableRow key={log.id}>
                          <TableCell sx={{ whiteSpace: "nowrap", verticalAlign: "top" }}>
                            {formatDateTime(log.occurredAt, timeZone)}
                          </TableCell>
                          <TableCell sx={{ verticalAlign: "top" }}>
                            {log.summary.includes("(scheduled)") ? "Schedule" : "Manual"}
                          </TableCell>
                          <TableCell sx={{ verticalAlign: "top" }}>
                            <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                              <Chip size="small" color={outcome.color} variant="outlined" label={outcome.label} />
                              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                                {log.summary.replace(/^jobright \([^)]*\): /, "")}
                              </Typography>
                            </Stack>
                          </TableCell>
                          <TableCell sx={{ verticalAlign: "top" }}>
                            <Typography variant="body2" color="text.secondary">
                              {log.detail}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Box>
            )}
            <Typography variant="caption" color="text.secondary">
              Tip: schedule the pipelines (Pipelines tab) a little after the fetch so new jobs flow straight onto
              profile sheets.
            </Typography>
          </Section>
        </Stack>
      </CardContent>

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} fullWidth maxWidth="xs">
        <DialogTitle>Clear fetch history</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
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
            color="warning"
            loading={clearMutation.isPending}
            disabled={clearMutation.isPending}
            onClick={() => clearMutation.mutate()}
          >
            Clear history
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Stack spacing={1.75}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="subtitle1">{title}</Typography>
        {action}
      </Stack>
      {children}
    </Stack>
  );
}

function SetupLine({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Typography variant="body2" color={ok ? "text.primary" : "warning.main"}>
      {ok ? "✓" : "!"} {label}
    </Typography>
  );
}
