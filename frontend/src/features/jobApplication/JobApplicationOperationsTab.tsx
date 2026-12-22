import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import IconButton from "@mui/material/IconButton";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import { isQueryLoading } from "@/shared/api/queryState";
import {
  createJobPipelineEntry,
  getJobPipelineBoard,
  jobPipelineQueryKey,
} from "@/shared/api/pipeline";
import { appPaths } from "@/shared/config/paths";
import type { JobPipelineWriteRequest } from "@/shared/types/pipeline";
import {
  errorMessage,
  parseSourceChoice,
  profileTitle,
  sourceChoicesFromBoard,
  sourceLabel,
} from "@/features/jobApplication/pipelineUi";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import type { PipelineBulkRunState } from "@/app/providers/PipelineBulkRunProvider";
import type { JobResumeProfileSummary } from "@/shared/types/resume";
import { ResumeListingsPanel } from "@/features/jobApplication/ResumeListingsPanel";
import { useAutomationRun } from "@/features/automation/useAutomationRun";
import {
  RunConfirmDialog,
  RunProgress,
  type RunConfirm,
} from "@/features/automation/PipelineAutomationCard";
import type { ResumeRunsState } from "@/features/jobApplication/useResumeRuns";
import {
  cancelJobResumeRun,
  getJobResumeListings,
  getJobResumeSummary,
  jobResumeSummaryQueryKey,
  jobResumeListingsQueryKey,
  jobResumeRunsQueryKey,
  startJobResumeGeneration,
} from "@/shared/api/resume";

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  overflow: "hidden",
}));

const ClickableRow = styled(TableRow)({
  cursor: "pointer",
});

type JobApplicationOperationsTabProps = {
  bulkRun: PipelineBulkRunState;
  resumeRuns: ResumeRunsState;
};

export function JobApplicationOperationsTab({ bulkRun, resumeRuns }: JobApplicationOperationsTabProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
  });
  const connected = connectionQuery.data?.connected === true;
  const boardQuery = useQuery({
    queryKey: jobPipelineQueryKey,
    queryFn: getJobPipelineBoard,
    enabled: connected,
  });
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const summaryQuery = useQuery({
    queryKey: jobResumeSummaryQueryKey,
    queryFn: getJobResumeSummary,
    enabled: connected,
    staleTime: 30_000,
  });
  const summaryByProfile = new Map((summaryQuery.data ?? []).map((item) => [item.profileId, item]));
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [selections, setSelections] = useState<Record<string, Set<string>>>({});
  const [resumeError, setResumeError] = useState<{ profileId: string; message: string } | null>(null);
  const automation = useAutomationRun(connected);
  const automationRun = automation.running;
  const [runConfirm, setRunConfirm] = useState<RunConfirm | null>(null);
  const [automationError, setAutomationError] = useState<string | null>(null);
  const [automationNotice, setAutomationNotice] = useState<string | null>(null);

  const generateMutation = useMutation({
    mutationFn: async (profileId: string) => {
      const keys = selections[profileId] ?? new Set<string>();
      const listings = queryClient.getQueryData<Awaited<ReturnType<typeof getJobResumeListings>>>(
        jobResumeListingsQueryKey(profileId),
      );
      const items = (listings?.listings ?? [])
        .filter((item) => keys.has(item.listingKey))
        .map((item) => ({ rowNumber: item.rowNumber, listingKey: item.listingKey }));
      return startJobResumeGeneration(profileId, { items });
    },
    onSuccess: async (_run, profileId) => {
      setResumeError(null);
      setSelections((current) => ({ ...current, [profileId]: new Set() }));
      await queryClient.invalidateQueries({ queryKey: jobResumeRunsQueryKey });
      await queryClient.invalidateQueries({ queryKey: jobResumeListingsQueryKey(profileId) });
      await queryClient.invalidateQueries({ queryKey: jobResumeSummaryQueryKey });
    },
    onError: (error, profileId) =>
      setResumeError({ profileId, message: errorMessage(error) ?? "Could not start resume generation." }),
  });

  const cancelMutation = useMutation({
    mutationFn: (runId: string) => cancelJobResumeRun(runId),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: jobResumeRunsQueryKey });
    },
  });

  function toggleExpanded(entryId: string, open?: boolean) {
    setExpanded((current) => {
      const next = new Set(current);
      const shouldOpen = open ?? !next.has(entryId);
      if (shouldOpen) {
        next.add(entryId);
      } else {
        next.delete(entryId);
      }

      return next;
    });
  }

  function handleGenerate(entryId: string, profileId: string) {
    const count = selections[profileId]?.size ?? 0;
    if (count === 0) {
      toggleExpanded(entryId, true);
      setResumeError({ profileId, message: "Tick the listings to generate resumes for, then press Generate." });
      return;
    }

    generateMutation.mutate(profileId);
  }

  const createMutation = useMutation({
    mutationFn: (request: JobPipelineWriteRequest) => createJobPipelineEntry(request),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
      await refreshJobApplicationWorkspace(queryClient);
      setCreating(false);
      setFormError(null);
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const board = boardQuery.data;
  const boardLoading = isQueryLoading(boardQuery.data, boardQuery.isPending);
  const entries = board?.entries ?? [];
  const actionsBusy = bulkRun.running || createMutation.isPending || automationRun !== null;
  const sourceChoices = board ? sourceChoicesFromBoard(board) : [];

  function waitingFor(profileIds: string[]): number {
    const unique = new Set(profileIds);
    return (summaryQuery.data ?? [])
      .filter((item) => unique.has(item.profileId))
      .reduce((total, item) => total + item.toGenerate, 0);
  }

  function askUpdateAndGenerate(entryIds: string[], label: string) {
    setAutomationError(null);
    const profileIds = entries.filter((entry) => entryIds.includes(entry.id)).map((entry) => entry.profileId);
    setRunConfirm({ pipelineIds: entryIds, label, generateResumes: true, waiting: waitingFor(profileIds) });
  }

  function startUpdateAndGenerate(confirm: RunConfirm) {
    automation.runMutation.mutate(
      { pipelineIds: confirm.pipelineIds, generateResumes: true },
      {
        onSuccess: () => {
          setRunConfirm(null);
          setAutomationNotice(null);
        },
        onError: (failure) => {
          setRunConfirm(null);
          setAutomationError(errorMessage(failure) ?? "Could not start Update + Generate.");
        },
      },
    );
  }

  const lastAutomationRun = automation.data?.lastRun ?? null;
  const lastRunNotice =
    lastAutomationRun &&
    lastAutomationRun.trigger === "manual" &&
    automationNotice !== lastAutomationRun.id &&
    lastAutomationRun.finishedAt !== null &&
    Date.now() - new Date(lastAutomationRun.finishedAt).getTime() < 60 * 60 * 1000
      ? lastAutomationRun
      : null;

  function handleUpdateAll() {
    if (!board) {
      return;
    }

    bulkRun.clearError();
    void bulkRun.startUpdateAll(board);
  }

  function handleForwardAll() {
    if (!board) {
      return;
    }

    bulkRun.clearError();
    void bulkRun.startForwardAll(board);
  }

  async function handleDeleteAll() {
    bulkRun.clearError();
    const removed = await bulkRun.startDeleteAll(entries.length);
    if (removed) {
      setDeleteAllOpen(false);
    }
  }

  return (
    <Stack spacing={2}>
      {!connected ? (
        <Alert severity="info">Connect Gmail on Settings before using the pipeline.</Alert>
      ) : null}
      {bulkRun.notice ? (
        <Alert severity="success" onClose={bulkRun.clearNotice}>
          {bulkRun.notice}
        </Alert>
      ) : null}
      {bulkRun.error ? <Alert severity="error">{bulkRun.error}</Alert> : null}
      {automationError ? (
        <Alert severity="error" onClose={() => setAutomationError(null)}>
          {automationError}
        </Alert>
      ) : null}
      {automationRun ? <RunProgress run={automationRun} /> : null}
      {!automationRun && lastRunNotice ? (
        <Alert
          severity={
            lastRunNotice.outcome === "failed" ? "error" : lastRunNotice.outcome === "warning" ? "warning" : "success"
          }
          onClose={() => setAutomationNotice(lastRunNotice.id)}
        >
          {lastRunNotice.message}
          {lastRunNotice.items.some((item) => item.state === "failed" || item.state === "warning") ? (
            <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
              {lastRunNotice.items
                .filter((item) => item.state === "failed" || item.state === "warning")
                .map((item) => (
                  <li key={item.pipelineId}>
                    {item.label}: {item.message}
                  </li>
                ))}
            </Box>
          ) : null}
        </Alert>
      ) : null}
      <Stack
        direction="row"
        spacing={2}
        sx={{ alignItems: "flex-start", justifyContent: "space-between" }}
      >
        <Typography variant="h6" component="h2">
          Pipeline
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button
            disabled={!connected || entries.length === 0 || actionsBusy}
            loading={bulkRun.running && bulkRun.session?.action === "update"}
            onClick={handleUpdateAll}
          >
            Update All
          </Button>
          <Button
            disabled={!connected || entries.length === 0 || actionsBusy || automation.runMutation.isPending}
            loading={automationRun !== null}
            onClick={() => askUpdateAndGenerate(entries.map((entry) => entry.id), "every pipeline")}
          >
            Update + Generate
          </Button>
          <Button
            disabled={!connected || entries.length === 0 || actionsBusy}
            loading={bulkRun.running && bulkRun.session?.action === "forward"}
            onClick={handleForwardAll}
          >
            Forward All
          </Button>
          <Button
            disabled={!connected || entries.length === 0 || actionsBusy}
            onClick={() => setDeleteAllOpen(true)}
          >
            Delete All
          </Button>
          <Button
            disabled={!connected || sourceChoices.length === 0 || (board?.profiles.length ?? 0) === 0 || actionsBusy}
            onClick={() => {
              setFormError(null);
              setCreating(true);
            }}
          >
            New
          </Button>
        </Stack>
      </Stack>
      <Panel>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>Profile</TableCell>
                <TableCell>Source</TableCell>
                <TableCell align="right">Total rows</TableCell>
                <TableCell align="right">Resumes generated</TableCell>
                <TableCell align="right">To generate</TableCell>
                <TableCell align="right">Resumes</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {boardLoading ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Typography variant="body2" color="text.secondary">
                      Loading…
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : entries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Typography variant="body2" color="text.secondary">
                      No pipeline rows yet.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                entries.map((entry) => {
                  const isOpen = expanded.has(entry.id);
                  const activeRun = resumeRuns.activeFor(entry.profileId);
                  const selectedCount = selections[entry.profileId]?.size ?? 0;
                  const summary = summaryByProfile.get(entry.profileId);
                  const starting = generateMutation.isPending && generateMutation.variables === entry.profileId;
                  return (
                    <Fragment key={entry.id}>
                      <ClickableRow
                        hover
                        onClick={() => navigate(appPaths.jobApplicationPipeline(entry.id))}
                        sx={isOpen ? { "& > td": { borderBottom: "none" } } : undefined}
                      >
                        <TableCell padding="checkbox">
                          <IconButton
                            size="small"
                            aria-label={isOpen ? "Hide listings" : "Show listings"}
                            aria-expanded={isOpen}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleExpanded(entry.id);
                            }}
                          >
                            <Box component="span" sx={{ fontSize: 14, width: 16, lineHeight: 1 }}>
                              {isOpen ? "▾" : "▸"}
                            </Box>
                          </IconButton>
                        </TableCell>
                        <TableCell>{board ? profileTitle(board, entry.profileId) : entry.profileId}</TableCell>
                        <TableCell>
                          {board
                            ? sourceLabel(board, entry.sourceId, entry.locationSheetId, entry.locationName)
                            : entry.locationName}
                        </TableCell>
                        <SummaryCells summary={summary} loading={summaryQuery.isPending && connected} />
                        <TableCell align="right" onClick={(event) => event.stopPropagation()} sx={{ whiteSpace: "nowrap" }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "flex-end" }}>
                            {activeRun ? (
                              <Chip
                                size="small"
                                color="info"
                                label={`Generating ${activeRun.completed}/${activeRun.total}`}
                              />
                            ) : null}
                            <Button
                              size="small"
                              variant="outlined"
                              disabled={!connected || actionsBusy || automation.runMutation.isPending}
                              loading={automationRun?.items.some(
                                (item) => item.pipelineId === entry.id && item.state === "updating",
                              )}
                              onClick={() =>
                                askUpdateAndGenerate(
                                  [entry.id],
                                  board ? profileTitle(board, entry.profileId) : "this pipeline",
                                )
                              }
                            >
                              Update + generate
                            </Button>
                            <Button
                              size="small"
                              disabled={!connected || activeRun !== null || generateMutation.isPending}
                              loading={starting || activeRun !== null}
                              onClick={() => handleGenerate(entry.id, entry.profileId)}
                            >
                              {selectedCount > 0 ? `Generate (${selectedCount})` : "Generate"}
                            </Button>
                          </Stack>
                        </TableCell>
                      </ClickableRow>
                      <TableRow>
                        <TableCell colSpan={7} sx={{ p: 0, ...(isOpen ? {} : { borderBottom: "none" }) }}>
                          <Collapse in={isOpen} timeout="auto" unmountOnExit>
                            {resumeError?.profileId === entry.profileId ? (
                              <Box sx={{ px: 2, pt: 2 }}>
                                <Alert severity="info" onClose={() => setResumeError(null)}>
                                  {resumeError.message}
                                </Alert>
                              </Box>
                            ) : null}
                            <ResumeListingsPanel
                              profileId={entry.profileId}
                              selected={selections[entry.profileId] ?? new Set()}
                              selectionInitialized={entry.profileId in selections}
                              onSelectedChange={(next) =>
                                setSelections((current) => ({ ...current, [entry.profileId]: next }))
                              }
                              activeRun={activeRun}
                              latestRun={resumeRuns.latestFor(entry.profileId)}
                              onCancelRun={(runId) => cancelMutation.mutate(runId)}
                              cancelling={cancelMutation.isPending}
                            />
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Panel>
      <RunConfirmDialog
        confirm={runConfirm}
        maxResumes={automation.data?.maxResumesPerRun ?? 200}
        starting={automation.runMutation.isPending}
        onCancel={() => setRunConfirm(null)}
        onStart={startUpdateAndGenerate}
      />
      {creating && board ? (
        <CreatePipelineDialog
          profiles={board.profiles}
          sourceChoices={sourceChoices}
          error={formError}
          isSaving={createMutation.isPending}
          onClose={() => setCreating(false)}
          onCreate={(request) => createMutation.mutate(request)}
        />
      ) : null}
      {deleteAllOpen ? (
        <Dialog open onClose={() => !bulkRun.running && setDeleteAllOpen(false)} fullWidth maxWidth="xs">
          <DialogTitle>Delete all pipeline entries</DialogTitle>
          <DialogContent>
            <Typography variant="body2">
              Remove every pipeline entry? Listings already on profile sheets stay.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button variant="text" onClick={() => setDeleteAllOpen(false)} disabled={bulkRun.running}>
              Cancel
            </Button>
            <Button
              disabled={bulkRun.running}
              loading={bulkRun.running && bulkRun.session?.action === "delete"}
              onClick={() => {
                void handleDeleteAll();
              }}
            >
              Delete All
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Stack>
  );
}

function SummaryCells({
  summary,
  loading,
}: {
  summary: JobResumeProfileSummary | undefined;
  loading: boolean;
}) {
  if (!summary) {
    return (
      <TableCell align="right" colSpan={3}>
        <Typography variant="body2" color="text.secondary">
          {loading ? "Counting…" : "—"}
        </Typography>
      </TableCell>
    );
  }

  if (summary.error) {
    return (
      <TableCell align="right" colSpan={3}>
        <Typography variant="body2" color="error" title={summary.error}>
          Could not read sheet
        </Typography>
      </TableCell>
    );
  }

  return (
    <>
      <TableCell align="right">{summary.totalRows}</TableCell>
      <TableCell align="right">
        <Typography variant="body2" color={summary.generated > 0 ? "success.main" : "text.secondary"}>
          {summary.generated}
        </Typography>
      </TableCell>
      <TableCell align="right">
        <Typography
          variant="body2"
          color={summary.toGenerate > 0 ? "warning.main" : "text.secondary"}
          sx={{ fontWeight: summary.toGenerate > 0 ? 600 : undefined }}
        >
          {summary.toGenerate}
        </Typography>
        {summary.locked > 0 ? (
          <Typography
            variant="caption"
            color="text.secondary"
            title="Not generated rows that were locked by the last pipeline update (no longer in the source). They are not counted in To generate."
            sx={{ display: "block", whiteSpace: "nowrap" }}
          >
            {`+${summary.locked} locked`}
          </Typography>
        ) : null}
      </TableCell>
    </>
  );
}

function CreatePipelineDialog({
  profiles,
  sourceChoices,
  error,
  isSaving,
  onClose,
  onCreate,
}: {
  profiles: { id: string; title: string }[];
  sourceChoices: { value: string; label: string }[];
  error: string | null;
  isSaving: boolean;
  onClose: () => void;
  onCreate: (request: JobPipelineWriteRequest) => void;
}) {
  const [profileId, setProfileId] = useState(profiles[0]?.id ?? "");
  const [sourceValue, setSourceValue] = useState(sourceChoices[0]?.value ?? "");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseSourceChoice(sourceValue);
    if (!parsed) {
      return;
    }

    onCreate({
      profileId,
      sourceId: parsed.sourceId,
      locationSheetId: parsed.locationSheetId,
    });
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle>New pipeline entry</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <FormControl fullWidth>
              <InputLabel id="pipeline-new-profile">Profile</InputLabel>
              <Select
                labelId="pipeline-new-profile"
                label="Profile"
                value={profileId}
                onChange={(event) => setProfileId(String(event.target.value))}
              >
                {profiles.map((profile) => (
                  <MenuItem key={profile.id} value={profile.id}>
                    {profile.title}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl fullWidth>
              <InputLabel id="pipeline-new-source">Source</InputLabel>
              <Select
                labelId="pipeline-new-source"
                label="Source"
                value={sourceValue}
                onChange={(event) => setSourceValue(String(event.target.value))}
              >
                {sourceChoices.map((choice) => (
                  <MenuItem key={choice.value} value={choice.value}>
                    {choice.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving || !profileId || !sourceValue} loading={isSaving}>
            Save
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
