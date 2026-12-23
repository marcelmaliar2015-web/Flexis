import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { useQuery } from "@tanstack/react-query";
import { Activity, BarChart3, CheckCheck, CircleDot, Clock3, Filter, History, Hourglass, Layers, ListChecks, PlusCircle, Repeat, Send, Timer } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { durationText } from "@/features/jobApplication/applicationTiming";
import { StatisticsCompaniesView } from "@/features/statistics/StatisticsCompaniesView";
import { TileGrid } from "@/features/statistics/StatisticsOverviewTab";
import { getFetchStatistics, jobFetchStatisticsQueryKey } from "@/shared/api/jobFetch";
import { formatDateTime } from "@/shared/time/formatTime";
import type { FetchListingStat, FetchStatisticsRun } from "@/shared/types/jobFetch";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { BarList, ColumnChart, useChartColors, type ColumnBucket } from "@/ui/charts";
import { Bone, ErrorState, LoadMoreFooter, NumericCell, SectionCard, SegmentedControl, StatTile, StatusChip, TableEmptyRow } from "@/ui/page";
import { statusTone, type StatusTone } from "@/ui/status";

type ChartBucket = ColumnBucket;

type RangeKey = "24h" | "7d" | "30d" | "90d" | "all";

const ranges: { value: RangeKey; label: string; hours: number | null }[] = [
  { value: "24h", label: "24 hours", hours: 24 },
  { value: "7d", label: "7 days", hours: 24 * 7 },
  { value: "30d", label: "30 days", hours: 24 * 30 },
  { value: "90d", label: "90 days", hours: 24 * 90 },
  { value: "all", label: "All time", hours: null },
];

const HOUR = 3_600_000;

const STATUS_META: Record<string, { label: string; tone: StatusTone }> = {
  ok: { label: "Succeeded", tone: "green" },
  partial: { label: "Stopped early", tone: "amber" },
  failed: { label: "Failed", tone: "red" },
  expired: { label: "Session expired", tone: "violet" },
};

function statusMeta(status: string) {
  return STATUS_META[status] ?? { label: status, tone: "gray" as StatusTone };
}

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

/** Job fetch: what the feeds added over time, why jobs were skipped, and how the added jobs did on the sheets. */
type FetchStatsView = "runs" | "companies";

/** Job fetch statistics: run history, or per-feed company activity. */
export function StatisticsJobFetchTab({ profileId }: { profileId: string | "all" }) {
  const [view, setView] = useState<FetchStatsView>("runs");
  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <SegmentedControl
        aria-label="Job fetch statistics view"
        value={view}
        onChange={setView}
        options={[
          { value: "runs", label: "Runs" },
          { value: "companies", label: "Companies" },
        ]}
      />
      {view === "runs" ? <FetchRunStatistics profileId={profileId} /> : <StatisticsCompaniesView />}
    </Box>
  );
}

function FetchRunStatistics({ profileId }: { profileId: string | "all" }) {
  const timeZone = useTimeZone();
  const colors = useChartColors();
  const [range, setRange] = useState<RangeKey>("7d");
  const [shownRuns, setShownRuns] = useState(15);
  const query = useQuery({ queryKey: jobFetchStatisticsQueryKey, queryFn: getFetchStatistics });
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
      .filter((item): item is FetchListingStat & { appliedAt: string } => item.appliedAt !== null)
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
      <SectionCard>
        <ErrorState title="Job fetch statistics could not be loaded" message="Something went wrong while reading the fetch history." onRetry={() => void query.refetch()} retrying={query.isFetching} compact />
      </SectionCard>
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
        { key: "__there", label: "Already on the sheet", value: reasonSource.alreadyThere, color: colors.other },
        ...Object.entries(reasonSource.reasons)
          .sort((a, b) => b[1] - a[1])
          .map(([label, value]) => ({
            key: label,
            label: label.charAt(0).toUpperCase() + label.slice(1),
            value,
            color: colors.slot(1),
          })),
        { key: "__added", label: "Added", value: reasonSource.added, color: colors.slot(0) },
      ]
    : [];
  const dash = "—";
  const text = (value: string) => () => value;
  const chartSkeleton = <Bone height={240} radius={10} />;
  const per = view.hourly ? "hour" : "day";

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        <Box component="span" sx={{ fontSize: 13, fontWeight: 600, color: "text.secondary" }}>
          Range
        </Box>
        <SegmentedControl aria-label="Range" value={range} onChange={setRange} options={ranges.map((item) => ({ value: item.value, label: item.label }))} />
      </Box>

      <Box>
        <GroupLabel>Fetch runs{profileId === "all" ? "" : " · all profiles (runs feed the shared source sheet)"}</GroupLabel>
        <TileGrid>
          <StatTile loading={loading} label="Jobs added" value={totalAdded} icon={<PlusCircle size={15} />} tone="green" hint="To the source sheet" />
          <StatTile
            loading={loading}
            label="Runs"
            value={runs.length}
            icon={<Repeat size={15} />}
            tone={failedRuns > 0 ? "amber" : "primary"}
            hint={failedRuns > 0 ? `${failedRuns} not fully successful` : "All succeeded"}
          />
          <StatTile
            loading={loading}
            label="Added per run"
            value={runs.length === 0 ? 0 : totalAdded / runs.length}
            format={runs.length === 0 ? text(dash) : (value) => value.toFixed(1)}
            icon={<Layers size={15} />}
            hint="Average"
          />
          <StatTile
            loading={loading}
            label="Jobs read per run"
            value={runs.length === 0 ? 0 : avgRead}
            format={runs.length === 0 ? text(dash) : undefined}
            icon={<Activity size={15} />}
            tone="sky"
            hint="Average, whole feed window"
          />
          <StatTile
            loading={loading}
            label="Last run"
            value={0}
            format={text(view.lastRun ? relative(view.lastRun.finishedAt) : dash)}
            icon={<Clock3 size={15} />}
            tone={view.lastRun && view.lastRun.status !== "ok" ? "amber" : "violet"}
            hint={view.lastRun ? `${statusMeta(view.lastRun.status).label} · added ${view.lastRun.added}` : "No runs recorded yet"}
          />
        </TileGrid>
      </Box>

      <SectionCard icon={<BarChart3 size={17} />} title="Jobs added over time" description={`New jobs the feeds wrote to the source sheets, per ${per}.`}>
        {loading ? (
          chartSkeleton
        ) : (
          <ColumnChart
            stacked
            tooltipTotal
            buckets={view.addedBuckets}
            series={[
              { key: "schedule", label: "Scheduled runs" },
              { key: "manual", label: "Manual runs" },
            ]}
            ariaLabel={`Jobs added per ${per}, scheduled and manual runs stacked.`}
            empty="No jobs were added in this range."
          />
        )}
      </SectionCard>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 3fr) minmax(0, 2fr)" }, "& > section": { height: "100%" } }}>
        <SectionCard
          icon={<Filter size={17} />}
          title="What happened to the jobs read"
          description={
            reasonSource
              ? `Latest completed run, ${formatDateTime(reasonSource.finishedAt, timeZone)} · ${reasonSource.read.toLocaleString()} jobs read. Every run re-reads the whole time window, so these are not summed across runs.`
              : "Shown after the first completed run."
          }
        >
          {loading ? <Bone height={160} radius={10} /> : <BarList items={reasons} empty="No completed run yet." />}
        </SectionCard>
        <SectionCard icon={<CheckCheck size={17} />} title="Run outcomes" description="Runs in the selected range.">
          {loading ? (
            <Bone height={120} radius={10} />
          ) : (
            <BarList
              items={[...view.statusCounts.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([status, value]) => ({ key: status, label: statusMeta(status).label, value, color: colors.tone(statusMeta(status).tone) }))}
              empty="No runs in this range."
            />
          )}
        </SectionCard>
      </Box>

      <Box>
        <GroupLabel>Fetched jobs on profile sheets</GroupLabel>
        <TileGrid>
          <StatTile loading={loading} label="Listings" value={view.listings.length} icon={<ListChecks size={15} />} hint="Rows with a fetched posted time" />
          <StatTile
            loading={loading}
            label="Applied"
            value={applied}
            icon={<Send size={15} />}
            tone="violet"
            hint={view.listings.length === 0 ? "No listings" : `${pct(applied, view.listings.length)} of listings`}
          />
          <StatTile loading={loading} label="Waiting" value={waiting} icon={<Hourglass size={15} />} tone="amber" hint="Blank Status" />
          <StatTile
            loading={loading}
            label="Median posted → applied"
            value={0}
            format={text(med === null ? dash : durationText(med))}
            icon={<Timer size={15} />}
            tone="sky"
            hint={view.delays.length > 0 ? `${view.delays.length} rows with tracked times` : "No tracked applies"}
          />
          <StatTile loading={loading} label="Average posted → applied" value={0} format={text(avg === null ? dash : durationText(avg))} icon={<Timer size={15} />} tone="sky" />
        </TileGrid>
      </Box>

      <SectionCard
        icon={<BarChart3 size={17} />}
        title="Posted vs applied"
        description={`Listings by the time they were posted, and applies by the time Status became Applied, per ${per}.`}
      >
        {loading ? (
          chartSkeleton
        ) : (
          <ColumnChart
            buckets={view.flowBuckets}
            series={[
              { key: "posted", label: "Posted" },
              { key: "applied", label: "Applied" },
            ]}
            ariaLabel={`Listings posted and applied per ${per}.`}
            empty="No fetched listings in this range."
          />
        )}
      </SectionCard>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" }, "& > section": { height: "100%" } }}>
        <SectionCard icon={<CircleDot size={17} />} title="Status" description="Current Status of the listings posted in this range.">
          {loading ? (
            <Bone height={140} radius={10} />
          ) : (
            <BarList
              items={[...view.listingStatus.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([status, value]) => ({ key: status, label: status, value, color: colors.tone(statusTone(status)) }))}
              empty="No listings in this range."
            />
          )}
        </SectionCard>
        <SectionCard icon={<Timer size={17} />} title="Time from posting to applying" description="Rows with a tracked Applied time.">
          {loading ? (
            <Bone height={140} radius={10} />
          ) : (
            <BarList items={view.delayCounts.map((band) => ({ key: band.key, label: band.label, value: band.value }))} empty="No tracked applies in this range." />
          )}
        </SectionCard>
      </Box>

      <SectionCard icon={<History size={17} />} title="Run history" description="Newest first. Hover a run's result to read its full summary." flush>
        <RunTable runs={[...runs].reverse().slice(0, shownRuns)} timeZone={timeZone} loading={loading} />
        {runs.length > 0 ? (
          <Box sx={{ borderTop: "1px solid", borderColor: "divider" }}>
            <LoadMoreFooter shown={Math.min(shownRuns, runs.length)} total={runs.length} onLoadMore={() => setShownRuns((count) => count + 25)} />
          </Box>
        ) : null}
      </SectionCard>
    </Box>
  );
}

function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <Box component="h3" sx={{ m: 0, mb: 1.5, fontSize: 12, lineHeight: "16px", fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary" }}>
      {children}
    </Box>
  );
}

function RunTable({ runs, timeZone, loading }: { runs: FetchStatisticsRun[]; timeZone: string; loading: boolean }) {
  return (
    <Box sx={{ overflow: "auto", maxHeight: 560 }}>
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            <TableCell align="left">Finished</TableCell>
            <TableCell align="left">Feed</TableCell>
            <TableCell align="left">Trigger</TableCell>
            <TableCell align="left">Result</TableCell>
            <TableCell align="right">Read</TableCell>
            <TableCell align="right">Already there</TableCell>
            <TableCell align="right">Filtered out</TableCell>
            <TableCell align="right">Added</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {loading ? (
            <TableEmptyRow colSpan={8}>
              <Bone height={12} width="60%" sx={{ mx: "auto", my: 2 }} />
            </TableEmptyRow>
          ) : runs.length === 0 ? (
            <TableEmptyRow colSpan={8}>
              <Box sx={{ py: 3, fontSize: 13, color: "text.secondary" }}>No runs in this range.</Box>
            </TableEmptyRow>
          ) : (
            runs.map((run) => {
              const meta = statusMeta(run.status);
              return (
                <TableRow key={`${run.finishedAt}-${run.feedName}-${run.trigger}`} hover>
                  <TableCell align="left" sx={{ whiteSpace: "nowrap", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                    {formatDateTime(run.finishedAt, timeZone)}
                  </TableCell>
                  <TableCell align="left" sx={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {run.feedName || "—"}
                  </TableCell>
                  <TableCell align="left">{run.trigger === "schedule" ? "Scheduled" : "Manual"}</TableCell>
                  <TableCell align="left">
                    <Tooltip title={run.message || meta.label}>
                      <span>
                        <StatusChip status={meta.label} tone={meta.tone} />
                      </span>
                    </Tooltip>
                  </TableCell>
                  <NumericCell>{run.read.toLocaleString()}</NumericCell>
                  <NumericCell>{run.alreadyThere.toLocaleString()}</NumericCell>
                  <NumericCell>{run.filtered.toLocaleString()}</NumericCell>
                  <NumericCell sx={{ fontWeight: 650 }}>{run.added.toLocaleString()}</NumericCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </Box>
  );
}
