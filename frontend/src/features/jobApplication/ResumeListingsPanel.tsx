import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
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
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", p: 2 }}>
        <CircularProgress size={16} />
        <Typography variant="body2" color="text.secondary">
          Reading listings from the profile sheet…
        </Typography>
      </Stack>
    );
  }

  if (listingsQuery.isError) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert
          severity="error"
          action={
            <Button size="small" variant="text" onClick={() => void listingsQuery.refetch()}>
              Retry
            </Button>
          }
        >
          {userFacingError(listingsQuery.error) ?? "Could not read the profile sheet."}
        </Alert>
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

  return (
    <Stack spacing={1.5} sx={{ p: 2 }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1}
        sx={{ alignItems: { md: "center" }, justifyContent: "space-between" }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <Typography variant="subtitle2">
            {`${generated} of ${listings.length} resumes generated`}
          </Typography>
          <Chip size="small" variant="outlined" label={`${data.provider === "anthropic" ? "Claude" : "OpenAI"} · ${data.model}`} />
          <Chip size="small" variant="outlined" label={`Style ${data.styleId}`} />
        </Stack>
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="text"
            disabled={busy || visibleNotGenerated.length === 0}
            onClick={() => addKeys(visibleNotGenerated.map((item) => item.listingKey))}
          >
            Select not generated
          </Button>
          <Button
            size="small"
            variant="text"
            disabled={busy || selected.size === 0}
            onClick={() => onSelectedChange(new Set())}
          >
            Clear
          </Button>
          <Button
            size="small"
            variant="text"
            disabled={listingsQuery.isFetching}
            onClick={() => {
              void listingsQuery.refetch();
              void queryClient.invalidateQueries({ queryKey: jobResumeSummaryQueryKey });
            }}
          >
            Refresh
          </Button>
        </Stack>
      </Stack>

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
        <Stack spacing={0.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="body2">
              {`Generating ${Math.min(activeRun.completed + 1, activeRun.total)} of ${activeRun.total}`}
              {activeRun.failed > 0 ? ` · ${activeRun.failed} failed` : ""}
            </Typography>
            <Button
              size="small"
              variant="text"
              color="error"
              disabled={cancelling}
              loading={cancelling}
              onClick={() => onCancelRun(activeRun.runId)}
            >
              Cancel
            </Button>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={activeRun.total === 0 ? 0 : (activeRun.completed / activeRun.total) * 100}
          />
          <RunNowPanel run={activeRun} />
        </Stack>
      ) : latestRun && latestRun.finishedAt ? (
        <Alert severity={latestRun.failed > 0 ? "warning" : "success"}>
          {`Last run ${latestRun.state === "cancelled" ? "was cancelled" : "finished"}: ${latestRun.succeeded} generated, ${latestRun.failed} failed.`}
        </Alert>
      ) : null}

      {listings.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No listings on this profile&apos;s main tab yet.
        </Typography>
      ) : (
        <Stack spacing={1}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" } }}>
          <TextField
            size="small"
            type="search"
            placeholder="Search company, position, link, or JD"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ flex: 1 }}
            slotProps={{ htmlInput: { "aria-label": "Search listings" } }}
          />
          <TextField
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="todo">Not generated</MenuItem>
            <MenuItem value="generated">Generated</MenuItem>
            <MenuItem value="failed">Failed</MenuItem>
            <MenuItem value="active">Queued / generating</MenuItem>
            <MenuItem value="locked">Locked</MenuItem>
          </TextField>
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
            {filtering ? `${visible.length} of ${listings.length} shown` : `${listings.length} listings`}
            {lockedCount > 0 ? ` · ${lockedCount} locked` : ""}
            {selected.size > 0 ? ` · ${selected.size} selected` : ""}
          </Typography>
        </Stack>
        <Box
          sx={{
            maxHeight: 420,
            overflow: "auto",
            border: 1,
            borderColor: "divider",
            borderRadius: 1,
          }}
        >
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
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
                <TableCell>Company</TableCell>
                <TableCell>Position</TableCell>
                <TableCell>Link</TableCell>
                <TableCell sx={{ minWidth: 260 }}>JD</TableCell>
                <TableCell>Resume</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography variant="body2" color="text.secondary">
                      No listings match the search.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : null}
              {visible.map((item) => (
                <TableRow
                  key={`${item.rowNumber}-${item.listingKey}`}
                  hover
                  sx={item.locked ? { "& > td": { color: "text.disabled" } } : undefined}
                >
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={selected.has(item.listingKey)}
                      disabled={busy}
                      onChange={() => toggle(item.listingKey)}
                      slotProps={{ input: { "aria-label": `Select ${item.companyName} ${item.position}` } }}
                    />
                  </TableCell>
                  <TableCell>{item.companyName || "—"}</TableCell>
                  <TableCell>{item.position || "—"}</TableCell>
                  <TableCell>
                    {item.link ? (
                      <Link href={item.link} target="_blank" rel="noopener noreferrer">
                        Open
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    {item.jd ? (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        title={openJd === item.listingKey ? "Click to collapse" : "Click to expand"}
                        onClick={() => setOpenJd(openJd === item.listingKey ? null : item.listingKey)}
                        sx={{
                          cursor: "pointer",
                          whiteSpace: "pre-wrap",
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
                      <Typography variant="body2" color="text.secondary">
                        No JD
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      {item.locked ? (
                        <Tooltip title="Status is locked: this row was added more than 24 hours ago. Not checked by default; tick it to generate anyway.">
                          <Chip size="small" variant="outlined" label="Locked" />
                        </Tooltip>
                      ) : null}
                      <ResumeStatus item={item} timeZone={timeZone} />
                      {item.runItem && item.viewStatus !== "queued" ? (
                        <Button
                          size="small"
                          variant="text"
                          onClick={() => setStepsFor(item.listingKey)}
                          sx={{ minWidth: 0, px: 1 }}
                        >
                          Steps
                        </Button>
                      ) : null}
                      {item.hasContent && item.viewStatus !== "running" && item.viewStatus !== "queued" ? (
                        <Button
                          size="small"
                          variant="text"
                          onClick={() => setContentFor(item)}
                          sx={{ minWidth: 0, px: 1 }}
                        >
                          Prompt
                        </Button>
                      ) : null}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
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

function ResumeStatus({ item, timeZone }: { item: ViewListing; timeZone: string }) {
  switch (item.viewStatus) {
    case "generated":
      return (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Tooltip
            title={
              item.error
                ? item.error
                : item.generatedAt
                  ? `Generated ${formatDateTime(item.generatedAt, timeZone)}`
                  : "Download link is in the sheet"
            }
          >
            <Chip size="small" color={item.error ? "warning" : "success"} label="Generated" />
          </Tooltip>
          {item.downloadUrl ? (
            <Link href={item.downloadUrl} target="_blank" rel="noopener noreferrer">
              PDF
            </Link>
          ) : null}
        </Stack>
      );
    case "failed":
      return (
        <Tooltip title={item.error ?? "Generation failed"}>
          <Chip size="small" color="error" label="Failed" />
        </Tooltip>
      );
    case "running": {
      const step = item.runItem ? currentStepText(item.runItem) : null;
      return (
        <Tooltip title={step ?? "Generating"}>
          <Chip
            size="small"
            color="info"
            icon={<CircularProgress size={12} color="inherit" />}
            label={step ?? "Generating"}
            sx={{ maxWidth: 260 }}
          />
        </Tooltip>
      );
    }
    case "queued":
      return <Chip size="small" variant="outlined" label="Queued" />;
    default:
      return (
        <Typography variant="body2" color="text.secondary">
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
  const now = useNow(true);
  const current = run.items.find((item) => item.state === "running") ?? null;
  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 }}>
      <Stack spacing={1}>
        <Typography variant="caption" color="text.secondary">
          {`Run time ${formatElapsed(run.startedAt, null, now)} · ${run.succeeded} done · ${run.failed} failed · ${
            run.total - run.completed - (current ? 1 : 0)
          } waiting · ${run.model}`}
        </Typography>
        {current ? (
          <>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {`Now: ${current.companyName || "Listing"}${current.position ? ` · ${current.position}` : ""}`}
              <Box component="span" sx={{ color: "text.secondary", fontWeight: 400 }}>
                {current.startedAt ? ` · ${formatElapsed(current.startedAt, null, now)}` : ""}
              </Box>
            </Typography>
            <ResumeRunSteps item={current} />
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">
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
      <DialogTitle>
        {item ? `${item.companyName || "Listing"}${item.position ? ` · ${item.position}` : ""}` : "Steps"}
      </DialogTitle>
      <DialogContent dividers>
        {item ? (
          <Stack spacing={1.5}>
            <Typography variant="caption" color="text.secondary">
              {item.startedAt
                ? `${item.state === "running" ? "Running for" : "Took"} ${formatElapsed(item.startedAt, item.finishedAt, now)}`
                : "Not started"}
            </Typography>
            <ResumeRunSteps item={item} />
            {item.error && item.state !== "running" ? (
              <Alert severity={item.state === "failed" ? "error" : "warning"}>{item.error}</Alert>
            ) : null}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Steps are kept only for the latest run, until the API restarts.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
