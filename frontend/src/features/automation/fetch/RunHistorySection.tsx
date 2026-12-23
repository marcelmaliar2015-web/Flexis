import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, ChevronRight, History } from "lucide-react";
import { Fragment, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { EngineRows } from "@/features/automation/fetch/FeedProgress";
import { engineName, runStatusMeta, triggerLabel } from "@/features/automation/fetch/fetchUi";
import { jobFetchRunsQueryKey, listFetchRuns } from "@/shared/api/jobFetch";
import { appPaths } from "@/shared/config/paths";
import { formatDateTime } from "@/shared/time/formatTime";
import type { FetchFeed, FetchRun } from "@/shared/types/jobFetch";
import { EmptyState, ErrorState, NumericCell, SectionCard, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";

const pageSize = 30;

/** Finished runs and previews (newest first), optionally for one feed. */
export function RunHistorySection({ feeds, timeZone, anyRunning }: { feeds: FetchFeed[]; timeZone: string; anyRunning: boolean }) {
  const [feedId, setFeedId] = useState<string>("all");
  const [limit, setLimit] = useState(pageSize);
  const [open, setOpen] = useState<string | null>(null);
  const selected = feedId === "all" ? null : feedId;
  const runsQuery = useQuery({
    queryKey: jobFetchRunsQueryKey(selected, limit),
    queryFn: () => listFetchRuns(selected, limit),
    refetchInterval: anyRunning ? 5_000 : 60_000,
    placeholderData: (previous) => previous,
  });
  const runs = runsQuery.data ?? [];

  return (
    <SectionCard
      title="Run history"
      icon={<History size={18} />}
      description="Scheduled, manual and preview runs with what each engine did. Tip: schedule the pipelines a little after a feed so new jobs flow straight onto profile sheets."
      actions={
        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          <TextField
            select
            size="small"
            label="Feed"
            value={feedId}
            onChange={(event) => {
              setFeedId(event.target.value);
              setLimit(pageSize);
            }}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="all">All feeds</MenuItem>
            {feeds.map((feed) => (
              <MenuItem key={feed.id} value={feed.id}>
                {feed.name}
              </MenuItem>
            ))}
          </TextField>
          <Button size="small" variant="text" component={RouterLink} to={appPaths.logs} endIcon={<ArrowRight size={14} />} sx={{ display: { xs: "none", md: "inline-flex" } }}>
            All logs
          </Button>
        </Box>
      }
      flush
    >
      {runsQuery.isPending ? (
        <TableSkeleton rows={4} columns={6} />
      ) : runsQuery.isError ? (
        <ErrorState compact message="Could not load the run history." onRetry={() => void runsQuery.refetch()} retrying={runsQuery.isFetching} />
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ minWidth: 820 }}>
            <TableHead>
              <TableRow>
                <TableCell align="left" sx={{ width: 40 }} aria-label="Details" />
                <TableCell align="left">Finished</TableCell>
                <TableCell align="left">Feed</TableCell>
                <TableCell align="left">Trigger</TableCell>
                <TableCell align="left">Result</TableCell>
                <TableCell align="right">Added</TableCell>
                <TableCell align="right">Read</TableCell>
                <TableCell align="right">Already there</TableCell>
                <TableCell align="right">Filtered</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {runs.length === 0 ? (
                <TableEmptyRow colSpan={9}>
                  <EmptyState compact animated={false} icon={History} title="No runs recorded yet" description="Runs and previews show up here." />
                </TableEmptyRow>
              ) : (
                runs.map((run) => {
                  const meta = runStatusMeta(run.status, run.added, run.trigger);
                  const expanded = open === run.id;
                  return (
                    <Fragment key={run.id}>
                      <TableRow hover sx={{ "& > td": { borderBottom: expanded ? 0 : undefined }, cursor: "pointer" }} onClick={() => setOpen(expanded ? null : run.id)}>
                        <TableCell align="left">
                          <IconButton
                            size="small"
                            aria-label={expanded ? "Hide details" : "Show details"}
                            aria-expanded={expanded}
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpen(expanded ? null : run.id);
                            }}
                          >
                            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </IconButton>
                        </TableCell>
                        <TableCell align="left" sx={{ whiteSpace: "nowrap", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                          {formatDateTime(run.finishedAt, timeZone)}
                        </TableCell>
                        <TableCell align="left" sx={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {run.feedName || "—"}
                        </TableCell>
                        <TableCell align="left">{triggerLabel(run.trigger)}</TableCell>
                        <TableCell align="left">
                          <StatusChip status={meta.label} tone={meta.tone} />
                        </TableCell>
                        <NumericCell sx={{ fontWeight: 650 }}>
                          {run.trigger === "preview" ? `(${run.added.toLocaleString()})` : run.added.toLocaleString()}
                        </NumericCell>
                        <NumericCell>{run.read.toLocaleString()}</NumericCell>
                        <NumericCell>{run.alreadyThere.toLocaleString()}</NumericCell>
                        <NumericCell>{run.filtered.toLocaleString()}</NumericCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={9} sx={{ p: 0, borderBottom: expanded ? undefined : 0 }}>
                          <Collapse in={expanded} unmountOnExit>
                            <RunDetails run={run} timeZone={timeZone} />
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
          {runs.length >= limit ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 1.5 }}>
              <Button size="small" variant="text" loading={runsQuery.isFetching} onClick={() => setLimit(limit + pageSize)}>
                Show more
              </Button>
            </Box>
          ) : null}
        </Box>
      )}
    </SectionCard>
  );
}

function RunDetails({ run, timeZone }: { run: FetchRun; timeZone: string }) {
  const reasons = Object.entries(run.reasons).sort((a, b) => b[1] - a[1]);
  return (
    <Box sx={{ px: { xs: 2, md: 7 }, py: 2, display: "grid", gap: 2, bgcolor: "surface.subtle" }}>
      {run.message ? <Typography variant="body2">{run.message}</Typography> : null}
      <Typography variant="caption" color="textSecondary">
        Started {formatDateTime(run.startedAt, timeZone)}
        {run.trigger === "preview" ? " · Preview: nothing was written to the sheet or the fetch history; Added = would add." : ""}
      </Typography>
      {run.engines.length > 0 ? (
        <Box sx={{ display: "grid", gap: 0.75 }}>
          <DetailTitle>Engines</DetailTitle>
          <EngineRows engines={run.engines} />
        </Box>
      ) : null}
      {reasons.length > 0 ? (
        <Box sx={{ display: "grid", gap: 0.75 }}>
          <DetailTitle>Filtered out because</DetailTitle>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
            {reasons.map(([reason, count]) => (
              <StatusChip key={reason} plain status={`${reason} ${count.toLocaleString()}`} tone="gray" />
            ))}
          </Box>
        </Box>
      ) : null}
      {run.samples.length > 0 ? (
        <Box sx={{ display: "grid", gap: 0.75, minWidth: 0 }}>
          <DetailTitle>{`Sample jobs (${run.samples.length})`}</DetailTitle>
          <Box sx={{ border: 1, borderColor: "divider", borderRadius: "10px", bgcolor: "background.paper", overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 680 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Company</TableCell>
                  <TableCell align="left">Position</TableCell>
                  <TableCell align="left">Location</TableCell>
                  <TableCell align="left">Posted</TableCell>
                  <TableCell align="left">Engine</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {run.samples.map((sample, index) => (
                  <TableRow key={`${sample.link}-${index}`}>
                    <TableCell align="left" sx={{ fontWeight: 600 }}>
                      {sample.company}
                    </TableCell>
                    <TableCell align="left">
                      <Link href={sample.link} target="_blank" rel="noopener noreferrer">
                        {sample.position}
                      </Link>
                    </TableCell>
                    <TableCell align="left" sx={{ color: "text.secondary" }}>
                      {sample.location || "—"}
                    </TableCell>
                    <TableCell align="left" sx={{ whiteSpace: "nowrap", color: "text.secondary" }}>
                      {sample.postedAt ? formatDateTime(sample.postedAt, timeZone) : "—"}
                    </TableCell>
                    <TableCell align="left">{engineName(sample.engine)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Box>
      ) : run.trigger === "preview" ? (
        <Typography variant="body2" color="textSecondary">
          The preview found no job that would be added.
        </Typography>
      ) : null}
    </Box>
  );
}

function DetailTitle({ children }: { children: string }) {
  return (
    <Typography component="h4" sx={{ m: 0, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}>
      {children}
    </Typography>
  );
}
