import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { ApplicationsBoard } from "@/shared/api/applications";
import { getInterviews, interviewsQueryKey } from "@/shared/api/interviews";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { ChartEmpty, ChartLegend, ChartTooltip, barPath, compactTick, niceMax, useChartColors, useMeasuredWidth } from "@/ui/charts";
import { Bone, DataTableFrame, SectionCard, SegmentedControl } from "@/ui/page";

const MINUTE = 60_000;

type RangeKey = "6h" | "12h" | "24h" | "2d" | "3d" | "7d" | "30d";
type Resolution = 1 | 5 | 15 | 60 | 1440;
type SeriesKey = "added" | "applied" | "interview";
type ViewKey = "chart" | "list";

const ranges: { value: RangeKey; label: string; minutes: number; resolution: Resolution }[] = [
  { value: "6h", label: "6 hours", minutes: 6 * 60, resolution: 1 },
  { value: "12h", label: "12 hours", minutes: 12 * 60, resolution: 1 },
  { value: "24h", label: "24 hours", minutes: 24 * 60, resolution: 1 },
  { value: "2d", label: "2 days", minutes: 2 * 1440, resolution: 1 },
  { value: "3d", label: "3 days", minutes: 3 * 1440, resolution: 1 },
  { value: "7d", label: "Week", minutes: 7 * 1440, resolution: 15 },
  { value: "30d", label: "Month", minutes: 30 * 1440, resolution: 60 },
];

const resolutions: { value: Resolution; label: string }[] = [
  { value: 1, label: "1 min" },
  { value: 5, label: "5 min" },
  { value: 15, label: "15 min" },
  { value: 60, label: "1 hour" },
  { value: 1440, label: "1 day" },
];

/** Most buckets a range may have at a resolution (3 days by minute). */
const MAX_BUCKETS = 4320;

const allowedResolutions = (rangeMinutes: number) =>
  resolutions.filter((item) => rangeMinutes / item.value <= MAX_BUCKETS && rangeMinutes / item.value >= 6);

const STORAGE_KEY = "flexis.dashboard.timeline";

function readSaved(): { range: RangeKey; resolution: Resolution | null } {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as { range?: string; resolution?: number } | null;
    const range = ranges.find((item) => item.value === saved?.range)?.value ?? "24h";
    const resolution = resolutions.find((item) => item.value === saved?.resolution)?.value ?? null;
    return { range, resolution };
  } catch {
    return { range: "24h", resolution: null };
  }
}

// ---- time zone helpers (buckets and ticks line up with the user's clock, also for +5:30 style offsets) ----

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

/** Milliseconds to add to a UTC instant to get the wall-clock time in `timeZone`. */
function zoneOffset(at: number, timeZone: string): number {
  let format = offsetFormatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    offsetFormatters.set(timeZone, format);
  }
  const parts: Record<string, number> = {};
  for (const part of format.formatToParts(new Date(at))) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute);
  return wall - Math.floor(at / MINUTE) * MINUTE;
}

/** Start of the local step containing `at` (minute, 5 min, hour, day …). */
function floorLocal(at: number, stepMs: number, timeZone: string): number {
  const offset = zoneOffset(at, timeZone);
  const wall = Math.floor((at + offset) / stepMs) * stepMs;
  // Across a DST change the boundary has the other offset (e.g. midnight still in standard time).
  const boundaryOffset = zoneOffset(wall - offset, timeZone);
  return wall - boundaryOffset;
}

type EventItem = { series: SeriesKey; at: number; title: string; detail: string };

type Bucket = { index: number; start: number; counts: Record<SeriesKey, number>; items: EventItem[] };

const SERIES: { key: SeriesKey; label: string; verb: string }[] = [
  { key: "added", label: "Listings added", verb: "Listing added" },
  { key: "applied", label: "Applied", verb: "Applied" },
  { key: "interview", label: "Interviews", verb: "Interview" },
];

const PAD = { top: 10, right: 10, bottom: 28, left: 36 };
const HEIGHT = 240;

/**
 * Dashboard → Money & pace: listings added, applications and interviews over the last hours or days, by minute
 * (or a coarser step for long ranges). Hover or arrow keys show what happened in a bucket; the list view shows
 * every event in the range.
 */
export function DashboardTimelineChart({
  board,
  profileId,
  loading,
  failed,
  blocked,
  timeZone,
  now,
}: {
  board: ApplicationsBoard | undefined;
  /** Interviews of this profile only; null = all profiles. */
  profileId: string | null;
  loading: boolean;
  failed: boolean;
  /** Why sheet data can't be read (e.g. "Connect Google first"). */
  blocked?: string;
  timeZone: string;
  now: number;
}) {
  const colors = useChartColors();
  const canInterviews = usePermissions().canViewTab("JobApplication", "interviews");
  const interviewsQuery = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, enabled: canInterviews, refetchInterval: 120_000 });
  const [saved] = useState(readSaved);
  const [range, setRange] = useState<RangeKey>(saved.range);
  const [resolutionChoice, setResolutionChoice] = useState<Resolution | null>(saved.resolution);
  const [view, setView] = useState<ViewKey>("chart");
  const [hover, setHover] = useState<number | null>(null);
  const { ref, width: measured } = useMeasuredWidth();

  const rangeInfo = ranges.find((item) => item.value === range) ?? ranges[2];
  const allowed = allowedResolutions(rangeInfo.minutes);
  const resolution: Resolution =
    resolutionChoice !== null && allowed.some((item) => item.value === resolutionChoice) ? resolutionChoice : rangeInfo.resolution;

  function save(nextRange: RangeKey, nextResolution: Resolution | null) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ range: nextRange, resolution: nextResolution }));
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  }

  function changeRange(value: RangeKey) {
    setRange(value);
    setResolutionChoice(null);
    setHover(null);
    save(value, null);
  }

  function changeResolution(value: string) {
    const next = Number(value) as Resolution;
    setResolutionChoice(next);
    setHover(null);
    save(range, next);
  }

  const series = useMemo(
    () =>
      SERIES.filter((item) => item.key !== "interview" || canInterviews).map((item, index) => ({ ...item, color: colors.slot(index) })),
    [canInterviews, colors],
  );

  // Every event with a time: rows of the chosen profile sheets (main and archive tabs) and their interviews.
  const events = useMemo(() => {
    const list: EventItem[] = [];
    for (const row of board?.rows ?? []) {
      const title = row.company || "Unknown company";
      if (row.addedAt) list.push({ series: "added", at: Date.parse(row.addedAt), title, detail: row.position });
      if (row.markedAppliedAt) list.push({ series: "applied", at: Date.parse(row.markedAppliedAt), title, detail: row.position });
    }
    if (canInterviews) {
      for (const interview of interviewsQuery.data?.interviews ?? []) {
        if (interview.status === "cancelled" || !interview.scheduledAt) continue;
        if (profileId && interview.profileId !== profileId) continue;
        list.push({
          series: "interview",
          at: Date.parse(interview.scheduledAt),
          title: interview.company || interview.title || "Interview",
          detail: interview.position || interview.title,
        });
      }
    }
    return list.filter((item) => Number.isFinite(item.at)).sort((a, b) => a.at - b.at);
  }, [board, profileId, interviewsQuery.data, canInterviews]);

  const stepMs = resolution * MINUTE;
  const end = now;
  const start = floorLocal(end - rangeInfo.minutes * MINUTE, stepMs, timeZone);
  const count = Math.max(1, Math.ceil((end - start) / stepMs));

  const { buckets, filled, totals, inRange } = useMemo(() => {
    const map = new Map<number, Bucket>();
    const sums: Record<SeriesKey, number> = { added: 0, applied: 0, interview: 0 };
    const within: EventItem[] = [];
    for (const item of events) {
      if (item.at < start || item.at > end) continue;
      const index = Math.min(count - 1, Math.floor((item.at - start) / stepMs));
      let bucket = map.get(index);
      if (!bucket) {
        bucket = { index, start: start + index * stepMs, counts: { added: 0, applied: 0, interview: 0 }, items: [] };
        map.set(index, bucket);
      }
      bucket.counts[item.series] += 1;
      bucket.items.push(item);
      sums[item.series] += 1;
      within.push(item);
    }
    return { buckets: map, filled: [...map.keys()].sort((a, b) => a - b), totals: sums, inRange: within.reverse() };
  }, [events, start, end, stepMs, count]);

  // ---- formatting ----
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(undefined, { timeZone, hour: "numeric", minute: "2-digit" }), [timeZone]);
  const dayFormat = useMemo(() => new Intl.DateTimeFormat(undefined, { timeZone, month: "short", day: "numeric" }), [timeZone]);
  const fullFormat = useMemo(() => new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), [timeZone]);
  const dayLongFormat = useMemo(() => new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", month: "short", day: "numeric", year: "numeric" }), [timeZone]);

  function bucketTitle(bucketStart: number): string {
    if (resolution === 1440) return dayLongFormat.format(bucketStart);
    if (resolution === 1) return fullFormat.format(bucketStart);
    const bucketEnd = Math.min(bucketStart + stepMs, end);
    return `${fullFormat.format(bucketStart)} – ${timeFormat.format(bucketEnd)}`;
  }

  // ---- states ----
  const header = (
    // Scrolls sideways on narrow screens instead of running off the card.
    <Box sx={{ maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
      <SegmentedControl aria-label="Time range" value={range} onChange={changeRange} options={ranges.map((item) => ({ value: item.value, label: item.label }))} />
    </Box>
  );

  const width = Math.max(300, measured);
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const domainMs = count * stepMs;
  const x = (at: number) => PAD.left + ((at - start) / domainMs) * plotW;
  const slot = plotW / count;
  const barW = Math.min(14, Math.max(2, slot * 0.7));
  const shown = series.map((item) => item.key);
  const stackTotal = (bucket: Bucket) => shown.reduce((sum, key) => sum + bucket.counts[key], 0);
  const rawMax = Math.max(0, ...filled.map((index) => stackTotal(buckets.get(index)!)));
  const max = rawMax <= 4 ? 4 : niceMax(rawMax);
  const tickValues = rawMax <= 4 ? [1, 2, 3, 4] : [0.25, 0.5, 0.75, 1].map((f) => f * max);
  const y = (value: number) => PAD.top + plotH - (value / max) * plotH;
  const base = PAD.top + plotH;

  // X ticks on round local times, about one per 90 px.
  const tickSteps = [15, 30, 60, 120, 180, 240, 360, 720, 1440, 2880, 10080].map((minutes) => minutes * MINUTE);
  const tickStep = tickSteps.find((candidate) => (candidate / domainMs) * plotW >= 90) ?? tickSteps[tickSteps.length - 1];
  const xTicks: { at: number; label: string; strong: boolean }[] = [];
  {
    const alignStep = tickStep >= 1440 * MINUTE ? 1440 * MINUTE : tickStep;
    let at = floorLocal(start, alignStep, timeZone) + alignStep;
    let guard = 0;
    while (at < start + domainMs && guard < 200) {
      guard += 1;
      const offset = zoneOffset(at, timeZone);
      const midnight = (at + offset) % (1440 * MINUTE) === 0;
      const skipDay = tickStep >= 1440 * MINUTE && Math.round((at + offset) / (1440 * MINUTE)) % Math.round(tickStep / (1440 * MINUTE)) !== 0;
      if (!skipDay) {
        xTicks.push({
          at,
          label: midnight || tickStep >= 1440 * MINUTE ? dayFormat.format(at) : timeFormat.format(at).replace(":00", ""),
          strong: midnight && tickStep < 1440 * MINUTE,
        });
      }
      // Day steps re-align to local midnight so a DST change doesn't shift later ticks.
      at = alignStep >= 1440 * MINUTE ? floorLocal(at + alignStep + 3 * 60 * MINUTE, alignStep, timeZone) : at + alignStep;
    }
  }

  /** Bucket under the pointer; snaps to a nearby bucket with events so 1-px minute bars are easy to hit. */
  function pick(event: MouseEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    if (px < PAD.left - 4 || px > width - PAD.right + 4) {
      setHover(null);
      return;
    }
    const raw = Math.min(count - 1, Math.max(0, Math.floor((px - PAD.left) / slot)));
    let best: number | null = null;
    let bestDistance = 10;
    for (const index of filled) {
      const distance = Math.abs(x(start + (index + 0.5) * stepMs) - px);
      if (distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    }
    setHover(best ?? raw);
  }

  function onKey(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
      if (event.key === "Escape") setHover(null);
      return;
    }
    event.preventDefault();
    if (filled.length === 0) return;
    const forward = event.key === "ArrowRight";
    setHover((current) => {
      if (current === null) return forward ? filled[0] : filled[filled.length - 1];
      const next = forward ? filled.find((index) => index > current) : [...filled].reverse().find((index) => index < current);
      return next ?? current;
    });
  }

  const hovered = hover === null ? null : buckets.get(hover) ?? { index: hover, start: start + hover * stepMs, counts: { added: 0, applied: 0, interview: 0 }, items: [] };
  const hoverX = hovered ? x(hovered.start + stepMs / 2) : 0;

  let body;
  if (blocked) {
    body = <ChartEmpty height={HEIGHT}>{blocked}</ChartEmpty>;
  } else if (failed) {
    body = <ChartEmpty height={HEIGHT}>The profile sheet could not be read, so this graph is not available right now.</ChartEmpty>;
  } else if (loading) {
    body = <Bone height={HEIGHT} radius={10} />;
  } else if (view === "list") {
    body = <EventList items={inRange} series={series} format={(at) => fullFormat.format(at)} />;
  } else {
    body = (
      <Box sx={{ position: "relative" }}>
        <svg
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          style={{ display: "block", width: "100%", height: HEIGHT, outline: "none" }}
          role="img"
          aria-label={`Listings added, applications and interviews over the last ${rangeInfo.label}, per ${resolutions.find((item) => item.value === resolution)?.label}. Use the left and right arrow keys to step through the times with activity.`}
          tabIndex={0}
          onKeyDown={onKey}
          onMouseMove={pick}
          onMouseLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
        >
          {[0, ...tickValues].map((tick, index) => (
            <g key={tick}>
              {index > 0 ? <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={colors.chrome.grid} strokeWidth={1} shapeRendering="crispEdges" /> : null}
              <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11} fill={colors.chrome.tick} style={{ fontVariantNumeric: "tabular-nums" }}>
                {compactTick(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <line key={`grid-${tick.at}`} x1={x(tick.at)} x2={x(tick.at)} y1={PAD.top} y2={base} stroke={colors.chrome.grid} strokeWidth={1} strokeDasharray={tick.strong ? undefined : "2 4"} shapeRendering="crispEdges" />
          ))}
          {hovered ? (
            slot >= 4 ? (
              <rect x={x(hovered.start)} y={PAD.top} width={slot} height={plotH} rx={3} fill={colors.chrome.hover} />
            ) : (
              <line x1={hoverX} x2={hoverX} y1={PAD.top} y2={base} stroke={colors.chrome.axis} strokeWidth={1} />
            )
          ) : null}
          {filled.map((index) => {
            const bucket = buckets.get(index)!;
            const x0 = x(bucket.start + stepMs / 2) - barW / 2;
            const visible = series.filter((item) => bucket.counts[item.key] > 0);
            let stack = 0;
            return (
              <g key={index}>
                {visible.map((item, position) => {
                  const bottom = stack;
                  const top = bottom + bucket.counts[item.key];
                  stack = top;
                  const yTop = y(top);
                  // 2 px surface gap between stacked segments; the top segment gets the rounded data end.
                  const h = Math.max(1, y(bottom) - yTop - (bottom > 0 ? 2 : 0));
                  return position === visible.length - 1 ? (
                    <path key={item.key} d={barPath(x0, yTop, barW, h, Math.min(4, barW / 2))} fill={item.color} />
                  ) : (
                    <rect key={item.key} x={x0} y={yTop} width={barW} height={h} fill={item.color} />
                  );
                })}
              </g>
            );
          })}
          <line x1={PAD.left} x2={width - PAD.right} y1={base + 0.5} y2={base + 0.5} stroke={colors.chrome.axis} strokeWidth={1} />
          {xTicks.map((tick) => {
            const at = x(tick.at);
            if (at < PAD.left + 14 || at > width - PAD.right - 14) return null;
            return (
              <text key={`label-${tick.at}`} x={at} y={HEIGHT - 9} textAnchor="middle" fontSize={11} fontWeight={tick.strong ? 650 : 400} fill={colors.chrome.tick}>
                {tick.label}
              </text>
            );
          })}
        </svg>
        {hovered ? (
          <ChartTooltip
            leftPercent={(hoverX / width) * 100}
            flip={hoverX > width / 2}
            title={bucketTitle(hovered.start)}
            rows={[
              ...series.map((item) => ({ key: item.key, label: item.label, value: hovered.counts[item.key].toLocaleString(), color: item.color })),
              ...tooltipItems(hovered.items, series, resolution === 1 ? null : (at) => timeFormat.format(at)),
            ]}
          />
        ) : null}
      </Box>
    );
  }

  const unavailable = Boolean(blocked) || failed;
  return (
    <SectionCard
      icon={<Activity size={17} />}
      title="Activity timeline"
      description={`Listings added, applications marked Applied${canInterviews ? " and interviews (at their scheduled time)" : ""} over the last ${rangeInfo.label.toLowerCase()}, per ${resolutions.find((item) => item.value === resolution)?.label}.`}
    >
      <Box sx={{ display: "grid", gap: 1.5, minWidth: 0 }}>
        {header}
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <ChartLegend items={series.map((item) => ({ key: item.key, label: item.label, color: item.color, value: unavailable || loading ? "—" : totals[item.key].toLocaleString() }))} />
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            <Box component="span" sx={{ fontSize: 12.5, color: "text.secondary" }}>
              Per
            </Box>
            <SegmentedControl
              aria-label="Bucket size"
              value={String(resolution)}
              onChange={changeResolution}
              options={allowed.map((item) => ({ value: String(item.value), label: item.label }))}
            />
            <SegmentedControl
              aria-label="Show as"
              value={view}
              onChange={(value) => {
                setView(value);
                setHover(null);
              }}
              options={[
                { value: "chart", label: "Graph" },
                { value: "list", label: "List" },
              ]}
            />
          </Box>
        </Box>
        {/* Always mounted, so the chart knows its real width from the first paint. */}
        <Box ref={ref}>{body}</Box>
      </Box>
    </SectionCard>
  );
}

/** Up to 3 named events per series under the tooltip counts, then "+N more". */
function tooltipItems(
  items: EventItem[],
  series: { key: SeriesKey; color: string }[],
  time: ((at: number) => string) | null,
): { key: string; label: string; value: string }[] {
  const rows: { key: string; label: string; value: string }[] = [];
  for (const item of series) {
    const mine = items.filter((event) => event.series === item.key);
    mine.slice(0, 3).forEach((event, index) => {
      const name = `${SERIES.find((entry) => entry.key === item.key)?.verb}: ${event.title}`;
      rows.push({ key: `${item.key}-${index}`, label: name.length > 42 ? `${name.slice(0, 41)}…` : name, value: time ? time(event.at) : "" });
    });
    if (mine.length > 3) rows.push({ key: `${item.key}-more`, label: `+${mine.length - 3} more`, value: "" });
  }
  return rows;
}

/** The same events as a list, newest first (also the accessible table view of the graph). */
function EventList({ items, series, format }: { items: EventItem[]; series: { key: SeriesKey; label: string; verb: string; color: string }[]; format: (at: number) => string }) {
  const [shown, setShown] = useState(100);
  const visible = items.filter((item) => series.some((entry) => entry.key === item.series));
  if (visible.length === 0) return <ChartEmpty height={HEIGHT}>Nothing happened in this range.</ChartEmpty>;
  return (
    <DataTableFrame maxHeight={360}>
      <Table size="small" stickyHeader aria-label="Activity in this range">
        <TableHead>
          <TableRow>
            <TableCell>When</TableCell>
            <TableCell>What</TableCell>
            <TableCell>Company</TableCell>
            <TableCell>Position</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {visible.slice(0, shown).map((item, index) => {
            const meta = series.find((entry) => entry.key === item.series)!;
            return (
              <TableRow key={`${item.series}-${item.at}-${index}`} hover>
                <TableCell sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{format(item.at)}</TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>
                  <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
                    <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: "2px", bgcolor: meta.color }} />
                    {meta.verb}
                  </Box>
                </TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{item.title}</TableCell>
                <TableCell sx={{ color: "text.secondary" }}>{item.detail || "—"}</TableCell>
              </TableRow>
            );
          })}
          {visible.length > shown ? (
            <TableRow>
              <TableCell colSpan={4} sx={{ textAlign: "center" }}>
                <Box component="button" type="button" onClick={() => setShown((value) => value + 100)} sx={{ border: 0, bgcolor: "transparent", color: "primary.main", cursor: "pointer", font: "inherit", fontSize: 13 }}>
                  Show more ({(visible.length - shown).toLocaleString()} left)
                </Box>
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </DataTableFrame>
  );
}
