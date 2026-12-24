import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  ChevronRight,
  FileCheck2,
  FileClock,
  Plus,
  RefreshCw,
  Rows3,
  Sparkles,
  Trash2,
  Workflow,
} from "lucide-react";
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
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
import { ConfirmDialog, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { userFacingError } from "@/shared/api/errors";
import {
  DataTableFrame,
  EmptyState,
  ErrorState,
  NumericCell,
  PrimaryCell,
  RowActionsMenu,
  StatTile,
  StatusChip,
  TableEmptyRow,
  TableSkeleton,
} from "@/ui/page";
import { cssTransition } from "@/ui/motion";
import { pickProfile, rememberProfile } from "@/features/jobApplication/rememberedProfile";

type JobApplicationOperationsTabProps = {
  bulkRun: PipelineBulkRunState;
  resumeRuns: ResumeRunsState;
};

/** Visible width of an element (the pipeline table frame), so expanded rows fit the viewport, not the scroll width. */
function useVisibleWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function JobApplicationOperationsTab({ bulkRun, resumeRuns }: JobApplicationOperationsTabProps) {
  const navigate = useNavigate();
  const [frameRef, frameWidth] = useVisibleWidth();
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

  const summaryTotals = (summaryQuery.data ?? []).reduce(
    (totals, item) =>
      item.error
        ? totals
        : {
            totalRows: totals.totalRows + item.totalRows,
            generated: totals.generated + item.generated,
            toGenerate: totals.toGenerate + item.toGenerate,
          },
    { totalRows: 0, generated: 0, toGenerate: 0 },
  );
  const summaryLoading = connected && summaryQuery.isPending;
  const bulkDisabled = !connected || entries.length === 0 || actionsBusy;

  return (
    <Stack spacing={3}>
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
            lastRunNotice.outcome === "failed" ? "error" : lastRunNotice.outcome === "warning" ? "warning" : lastRunNotice.outcome === "cancelled" ? "info" : "success"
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

      {connected ? (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
          <StatTile label="Pipelines" value={entries.length} loading={boardLoading} icon={<Workflow size={15} />} tone="primary" />
          <StatTile
            label="Listings on sheets"
            value={summaryTotals.totalRows}
            loading={summaryLoading}
            icon={<Rows3 size={15} />}
            tone="sky"
          />
          <StatTile
            label="Resumes generated"
            value={summaryTotals.generated}
            loading={summaryLoading}
            icon={<FileCheck2 size={15} />}
            tone="green"
          />
          <StatTile
            label="To generate"
            value={summaryTotals.toGenerate}
            loading={summaryLoading}
            icon={<FileClock size={15} />}
            tone="amber"
          />
        </Box>
      ) : null}

      <Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
          <Box sx={{ flex: "1 1 auto", minWidth: 0, mr: 1 }}>
            <Typography variant="sectionTitle" component="h2" sx={{ m: 0 }}>
              Pipelines
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Each row copies a source tab onto a profile sheet. Expand a row to pick listings and generate resumes.
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Button
              variant="outlined"
              size="small"
              startIcon={<RefreshCw size={15} />}
              disabled={bulkDisabled}
              loading={bulkRun.running && bulkRun.session?.action === "update"}
              onClick={handleUpdateAll}
            >
              Update all
            </Button>
            <Button
              variant="outlined"
              size="small"
              startIcon={<Sparkles size={15} />}
              disabled={bulkDisabled || automation.runMutation.isPending}
              loading={automationRun !== null}
              onClick={() => askUpdateAndGenerate(entries.map((entry) => entry.id), "every pipeline")}
            >
              Update + generate
            </Button>
            <Button
              variant="outlined"
              size="small"
              startIcon={<ArrowRightLeft size={15} />}
              disabled={bulkDisabled}
              loading={bulkRun.running && bulkRun.session?.action === "forward"}
              onClick={handleForwardAll}
            >
              Forward all
            </Button>
            <Button
              variant="text"
              size="small"
              color="error"
              startIcon={<Trash2 size={15} />}
              disabled={bulkDisabled}
              onClick={() => setDeleteAllOpen(true)}
            >
              Delete all
            </Button>
            <Button
              size="small"
              startIcon={<Plus size={16} />}
              disabled={!connected || sourceChoices.length === 0 || (board?.profiles.length ?? 0) === 0 || actionsBusy}
              onClick={() => {
                setFormError(null);
                setCreating(true);
              }}
            >
              New pipeline
            </Button>
          </Box>
        </Box>

        <Box ref={frameRef}>
        <DataTableFrame>
          {connected && boardLoading ? (
            <TableSkeleton rows={4} columns={6} />
          ) : (
            <Table sx={{ minWidth: 860 }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" align="left" />
                  <TableCell align="left">Profile</TableCell>
                  <TableCell align="left">Source</TableCell>
                  <TableCell align="right">Total rows</TableCell>
                  <TableCell align="right">Generated</TableCell>
                  <TableCell align="right">To generate</TableCell>
                  <TableCell align="right">Resumes</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {!connected ? (
                  <TableEmptyRow colSpan={7}>
                    <EmptyState
                      compact
                      animated={false}
                      icon={Workflow}
                      title="Pipeline needs Gmail"
                      description="Connect Gmail on Settings so Flexis can read your source and profile sheets."
                      action={
                        <Button variant="outlined" component={RouterLink} to={appPaths.settings}>
                          Open settings
                        </Button>
                      }
                    />
                  </TableEmptyRow>
                ) : boardQuery.isError && !board ? (
                  <TableEmptyRow colSpan={7}>
                    <ErrorState
                      compact
                      title="Could not load pipelines"
                      message={userFacingError(boardQuery.error) ?? "The pipeline board could not be read from Google Sheets."}
                      onRetry={() => void boardQuery.refetch()}
                      retrying={boardQuery.isFetching}
                    />
                  </TableEmptyRow>
                ) : entries.length === 0 ? (
                  <TableEmptyRow colSpan={7}>
                    <EmptyState
                      compact
                      icon={Workflow}
                      title="No pipelines yet"
                      description="Create a pipeline to copy listings from a source tab onto a profile sheet."
                      action={
                        <Button
                          startIcon={<Plus size={16} />}
                          disabled={sourceChoices.length === 0 || (board?.profiles.length ?? 0) === 0 || actionsBusy}
                          onClick={() => {
                            setFormError(null);
                            setCreating(true);
                          }}
                        >
                          New pipeline
                        </Button>
                      }
                    />
                  </TableEmptyRow>
                ) : (
                  entries.map((entry) => {
                    const isOpen = expanded.has(entry.id);
                    const activeRun = resumeRuns.activeFor(entry.profileId);
                    const selectedCount = selections[entry.profileId]?.size ?? 0;
                    const summary = summaryByProfile.get(entry.profileId);
                    const starting = generateMutation.isPending && generateMutation.variables === entry.profileId;
                    const updatingRow =
                      automationRun?.items.some((item) => item.pipelineId === entry.id && item.state === "updating") ?? false;
                    return (
                      <Fragment key={entry.id}>
                        <PipelineRow
                          open={isOpen}
                          onClick={() => navigate(appPaths.jobApplicationPipeline(entry.id))}
                        >
                          <TableCell padding="checkbox" align="left">
                            <IconButton
                              size="small"
                              aria-label={isOpen ? "Hide listings" : "Show listings"}
                              aria-expanded={isOpen}
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleExpanded(entry.id);
                              }}
                            >
                              <ChevronRight
                                size={16}
                                style={{ transform: isOpen ? "rotate(90deg)" : "none", transition: cssTransition("base", "transform") }}
                              />
                            </IconButton>
                          </TableCell>
                          <PrimaryCell>
                            <Box component="span" sx={{ display: "block", maxWidth: { xs: 160, xl: 240 }, overflow: "hidden", textOverflow: "ellipsis" }}>
                              {board ? profileTitle(board, entry.profileId) : entry.profileId}
                            </Box>
                          </PrimaryCell>
                          <TableCell align="left">
                            <Box
                              title={board ? sourceLabel(board, entry.sourceId, entry.locationSheetId, entry.locationName) : entry.locationName}
                              sx={{ maxWidth: { xs: 180, xl: 280 }, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "text.secondary" }}
                            >
                              {board
                                ? sourceLabel(board, entry.sourceId, entry.locationSheetId, entry.locationName)
                                : entry.locationName}
                            </Box>
                          </TableCell>
                          <SummaryCells summary={summary} loading={summaryQuery.isPending && connected} />
                          <TableCell align="right" onClick={(event) => event.stopPropagation()} sx={{ whiteSpace: "nowrap", cursor: "default" }}>
                            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "flex-end" }}>
                              {updatingRow ? <StatusChip tone="sky" status="Updating…" /> : null}
                              {activeRun ? (
                                <StatusChip tone="sky" status={`Generating ${activeRun.completed}/${activeRun.total}`} />
                              ) : (
                                <Button
                                  size="small"
                                  startIcon={<Sparkles size={14} />}
                                  disabled={!connected || generateMutation.isPending}
                                  loading={starting}
                                  onClick={() => handleGenerate(entry.id, entry.profileId)}
                                  sx={{ minWidth: 112 }}
                                >
                                  {selectedCount > 0 ? `Generate (${selectedCount})` : "Generate"}
                                </Button>
                              )}
                              <RowActionsMenu
                                label={`More actions for ${board ? profileTitle(board, entry.profileId) : "this pipeline"}`}
                                actions={[
                                  {
                                    id: "update-generate",
                                    label: "Update + generate",
                                    icon: RefreshCw,
                                    disabled: !connected || actionsBusy || automation.runMutation.isPending || updatingRow,
                                    onSelect: () =>
                                      askUpdateAndGenerate(
                                        [entry.id],
                                        board ? profileTitle(board, entry.profileId) : "this pipeline",
                                      ),
                                  },
                                  {
                                    id: "open",
                                    label: "Open pipeline row",
                                    icon: Workflow,
                                    onSelect: () => navigate(appPaths.jobApplicationPipeline(entry.id)),
                                  },
                                ]}
                              />
                            </Stack>
                          </TableCell>
                        </PipelineRow>
                        <TableRow sx={{ "&:hover": { bgcolor: "transparent !important" } }}>
                          <TableCell
                            colSpan={7}
                            align="left"
                            sx={(theme) => ({
                              p: 0,
                              height: "auto",
                              bgcolor: isOpen ? theme.palette.surface.subtle : "transparent",
                              ...(isOpen ? {} : { borderBottom: "none" }),
                            })}
                          >
                            <Collapse in={isOpen} timeout={200} unmountOnExit>
                              {/* Pinned to the visible frame width: the panel never widens the pipeline table; its own tables scroll. */}
                              <Box sx={{ position: "sticky", left: 0, width: frameWidth ? frameWidth - 2 : 0, minWidth: frameWidth ? undefined : "100%" }}>
                              {resumeError?.profileId === entry.profileId ? (
                                <Box sx={{ px: 2.5, pt: 2 }}>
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
                              </Box>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          )}
        </DataTableFrame>
        </Box>
      </Box>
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
      <ConfirmDialog
        open={deleteAllOpen}
        title="Delete all pipelines?"
        description="Every pipeline entry is removed. Listings already on profile sheets stay."
        confirmLabel="Delete all"
        pending={bulkRun.running}
        onClose={() => setDeleteAllOpen(false)}
        onConfirm={() => {
          void handleDeleteAll();
        }}
      />
    </Stack>
  );
}

/** Clickable pipeline row; the expanded row drops its bottom border so the listings panel reads as part of it. */
function PipelineRow({ open, onClick, children }: { open: boolean; onClick: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <TableRow
      hover
      onClick={onClick}
      sx={{
        cursor: "pointer",
        ...(open ? { "& > td": { borderBottom: "none", bgcolor: theme.palette.surface.subtle } } : {}),
      }}
    >
      {children}
    </TableRow>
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
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {loading ? "Counting…" : "—"}
        </Typography>
      </TableCell>
    );
  }

  if (summary.error) {
    return (
      <TableCell align="right" colSpan={3}>
        <Tooltip title={summary.error}>
          <span>
            <StatusChip tone="red" status="Could not read sheet" />
          </span>
        </Tooltip>
      </TableCell>
    );
  }

  return (
    <>
      <NumericCell>{summary.totalRows.toLocaleString()}</NumericCell>
      <NumericCell sx={{ color: summary.generated > 0 ? "success.main" : "text.secondary", fontWeight: summary.generated > 0 ? 600 : 400 }}>
        {summary.generated.toLocaleString()}
      </NumericCell>
      <NumericCell>
        <Box
          component="span"
          sx={{ color: summary.toGenerate > 0 ? "warning.main" : "text.secondary", fontWeight: summary.toGenerate > 0 ? 650 : 400 }}
        >
          {summary.toGenerate.toLocaleString()}
        </Box>
        {summary.locked > 0 ? (
          <Tooltip title="Not generated rows that were locked by the last pipeline update (no longer in the source). They are not counted in To generate.">
            <Box component="span" sx={{ display: "block", fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
              {`+${summary.locked} locked`}
            </Box>
          </Tooltip>
        ) : null}
      </NumericCell>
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
  const [profileId, setProfileId] = useState(() => pickProfile(profiles.map((profile) => profile.id)));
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
        <DialogHeading
          title="New pipeline"
          description="Listings from the source tab are copied onto the profile's main sheet on each update."
          icon={Workflow}
          onClose={onClose}
          closeDisabled={isSaving}
        />
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <TextField
              select
              fullWidth
              label="Profile"
              value={profileId}
              onChange={(event) => {
                setProfileId(String(event.target.value));
                rememberProfile(String(event.target.value));
              }}
            >
              {profiles.map((profile) => (
                <MenuItem key={profile.id} value={profile.id}>
                  {profile.title}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              fullWidth
              label="Source"
              value={sourceValue}
              onChange={(event) => setSourceValue(String(event.target.value))}
            >
              {sourceChoices.map((choice) => (
                <MenuItem key={choice.value} value={choice.value}>
                  {choice.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" color="inherit" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving || !profileId || !sourceValue} loading={isSaving}>
            Create pipeline
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
