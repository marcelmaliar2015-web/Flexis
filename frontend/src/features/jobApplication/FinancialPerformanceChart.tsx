import Box from "@mui/material/Box";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useTheme } from "@mui/material/styles";
import { ChartLine } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatCount, formatPrice, asFiniteNumber } from "@/features/jobApplication/financialUi";
import { formatDayLabel as formatSharedDayLabel, formatHourLabel as formatSharedHourLabel } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { JobFinancialSnapshot } from "@/shared/types/jobApplication";
import { Bone, EmptyState, SectionCard } from "@/ui/page";
import { transition, useMotionSafe } from "@/ui/motion";
import { shadows } from "@/ui/theme/tokens";

// Series colors from the status chart order (indigo, amber, sky, violet), validated with the dataviz checks
// (lightness band, CVD separation) on the light (#ffffff) and dark (#12142a) card surfaces.
const seriesPalette = {
  light: ["#4f46e5", "#d97706", "#0ea5e9", "#7c3aed"],
  dark: ["#6366f1", "#d97706", "#0ea5e9", "#8b5cf6"],
} as const;

type RangeMode = "hourly" | "daily";

type SeriesKey = "lifetimePrice" | "todayPrice" | "mainPrice" | "archivedPrice";

type ChartPoint = {
  key: string;
  label: string;
  at: number;
  todayPrice: number;
  mainPrice: number;
  archivedPrice: number;
  lifetimePrice: number;
  todayApplied: number;
  todayInterviews: number;
  mainApplied: number;
  mainInterviews: number;
  lifetimeApplied: number;
  lifetimeInterviews: number;
};

type Series = {
  key: SeriesKey;
  label: string;
  color: string;
};

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function toChartPoints(
  history: JobFinancialSnapshot[],
  mode: RangeMode,
  timeZone: string,
): ChartPoint[] {
  if (mode === "hourly") {
    return history.map((item) => {
      const at = Date.parse(item.capturedHour || item.capturedAt);
      return {
        key: item.capturedHour || item.capturedAt,
        label: formatSharedHourLabel(item.capturedHour || item.capturedAt, timeZone),
        at: Number.isNaN(at) ? 0 : at,
        todayPrice: asFiniteNumber(item.todayPrice),
        mainPrice: asFiniteNumber(item.mainPrice),
        archivedPrice: asFiniteNumber(item.archivedPrice),
        lifetimePrice: asFiniteNumber(item.lifetimePrice),
        todayApplied: asFiniteNumber(item.todayApplied),
        todayInterviews: asFiniteNumber(item.todayInterviews),
        mainApplied: asFiniteNumber(item.mainApplied),
        mainInterviews: asFiniteNumber(item.mainInterviews),
        lifetimeApplied: asFiniteNumber(item.lifetimeApplied),
        lifetimeInterviews: asFiniteNumber(item.lifetimeInterviews),
      };
    });
  }

  const byDay = new Map<string, JobFinancialSnapshot>();
  for (const item of history) {
    byDay.set(dayKey(item.capturedOn || item.capturedHour || item.capturedAt), item);
  }

  return [...byDay.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([day, item]) => {
      const at = Date.parse(`${day}T00:00:00Z`);
      return {
        key: day,
        label: formatSharedDayLabel(`${day}T12:00:00Z`, timeZone),
        at: Number.isNaN(at) ? 0 : at,
        todayPrice: asFiniteNumber(item.todayPrice),
        mainPrice: asFiniteNumber(item.mainPrice),
        archivedPrice: asFiniteNumber(item.archivedPrice),
        lifetimePrice: asFiniteNumber(item.lifetimePrice),
        todayApplied: asFiniteNumber(item.todayApplied),
        todayInterviews: asFiniteNumber(item.todayInterviews),
        mainApplied: asFiniteNumber(item.mainApplied),
        mainInterviews: asFiniteNumber(item.mainInterviews),
        lifetimeApplied: asFiniteNumber(item.lifetimeApplied),
        lifetimeInterviews: asFiniteNumber(item.lifetimeInterviews),
      };
    });
}

function valueFor(point: ChartPoint, key: SeriesKey): number {
  return point[key];
}

function pointCoords(
  points: ChartPoint[],
  key: SeriesKey,
  maxValue: number,
  width: number,
  height: number,
  padLeft: number,
  padRight: number,
  padTop: number,
  padBottom: number,
): Array<{ x: number; y: number; point: ChartPoint }> {
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  return points.map((point, index) => {
    const x =
      points.length === 1
        ? padLeft + innerWidth / 2
        : padLeft + (index / (points.length - 1)) * innerWidth;
    const y = padTop + innerHeight - (valueFor(point, key) / maxValue) * innerHeight;
    return { x, y, point };
  });
}

function linePath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) {
    return "";
  }

  return coords
    .map((coord, index) => `${index === 0 ? "M" : "L"} ${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
    .join(" ");
}

function areaPath(
  coords: Array<{ x: number; y: number }>,
  baselineY: number,
): string {
  if (coords.length === 0) {
    return "";
  }

  const start = coords[0];
  const end = coords[coords.length - 1];
  return `${linePath(coords)} L ${end.x.toFixed(1)} ${baselineY.toFixed(1)} L ${start.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;
}

type FinancialPerformanceChartProps = {
  history: JobFinancialSnapshot[];
  loading: boolean;
};

function useElementWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => setWidth(Math.max(280, Math.round(element.clientWidth))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function FinancialPerformanceChart({ history, loading }: FinancialPerformanceChartProps) {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const { reduced } = useMotionSafe();
  const [mode, setMode] = useState<RangeMode>("hourly");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [frameRef, width] = useElementWidth<HTMLDivElement>(760);
  const narrow = width < 520;
  const height = narrow ? 220 : 280;
  const padLeft = narrow ? 56 : 64;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 32;
  const colors = seriesPalette[theme.palette.mode];
  const series: Series[] = [
    { key: "lifetimePrice", label: "Lifetime", color: colors[0] },
    { key: "todayPrice", label: "Today", color: colors[1] },
    { key: "mainPrice", label: "Main", color: colors[2] },
    { key: "archivedPrice", label: "Archived", color: colors[3] },
  ];

  const points = useMemo(() => toChartPoints(history, mode, timeZone), [history, mode, timeZone]);
  const maxValue = Math.max(
    1,
    ...points.flatMap((point) => [
      point.lifetimePrice,
      point.todayPrice,
      point.mainPrice,
      point.archivedPrice,
    ]),
  );
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: maxValue * ratio,
    y: padTop + (height - padTop - padBottom) * (1 - ratio),
  }));
  const baselineY = height - padBottom;
  const seriesCoords = series.map((item) => ({
    ...item,
    coords: pointCoords(points, item.key, maxValue, width, height, padLeft, padRight, padTop, padBottom),
  }));
  const xLabels =
    points.length <= 1
      ? points.map((point, index) => ({ index, label: point.label }))
      : [0, Math.floor((points.length - 1) / 2), points.length - 1]
          .filter((index, position, all) => all.indexOf(index) === position)
          .map((index) => ({ index, label: points[index].label }));
  const hover = hoverIndex === null ? null : points[hoverIndex];
  const xFor = (index: number) =>
    points.length === 1
      ? padLeft + (width - padLeft - padRight) / 2
      : padLeft + (index / (points.length - 1)) * (width - padLeft - padRight);
  const hoverX = hoverIndex === null || points.length === 0 ? null : xFor(hoverIndex);
  const hitWidth = points.length <= 1 ? 48 : Math.max(8, (width - padLeft - padRight) / (points.length - 1));
  // Lines draw in once per data change (slow); never on hover re-renders.
  const drawKey = `${mode}-${points.length}-${points[points.length - 1]?.key ?? ""}`;
  const tooltipRows: Array<{ key: SeriesKey; label: string; color: string; price: number; detail?: string }> = hover
    ? [
        { key: "lifetimePrice", label: "Lifetime", color: colors[0], price: hover.lifetimePrice, detail: `${formatCount(hover.lifetimeApplied)} applied · ${formatCount(hover.lifetimeInterviews)} interviews` },
        { key: "todayPrice", label: "Today", color: colors[1], price: hover.todayPrice, detail: `${formatCount(hover.todayApplied)} applied · ${formatCount(hover.todayInterviews)} interviews` },
        { key: "mainPrice", label: "Main", color: colors[2], price: hover.mainPrice, detail: `${formatCount(hover.mainApplied)} applied · ${formatCount(hover.mainInterviews)} interviews` },
        { key: "archivedPrice", label: "Archived", color: colors[3], price: hover.archivedPrice },
      ]
    : [];
  const tooltipWidth = 236;

  return (
    <SectionCard
      icon={<ChartLine size={17} />}
      title="Performance"
      description="Hourly snapshots of workspace price. Switch to daily for the last value each day; hover a point for detail."
      actions={
        <ToggleButtonGroup
          exclusive
          size="small"
          value={mode}
          onChange={(_event, next: RangeMode | null) => {
            if (next) {
              setMode(next);
              setHoverIndex(null);
            }
          }}
          aria-label="Performance chart range"
        >
          <ToggleButton value="hourly">Hourly</ToggleButton>
          <ToggleButton value="daily">Daily</ToggleButton>
        </ToggleButtonGroup>
      }
    >
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mb: 1.5 }} aria-label="Legend">
        {series.map((item) => (
          <Box key={item.key} sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 12.5, color: "text.secondary", fontWeight: 550 }}>
            <Box component="span" aria-hidden sx={{ width: 14, height: 3, bgcolor: item.color, borderRadius: 999 }} />
            {item.label}
          </Box>
        ))}
      </Box>
      <Box ref={frameRef} sx={{ position: "relative", width: "100%", minHeight: height }} onMouseLeave={() => setHoverIndex(null)}>
        {loading ? (
          <Box role="status" aria-label="Loading chart" sx={{ height, display: "grid", alignContent: "space-between", py: 1 }}>
            {[0, 1, 2, 3, 4].map((line) => (
              <Bone key={line} height={8} width={line === 4 ? "100%" : `${92 - line * 9}%`} />
            ))}
          </Box>
        ) : points.length === 0 ? (
          <EmptyState compact animated={false} icon={ChartLine} title="No history yet" description="Open this tab or refresh to save the first hourly snapshot." />
        ) : (
          <>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Financial price over time" style={{ display: "block", overflow: "visible" }}>
              {yTicks.map((tick) => (
                <g key={tick.ratio}>
                  <line x1={padLeft} x2={width - padRight} y1={tick.y} y2={tick.y} stroke={theme.palette.divider} strokeWidth={1} strokeDasharray={tick.ratio === 0 ? undefined : "3 4"} />
                  <text x={padLeft - 10} y={tick.y + 4} textAnchor="end" fill={theme.palette.text.secondary} fontSize="11.5" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatPrice(tick.value)}
                  </text>
                </g>
              ))}
              {seriesCoords.map((item) => (
                <g key={`${item.key}-${drawKey}`}>
                  {item.key === "lifetimePrice" ? (
                    <motion.path
                      d={areaPath(item.coords, baselineY)}
                      fill={item.color}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: theme.palette.mode === "dark" ? 0.14 : 0.08 }}
                      transition={reduced ? { duration: 0 } : { ...transition.slow, delay: 0.15 }}
                    />
                  ) : null}
                  <motion.path
                    d={linePath(item.coords)}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={item.key === "lifetimePrice" ? 2.5 : 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    initial={reduced ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={transition.slow}
                  />
                  {item.coords.map((coord, index) =>
                    hoverIndex === index || points.length === 1 || points.length <= 24 ? (
                      <circle
                        key={`${item.key}-${coord.point.key}`}
                        cx={coord.x}
                        cy={coord.y}
                        r={hoverIndex === index ? 4.5 : points.length === 1 ? 4.5 : 2.5}
                        fill={hoverIndex === index ? item.color : theme.palette.background.paper}
                        stroke={hoverIndex === index ? theme.palette.background.paper : item.color}
                        strokeWidth={hoverIndex === index ? 2 : 1.75}
                      />
                    ) : null,
                  )}
                </g>
              ))}
              {xLabels.map((item, position) => (
                <text
                  key={`${item.index}-${item.label}`}
                  x={xFor(item.index)}
                  y={height - 8}
                  textAnchor={xLabels.length > 1 && position === 0 ? "start" : xLabels.length > 1 && position === xLabels.length - 1 ? "end" : "middle"}
                  fill={theme.palette.text.secondary}
                  fontSize="11.5"
                >
                  {item.label}
                </text>
              ))}
              {hoverX !== null ? (
                <line x1={hoverX} x2={hoverX} y1={padTop} y2={baselineY} stroke={theme.palette.text.secondary} strokeOpacity={0.6} strokeDasharray="4 4" strokeWidth={1} />
              ) : null}
              {points.map((point, index) => (
                <rect
                  key={`hit-${point.key}`}
                  x={xFor(index) - hitWidth / 2}
                  y={padTop}
                  width={hitWidth}
                  height={height - padTop - padBottom}
                  fill="transparent"
                  onMouseEnter={() => setHoverIndex(index)}
                  onClick={() => setHoverIndex(index)}
                />
              ))}
            </svg>
            {hover && hoverX !== null ? (
              <Box
                role="tooltip"
                sx={{
                  position: "absolute",
                  zIndex: 2,
                  width: tooltipWidth,
                  pointerEvents: "none",
                  border: `1px solid ${theme.palette.divider}`,
                  borderRadius: "10px",
                  bgcolor: "background.paper",
                  boxShadow: theme.palette.mode === "dark" ? shadows.menuDark : shadows.menu,
                  p: "10px 12px",
                  display: "grid",
                  gap: "6px",
                }}
                style={{
                  left: hoverX + 16 + tooltipWidth > width ? Math.max(0, hoverX - 16 - tooltipWidth) : hoverX + 16,
                  top: padTop,
                }}
              >
                <Box sx={{ fontSize: 12.5, fontWeight: 650 }}>{hover.label}</Box>
                {tooltipRows.map((row) => (
                  <Box key={row.key} sx={{ display: "grid", gridTemplateColumns: "10px 1fr auto", columnGap: 1, alignItems: "center", fontSize: 12.5 }}>
                    <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: "2px", bgcolor: row.color }} />
                    <Box component="span" sx={{ color: "text.secondary" }}>{row.label}</Box>
                    <Box component="span" sx={{ fontWeight: 650, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{formatPrice(row.price)}</Box>
                    {row.detail ? (
                      <Box component="span" sx={{ gridColumn: "2 / -1", fontSize: 11.5, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{row.detail}</Box>
                    ) : null}
                  </Box>
                ))}
              </Box>
            ) : null}
          </>
        )}
      </Box>
    </SectionCard>
  );
}
