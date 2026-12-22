import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { Bot, ExternalLink, FileDown, FileText, ListChecks, ListOrdered, Lock, Palette, RotateCw, Search, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { ResumeContentDialog } from "@/features/jobApplication/ResumeContentDialog";
import {
  ResumeRunSteps,
  currentStepText,
  formatElapsed,
  useNow,
} from "@/features/jobApplication/ResumeRunSteps";
import { userFacingError } from "@/shared/api/errors";
import { getJobResumeListings, jobResumeListingsQueryKey, jobResumeSummaryQueryKey } from "@/shared/api/resume";
import { appPaths } from "@/shared/config/paths";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type {
  JobResumeListing,
  JobResumeListingStatus,
  JobResumeRun,
  JobResumeRunItem,
} from "@/shared/types/resume";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { DataTableFrame, EmptyState, ErrorState, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";

export const maxResumeSelection = 200;

type ResumeListingsPanelProps = {
  profileId: string;
  selected: ReadonlySet<string>;
  /** False until this profile's selection has been set once; the first load then ticks every listing. */
  selectionInitialized: boolean;
  onSelectedChange: (next: Set<string>) => void;
  activeRun: JobResumeRun | null;
  latestRun: JobResumeRun | null;
  onCancelRun: (runId: string) => void;
  cancelling: boolean;
};

type ViewListing = JobResumeListing & {
  viewStatus: JobResumeListingStatus;
  /** This listing in the latest run, when it has steps to show. */
  runItem?: JobResumeRunItem;
};

/** Merge the live run (polled every few seconds) over the listing status read from the sheet. */
function withRunState(listings: JobResumeListing[], run: JobResumeRun | null): ViewListing[] {
  const items = new Map((run?.items ?? []).map((item) => [item.listingKey, item]));
  return listings.map((listing) => {
    const item = items.get(listing.listingKey);
    if (!item) {
      return { ...listing, viewStatus: listing.status };
    }

    const view = viewFor(listing, item, run);
    return item.steps.length > 0 ? { ...view, runItem: item } : view;
  });
}

function viewFor(listing: JobResumeListing, item: JobResumeRunItem, run: JobResumeRun | null): ViewListing {
  switch (item.state) {
    case "queued":
      return { ...listing, viewStatus: run?.state === "running" ? "queued" : listing.status };
    case "running":
      return { ...listing, viewStatus: "running" };
    case "succeeded":
      return {
        ...listing,
        viewStatus: "generated",
        downloadUrl: item.url ?? listing.downloadUrl,
        error: item.error ?? null,
      };
    case "failed":
      return { ...listing, viewStatus: "failed", error: item.error ?? listing.error };
    default:
      return { ...listing, viewStatus: listing.status };
  }
}

export function ResumeListingsPanel({
  profileId,
  selected,
  selectionInitialized,
  onSelectedChange,
  activeRun,
  latestRun,
  onCancelRun,
  cancelling,
}: ResumeListingsPanelProps) {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const [openJd, setOpenJd] = useState<string | null>(null);
  const [contentFor, setContentFor] = useState<ViewListing | null>(null);
  const [stepsFor, setStepsFor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const listingsQuery = useQuery({
    queryKey: jobResumeListingsQueryKey(profileId),
    queryFn: () => getJobResumeListings(profileId),
  });
  const loadedListings = listingsQuery.data?.listings;
  useEffect(() => {
    if (!selectionInitialized && loadedListings) {
      onSelectedChange(
        new Set(
          loadedListings
            .filter((item) => !item.locked)
            .slice(0, maxResumeSelection)
            .map((item) => item.listingKey),
        ),
      );
    }
  }, [selectionInitialized, loadedListings, onSelectedChange]);

  if (listingsQuery.isPending) {
    return (
      <Box sx={{ p: { xs: 2, md: 2.5 } }}>
        <Typography variant="body2" sx={{ color: "text.secondary", mb: 1.5 }}>
          Reading listings from the profile sheet…
        </Typography>
        <DataTableFrame>
          <TableSkeleton rows={4} columns={5} />
        </DataTableFrame>
      </Box>
    );
  }

  if (listingsQuery.isError) {
    return (
      <Box sx={{ p: { xs: 2, md: 2.5 } }}>
        <DataTableFrame>
          <ErrorState
            compact
            title="Could not read the profile sheet"
            message={userFacingError(listingsQuery.error) ?? "Could not read the profile sheet."}
            onRetry={() => void listingsQuery.refetch()}
            retrying={listingsQuery.isFetching}
          />
        </DataTableFrame>
      </Box>
    );
  }

  const data = listingsQuery.data;
  const run = activeRun ?? latestRun;
  const listings = withRunState(data.listings, run);
  const generated = listings.filter((item) => item.viewStatus === "generated").length;
  const busy = activeRun !== null;
  const visible = filterListings(listings, search, statusFilter);
  const visibleNotGenerated = visible.filter(
    (item) => !item.locked && (item.viewStatus === "none" || item.viewStatus === "failed"),
  );
  // Select all skips locked rows unless only locked rows are shown; a locked row can still be ticked by hand.
  const visibleUnlocked = visible.filter((item) => !item.locked);
  const selectable = visibleUnlocked.length > 0 ? visibleUnlocked : visible;
  const lockedCount = listings.filter((item) => item.locked).length;
  const allChecked = selectable.length > 0 && selectable.every((item) => selected.has(item.listingKey));
  const someChecked = visible.some((item) => selected.has(item.listingKey));
  const filtering = search.trim().length > 0 || statusFilter !== "all";

  function toggle(key: string) {
    const next = new Set(selected);
    if (next.has(key)) {
      next.delete(key);
    } else if (next.size < maxResumeSelection) {
      next.add(key);
    }

    onSelectedChange(next);
  }

  /** Adds keys to the selection (rows hidden by the search keep their checkbox state). */
  function addKeys(keys: string[]) {
    const next = new Set(selected);
    for (const key of keys) {
      if (next.size >= maxResumeSelection) {
        break;
      }

      next.add(key);
    }

    onSelectedChange(next);
  }

  function removeKeys(keys: string[]) {
    const next = new Set(selected);
    for (const key of keys) {
      next.delete(key);
    }

    onSelectedChange(next);
  }

  const generatedPercent = listings.length === 0 ? 0 : (generated / listings.length) * 100;

  return (
    <Stack spacing={2} sx={{ p: { xs: 2, md: 2.5 } }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        <Box sx={{ flex: "1 1 260px", minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography sx={{ fontSize: 14, fontWeight: 650, fontVariantNumeric: "tabular-nums" }}>
              {`${generated} of ${listings.length} resumes generated`}
            </Typography>
            <Chip
              size="small"
              variant="outlined"
              icon={<Bot size={13} />}
              label={`${data.provider === "anthropic" ? "Claude" : "OpenAI"} · ${data.model}`}
            />
            <Chip size="small" variant="outlined" icon={<Palette size={13} />} label={`Style ${data.styleId}`} />
          </Box>
          <LinearProgress
            variant="determinate"
            color="success"
            value={generatedPercent}
            aria-label="Resumes generated"
            sx={{ mt: 1, height: 4, maxWidth: 320, borderRadius: 99 }}
          />
        </Box>
        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
          <Button
            size="small"
            variant="text"
            startIcon={<ListChecks size={15} />}
            disabled={busy || visibleNotGenerated.length === 0}
            onClick={() => addKeys(visibleNotGenerated.map((item) => item.listingKey))}
          >
            Select not generated
          </Button>
          <Button
            size="small"
            variant="text"
            color="inherit"
            startIcon={<X size={15} />}
            disabled={busy || selected.size === 0}
            onClick={() => onSelectedChange(new Set())}
          >
            Clear
          </Button>
          <Button
            size="small"
            variant="text"
            color="inherit"
            startIcon={<RotateCw size={14} />}
            disabled={listingsQuery.isFetching}
            onClick={() => {
              void listingsQuery.refetch();
              void queryClient.invalidateQueries({ queryKey: jobResumeSummaryQueryKey });
            }}
          >
            Refresh
          </Button>
        </Box>
      </Box>

      {!data.ready ? (
        <Alert
          severity="warning"
          action={
            <Button
              size="small"
              variant="text"
              component={RouterLink}
              to={`${appPaths.jobApplication}?tab=resume`}
            >
              Open settings
            </Button>
          }
        >
          {data.notReadyReason}
        </Alert>
      ) : null}

      {activeRun ? (
        <ActiveRunCard run={activeRun} cancelling={cancelling} onCancel={() => onCancelRun(activeRun.runId)} />
      ) : latestRun && latestRun.finishedAt ? (
        <Alert severity={latestRun.failed > 0 ? "warning" : "success"}>
          {`Last run ${latestRun.state === "cancelled" ? "was cancelled" : "finished"}: ${latestRun.succeeded} generated, ${latestRun.failed} failed.`}
        </Alert>
      ) : null}

      {listings.length === 0 ? (
        <DataTableFrame>
          <EmptyState
            compact
            animated={false}
            icon={FileText}
            title="No listings yet"
            description="No listings on this profile's main tab yet. Run Update to copy listings from the source."
          />
        </DataTableFrame>
      ) : (
        <Stack spacing={1.5}>
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              size="small"
              type="search"
              placeholder="Search company, position, link, or JD"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              sx={{ flex: "1 1 260px", minWidth: 0 }}
              slotProps={{
                htmlInput: { "aria-label": "Search listings" },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search size={15} />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <TextField
              select
              size="small"
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              sx={{ width: { xs: "100%", sm: 190 } }}
            >
              <MenuItem value="all">All</MenuItem>
              <MenuItem value="todo">Not generated</MenuItem>
              <MenuItem value="generated">Generated</MenuItem>
              <MenuItem value="failed">Failed</MenuItem>
              <MenuItem value="active">Queued / generating</MenuItem>
              <MenuItem value="locked">Locked</MenuItem>
            </TextField>
            <Typography variant="body2" sx={{ color: "text.secondary", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", ml: { sm: "auto" } }}>
              {filtering ? `${visible.length} of ${listings.length} shown` : `${listings.length} listings`}
              {lockedCount > 0 ? ` · ${lockedCount} locked` : ""}
              {selected.size > 0 ? (
                <Box component="span" sx={{ color: "primary.main", fontWeight: 600 }}>{` · ${selected.size} selected`}</Box>
              ) : null}
            </Typography>
          </Box>
          <DataTableFrame maxHeight={440}>
            <Table size="small" stickyHeader sx={{ minWidth: 820 }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" align="left">
                    <Checkbox
                      size="small"
                      checked={allChecked}
                      indeterminate={someChecked && !allChecked}
                      disabled={busy}
                      onChange={() =>
                        allChecked
                          ? removeKeys(visible.map((item) => item.listingKey))
                          : addKeys(selectable.map((item) => item.listingKey))
                      }
                      slotProps={{ input: { "aria-label": "Select all shown listings" } }}
                    />
                  </TableCell>
                  <TableCell align="left">Company</TableCell>
                  <TableCell align="left">Position</TableCell>
                  <TableCell align="center">Link</TableCell>
                  <TableCell align="left" sx={{ minWidth: 260 }}>
                    JD
                  </TableCell>
                  <TableCell align="left">Resume</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.length === 0 ? (
                  <TableEmptyRow colSpan={6}>
                    <Box sx={{ py: 3, color: "text.secondary", fontSize: 13.5 }}>No listings match the search.</Box>
                  </TableEmptyRow>
                ) : null}
                {visible.map((item) => {
                  const checked = selected.has(item.listingKey);
                  return (
                    <TableRow
                      key={`${item.rowNumber}-${item.listingKey}`}
                      hover
                      selected={checked}
                      sx={item.locked ? { "& > td": { color: "text.disabled" } } : undefined}
                    >
                      <TableCell padding="checkbox" align="left">
                        <Checkbox
                          size="small"
                          checked={checked}
                          disabled={busy}
                          onChange={() => toggle(item.listingKey)}
                          slotProps={{ input: { "aria-label": `Select ${item.companyName} ${item.position}` } }}
                        />
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 200 }}>
                        <Box
                          title={item.companyName || undefined}
                          sx={{ fontWeight: 600, color: item.locked ? "text.disabled" : "text.primary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                        >
                          {item.companyName || "—"}
                        </Box>
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 240 }}>
                        <Box title={item.position || undefined} sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {item.position || "—"}
                        </Box>
                      </TableCell>
                      <TableCell align="center">
                        {item.link ? (
                          <Tooltip title="Open posting">
                            <IconButton
                              size="small"
                              component="a"
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open posting for ${item.companyName || "listing"}`}
                            >
                              <ExternalLink size={15} />
                            </IconButton>
                          </Tooltip>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell align="left">
                        {item.jd ? (
                          <Typography
                            variant="body2"
                            title={openJd === item.listingKey ? "Click to collapse" : "Click to expand"}
                            onClick={() => setOpenJd(openJd === item.listingKey ? null : item.listingKey)}
                            sx={{
                              cursor: "pointer",
                              color: "text.secondary",
                              fontSize: 13,
                              whiteSpace: "pre-wrap",
                              "&:hover": { color: "text.primary" },
                              ...(openJd === item.listingKey
                                ? {}
                                : {
                                    display: "-webkit-box",
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: "vertical",
                                    overflow: "hidden",
                                  }),
                            }}
                          >
                            {item.jd}
                          </Typography>
                        ) : (
                          <Typography variant="body2" sx={{ color: "text.disabled", fontSize: 13 }}>
                            No JD
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                          {item.locked ? (
                            <Tooltip title="Status is locked: this row was added more than 24 hours ago. Not checked by default; tick it to generate anyway.">
                              <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 12, fontWeight: 600, color: "text.secondary" }}>
                                <Lock size={12} />
                                Locked
                              </Box>
                            </Tooltip>
                          ) : null}
                          <ResumeStatus item={item} timeZone={timeZone} />
                          {item.runItem && item.viewStatus !== "queued" ? (
                            <Tooltip title="Steps">
                              <IconButton size="small" aria-label="Show steps" onClick={() => setStepsFor(item.listingKey)}>
                                <ListOrdered size={15} />
                              </IconButton>
                            </Tooltip>
                          ) : null}
                          {item.hasContent && item.viewStatus !== "running" && item.viewStatus !== "queued" ? (
                            <Tooltip title="Prompt and AI reply">
                              <IconButton size="small" aria-label="Show prompt" onClick={() => setContentFor(item)}>
                                <FileText size={15} />
                              </IconButton>
                            </Tooltip>
                          ) : null}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </DataTableFrame>
        </Stack>
      )}
      {stepsFor ? (
        <StepsDialog
          item={
            (activeRun ?? latestRun)?.items.find((runItem) => runItem.listingKey === stepsFor) ?? null
          }
          onClose={() => setStepsFor(null)}
        />
      ) : null}
      {contentFor ? (
        <ResumeContentDialog
          profileId={profileId}
          listingKey={contentFor.listingKey}
          title={`${contentFor.companyName || "Listing"} · ${contentFor.position || ""}`}
          onClose={() => setContentFor(null)}
        />
      ) : null}
    </Stack>
  );
}

/** Running resume generation: count, determinate bar, cancel, and the live step list of the current listing. */
function ActiveRunCard({ run, cancelling, onCancel }: { run: JobResumeRun; cancelling: boolean; onCancel: () => void }) {
  const theme = useTheme();
  const percent = run.total === 0 ? 0 : (run.completed / run.total) * 100;
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", bgcolor: "background.paper", overflow: "hidden" }}
    >
      <Box sx={{ px: 2, pt: 1.75, pb: 1.5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <StatusChip tone="sky" status="Generating" />
          <Typography sx={{ fontSize: 14, fontWeight: 650, fontVariantNumeric: "tabular-nums", flex: 1, minWidth: 0 }}>
            {`Resume ${Math.min(run.completed + 1, run.total)} of ${run.total}`}
            {run.failed > 0 ? (
              <Box component="span" sx={{ color: "error.main", fontWeight: 600 }}>{` · ${run.failed} failed`}</Box>
            ) : null}
          </Typography>
          <Button
            size="small"
            variant="text"
            color="error"
            startIcon={<X size={15} />}
            disabled={cancelling}
            loading={cancelling}
            onClick={onCancel}
          >
            Cancel run
          </Button>
        </Box>
        <LinearProgress
          variant="determinate"
          value={percent}
          aria-label="Resume generation progress"
          sx={{ mt: 1.25, height: 6, borderRadius: 99, "& .MuiLinearProgress-bar": { borderRadius: 99 } }}
        />
      </Box>
      <RunNowPanel run={run} />
    </Box>
  );
}

function ResumeStatus({ item, timeZone }: { item: ViewListing; timeZone: string }) {
  switch (item.viewStatus) {
    case "generated":
      return (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
          <Tooltip
            title={
              item.error
                ? item.error
                : item.generatedAt
                  ? `Generated ${formatDateTime(item.generatedAt, timeZone)}`
                  : "Download link is in the sheet"
            }
          >
            <span>
              <StatusChip tone={item.error ? "amber" : "green"} status="Generated" />
            </span>
          </Tooltip>
          {item.downloadUrl ? (
            <Tooltip title="Open resume PDF">
              <IconButton
                size="small"
                component="a"
                href={item.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open resume PDF"
                sx={{ color: "primary.main" }}
              >
                <FileDown size={15} />
              </IconButton>
            </Tooltip>
          ) : null}
        </Stack>
      );
    case "failed":
      return (
        <Tooltip title={item.error ?? "Generation failed"}>
          <span>
            <StatusChip tone="red" status="Failed" />
          </span>
        </Tooltip>
      );
    case "running": {
      const step = item.runItem ? currentStepText(item.runItem) : null;
      return (
        <Tooltip title={step ?? "Generating"}>
          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, maxWidth: 260, minWidth: 0 }}>
            <StatusChip tone="sky" status="Generating" />
            {step ? (
              <Box component="span" sx={{ fontSize: 12, color: "text.secondary", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {step}
              </Box>
            ) : null}
          </Box>
        </Tooltip>
      );
    }
    case "queued":
      return <StatusChip tone="gray" status="Queued" />;
    default:
      return (
        <Typography variant="body2" sx={{ color: "text.secondary", fontSize: 13 }}>
          Not generated
        </Typography>
      );
  }
}

type StatusFilter = "all" | "todo" | "generated" | "failed" | "active" | "locked";

/** Every search word must appear in company, position, link, or JD (case-insensitive). */
function filterListings(listings: ViewListing[], search: string, status: StatusFilter): ViewListing[] {
  const words = search.toLowerCase().split(/\s+/).filter((word) => word.length > 0);
  return listings.filter((item) => {
    if (status === "todo" && (item.locked || !(item.viewStatus === "none" || item.viewStatus === "failed"))) {
      return false;
    }

    if (status === "locked" && !item.locked) {
      return false;
    }

    if (status === "generated" && item.viewStatus !== "generated") {
      return false;
    }

    if (status === "failed" && item.viewStatus !== "failed") {
      return false;
    }

    if (status === "active" && !(item.viewStatus === "queued" || item.viewStatus === "running")) {
      return false;
    }

    if (words.length === 0) {
      return true;
    }

    const haystack = `${item.companyName} ${item.position} ${item.link} ${item.jd}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Live detail of the listing being generated now: which step, how long, and what each finished step did. */
function RunNowPanel({ run }: { run: JobResumeRun }) {
  const theme = useTheme();
  const now = useNow(true);
  const current = run.items.find((item) => item.state === "running") ?? null;
  const waiting = run.total - run.completed - (current ? 1 : 0);
  return (
    <Box sx={{ borderTop: `1px solid ${theme.palette.divider}`, bgcolor: theme.palette.surface.subtle, px: 2, py: 1.5 }}>
      <Stack spacing={1.25}>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
          <span>{`Run time ${formatElapsed(run.startedAt, null, now)}`}</span>
          <span>{`${run.succeeded} done`}</span>
          <span>{`${run.failed} failed`}</span>
          <span>{`${waiting} waiting`}</span>
          <span>{run.model}</span>
        </Box>
        {current ? (
          <>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {`Now: ${current.companyName || "Listing"}${current.position ? ` · ${current.position}` : ""}`}
              <Box component="span" sx={{ color: "text.secondary", fontWeight: 400, fontVariantNumeric: "tabular-nums" }}>
                {current.startedAt ? ` · ${formatElapsed(current.startedAt, null, now)}` : ""}
              </Box>
            </Typography>
            <ResumeRunSteps item={current} />
          </>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Starting the next listing…
          </Typography>
        )}
      </Stack>
    </Box>
  );
}

function StepsDialog({ item, onClose }: { item: JobResumeRunItem | null; onClose: () => void }) {
  const now = useNow(item?.state === "running");
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogHeading
        title={item ? `${item.companyName || "Listing"}${item.position ? ` · ${item.position}` : ""}` : "Steps"}
        description={
          item
            ? item.startedAt
              ? `${item.state === "running" ? "Running for" : "Took"} ${formatElapsed(item.startedAt, item.finishedAt, now)}`
              : "Not started"
            : undefined
        }
        icon={ListOrdered}
        onClose={onClose}
      />
      <DialogContent>
        {item ? (
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <ResumeRunSteps item={item} />
            {item.error && item.state !== "running" ? (
              <Alert severity={item.state === "failed" ? "error" : "warning"}>{item.error}</Alert>
            ) : null}
          </Stack>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Steps are kept only for the latest run, until the API restarts.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="text" color="inherit" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
