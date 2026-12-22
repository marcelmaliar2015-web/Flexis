import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { durationText } from "@/features/jobApplication/applicationTiming";
import {
  getJobrightStatistics,
  jobrightStatisticsQueryKey,
  type JobrightFetchRunStat,
  type JobrightListingStat,
} from "@/shared/api/jobrightStatistics";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import {
  BarList,
  ColumnChart,
  Panel,
  PanelHeader,
  SERIES_COLORS,
  StatTile,
  TileGrid,
  type ChartBucket,
} from "@/shared/ui/charts";

type RangeKey = "24h" | "7d" | "30d" | "90d" | "all";

const ranges: { value: RangeKey; label: string; hours: number | null }[] = [
  { value: "24h", label: "24 hours", hours: 24 },
  { value: "7d", label: "7 days", hours: 24 * 7 },
  { value: "30d", label: "30 days", hours: 24 * 30 },
  { value: "90d", label: "90 days", hours: 24 * 90 },
  { value: "all", label: "All time", hours: null },
];

const HOUR = 3_600_000;

const STATUS_META: Record<string, { label: string; color: string; chip: "success" | "warning" | "error" | "default" }> = {
  ok: { label: "Succeeded", color: "#008a17", chip: "success" },
  partial: { label: "Stopped early", color: "#f2a600", chip: "warning" },
  failed: { label: "Failed", color: "#ec4647", chip: "error" },
  expired: { label: "Session expired", color: "#6a4ce2", chip: "error" },
};

function statusMeta(status: string) {
  return STATUS_META[status] ?? { label: status, color: "#9c9c9c", chip: "default" as const };
}

/** Bucket key and labels in the user's time zone. */
function bucketer(timeZone: string, hourly: boolean) {
  const keyFormat = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(hourly ? { hour: "2-digit", hourCycle: "h23" as const } : {}),
  });
  const labelFormat = new Intl.DateTimeFormat("en-US", hourly
    ? { timeZone, hour: "numeric" }
    : { timeZone, month: "short", day: "numeric" });
  const longFormat = new Intl.DateTimeFormat("en-US", hourly
    ? { timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { timeZone, weekday: "short", month: "short", day: "numeric", year: "numeric" });
  return {
    key: (ms: number) => keyFormat.format(ms),
    label: (ms: number) => labelFormat.format(ms),
    long: (ms: number) => longFormat.format(ms),
  };
}

/** Continuous buckets from start to now (empty periods included). */
function makeBuckets(startMs: number, endMs: number, timeZone: string, hourly: boolean) {
  const fmt = bucketer(timeZone, hourly);
  const buckets: ChartBucket[] = [];
  const index = new Map<string, ChartBucket>();
  for (let t = startMs; t <= endMs; t += HOUR) {
    const key = fmt.key(t);
    if (!index.has(key)) {
      const bucket: ChartBucket = { key, label: fmt.label(t), tooltipLabel: fmt.long(t), values: {} };
      index.set(key, bucket);
      buckets.push(bucket);
    }
  }
  const lastKey = fmt.key(endMs);
  if (!index.has(lastKey)) {
    const bucket: ChartBucket = { key: lastKey, label: fmt.label(endMs), tooltipLabel: fmt.long(endMs), values: {} };
    index.set(lastKey, bucket);
    buckets.push(bucket);
  }
  const add = (ms: number, series: string, value: number) => {
    const bucket = index.get(fmt.key(ms));
    if (bucket) {
      bucket.values[series] = (bucket.values[series] ?? 0) + value;
    }
  };
  return { buckets, add };
}

function median(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const delayBands: { key: string; label: string; maxHours: number }[] = [
  { key: "1h", label: "Under 1 hour", maxHours: 1 },
  { key: "3h", label: "1–3 hours", maxHours: 3 },
  { key: "6h", label: "3–6 hours", maxHours: 6 },
  { key: "12h", label: "6–12 hours", maxHours: 12 },
  { key: "24h", label: "12–24 hours", maxHours: 24 },
  { key: "48h", label: "1–2 days", maxHours: 48 },
  { key: "72h", label: "2–3 days", maxHours: 72 },
  { key: "more", label: "Over 3 days", maxHours: Infinity },
];

function relative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  return ms < 60_000 ? "just now" : `${durationText(ms)} ago`;
}

const pct = (part: number, whole: number) => (whole === 0 ? "—" : `${Math.round((part / whole) * 100)}%`);

/** jobright: what the fetches added over time, why jobs were skipped, and how the added jobs did on the sheets. */
export function StatisticsJobrightTab({ profileId }: { profileId: string | "all" }) {
  const timeZone = useTimeZone();
  const [range, setRange] = useState<RangeKey>("7d");
  const [shownRuns, setShownRuns] = useState(15);
  const query = useQuery({ queryKey: jobrightStatisticsQueryKey, queryFn: getJobrightStatistics });
  const data = query.data;

  const view = useMemo(() => {
    const now = Date.now();
    const allRuns = data?.runs ?? [];
    const allListings = (data?.listings ?? []).filter((item) => profileId === "all" || item.profileId === profileId);
    const hours = ranges.find((item) => item.value === range)?.hours ?? null;
    const earliest = Math.min(
      ...allRuns.map((run) => new Date(run.finishedAt).getTime()),
      ...allListings.map((item) => new Date(item.postedAt).getTime()),
      now - 24 * 7 * HOUR,
    );
    const start = hours === null ? earliest : now - hours * HOUR;
    const inRange = (iso: string) => new Date(iso).getTime() >= start;
    const runs = allRuns.filter((run) => inRange(run.finishedAt));
    const listings = allListings.filter((item) => inRange(item.postedAt));
    const hourly = hours !== null && hours <= 48;

    const added = makeBuckets(start, now, timeZone, hourly);
    for (const run of runs) {
      added.add(new Date(run.finishedAt).getTime(), run.trigger === "schedule" ? "schedule" : "manual", run.added);
    }

    const flow = makeBuckets(start, now, timeZone, hourly);
    for (const item of allListings) {
      if (inRange(item.postedAt)) {
        flow.add(new Date(item.postedAt).getTime(), "posted", 1);
      }
      if (item.appliedAt && inRange(item.appliedAt)) {
        flow.add(new Date(item.appliedAt).getTime(), "applied", 1);
      }
    }

    const lastOk = [...allRuns].reverse().find((run) => run.status === "ok" || run.status === "partial");
    const statusCounts = new Map<string, number>();
    for (const run of runs) {
      statusCounts.set(run.status, (statusCounts.get(run.status) ?? 0) + 1);
    }

    const listingStatus = new Map<string, number>();
    for (const item of listings) {
      const key = item.status || "(blank)";
      listingStatus.set(key, (listingStatus.get(key) ?? 0) + 1);
    }

    const delays = listings
      .filter((item): item is JobrightListingStat & { appliedAt: string } => item.appliedAt !== null)
      .map((item) => new Date(item.appliedAt).getTime() - new Date(item.postedAt).getTime())
      .filter((ms) => ms >= 0);
    const delayCounts = delayBands.map((band) => ({ ...band, value: 0 }));
    for (const ms of delays) {
      const hoursTaken = ms / HOUR;
      const band = delayCounts.find((item) => hoursTaken < item.maxHours) ?? delayCounts[delayCounts.length - 1];
      band.value += 1;
    }

    return {
      runs,
      listings,
      addedBuckets: added.buckets,
      flowBuckets: flow.buckets,
      lastRun: allRuns.at(-1) ?? null,
      lastOk: lastOk ?? null,
      statusCounts,
      listingStatus,
      delays,
      delayCounts,
      hourly,
    };
  }, [data, profileId, range, timeZone]);

  if (query.isError && !data) {
    return (
      <Panel>
        <Typography variant="body2" color="error">
          jobright statistics could not be loaded. Press Refresh to try again.
        </Typography>
      </Panel>
    );
  }

  const loading = query.isPending;
  const runs = view.runs;
  const totalAdded = runs.reduce((sum, run) => sum + run.added, 0);
  const failedRuns = runs.filter((run) => run.status !== "ok").length;
  const avgRead = runs.length === 0 ? 0 : runs.reduce((sum, run) => sum + run.read, 0) / runs.length;
  const applied = view.listings.filter((item) => item.applied).length;
  const waiting = view.listings.filter((item) => item.status === "").length;
  const med = median(view.delays);
  const avg = view.delays.length === 0 ? null : view.delays.reduce((a, b) => a + b, 0) / view.delays.length;
  const reasonSource = view.lastOk;
  const reasons = reasonSource
    ? [
        { key: "__there", label: "Already on the sheet", value: reasonSource.alreadyThere, color: "#9c9c9c" },
        ...Object.entries(reasonSource.reasons)
          .sort((a, b) => b[1] - a[1])
          .map(([label, value]) => ({
            key: label,
            label: label.charAt(0).toUpperCase() + label.slice(1),
            value,
            color: SERIES_COLORS[1],
          })),
        { key: "__added", label: "Added", value: reasonSource.added, color: SERIES_COLORS[0] },
      ]
    : [];
  const dash = loading ? "…" : "—";

  return (
    <Stack spacing={3}>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={range}
        onChange={(_event, value: RangeKey | null) => value && setRange(value)}
        sx={{ alignSelf: "flex-start" }}
      >
        {ranges.map((item) => (
          <ToggleButton key={item.value} value={item.value}>
            {item.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <Typography variant="overline" color="text.secondary" sx={{ mb: -2 }}>
        Fetch runs{profileId === "all" ? "" : " · all profiles (runs feed the shared source sheet)"}
      </Typography>
      <TileGrid>
        <StatTile
          label="Jobs added"
          value={loading ? "…" : totalAdded.toLocaleString()}
          caption="To the source sheet"
          tone="good"
        />
        <StatTile
          label="Runs"
          value={loading ? "…" : runs.length.toLocaleString()}
          caption={failedRuns > 0 ? `${failedRuns} not fully successful` : "All succeeded"}
          tone={failedRuns > 0 ? "warning" : "default"}
        />
        <StatTile
          label="Added per run"
          value={runs.length === 0 ? dash : (totalAdded / runs.length).toFixed(1)}
          caption="Average"
        />
        <StatTile
          label="Jobs read per run"
          value={runs.length === 0 ? dash : Math.round(avgRead).toLocaleString()}
          caption="Average, whole feed window"
        />
        <StatTile
          label="Last run"
          value={view.lastRun ? relative(view.lastRun.finishedAt) : dash}
          caption={
            view.lastRun
              ? `${statusMeta(view.lastRun.status).label} · added ${view.lastRun.added}`
              : "No runs recorded yet"
          }
          tone={view.lastRun && view.lastRun.status !== "ok" ? "critical" : "default"}
        />
      </TileGrid>

      <Panel>
        <PanelHeader
          title="Jobs added over time"
          caption={`New jobs the fetch wrote to the source sheet, per ${view.hourly ? "hour" : "day"}.`}
        />
        {loading ? (
          <Typography variant="body2" color="text.secondary">Loading…</Typography>
        ) : (
          <ColumnChart
            stacked
            buckets={view.addedBuckets}
            series={[
              { key: "schedule", label: "Scheduled runs", color: SERIES_COLORS[0] },
              { key: "manual", label: "Manual runs", color: SERIES_COLORS[1] },
            ]}
            empty="No jobs were added in this range."
          />
        )}
      </Panel>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "3fr 2fr" } }}>
        <Panel>
          <PanelHeader
            title="What happened to the jobs read"
            caption={
              reasonSource
                ? `Latest completed run, ${formatDateTime(reasonSource.finishedAt, timeZone)} · ${reasonSource.read.toLocaleString()} jobs read. Every run re-reads the whole time window, so these are not summed across runs.`
                : "Shown after the first completed run."
            }
          />
          <BarList items={reasons} empty="No completed run yet." />
        </Panel>
        <Panel>
          <PanelHeader title="Run outcomes" caption="Runs in the selected range." />
          <BarList
            items={[...view.statusCounts.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([status, value]) => ({
                key: status,
                label: statusMeta(status).label,
                value,
                color: statusMeta(status).color,
              }))}
            empty="No runs in this range."
          />
        </Panel>
      </Box>

      <Typography variant="overline" color="text.secondary" sx={{ mb: -2 }}>
        jobright jobs on profile sheets
      </Typography>
      <TileGrid>
        <StatTile
          label="Listings"
          value={loading ? "…" : view.listings.length.toLocaleString()}
          caption="Rows with a jobright posted time"
        />
        <StatTile
          label="Applied"
          value={loading ? "…" : applied.toLocaleString()}
          caption={view.listings.length === 0 ? "No listings" : `${pct(applied, view.listings.length)} of listings`}
          tone="good"
        />
        <StatTile
          label="Waiting"
          value={loading ? "…" : waiting.toLocaleString()}
          caption="Blank Status"
          tone={waiting > 0 ? "warning" : "default"}
        />
        <StatTile
          label="Median posted → applied"
          value={med === null ? dash : durationText(med)}
          caption={view.delays.length > 0 ? `${view.delays.length} rows with tracked times` : "No tracked applies"}
        />
        <StatTile label="Average posted → applied" value={avg === null ? dash : durationText(avg)} />
      </TileGrid>

      <Panel>
        <PanelHeader
          title="Posted vs applied"
          caption={`Listings by the time jobright posted them, and applies by the time Status became Applied, per ${view.hourly ? "hour" : "day"}.`}
        />
        {loading ? (
          <Typography variant="body2" color="text.secondary">Loading…</Typography>
        ) : (
          <ColumnChart
            buckets={view.flowBuckets}
            series={[
              { key: "posted", label: "Posted", color: SERIES_COLORS[0] },
              { key: "applied", label: "Applied", color: SERIES_COLORS[2] },
            ]}
            empty="No jobright listings in this range."
          />
        )}
      </Panel>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" } }}>
        <Panel>
          <PanelHeader title="Status" caption="Current Status of the listings posted in this range." />
          <BarList
            items={[...view.listingStatus.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([status, value], index) => ({
                key: status,
                label: status,
                value,
                color: SERIES_COLORS[index] ?? "#9c9c9c",
              }))}
            empty="No listings in this range."
          />
        </Panel>
        <Panel>
          <PanelHeader title="Time from posting to applying" caption="Rows with a tracked Applied time." />
          <BarList
            items={view.delayCounts.map((band) => ({ key: band.key, label: band.label, value: band.value }))}
            empty="No tracked applies in this range."
          />
        </Panel>
      </Box>

      <Panel>
        <PanelHeader title="Run history" caption="Newest first. Hover a row's status to read the full run summary." />
        <RunTable runs={[...runs].reverse().slice(0, shownRuns)} timeZone={timeZone} />
        {runs.length > shownRuns ? (
          <Button size="small" sx={{ mt: 1.5 }} onClick={() => setShownRuns((count) => count + 25)}>
            Show more ({runs.length - shownRuns} left)
          </Button>
        ) : null}
      </Panel>
    </Stack>
  );
}

function RunTable({ runs, timeZone }: { runs: JobrightFetchRunStat[]; timeZone: string }) {
  if (runs.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No runs in this range.
      </Typography>
    );
  }
  return (
    <TableContainer>
      <Table size="small" sx={{ "& td": { fontVariantNumeric: "tabular-nums" } }}>
        <TableHead>
          <TableRow>
            <TableCell align="left">Finished</TableCell>
            <TableCell align="left">Trigger</TableCell>
            <TableCell align="left">Result</TableCell>
            <TableCell align="right">Read</TableCell>
            <TableCell align="right">Already there</TableCell>
            <TableCell align="right">Filtered out</TableCell>
            <TableCell align="right">Added</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {runs.map((run) => {
            const meta = statusMeta(run.status);
            return (
              <TableRow key={`${run.finishedAt}-${run.trigger}`} hover>
                <TableCell align="left">{formatDateTime(run.finishedAt, timeZone)}</TableCell>
                <TableCell align="left">{run.trigger === "schedule" ? "Scheduled" : "Manual"}</TableCell>
                <TableCell align="left">
                  <Tooltip title={run.message || meta.label}>
                    <Chip size="small" variant="outlined" color={meta.chip} label={meta.label} />
                  </Tooltip>
                </TableCell>
                <TableCell align="right">{run.read.toLocaleString()}</TableCell>
                <TableCell align="right">{run.alreadyThere.toLocaleString()}</TableCell>
                <TableCell align="right">{run.filtered.toLocaleString()}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>
                  {run.added.toLocaleString()}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
