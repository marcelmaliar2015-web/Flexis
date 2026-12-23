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
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Square, TriangleAlert, Workflow } from "lucide-react";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  automationPipelinesQueryKey,
  cancelPipelineAutomationRun,
  intervalLabel,
  savePipelineAutomation,
} from "@/shared/api/automation";
import { userFacingError } from "@/shared/api/errors";
import { getJobResumeSummary, jobResumeSummaryQueryKey } from "@/shared/api/resume";
import { appPaths } from "@/shared/config/paths";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { usePermissions } from "@/shared/auth/AuthProvider";
import type { AutomationRun, PipelineAutomation, PipelineAutomationWrite } from "@/shared/types/automation";
import { Inset, Note } from "@/features/automation/automationUi";
import { useAutomationRun } from "@/features/automation/useAutomationRun";
import { DataTableFrame, EmptyState, ErrorState, PrimaryCell, SectionCard, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";
import type { StatusTone } from "@/ui/status";

const visuallyHidden = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

type PendingChange = {
  pipeline: PipelineAutomation;
  next: PipelineAutomationWrite;
  waiting: number;
};

type RunConfirm = {
  pipelineIds: string[];
  label: string;
  generateResumes: boolean;
  waiting: number;
};

/** Pipeline schedules: Update (copy new source rows) and optionally generate resumes, every N hours. */
export function PipelineAutomationCard() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const { query, data, running, runMutation } = useAutomationRun();
  const summaryQuery = useQuery({
    queryKey: jobResumeSummaryQueryKey,
    queryFn: getJobResumeSummary,
    staleTime: 30_000,
  });
  const [error, setError] = useState<string | null>(null);
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
  const [runConfirm, setRunConfirm] = useState<RunConfirm | null>(null);
  const [showLastDetails, setShowLastDetails] = useState(false);

  const saveMutation = useMutation({
    mutationFn: ({ pipelineId, next }: { pipelineId: string; next: PipelineAutomationWrite }) =>
      savePipelineAutomation(pipelineId, next),
    onSuccess: (next) => {
      queryClient.setQueryData(automationPipelinesQueryKey, next);
      setError(null);
    },
    onError: (failure) => setError(userFacingError(failure) ?? "Could not save the schedule."),
  });

  function waitingFor(profileIds: string[]): number {
    const unique = new Set(profileIds);
    return (summaryQuery.data ?? [])
      .filter((item) => unique.has(item.profileId))
      .reduce((total, item) => total + item.toGenerate, 0);
  }

  function change(pipeline: PipelineAutomation, patch: Partial<PipelineAutomationWrite>) {
    const next: PipelineAutomationWrite = {
      enabled: pipeline.enabled,
      intervalHours: pipeline.intervalHours,
      generateResumes: pipeline.generateResumes,
      ...patch,
    };
    // Turning on resume generation with a backlog costs money on the first run: confirm it first.
    const startsGenerating = next.enabled && next.generateResumes && !(pipeline.enabled && pipeline.generateResumes);
    const waiting = startsGenerating ? waitingFor([pipeline.profileId]) : 0;
    if (waiting > 0) {
      setPendingChange({ pipeline, next, waiting });
      return;
    }

    saveMutation.mutate({ pipelineId: pipeline.pipelineId, next });
  }

  function askRun(pipelines: PipelineAutomation[], generateResumes: boolean, label: string) {
    setError(null);
    setRunConfirm({
      pipelineIds: pipelines.map((item) => item.pipelineId),
      label,
      generateResumes,
      waiting: generateResumes ? waitingFor(pipelines.map((item) => item.profileId)) : 0,
    });
  }

  function startRun(confirm: RunConfirm) {
    runMutation.mutate(
      { pipelineIds: confirm.pipelineIds, generateResumes: confirm.generateResumes },
      {
        onSuccess: () => setRunConfirm(null),
        onError: (failure) => {
          setRunConfirm(null);
          setError(userFacingError(failure) ?? "Could not start the run.");
        },
      },
    );
  }

  const pipelines = data?.pipelines ?? [];
  const enabledCount = pipelines.filter((item) => item.enabled).length;
  // View-only members (ADR 061) see schedules and runs but cannot start one.
  const canEdit = usePermissions().canEditTab("Automation", "pipelines");
  const busy = !canEdit || running !== null || runMutation.isPending;
  const lastRun = data?.lastRun ?? null;

  return (
    <SectionCard
      title="Pipelines"
      icon={<Workflow size={18} />}
      description={
        <>
          Each run copies new rows from the source tab onto the profile&apos;s main tab (the same as Update), then
          queues resumes for rows that have no resume yet. Locked rows and rows whose last attempt failed are skipped.
          Generated resumes appear on{" "}
          <Link component={RouterLink} to={appPaths.jobApplication}>
            Job Application → Pipeline
          </Link>
          .
        </>
      }
      actions={
        <>
          <StatusChip status={`${enabledCount} of ${pipelines.length} automatic`} tone={enabledCount > 0 ? "green" : "gray"} />
          <Button
            startIcon={<Play size={15} />}
            disabled={busy || pipelines.length === 0}
            loading={runMutation.isPending}
            onClick={() => askRun(pipelines, true, "every pipeline")}
          >
            Run all now
          </Button>
        </>
      }
    >
      <Box sx={{ display: "grid", gap: 2 }}>
        {error ? (
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}

        {running ? <RunProgress run={running} canStop={canEdit} /> : null}

        {!running && lastRun ? (
          <Alert
            severity={lastRun.outcome === "failed" ? "error" : lastRun.outcome === "warning" ? "warning" : lastRun.outcome === "cancelled" ? "info" : "success"}
            action={
              <Button color="inherit" size="small" variant="text" onClick={() => setShowLastDetails((open) => !open)}>
                {showLastDetails ? "Hide details" : "Details"}
              </Button>
            }
          >
            <Typography variant="body2">
              {lastRun.finishedAt ? `${formatDateTime(lastRun.finishedAt, timeZone)} · ` : ""}
              {lastRun.message}
            </Typography>
            {showLastDetails ? <RunItems run={lastRun} /> : null}
          </Alert>
        ) : null}

        {query.isError ? (
          <DataTableFrame>
            <ErrorState compact message="Could not load pipeline automation." onRetry={() => void query.refetch()} retrying={query.isFetching} />
          </DataTableFrame>
        ) : query.isPending ? (
          <DataTableFrame>
            <TableSkeleton rows={3} columns={5} />
          </DataTableFrame>
        ) : (
          <DataTableFrame>
            <Table size="small" sx={{ minWidth: 900 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Pipeline</TableCell>
                  <TableCell align="left">Automatic</TableCell>
                  <TableCell align="left">How often</TableCell>
                  <TableCell align="left">What to do</TableCell>
                  <TableCell align="left">Last run</TableCell>
                  <TableCell align="right">
                    <Box component="span" sx={visuallyHidden}>
                      Actions
                    </Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pipelines.length === 0 ? (
                  <TableEmptyRow colSpan={6}>
                    <EmptyState
                      compact
                      icon={Workflow}
                      title="No pipelines yet"
                      description={
                        <>
                          Create one on{" "}
                          <Link component={RouterLink} to={appPaths.jobApplication}>
                            Job Application → Pipeline
                          </Link>
                          .
                        </>
                      }
                    />
                  </TableEmptyRow>
                ) : (
                  pipelines.map((pipeline) => {
                    const saving =
                      saveMutation.isPending && saveMutation.variables?.pipelineId === pipeline.pipelineId;
                    const inRun = running?.items.find((item) => item.pipelineId === pipeline.pipelineId);
                    const blocked = pipeline.resumeBlockedReason;
                    // Can't turn on "Update + generate" until the profile has its prompt and API key.
                    const lockedOff = Boolean(blocked) && !pipeline.enabled && pipeline.generateResumes;
                    return (
                      <TableRow key={pipeline.pipelineId} hover>
                        <PrimaryCell
                          sx={{ width: 190, maxWidth: 190 }}
                          secondary={
                            <>
                              {`from ${pipeline.sourceTitle} · ${pipeline.locationName}`}
                              {blocked ? (
                                <Box
                                  component="span"
                                  sx={{ display: "flex", alignItems: "flex-start", gap: 0.5, mt: 0.5, color: "warning.main", whiteSpace: "normal" }}
                                >
                                  <TriangleAlert size={13} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />
                                  <span>Resumes can't be generated: {blocked}</span>
                                </Box>
                              ) : null}
                            </>
                          }
                        >
                          {pipeline.profileTitle}
                        </PrimaryCell>
                        <TableCell align="left">
                          <Tooltip
                            title={
                              lockedOff
                                ? `Resumes can't be generated: ${blocked} Or choose "Update only".`
                                : ""
                            }
                          >
                            <span>
                              <Switch
                                checked={pipeline.enabled}
                                disabled={saving || lockedOff}
                                onChange={(event) => change(pipeline, { enabled: event.target.checked })}
                                slotProps={{ input: { "aria-label": `Automatic runs for ${pipeline.profileTitle}` } }}
                              />
                            </span>
                          </Tooltip>
                        </TableCell>
                        <TableCell align="left">
                          <TextField
                            select
                            size="small"
                            value={pipeline.intervalHours}
                            disabled={saving}
                            onChange={(event) => change(pipeline, { intervalHours: Number(event.target.value) })}
                            sx={{ minWidth: 140 }}
                            slotProps={{ htmlInput: { "aria-label": `How often for ${pipeline.profileTitle}` } }}
                          >
                            {(data?.intervalOptions ?? []).map((hours) => (
                              <MenuItem key={hours} value={hours}>
                                {intervalLabel(hours)}
                              </MenuItem>
                            ))}
                          </TextField>
                          <Box sx={{ mt: 0.5, minHeight: 18, display: "flex", alignItems: "center" }}>
                            {inRun ? (
                              <StatusChip status="Running now" tone="sky" />
                            ) : pipeline.enabled && pipeline.nextRunAt ? (
                              <Typography variant="caption" sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                                Next {formatDateTime(pipeline.nextRunAt, timeZone)}
                              </Typography>
                            ) : (
                              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                                Off
                              </Typography>
                            )}
                          </Box>
                        </TableCell>
                        <TableCell align="left">
                          <TextField
                            select
                            size="small"
                            value={pipeline.generateResumes ? "generate" : "update"}
                            disabled={saving}
                            onChange={(event) =>
                              change(pipeline, { generateResumes: event.target.value === "generate" })
                            }
                            sx={{ minWidth: 200 }}
                            slotProps={{ htmlInput: { "aria-label": `What to do for ${pipeline.profileTitle}` } }}
                          >
                            <MenuItem value="generate" disabled={Boolean(blocked) && pipeline.enabled && !pipeline.generateResumes}>
                              Update + generate resumes
                            </MenuItem>
                            <MenuItem value="update">Update only</MenuItem>
                          </TextField>
                        </TableCell>
                        <TableCell align="left" sx={{ width: 210, maxWidth: 210 }}>
                          <LastRunCell pipeline={pipeline} timeZone={timeZone} />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<Play size={14} />}
                            disabled={busy}
                            onClick={() => askRun([pipeline], pipeline.generateResumes, pipeline.profileTitle)}
                          >
                            Run now
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </DataTableFrame>
        )}
        <Note>
          {scheduleSentence(pipelines)} Changes save as soon as you make them. Turning a schedule on (or changing how
          often) starts the countdown from now; use Run now to run right away. At most {data?.maxResumesPerRun ?? 200}{" "}
          resumes per profile are queued in one run; the rest follow on the next run.
        </Note>
      </Box>

      <Dialog open={pendingChange !== null} onClose={() => setPendingChange(null)} fullWidth maxWidth="xs">
        <DialogTitle>Generate resumes automatically?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="textSecondary">
            {pendingChange
              ? `${pendingChange.pipeline.profileTitle} already has ${pendingChange.waiting} row(s) without a resume. The first automatic run will queue resumes for them too (up to ${data?.maxResumesPerRun ?? 200}), which uses your AI key.`
              : ""}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={() => setPendingChange(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (pendingChange) {
                saveMutation.mutate({ pipelineId: pendingChange.pipeline.pipelineId, next: pendingChange.next });
              }
              setPendingChange(null);
            }}
          >
            Turn on
          </Button>
        </DialogActions>
      </Dialog>

      <RunConfirmDialog
        confirm={runConfirm}
        maxResumes={data?.maxResumesPerRun ?? 200}
        starting={runMutation.isPending}
        onCancel={() => setRunConfirm(null)}
        onStart={startRun}
      />
    </SectionCard>
  );
}

/** "Runs every 6 hours (2 pipelines) and every 12 hours (1 pipeline)." — a readable summary of the schedules. */
function scheduleSentence(pipelines: PipelineAutomation[]): string {
  const enabled = pipelines.filter((item) => item.enabled);
  if (pipelines.length === 0) return "";
  if (enabled.length === 0) return "No pipeline runs on its own yet.";
  const byInterval = new Map<number, number>();
  for (const item of enabled) byInterval.set(item.intervalHours, (byInterval.get(item.intervalHours) ?? 0) + 1);
  const parts = [...byInterval.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([hours, count]) => {
      const every = intervalLabel(hours).toLowerCase();
      return byInterval.size === 1 && count === enabled.length && enabled.length === pipelines.length
        ? every
        : `${every} (${count} pipeline${count === 1 ? "" : "s"})`;
    });
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `Runs ${joined}.`;
}

export function RunConfirmDialog({
  confirm,
  maxResumes,
  starting,
  onCancel,
  onStart,
}: {
  confirm: RunConfirm | null;
  maxResumes: number;
  starting: boolean;
  onCancel: () => void;
  onStart: (confirm: RunConfirm) => void;
}) {
  return (
    <Dialog open={confirm !== null} onClose={() => !starting && onCancel()} fullWidth maxWidth="xs">
      <DialogTitle>{confirm?.generateResumes ? "Update and generate" : "Update"}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <Typography variant="body2" color="textSecondary">
            {confirm
              ? `Copies new source rows onto the main tab for ${confirm.label}${
                  confirm.generateResumes
                    ? ", then queues resumes for every row without a resume (locked rows and earlier failures are skipped)."
                    : "."
                }`
              : ""}
          </Typography>
          {confirm?.generateResumes ? (
            <Typography variant="body2" color="textSecondary">
              {confirm.waiting > 0
                ? `${confirm.waiting} row(s) are waiting now, plus any new rows this update adds. Up to ${maxResumes} per profile in one run.`
                : `New rows this update adds get a resume. Up to ${maxResumes} per profile in one run.`}
            </Typography>
          ) : null}
          <Typography variant="body2" color="textSecondary">
            It runs on the server; you can leave this page.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onCancel} disabled={starting}>
          Cancel
        </Button>
        <Button loading={starting} disabled={starting} startIcon={<Play size={15} />} onClick={() => confirm && onStart(confirm)}>
          Start run
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export type { RunConfirm };

function LastRunCell({ pipeline, timeZone }: { pipeline: PipelineAutomation; timeZone: string }) {
  if (!pipeline.lastRunAt) {
    return (
      <Typography variant="body2" color="textSecondary">
        Never
      </Typography>
    );
  }

  const tone = pipeline.lastStatus === "failed" ? "red" : pipeline.lastStatus === "warning" ? "amber" : pipeline.lastStatus === "cancelled" ? "gray" : "green";
  const label = pipeline.lastStatus === "failed" ? "Failed" : pipeline.lastStatus === "warning" ? "Check" : pipeline.lastStatus === "cancelled" ? "Stopped" : "OK";
  return (
    <Tooltip title={pipeline.lastMessage || ""}>
      <Box sx={{ display: "grid", gap: "2px", minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <StatusChip status={label} tone={tone} />
          <Typography variant="caption" color="textSecondary" sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            {formatDateTime(pipeline.lastRunAt, timeZone)}
          </Typography>
        </Box>
        <Typography
          variant="caption"
          color="textSecondary"
          sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
        >
          {pipeline.lastMessage}
        </Typography>
      </Box>
    </Tooltip>
  );
}

export function RunProgress({ run, canStop = true }: { run: AutomationRun; canStop?: boolean }) {
  const queryClient = useQueryClient();
  const [stopError, setStopError] = useState<string | null>(null);
  const stopMutation = useMutation({
    mutationFn: cancelPipelineAutomationRun,
    onSuccess: (next) => {
      queryClient.setQueryData(automationPipelinesQueryKey, next);
      setStopError(null);
    },
    onError: (failure) => setStopError(userFacingError(failure) ?? "Could not stop the run."),
  });
  const finished = run.items.filter((item) => item.state !== "pending" && item.state !== "updating").length;
  return (
    <Inset tone="info">
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <StatusChip status={run.trigger === "schedule" ? "Scheduled run" : "Run"} tone="sky" />
        <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
          {run.stopping ? "Stopping" : "In progress"} · {finished} of {run.items.length} pipeline(s) updated
        </Typography>
        <Box sx={{ flex: 1 }} />
        {canStop ? (
          <Button
            size="small"
            variant="outlined"
            color="error"
            startIcon={<Square size={13} />}
            disabled={run.stopping || stopMutation.isPending}
            loading={stopMutation.isPending}
            onClick={() => stopMutation.mutate()}
            title="Stops after the current step; pipelines already updated stay updated"
          >
            {run.stopping ? "Stopping…" : "Stop run"}
          </Button>
        ) : null}
      </Box>
      {stopError ? <Alert severity="error">{stopError}</Alert> : null}
      <LinearProgress
        aria-label="Run progress"
        variant={run.state === "queued" ? "indeterminate" : "determinate"}
        value={run.items.length === 0 ? 0 : (finished / run.items.length) * 100}
      />
      <Typography variant="body2" color="textSecondary">
        {run.message}
      </Typography>
      <RunItems run={run} />
    </Inset>
  );
}

const runItemStates: Record<string, { label: string; tone: StatusTone }> = {
  updating: { label: "Updating", tone: "sky" },
  pending: { label: "Waiting", tone: "gray" },
  failed: { label: "Failed", tone: "red" },
  warning: { label: "Check", tone: "amber" },
  done: { label: "Done", tone: "green" },
  cancelled: { label: "Stopped", tone: "gray" },
};

function RunItems({ run }: { run: AutomationRun }) {
  return (
    <Box sx={{ display: "grid", gap: 0.75, mt: 0.5 }}>
      {run.items.map((item) => {
        const state = runItemStates[item.state] ?? runItemStates.done;
        return (
          <Box key={item.pipelineId} sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
            <StatusChip status={state.label} tone={state.tone} />
            <Typography variant="body2">
              <strong>{item.label}</strong>
              {item.message ? ` · ${item.message}` : ""}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}
