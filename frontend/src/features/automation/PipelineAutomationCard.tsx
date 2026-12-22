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
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  automationPipelinesQueryKey,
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
import { useAutomationRun } from "@/features/automation/useAutomationRun";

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
  const canEdit = usePermissions().canEdit("Automation");
  const busy = !canEdit || running !== null || runMutation.isPending;
  const lastRun = data?.lastRun ?? null;

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1.5}
            sx={{ justifyContent: "space-between", alignItems: { md: "flex-start" } }}
          >
            <Stack spacing={0.5}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Typography variant="h6" component="h2">
                  Pipelines
                </Typography>
                <Chip
                  size="small"
                  color={enabledCount > 0 ? "success" : "default"}
                  variant={enabledCount > 0 ? "filled" : "outlined"}
                  label={`${enabledCount} of ${pipelines.length} automatic`}
                />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 820 }}>
                Each run copies new rows from the source tab onto the profile&apos;s main tab (the same as Update), then
                queues resumes for rows that have no resume yet. Locked rows and rows whose last attempt failed are
                skipped. Runs happen on the server, so they continue when Flexis is closed. Generated resumes appear
                on <Link component={RouterLink} to={appPaths.jobApplication}>Job Application → Operations</Link>.
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
              <Button
                disabled={busy || pipelines.length === 0}
                onClick={() => askRun(pipelines, true, "every pipeline")}
              >
                Run all now
              </Button>
            </Stack>
          </Stack>

          {error ? (
            <Alert severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          ) : null}
          {query.isError ? <Alert severity="error">Could not load pipeline automation.</Alert> : null}

          {running ? <RunProgress run={running} /> : null}

          {!running && lastRun ? (
            <Alert
              severity={lastRun.outcome === "failed" ? "error" : lastRun.outcome === "warning" ? "warning" : "success"}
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

          <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Pipeline</TableCell>
                  <TableCell>Automatic</TableCell>
                  <TableCell>How often</TableCell>
                  <TableCell>What to do</TableCell>
                  <TableCell>Next run</TableCell>
                  <TableCell>Last run</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {query.isPending ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Typography variant="body2" color="text.secondary">
                        Loading…
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : pipelines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Typography variant="body2" color="text.secondary">
                        No pipeline rows yet. Create one on{" "}
                        <Link component={RouterLink} to={appPaths.jobApplication}>
                          Job Application → Operations
                        </Link>
                        .
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  pipelines.map((pipeline) => {
                    const saving =
                      saveMutation.isPending && saveMutation.variables?.pipelineId === pipeline.pipelineId;
                    const inRun = running?.items.find((item) => item.pipelineId === pipeline.pipelineId);
                    return (
                      <TableRow key={pipeline.pipelineId} hover>
                        <TableCell sx={{ minWidth: 220 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {pipeline.profileTitle}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            from {pipeline.sourceTitle} · {pipeline.locationName}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={pipeline.enabled}
                            disabled={saving}
                            onChange={(event) => change(pipeline, { enabled: event.target.checked })}
                            slotProps={{ input: { "aria-label": `Automatic runs for ${pipeline.profileTitle}` } }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            select
                            size="small"
                            value={pipeline.intervalHours}
                            disabled={saving}
                            onChange={(event) => change(pipeline, { intervalHours: Number(event.target.value) })}
                            sx={{ minWidth: 150 }}
                          >
                            {(data?.intervalOptions ?? []).map((hours) => (
                              <MenuItem key={hours} value={hours}>
                                {intervalLabel(hours)}
                              </MenuItem>
                            ))}
                          </TextField>
                        </TableCell>
                        <TableCell>
                          <TextField
                            select
                            size="small"
                            value={pipeline.generateResumes ? "generate" : "update"}
                            disabled={saving}
                            onChange={(event) =>
                              change(pipeline, { generateResumes: event.target.value === "generate" })
                            }
                            sx={{ minWidth: 230 }}
                          >
                            <MenuItem value="generate">Update + generate resumes</MenuItem>
                            <MenuItem value="update">Update only</MenuItem>
                          </TextField>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          {inRun ? (
                            <Chip size="small" color="info" label="Running now" />
                          ) : pipeline.enabled && pipeline.nextRunAt ? (
                            <Typography variant="body2">{formatDateTime(pipeline.nextRunAt, timeZone)}</Typography>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              Off
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ maxWidth: 320 }}>
                          <LastRunCell pipeline={pipeline} timeZone={timeZone} />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={busy}
                            onClick={() =>
                              askRun([pipeline], pipeline.generateResumes, pipeline.profileTitle)
                            }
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
          </TableContainer>
          <Typography variant="caption" color="text.secondary">
            Changes save as soon as you make them. Turning a schedule on (or changing how often) starts the countdown
            from now; use Run now to run right away. At most {data?.maxResumesPerRun ?? 200} resumes per profile are
            queued in one run; the rest follow on the next run.
          </Typography>
        </Stack>
      </CardContent>

      <Dialog open={pendingChange !== null} onClose={() => setPendingChange(null)} fullWidth maxWidth="xs">
        <DialogTitle>Generate resumes automatically?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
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
    </Card>
  );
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
          <Typography variant="body2">
            {confirm
              ? `Copies new source rows onto the main tab for ${confirm.label}${
                  confirm.generateResumes
                    ? ", then queues resumes for every row without a resume (locked rows and earlier failures are skipped)."
                    : "."
                }`
              : ""}
          </Typography>
          {confirm?.generateResumes ? (
            <Typography variant="body2" color="text.secondary">
              {confirm.waiting > 0
                ? `${confirm.waiting} row(s) are waiting now, plus any new rows this update adds. Up to ${maxResumes} per profile in one run.`
                : `New rows this update adds get a resume. Up to ${maxResumes} per profile in one run.`}
            </Typography>
          ) : null}
          <Typography variant="body2" color="text.secondary">
            It runs on the server; you can leave this page.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onCancel} disabled={starting}>
          Cancel
        </Button>
        <Button loading={starting} disabled={starting} onClick={() => confirm && onStart(confirm)}>
          Start
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export type { RunConfirm };

function LastRunCell({ pipeline, timeZone }: { pipeline: PipelineAutomation; timeZone: string }) {
  if (!pipeline.lastRunAt) {
    return (
      <Typography variant="body2" color="text.secondary">
        Never
      </Typography>
    );
  }

  const color = pipeline.lastStatus === "failed" ? "error" : pipeline.lastStatus === "warning" ? "warning" : "success";
  const label = pipeline.lastStatus === "failed" ? "Failed" : pipeline.lastStatus === "warning" ? "Check" : "OK";
  return (
    <Tooltip title={pipeline.lastMessage || ""}>
      <Stack spacing={0.25}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Chip size="small" color={color} label={label} />
          <Typography variant="caption" color="text.secondary">
            {formatDateTime(pipeline.lastRunAt, timeZone)}
          </Typography>
        </Stack>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
        >
          {pipeline.lastMessage}
        </Typography>
      </Stack>
    </Tooltip>
  );
}

export function RunProgress({ run }: { run: AutomationRun }) {
  const finished = run.items.filter((item) => item.state !== "pending" && item.state !== "updating").length;
  return (
    <Box sx={{ border: 1, borderColor: "info.light", borderRadius: 1, p: 1.5 }}>
      <Stack spacing={1}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {run.trigger === "schedule" ? "Scheduled run" : "Run"} in progress · {finished} of {run.items.length}{" "}
          pipeline(s) updated
        </Typography>
        <LinearProgress
          variant={run.state === "queued" ? "indeterminate" : "determinate"}
          value={run.items.length === 0 ? 0 : (finished / run.items.length) * 100}
        />
        <Typography variant="body2" color="text.secondary">
          {run.message}
        </Typography>
        <RunItems run={run} />
      </Stack>
    </Box>
  );
}

function RunItems({ run }: { run: AutomationRun }) {
  return (
    <Stack spacing={0.5} sx={{ mt: 0.5 }}>
      {run.items.map((item) => (
        <Stack key={item.pipelineId} direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
          <Chip
            size="small"
            variant="outlined"
            color={
              item.state === "failed"
                ? "error"
                : item.state === "warning"
                  ? "warning"
                  : item.state === "done"
                    ? "success"
                    : "default"
            }
            label={
              item.state === "updating"
                ? "Updating"
                : item.state === "pending"
                  ? "Waiting"
                  : item.state === "failed"
                    ? "Failed"
                    : item.state === "warning"
                      ? "Check"
                      : "Done"
            }
          />
          <Typography variant="body2">
            <strong>{item.label}</strong>
            {item.message ? ` · ${item.message}` : ""}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}
