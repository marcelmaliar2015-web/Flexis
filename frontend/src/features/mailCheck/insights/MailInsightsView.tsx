import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import TablePagination from "@mui/material/TablePagination";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BellRing, CalendarClock, Clock3, Mails, SearchX, Tag, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, LabelHeatmap, useInsightRamp, type BarDatum } from "@/features/mailCheck/insights/insightCharts";
import {
  MailReaderDrawer,
  senderInitials,
  senderName,
  senderTint,
  type MailReaderTarget,
} from "@/features/mailCheck/insights/MailReaderDrawer";
import { MailboxSelect, SearchField, mailLabelTone } from "@/features/mailCheck/mailCheckParts";
import { userFacingError } from "@/shared/api/errors";
import { getMailInsights, listMailMessages, mailInsightsQueryKey, mailListQueryKey } from "@/shared/api/mailCheck";
import { formatDateTimeMedium } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type {
  MailCheckLabelSlug,
  MailCheckMailboxItem,
  MailInsightBucket,
  MailInsights,
  MailInsightsBucketSize,
  MailListItem,
} from "@/shared/types/mailCheck";
import { cssTransition, reducedMotionQuery } from "@/ui/motion";
import { Bone, CardSkeleton, EmptyState, ErrorState, SectionCard, SegmentedControl, StatTile, StatTileSkeleton, StatusChip } from "@/ui/page";


type RangeId = "24h" | "7d" | "30d" | "90d" | "12m" | "all";

const ranges: { id: RangeId; label: string; days: number; sizes: MailInsightsBucketSize[] }[] = [
  { id: "24h", label: "24 hours", days: 1, sizes: ["hour"] },
  { id: "7d", label: "7 days", days: 7, sizes: ["day", "hour"] },
  { id: "30d", label: "30 days", days: 30, sizes: ["day", "hour"] },
  { id: "90d", label: "90 days", days: 90, sizes: ["day", "month"] },
  { id: "12m", label: "12 months", days: 365, sizes: ["month", "day"] },
  { id: "all", label: "All time", days: 365 * 5, sizes: ["month"] },
];

const sizeLabel: Record<MailInsightsBucketSize, string> = { hour: "Hour", day: "Day", month: "Month" };
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Bucket keys are local wall time ("yyyy-MM-ddTHH:mm"); format them without shifting zones. */
function wallTime(key: string): Date {
  const [date, time = "00:00"] = key.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute));
}

function fmt(key: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" }).format(wallTime(key));
}

function axisLabel(key: string, size: MailInsightsBucketSize, index: number): string {
  const date = wallTime(key);
  if (size === "hour") {
    return date.getUTCHours() === 0 || index === 0 ? fmt(key, { month: "short", day: "numeric" }) : fmt(key, { hour: "numeric" });
  }
  if (size === "day") {
    return fmt(key, { month: "short", day: "numeric" });
  }
  return date.getUTCMonth() === 0 || index === 0 ? fmt(key, { month: "short", year: "2-digit" }) : fmt(key, { month: "short" });
}

function bucketTitle(key: string, size: MailInsightsBucketSize): string {
  if (size === "hour") {
    const start = wallTime(key);
    const end = new Date(start.getTime() + 3_600_000);
    const hour = new Intl.DateTimeFormat(undefined, { hour: "numeric", timeZone: "UTC" });
    return `${fmt(key, { weekday: "short", month: "short", day: "numeric" })} · ${hour.format(start)}–${hour.format(end)}`;
  }
  if (size === "day") {
    return fmt(key, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }
  return fmt(key, { month: "long", year: "numeric" });
}

function hourName(hour: number): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 1, hour)));
}

function percent(part: number, whole: number): string {
  if (whole === 0) {
    return "0%";
  }
  const value = (part / whole) * 100;
  return value < 1 && value > 0 ? "<1%" : `${Math.round(value)}%`;
}

type TileDelta = { value: string; direction: "up" | "down" | "flat"; label?: string };

/** Change against the period before, as a StatTile delta (neutral color: more mail is neither good nor bad). */
function periodDelta(current: number, previous: number): { delta?: TileDelta; hint?: string } {
  if (previous === 0 && current === 0) {
    return {};
  }
  if (previous === 0) {
    return { hint: "None in the period before" };
  }
  const rounded = Math.round(((current - previous) / previous) * 100);
  return {
    delta: {
      value: `${Math.abs(rounded)}%`,
      direction: rounded > 0 ? "up" : rounded < 0 ? "down" : "flat",
      label: `vs period before (${previous.toLocaleString()})`,
    },
  };
}

function InsightsSkeleton() {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
        {[0, 1, 2, 3].map((key) => (
          <StatTileSkeleton key={key} />
        ))}
      </Box>
      <CardSkeleton lines={6} />
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 5fr) minmax(0, 7fr)" } }}>
        <CardSkeleton lines={5} />
        <CardSkeleton lines={5} />
      </Box>
    </Box>
  );
}

function MailListSkeleton() {
  return (
    <Box aria-hidden>
      {[0, 1, 2, 3, 4].map((key) => (
        <Box key={key} sx={{ display: "flex", gap: 1.5, alignItems: "center", px: { xs: 2, md: 2.5 }, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
          <Bone width={32} height={32} radius={16} />
          <Box sx={{ flex: 1, display: "grid", gap: 0.75 }}>
            <Bone width="30%" height={12} />
            <Bone width="70%" height={12} />
          </Box>
          <Bone width={44} height={12} />
        </Box>
      ))}
    </Box>
  );
}

function relativeTime(iso: string, timeZone: string): string {
  const date = new Date(iso);
  const now = new Date();
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" });
  if (sameDay.format(date) === sameDay.format(now)) {
    return new Intl.DateTimeFormat(undefined, { timeZone, hour: "numeric", minute: "2-digit" }).format(date);
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

function useNowMinute(): number {
  const [now, setNow] = useState(() => Math.ceil(Date.now() / 60_000) * 60_000);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.ceil(Date.now() / 60_000) * 60_000), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

type MailInsightsViewProps = {
  mailboxes: MailCheckMailboxItem[];
};

/** Inbox overview: mail per label over time, rhythm by hour and weekday, and the labeled mail list with a reader. */
export function MailInsightsView({ mailboxes }: MailInsightsViewProps) {
  const timeZone = useTimeZone();
  const now = useNowMinute();
  const [rangeId, setRangeId] = useState<RangeId>("7d");
  const range = ranges.find((item) => item.id === rangeId)!;
  const [size, setSize] = useState<MailInsightsBucketSize>(range.sizes[0]);
  const [mailboxId, setMailboxId] = useState<string>("all");
  const [label, setLabel] = useState<MailCheckLabelSlug | null>(null);
  const [bucketKey, setBucketKey] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [reader, setReader] = useState<MailReaderTarget | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(0);
  }, [rangeId, size, mailboxId, label, bucketKey, search, pageSize]);

  const from = useMemo(() => new Date(now - range.days * 86_400_000).toISOString(), [now, range.days]);
  const to = useMemo(() => new Date(now).toISOString(), [now]);

  const insightsQuery = useQuery({
    queryKey: mailInsightsQueryKey({ from, to, bucket: size, timeZone, mailboxId: mailboxId === "all" ? null : mailboxId }),
    queryFn: () =>
      getMailInsights({ from, to, bucket: size, timeZone, mailboxId: mailboxId === "all" ? null : mailboxId }),
    placeholderData: keepPreviousData,
  });
  const insights: MailInsights | undefined = insightsQuery.data;
  const selectedBucket: MailInsightBucket | undefined = insights?.series.find((item) => item.start === bucketKey);

  const listFrom = selectedBucket?.from ?? insights?.from ?? from;
  const listTo = selectedBucket?.to ?? to;
  const listQuery = useQuery({
    queryKey: mailListQueryKey({
      from: listFrom,
      to: listTo,
      mailboxId: mailboxId === "all" ? null : mailboxId,
      label,
      search,
      page: page + 1,
      pageSize,
    }),
    queryFn: () =>
      listMailMessages({
        from: listFrom,
        to: listTo,
        mailboxId: mailboxId === "all" ? null : mailboxId,
        label,
        search,
        page: page + 1,
        pageSize,
      }),
    placeholderData: keepPreviousData,
    enabled: Boolean(insights),
  });
  const messages = listQuery.data?.items ?? [];

  function chooseRange(next: RangeId) {
    const nextRange = ranges.find((item) => item.id === next)!;
    setRangeId(next);
    setBucketKey(null);
    if (!nextRange.sizes.includes(size)) {
      setSize(nextRange.sizes[0]);
    }
  }

  const labelName = useCallback(
    (slug: string) => insights?.labels.find((item) => item.slug === slug)?.name ?? slug,
    [insights],
  );

  const volume: BarDatum[] = useMemo(() => {
    if (!insights) {
      return [];
    }
    return insights.series.map((bucket, index) => {
      const value = label ? bucket.counts[label] ?? 0 : bucket.total;
      const top = Object.entries(bucket.counts)
        .filter(([, count]) => (count ?? 0) > 0)
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
      return {
        key: bucket.start,
        value,
        axisLabel: axisLabel(bucket.start, insights.bucket, index),
        selected: bucket.start === bucketKey,
        tooltip: (
          <Box sx={{ minWidth: 160 }}>
            <Typography variant="caption" sx={{ fontWeight: 700, display: "block" }}>
              {bucketTitle(bucket.start, insights.bucket)}
            </Typography>
            <Typography variant="caption" sx={{ display: "block", mb: top.length ? 0.5 : 0 }}>
              {label ? `${value} ${labelName(label)} · ${bucket.total} total` : `${bucket.total} mail${bucket.total === 1 ? "" : "s"}`}
            </Typography>
            {top.slice(0, 6).map(([slug, count]) => (
              <Box key={slug} sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: slug === label ? 700 : 400 }}>
                  {labelName(slug)}
                </Typography>
                <Typography variant="caption">{count}</Typography>
              </Box>
            ))}
            {top.length > 6 ? (
              <Typography variant="caption" sx={{ opacity: 0.8 }}>
                +{top.length - 6} more labels
              </Typography>
            ) : null}
            {bucket.total > 0 ? (
              <Typography variant="caption" sx={{ display: "block", mt: 0.5, opacity: 0.8 }}>
                Click to list these mails
              </Typography>
            ) : null}
          </Box>
        ),
      };
    });
  }, [insights, label, bucketKey, labelName]);

  const busiest = useMemo(() => {
    if (!insights || insights.total === 0) {
      return null;
    }
    return insights.series.reduce((best, item) => (item.total > best.total ? item : best), insights.series[0]);
  }, [insights]);
  const busiestHour = useMemo(() => {
    if (!insights || insights.total === 0) {
      return null;
    }
    const max = Math.max(...insights.hourOfDay);
    return insights.hourOfDay.indexOf(max);
  }, [insights]);

  const activeLabels = (insights?.labels ?? []).filter((item) => item.count > 0 || item.previousCount > 0 || item.slug === label);
  const emptyLabels = (insights?.labels ?? []).filter((item) => !activeLabels.includes(item));
  const [showEmpty, setShowEmpty] = useState(false);
  const maxLabel = Math.max(1, ...(insights?.labels ?? []).map((item) => item.count));
  const needAction = insights?.labels.find((item) => item.slug === "need_action");
  const topLabel = insights?.labels.find((item) => item.count > 0);
  const heatmapColumns = insights && insights.series.length <= 62 ? insights.series : null;

  const readerIndex = reader ? messages.findIndex((item) => item.id === reader.id && item.mailboxId === reader.mailboxId) : -1;
  function openMail(item: MailListItem) {
    setReader({
      mailboxId: item.mailboxId,
      id: item.id,
      subject: item.subject,
      from: item.from,
      provider: item.mailboxProvider,
      threadId: item.threadId,
    });
  }

  const theme = useTheme();
  const ramp = useInsightRamp();
  const mode = theme.palette.mode;
  const sizeOptions = (["hour", "day", "month"] as const)
    .filter((item) => range.sizes.includes(item))
    .map((item) => ({ value: item, label: `By ${sizeLabel[item].toLowerCase()}` }));
  const selectedTint = alpha(theme.palette.primary.main, mode === "dark" ? 0.14 : 0.07);

  const totalDelta = insights ? periodDelta(insights.total, insights.previousTotal) : {};
  const needDelta = needAction ? periodDelta(needAction.count, needAction.previousCount) : {};

  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
      {/* Filters: one row above the charts. */}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
        <Box sx={{ maxWidth: "100%", overflowX: "auto", flexShrink: 0 }}>
          <SegmentedControl
            aria-label="Time range"
            size="small"
            value={rangeId}
            onChange={chooseRange}
            options={ranges.map((item) => ({ value: item.id, label: item.label }))}
          />
        </Box>
        {sizeOptions.length > 1 ? (
          <SegmentedControl
            aria-label="Group by"
            size="small"
            value={size}
            onChange={(next) => {
              setSize(next);
              setBucketKey(null);
            }}
            options={sizeOptions}
          />
        ) : null}
        {mailboxes.length > 1 ? <MailboxSelect mailboxes={mailboxes} value={mailboxId} onChange={setMailboxId} /> : null}
        <Box sx={{ flex: 1 }} />
        {insightsQuery.isFetching && insights ? <CircularProgress size={18} aria-label="Updating" /> : null}
      </Box>

      {insightsQuery.isError ? (
        <SectionCard>
          <ErrorState
            title="Couldn't load mail statistics"
            message={userFacingError(insightsQuery.error) ?? "Could not load the overview."}
            onRetry={() => void insightsQuery.refetch()}
            retrying={insightsQuery.isFetching}
            compact
          />
        </SectionCard>
      ) : null}

      {insights ? (
        <>
          <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
            <StatTile label="Labeled mail" icon={<Mails size={16} />} tone="primary" value={insights.total} delta={totalDelta.delta} hint={totalDelta.hint} />
            <StatTile
              label="Top label"
              icon={<Tag size={16} />}
              tone="violet"
              value={0}
              format={() => (topLabel ? topLabel.name : "—")}
              hint={topLabel ? `${topLabel.count.toLocaleString()} mails · ${percent(topLabel.count, insights.total)} of all` : undefined}
            />
            <StatTile label="Need action" icon={<BellRing size={16} />} tone="amber" value={needAction?.count ?? 0} delta={needDelta.delta} hint={needDelta.hint} />
            <StatTile
              label={`Busiest ${sizeLabel[insights.bucket].toLowerCase()}`}
              icon={<CalendarClock size={16} />}
              tone="sky"
              value={0}
              format={() => (busiest && busiest.total > 0 ? axisLabel(busiest.start, insights.bucket, 0) : "—")}
              hint={
                busiest && busiest.total > 0
                  ? `${busiest.total.toLocaleString()} mails${busiestHour !== null && insights.bucket !== "hour" ? ` · most arrive around ${hourName(busiestHour)}` : ""}`
                  : undefined
              }
            />
          </Box>

          <SectionCard
            title={`${label ? `${labelName(label)} mail` : "All labeled mail"} by ${sizeLabel[insights.bucket].toLowerCase()}`}
            description="Hover a bar for the label breakdown; click it to list those mails below."
            actions={
              label || selectedBucket ? (
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                  {label ? (
                    <Chip
                      size="small"
                      label={`Label: ${labelName(label)}`}
                      onDelete={() => setLabel(null)}
                      deleteIcon={<X size={14} aria-label="Clear label" />}
                      color="primary"
                      variant="outlined"
                    />
                  ) : null}
                  {selectedBucket ? (
                    <Chip
                      size="small"
                      label={bucketTitle(selectedBucket.start, insights.bucket)}
                      onDelete={() => setBucketKey(null)}
                      deleteIcon={<X size={14} aria-label="Clear period" />}
                      color="primary"
                      variant="outlined"
                    />
                  ) : null}
                </Box>
              ) : undefined
            }
          >
            {insights.total === 0 ? (
              <EmptyState icon={Mails} title="No labeled mail in this period" description="Try a longer time range or another mailbox." compact />
            ) : (
              <BarChart
                data={volume}
                height={220}
                ariaLabel="Labeled mail over time"
                onSelect={(key) => setBucketKey((current) => (current === key ? null : key))}
              />
            )}
          </SectionCard>

          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 5fr) minmax(0, 7fr)" }, "& > section": { height: "100%" } }}>
            <SectionCard title="By label" description="Click a label to filter the chart and the mail list.">
              {activeLabels.length === 0 && !showEmpty ? (
                <Typography variant="body2" color="textSecondary" sx={{ py: 1 }}>
                  No label has mail in this period.
                </Typography>
              ) : (
                <Box role="group" aria-label="Labels" sx={{ display: "grid", gap: 0.25, mx: -1 }}>
                  {[...activeLabels, ...(showEmpty ? emptyLabels : [])].map((item) => {
                    const selected = label === item.slug;
                    return (
                      <ButtonBase
                        key={item.slug}
                        aria-pressed={selected}
                        onClick={() => setLabel(selected ? null : item.slug)}
                        sx={{
                          display: "grid",
                          gridTemplateColumns: { xs: "minmax(84px, 110px) minmax(0, 1fr) 36px 36px", sm: "minmax(96px, 136px) minmax(0, 1fr) 44px 40px" },
                          alignItems: "center",
                          gap: 1.5,
                          px: 1,
                          py: 0.75,
                          borderRadius: "8px",
                          textAlign: "left",
                          bgcolor: selected ? selectedTint : "transparent",
                          transition: cssTransition("instant", "background-color"),
                          "&:hover": { bgcolor: selected ? selectedTint : theme.palette.surface.subtle },
                          "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: -2 },
                        }}
                      >
                        <Box sx={{ fontSize: 13.5, fontWeight: selected ? 650 : 500, color: item.count === 0 ? "text.disabled" : "text.primary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {item.name}
                        </Box>
                        <Box sx={{ height: 8, borderRadius: "0 4px 4px 0", bgcolor: theme.palette.mode === "dark" ? "rgba(163,168,195,0.12)" : "#eef0f5" }}>
                          <Box
                            sx={{
                              height: "100%",
                              width: `${(item.count / maxLabel) * 100}%`,
                              minWidth: item.count > 0 ? 3 : 0,
                              borderRadius: "0 4px 4px 0",
                              bgcolor: label && !selected ? ramp.muted : ramp.bar,
                              transition: "width 260ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms ease",
                              [reducedMotionQuery]: { transition: "none" },
                            }}
                          />
                        </Box>
                        <Box sx={{ fontSize: 13.5, textAlign: "right", fontWeight: 650, fontVariantNumeric: "tabular-nums" }}>{item.count}</Box>
                        <Box sx={{ fontSize: 12, textAlign: "right", color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                          {percent(item.count, insights.total)}
                        </Box>
                      </ButtonBase>
                    );
                  })}
                </Box>
              )}
              {emptyLabels.length > 0 ? (
                <Button size="small" variant="text" sx={{ alignSelf: "flex-start", mt: 1, ml: -1 }} onClick={() => setShowEmpty((value) => !value)}>
                  {showEmpty ? "Hide labels with no mail" : `Show ${emptyLabels.length} labels with no mail`}
                </Button>
              ) : null}
            </SectionCard>

            <SectionCard
              title="When mail arrives"
              description={`${label ? "All labels" : "All labeled mail"} in this period, by hour of day and weekday (${timeZone}).`}
            >
              <Box sx={{ display: "grid", gap: 2.5 }}>
                <Box>
                  <Typography variant="caption" color="textSecondary" sx={{ display: "block", fontWeight: 600, mb: 1 }}>
                    Hour of day
                  </Typography>
                  <BarChart
                    ariaLabel="Mail by hour of day"
                    height={120}
                    maxTicks={8}
                    data={insights.hourOfDay.map((count, hour) => ({
                      key: String(hour),
                      value: count,
                      axisLabel: hour % 3 === 0 ? hourName(hour) : "",
                      tooltip: `${hourName(hour)}–${hourName((hour + 1) % 24)} · ${count} mail${count === 1 ? "" : "s"}`,
                    }))}
                  />
                </Box>
                <Box>
                  <Typography variant="caption" color="textSecondary" sx={{ display: "block", fontWeight: 600, mb: 1 }}>
                    Weekday
                  </Typography>
                  <BarChart
                    ariaLabel="Mail by weekday"
                    height={90}
                    data={insights.weekday.map((count, index) => ({
                      key: weekdays[index],
                      value: count,
                      axisLabel: weekdays[index],
                      tooltip: `${weekdays[index]} · ${count} mail${count === 1 ? "" : "s"}`,
                    }))}
                  />
                </Box>
              </Box>
            </SectionCard>
          </Box>

          {heatmapColumns && activeLabels.length > 0 && insights.total > 0 ? (
            <SectionCard
              title={`Labels × ${sizeLabel[insights.bucket].toLowerCase()}`}
              description={`Each cell is how many mails got that label in that ${sizeLabel[insights.bucket].toLowerCase()}. Click a cell to list them.`}
            >
              <LabelHeatmap
                rows={activeLabels.filter((item) => item.count > 0).map((item) => ({ key: item.slug, label: item.name, total: item.count }))}
                columns={heatmapColumns.map((bucket, index) => ({
                  key: bucket.start,
                  label: axisLabel(bucket.start, insights.bucket, index),
                  title: bucketTitle(bucket.start, insights.bucket),
                }))}
                value={(row, column) => heatmapColumns.find((bucket) => bucket.start === column)?.counts[row as MailCheckLabelSlug] ?? 0}
                selectedRow={label}
                onSelectRow={(row) => setLabel((current) => (current === row ? null : (row as MailCheckLabelSlug)))}
                onSelectCell={(row, column) => {
                  setLabel(row as MailCheckLabelSlug);
                  setBucketKey(column);
                }}
              />
            </SectionCard>
          ) : null}

          {insights.firstRecordedAt ? (
            <Box sx={{ display: "flex", gap: 0.75, alignItems: "center", color: "text.secondary" }}>
              <Clock3 size={13} aria-hidden />
              <Typography variant="caption" color="textSecondary">
                Counts start {formatDateTimeMedium(insights.firstRecordedAt, timeZone)}, when Flexis first labeled mail. Times are when each mail
                arrived, in {timeZone}.
              </Typography>
            </Box>
          ) : null}
        </>
      ) : insightsQuery.isPending ? (
        <InsightsSkeleton />
      ) : null}

      {insights ? (
        <SectionCard
          flush
          title="Mails"
          description={`${listQuery.data ? `${listQuery.data.total.toLocaleString()} mail${listQuery.data.total === 1 ? "" : "s"}` : "…"}${
            label ? ` labeled ${labelName(label)}` : ""
          }${selectedBucket ? ` · ${bucketTitle(selectedBucket.start, insights.bucket)}` : ` · last ${range.label}`} · click one to read it`}
        >
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center", px: { xs: 2, md: 2.5 }, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
            <SearchField value={searchInput} onChange={setSearchInput} placeholder="Search subject or sender" label="Search mails" />
            <Select
              size="small"
              value={label ?? "all"}
              onChange={(event) => setLabel(event.target.value === "all" ? null : (event.target.value as MailCheckLabelSlug))}
              inputProps={{ "aria-label": "Label" }}
              sx={{ minWidth: 180 }}
            >
              <MenuItem value="all">All labels</MenuItem>
              {insights.labels.map((item) => (
                <MenuItem key={item.slug} value={item.slug}>
                  {item.name} ({item.count})
                </MenuItem>
              ))}
            </Select>
          </Box>

          {listQuery.isError ? (
            <ErrorState
              title="Couldn't load mails"
              message={userFacingError(listQuery.error) ?? "Could not load mails."}
              onRetry={() => void listQuery.refetch()}
              retrying={listQuery.isFetching}
              compact
            />
          ) : listQuery.isPending ? (
            <MailListSkeleton />
          ) : listQuery.data && messages.length === 0 ? (
            <EmptyState icon={SearchX} title="No mails match these filters" description="Clear the label, period or search to see more." compact />
          ) : null}

          <Box
            component="ul"
            aria-label="Mails"
            sx={{ listStyle: "none", m: 0, p: 0, opacity: listQuery.isPlaceholderData ? 0.6 : 1, transition: cssTransition("base", "opacity") }}
          >
            {messages.map((item) => {
              const open = reader?.id === item.id && reader.mailboxId === item.mailboxId;
              const tint = senderTint(item.from, mode);
              return (
                <Box component="li" key={`${item.mailboxId}-${item.id}`} sx={{ borderBottom: 1, borderColor: "divider", "&:last-of-type": { borderBottom: 0 } }}>
                  <ButtonBase
                    data-mail-row
                    onClick={() => openMail(item)}
                    aria-current={open ? "true" : undefined}
                    aria-label={`${senderName(item.from)}: ${item.subject || "(no subject)"}`}
                    sx={{
                      width: "100%",
                      textAlign: "left",
                      display: "grid",
                      gridTemplateColumns: { xs: "32px minmax(0, 1fr) auto", md: "32px minmax(140px, 200px) minmax(0, 1fr) auto auto" },
                      gap: { xs: 1.25, md: 2 },
                      alignItems: "center",
                      px: { xs: 2, md: 2.5 },
                      py: 1.25,
                      position: "relative",
                      bgcolor: open ? selectedTint : "transparent",
                      transition: cssTransition("instant", "background-color"),
                      "&:hover": { bgcolor: open ? selectedTint : theme.palette.surface.subtle },
                      "&::before": {
                        content: '""',
                        position: "absolute",
                        left: 0,
                        top: 8,
                        bottom: 8,
                        width: 3,
                        borderRadius: "0 3px 3px 0",
                        bgcolor: "primary.main",
                        opacity: open ? 1 : 0,
                        transition: cssTransition("base", "opacity"),
                      },
                      "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: -2 },
                    }}
                  >
                    <Avatar sx={{ width: 32, height: 32, fontSize: 12, fontWeight: 650, bgcolor: tint.bg, color: tint.fg }}>{senderInitials(item.from)}</Avatar>
                    <Box sx={{ fontSize: 13.5, fontWeight: 600, display: { xs: "none", md: "block" }, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {senderName(item.from)}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Box sx={{ fontSize: 13.5, fontWeight: 600, display: { md: "none" }, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {senderName(item.from)}
                      </Box>
                      <Box sx={{ fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        <Box component="span" sx={{ fontWeight: 550, color: "text.primary" }}>
                          {item.subject || "(no subject)"}
                        </Box>
                        {item.snippet ? (
                          <Box component="span" sx={{ color: "text.secondary" }}>
                            {" — "}
                            {item.snippet}
                          </Box>
                        ) : null}
                      </Box>
                    </Box>
                    <Box sx={{ display: { xs: "none", md: "block" } }}>
                      <StatusChip status={item.labelName} tone={mailLabelTone(item.labelSlug)} size="small" />
                    </Box>
                    <Box sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", textAlign: "right", minWidth: 52, fontVariantNumeric: "tabular-nums" }}>
                      {relativeTime(item.at, timeZone)}
                    </Box>
                  </ButtonBase>
                </Box>
              );
            })}
          </Box>

          {listQuery.data && listQuery.data.total > 0 ? (
            <TablePagination
              component="div"
              count={listQuery.data.total}
              page={page}
              onPageChange={(_event, next) => setPage(next)}
              rowsPerPage={pageSize}
              onRowsPerPageChange={(event) => setPageSize(Number(event.target.value))}
              rowsPerPageOptions={[25, 50, 100]}
              sx={{ borderTop: 1, borderColor: "divider" }}
            />
          ) : null}
        </SectionCard>
      ) : null}

      <MailReaderDrawer
        target={reader}
        onClose={() => setReader(null)}
        onPrevious={readerIndex > 0 ? () => openMail(messages[readerIndex - 1]) : undefined}
        onNext={readerIndex >= 0 && readerIndex < messages.length - 1 ? () => openMail(messages[readerIndex + 1]) : undefined}
      />
    </Box>
  );
}
