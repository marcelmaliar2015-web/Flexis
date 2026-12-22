import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import FormControl from "@mui/material/FormControl";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TablePagination from "@mui/material/TablePagination";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, LabelHeatmap, barColor, barMuted, type BarDatum } from "@/features/mailCheck/insights/insightCharts";
import {
  MailReaderDrawer,
  senderInitials,
  senderName,
  type MailReaderTarget,
} from "@/features/mailCheck/insights/MailReaderDrawer";
import { Panel } from "@/features/mailCheck/mailCheckLayout";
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

function Delta({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) {
    return null;
  }
  if (previous === 0) {
    return (
      <Typography variant="caption" color="text.secondary">
        none in the period before
      </Typography>
    );
  }
  const change = ((current - previous) / previous) * 100;
  const rounded = Math.round(change);
  const arrow = rounded > 0 ? "▲" : rounded < 0 ? "▼" : "■";
  return (
    <Typography variant="caption" color="text.secondary">
      <Box component="span" sx={{ fontWeight: 600, color: "text.primary" }}>
        {arrow} {Math.abs(rounded)}%
      </Box>{" "}
      vs period before ({previous})
    </Typography>
  );
}

function StatTile({ label, value, detail }: { label: string; value: string; detail?: React.ReactNode }) {
  return (
    <Panel sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 0.5, minWidth: 0 }}>
      <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.4 }}>
        {label}
      </Typography>
      <Typography variant="h4" component="p" sx={{ fontWeight: 600, lineHeight: 1.1 }} noWrap>
        {value}
      </Typography>
      <Box sx={{ minHeight: 18 }}>{detail}</Box>
    </Panel>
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

  return (
    <Stack spacing={2.5}>
      {/* Filters: one row above the charts. */}
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ alignItems: { md: "center" }, flexWrap: "wrap", rowGap: 1.5 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={rangeId}
          onChange={(_event, next: RangeId | null) => next && chooseRange(next)}
          aria-label="Time range"
        >
          {ranges.map((item) => (
            <ToggleButton key={item.id} value={item.id} sx={{ px: 1.5, textTransform: "none" }}>
              {item.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={size}
          onChange={(_event, next: MailInsightsBucketSize | null) => {
            if (next) {
              setSize(next);
              setBucketKey(null);
            }
          }}
          aria-label="Group by"
        >
          {(["hour", "day", "month"] as const).map((item) => (
            <ToggleButton
              key={item}
              value={item}
              disabled={!range.sizes.includes(item)}
              sx={{ px: 1.5, textTransform: "none" }}
            >
              By {sizeLabel[item].toLowerCase()}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {mailboxes.length > 1 ? (
          <FormControl size="small" sx={{ minWidth: 220 }}>
            <Select value={mailboxId} onChange={(event) => setMailboxId(event.target.value)} aria-label="Mailbox">
              <MenuItem value="all">All mailboxes</MenuItem>
              {mailboxes.map((mailbox) => (
                <MenuItem key={mailbox.id} value={mailbox.id}>
                  {mailbox.email}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : null}
        <Box sx={{ flex: 1 }} />
        {insightsQuery.isFetching ? <CircularProgress size={18} /> : null}
      </Stack>

      {insightsQuery.isError ? (
        <Alert severity="error">{userFacingError(insightsQuery.error) ?? "Could not load the overview."}</Alert>
      ) : null}

      {insights ? (
        <>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(4, 1fr)" } }}>
            <StatTile
              label="Labeled mail"
              value={insights.total.toLocaleString()}
              detail={<Delta current={insights.total} previous={insights.previousTotal} />}
            />
            <StatTile
              label="Top label"
              value={topLabel ? topLabel.name : "—"}
              detail={
                topLabel ? (
                  <Typography variant="caption" color="text.secondary">
                    {topLabel.count} mails · {percent(topLabel.count, insights.total)} of all
                  </Typography>
                ) : null
              }
            />
            <StatTile
              label="Need action"
              value={(needAction?.count ?? 0).toLocaleString()}
              detail={needAction ? <Delta current={needAction.count} previous={needAction.previousCount} /> : null}
            />
            <StatTile
              label={`Busiest ${sizeLabel[insights.bucket].toLowerCase()}`}
              value={busiest && busiest.total > 0 ? axisLabel(busiest.start, insights.bucket, 0) : "—"}
              detail={
                busiest && busiest.total > 0 ? (
                  <Typography variant="caption" color="text.secondary">
                    {busiest.total} mails
                    {busiestHour !== null && insights.bucket !== "hour" ? ` · most arrive around ${hourName(busiestHour)}` : ""}
                  </Typography>
                ) : null
              }
            />
          </Box>

          <Panel sx={{ p: { xs: 2, md: 3 } }}>
            <Stack spacing={2}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" } }}>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="h6" component="h3">
                    {label ? `${labelName(label)} mail` : "All labeled mail"} by {sizeLabel[insights.bucket].toLowerCase()}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Hover a bar for the label breakdown; click it to list those mails below.
                  </Typography>
                </Box>
                {label ? (
                  <Chip label={`Label: ${labelName(label)}`} onDelete={() => setLabel(null)} color="primary" variant="outlined" />
                ) : null}
                {selectedBucket ? (
                  <Chip
                    label={bucketTitle(selectedBucket.start, insights.bucket)}
                    onDelete={() => setBucketKey(null)}
                    color="primary"
                    variant="outlined"
                  />
                ) : null}
              </Stack>
              {insights.total === 0 ? (
                <Box sx={{ py: 6, textAlign: "center" }}>
                  <Typography variant="body2" color="text.secondary">
                    No labeled mail in this period.
                  </Typography>
                </Box>
              ) : (
                <BarChart
                  data={volume}
                  height={220}
                  ariaLabel="Labeled mail over time"
                  onSelect={(key) => setBucketKey((current) => (current === key ? null : key))}
                />
              )}
            </Stack>
          </Panel>

          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 5fr) minmax(0, 7fr)" } }}>
            <Panel sx={{ p: { xs: 2, md: 3 } }}>
              <Stack spacing={1.5}>
                <Box>
                  <Typography variant="h6" component="h3">
                    By label
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Click a label to filter the chart and the mail list.
                  </Typography>
                </Box>
                <Stack spacing={0.5}>
                  {[...activeLabels, ...(showEmpty ? emptyLabels : [])].map((item) => {
                    const selected = label === item.slug;
                    return (
                      <Box
                        key={item.slug}
                        role="button"
                        tabIndex={0}
                        onClick={() => setLabel(selected ? null : item.slug)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setLabel(selected ? null : item.slug);
                          }
                        }}
                        sx={{
                          display: "grid",
                          gridTemplateColumns: "minmax(96px, 128px) 1fr 44px 44px",
                          alignItems: "center",
                          gap: 1.5,
                          px: 1,
                          py: 0.75,
                          borderRadius: 1,
                          cursor: "pointer",
                          backgroundColor: selected ? "rgba(35, 112, 205, 0.08)" : "transparent",
                          "&:hover": { backgroundColor: "rgba(14, 39, 68, 0.05)" },
                        }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: selected ? 700 : 500 }} noWrap>
                          {item.name}
                        </Typography>
                        <Box sx={{ height: 10, borderRadius: "0 4px 4px 0", backgroundColor: "rgba(14, 39, 68, 0.05)" }}>
                          <Box
                            sx={{
                              height: "100%",
                              width: `${(item.count / maxLabel) * 100}%`,
                              minWidth: item.count > 0 ? 3 : 0,
                              borderRadius: "0 4px 4px 0",
                              backgroundColor: label && !selected ? barMuted : barColor,
                              transition: "width 200ms ease",
                            }}
                          />
                        </Box>
                        <Typography variant="body2" sx={{ textAlign: "right", fontWeight: 600 }}>
                          {item.count}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ textAlign: "right" }}>
                          {percent(item.count, insights.total)}
                        </Typography>
                      </Box>
                    );
                  })}
                </Stack>
                {emptyLabels.length > 0 ? (
                  <Button size="small" variant="text" sx={{ alignSelf: "flex-start" }} onClick={() => setShowEmpty((value) => !value)}>
                    {showEmpty ? "Hide labels with no mail" : `Show ${emptyLabels.length} labels with no mail`}
                  </Button>
                ) : null}
              </Stack>
            </Panel>

            <Panel sx={{ p: { xs: 2, md: 3 } }}>
              <Stack spacing={2.5}>
                <Box>
                  <Typography variant="h6" component="h3">
                    When mail arrives
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {label ? "All labels" : "All labeled mail"} in this period, by hour of day and weekday ({timeZone}).
                  </Typography>
                </Box>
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
              </Stack>
            </Panel>
          </Box>

          {heatmapColumns && activeLabels.length > 0 && insights.total > 0 ? (
            <Panel sx={{ p: { xs: 2, md: 3 } }}>
              <Stack spacing={1.5}>
                <Box>
                  <Typography variant="h6" component="h3">
                    Labels × {sizeLabel[insights.bucket].toLowerCase()}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Each cell is how many mails got that label in that {sizeLabel[insights.bucket].toLowerCase()}. Click a cell to list them.
                  </Typography>
                </Box>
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
              </Stack>
            </Panel>
          ) : null}

          {insights.firstRecordedAt ? (
            <Typography variant="caption" color="text.secondary">
              Counts start {formatDateTimeMedium(insights.firstRecordedAt, timeZone)}, when Flexis first labeled mail. Times
              are when each mail arrived, in {timeZone}.
            </Typography>
          ) : null}
        </>
      ) : insightsQuery.isPending ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress />
        </Box>
      ) : null}

      {insights ? (
        <Panel sx={{ p: 0, overflow: "hidden" }}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1.5}
            sx={{ alignItems: { md: "center" }, px: { xs: 2, md: 3 }, py: 2, borderBottom: 1, borderColor: "divider" }}
          >
            <Box sx={{ flex: 1 }}>
              <Typography variant="h6" component="h3">
                Mails
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {listQuery.data ? `${listQuery.data.total.toLocaleString()} mail${listQuery.data.total === 1 ? "" : "s"}` : "…"}
                {label ? ` labeled ${labelName(label)}` : ""}
                {selectedBucket ? ` · ${bucketTitle(selectedBucket.start, insights.bucket)}` : ` · last ${range.label}`}
                {" · click one to read it"}
              </Typography>
            </Box>
            <FormControl size="small" sx={{ minWidth: 170 }}>
              <Select
                value={label ?? "all"}
                onChange={(event) => setLabel(event.target.value === "all" ? null : (event.target.value as MailCheckLabelSlug))}
                aria-label="Label"
              >
                <MenuItem value="all">All labels</MenuItem>
                {insights.labels.map((item) => (
                  <MenuItem key={item.slug} value={item.slug}>
                    {item.name} ({item.count})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              placeholder="Search subject or sender"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              sx={{ minWidth: { md: 280 } }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Box component="span" sx={{ fontSize: 14, opacity: 0.6 }}>⌕</Box>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Stack>

          {listQuery.isError ? (
            <Alert severity="error" sx={{ m: 2 }}>
              {userFacingError(listQuery.error) ?? "Could not load mails."}
            </Alert>
          ) : null}
          {listQuery.data && messages.length === 0 ? (
            <Box sx={{ py: 6, textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                No mails match these filters.
              </Typography>
            </Box>
          ) : null}

          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, opacity: listQuery.isPlaceholderData ? 0.6 : 1 }}>
            {messages.map((item) => {
              const open = reader?.id === item.id && reader.mailboxId === item.mailboxId;
              return (
                <Box
                  component="li"
                  key={`${item.mailboxId}-${item.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => openMail(item)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      openMail(item);
                    }
                  }}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "36px 1fr auto", md: "36px minmax(160px, 220px) 1fr auto auto" },
                    gap: { xs: 1.25, md: 2 },
                    alignItems: "center",
                    px: { xs: 2, md: 3 },
                    py: 1.25,
                    borderBottom: 1,
                    borderColor: "divider",
                    cursor: "pointer",
                    backgroundColor: open ? "rgba(35, 112, 205, 0.08)" : "transparent",
                    "&:hover": { backgroundColor: open ? "rgba(35, 112, 205, 0.1)" : "rgba(14, 39, 68, 0.04)" },
                    "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 },
                  }}
                >
                  <Avatar sx={{ width: 32, height: 32, fontSize: 13, bgcolor: "primary.light" }}>{senderInitials(item.from)}</Avatar>
                  <Typography variant="body2" sx={{ fontWeight: 600, display: { xs: "none", md: "block" } }} noWrap>
                    {senderName(item.from)}
                  </Typography>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, display: { md: "none" } }} noWrap>
                      {senderName(item.from)}
                    </Typography>
                    <Typography variant="body2" noWrap>
                      <Box component="span" sx={{ fontWeight: 500 }}>
                        {item.subject || "(no subject)"}
                      </Box>
                      {item.snippet ? (
                        <Box component="span" sx={{ color: "text.secondary" }}>
                          {" — "}
                          {item.snippet}
                        </Box>
                      ) : null}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    variant="outlined"
                    label={item.labelName}
                    sx={{ display: { xs: "none", md: "inline-flex" } }}
                  />
                  <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap", textAlign: "right", minWidth: 56 }}>
                    {relativeTime(item.at, timeZone)}
                  </Typography>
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
            />
          ) : null}
        </Panel>
      ) : null}

      <MailReaderDrawer
        target={reader}
        onClose={() => setReader(null)}
        onPrevious={readerIndex > 0 ? () => openMail(messages[readerIndex - 1]) : undefined}
        onNext={readerIndex >= 0 && readerIndex < messages.length - 1 ? () => openMail(messages[readerIndex + 1]) : undefined}
      />
    </Stack>
  );
}
