import Box from "@mui/material/Box";
import { alpha, keyframes, useTheme } from "@mui/material/styles";
import { useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { featureName, useSeriesColors } from "@/features/usage/usageUi";
import { formatTokens, formatUsd } from "@/shared/api/usage";
import { shadows } from "@/ui/theme/tokens";
import type { UsageBucket, UsageGranularity } from "@/shared/types/usage";

const HEIGHT = 260;
const PAD = { top: 12, right: 8, bottom: 30, left: 60 };
const MAX_BAR = 24;
const SEGMENT_GAP = 2;
const RADIUS = 4;

/** Bars grow from the baseline (slow), once per data change. */
const growIn = keyframes`
  from { transform: scaleY(0); }
  to { transform: scaleY(1); }
`;

/** "2026-12-19T04:00" → label for the bucket, read as a local time (it already is in the user's zone). */
function bucketLabel(start: string, unit: UsageGranularity, long = false): string {
  const [datePart, timePart = "00:00"] = start.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour] = timePart.split(":").map(Number);
  const date = new Date(year, month - 1, day, hour);
  if (unit === "month") {
    return date.toLocaleDateString(undefined, { month: "short", year: long ? "numeric" : "2-digit" });
  }

  if (unit === "day") {
    return date.toLocaleDateString(undefined, long ? { weekday: "short", month: "short", day: "numeric" } : { month: "short", day: "numeric" });
  }

  return long
    ? `${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${date.toLocaleTimeString(undefined, { hour: "numeric" })}`
    : date.toLocaleTimeString(undefined, { hour: "numeric" });
}

function niceMax(value: number): number {
  if (value <= 0) return 0.01;
  const exponent = Math.pow(10, Math.floor(Math.log10(value)));
  const fraction = value / exponent;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * exponent;
}

/** Rect with rounded top corners only (data end), square at the baseline. */
function topRoundedPath(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, width / 2, height));
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

/** Cost per bucket, stacked by feature, with a hover/keyboard readout and a table for screen readers. */
export function UsageChart({
  series,
  unit,
  features,
}: {
  series: UsageBucket[];
  unit: UsageGranularity;
  features: string[];
}) {
  const theme = useTheme();
  const colors = useSeriesColors();
  const reduced = useReducedMotion() ?? false;
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(900);
  const frame = useRef<HTMLDivElement | null>(null);
  const tableId = useId();
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  const max = useMemo(() => niceMax(Math.max(0, ...series.map((bucket) => bucket.costUsd))), [series]);
  // Re-key the bar group when the data changes so the draw-in plays once per change (not on hover/resize).
  const dataKey = useMemo(() => series.map((bucket) => `${bucket.start}:${bucket.costUsd}`).join("|") + features.join(","), [series, features]);
  const innerWidth = Math.max(10, width - PAD.left - PAD.right);
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const baseline = PAD.top + innerHeight;
  const slot = series.length > 0 ? innerWidth / series.length : innerWidth;
  const barWidth = Math.max(1, Math.min(MAX_BAR, slot * 0.62));
  const labelEvery = Math.max(1, Math.ceil(series.length / Math.max(1, Math.floor(innerWidth / 72))));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((step) => step * max);
  const active = hover !== null ? series[hover] : null;
  const gridColor = alpha(theme.palette.text.primary, theme.palette.mode === "dark" ? 0.08 : 0.06);
  const axisText = theme.palette.surface.tertiaryText;

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (series.length === 0) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      setHover((current) => Math.min(series.length - 1, Math.max(0, (current ?? (step > 0 ? -1 : series.length)) + step)));
    } else if (event.key === "Home") {
      setHover(0);
    } else if (event.key === "End") {
      setHover(series.length - 1);
    } else if (event.key === "Escape") {
      setHover(null);
    }
  }

  const tooltipWidth = 236;
  const tooltipLeft =
    hover === null
      ? 0
      : (() => {
          const right = PAD.left + hover * slot + slot / 2 + barWidth / 2 + 10;
          return right + tooltipWidth <= width ? right : Math.max(0, PAD.left + hover * slot + slot / 2 - barWidth / 2 - 10 - tooltipWidth);
        })();

  return (
    <Box sx={{ display: "grid", gap: 1.5 }}>
      {features.length < 2 ? null : (
        <Box component="ul" aria-label="Legend" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: 2 }}>
          {features.map((feature) => (
            <Box component="li" key={feature} sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 12.5, color: "text.secondary" }}>
              <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: colors.feature(feature) }} />
              {featureName(feature)}
            </Box>
          ))}
        </Box>
      )}
      <Box ref={frame} sx={{ position: "relative", width: "100%", height: HEIGHT, "& svg:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 2 } }} onMouseLeave={() => setHover(null)}>
        <svg
          width="100%"
          height={HEIGHT}
          role="img"
          tabIndex={0}
          aria-label={`Cost over time, ${series.length} ${unit === "hour" ? "hours" : unit === "day" ? "days" : "months"}. Use the left and right arrow keys to read each bar.`}
          aria-describedby={tableId}
          onKeyDown={onKeyDown}
          onBlur={() => setHover(null)}
          style={{ display: "block", borderRadius: 8 }}
        >
          {ticks.map((tick, index) => {
            const y = baseline - (tick / max) * innerHeight;
            return (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={PAD.left + innerWidth}
                  y1={y}
                  y2={y}
                  stroke={index === 0 ? theme.palette.surface.strongDivider : gridColor}
                  strokeWidth={1}
                  strokeDasharray={index === 0 ? undefined : "3 4"}
                  shapeRendering="crispEdges"
                />
                <text x={PAD.left - 10} y={y + 4} textAnchor="end" fontSize={11} fill={axisText} style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatUsd(tick)}
                </text>
              </g>
            );
          })}
          {hover !== null ? (
            <rect x={PAD.left + hover * slot} y={PAD.top} width={slot} height={innerHeight} fill={alpha(theme.palette.primary.main, 0.07)} rx={4} />
          ) : null}
          <Box
            component="g"
            key={dataKey}
            sx={{
              transformBox: "view-box",
              transformOrigin: `0 ${baseline}px`,
              animation: reduced ? "none" : `${growIn} 420ms cubic-bezier(.16,1,.3,1) both`,
            }}
          >
            {series.map((bucket, index) => {
              const x = PAD.left + index * slot + (slot - barWidth) / 2;
              const present = features.filter((feature) => (bucket.costByFeature[feature] ?? 0) > 0);
              let y = baseline;
              return (
                <g key={bucket.start} opacity={hover === null || hover === index ? 1 : 0.55} style={{ transition: "opacity 80ms linear" }}>
                  {present.map((feature, segment) => {
                    const value = bucket.costByFeature[feature] ?? 0;
                    const full = Math.max(1, (value / max) * innerHeight);
                    const top = segment === present.length - 1;
                    // 2px surface gap between stacked segments.
                    const height = Math.max(1, full - (segment > 0 ? SEGMENT_GAP : 0));
                    y -= full;
                    return top ? (
                      <path key={feature} d={topRoundedPath(x, y, barWidth, height, RADIUS)} fill={colors.feature(feature)} />
                    ) : (
                      <rect key={feature} x={x} y={y} width={barWidth} height={height} fill={colors.feature(feature)} />
                    );
                  })}
                </g>
              );
            })}
          </Box>
          {series.map((bucket, index) =>
            index % labelEvery === 0 ? (
              <text key={bucket.start} x={PAD.left + index * slot + slot / 2} y={HEIGHT - 10} textAnchor="middle" fontSize={11} fill={axisText}>
                {bucketLabel(bucket.start, unit)}
              </text>
            ) : null,
          )}
          {/* Hit targets: the whole slot, bigger than the bar. */}
          {series.map((bucket, index) => (
            <rect key={bucket.start} x={PAD.left + index * slot} y={PAD.top} width={slot} height={innerHeight} fill="transparent" onMouseEnter={() => setHover(index)} onMouseMove={() => hover !== index && setHover(index)} />
          ))}
        </svg>
        {active ? (
          <Box
            role="status"
            sx={{
              position: "absolute",
              top: 4,
              left: tooltipLeft,
              width: tooltipWidth,
              pointerEvents: "none",
              bgcolor: "background.paper",
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: "10px",
              boxShadow: theme.palette.mode === "dark" ? shadows.menuDark : shadows.menu,
              p: "10px 12px",
              display: "grid",
              gap: "6px",
            }}
          >
            <Box sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary" }}>{bucketLabel(active.start, unit, true)}</Box>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
              <Box sx={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "text.primary" }}>{formatUsd(active.costUsd)}</Box>
              <Box sx={{ fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                {active.calls.toLocaleString()} request{active.calls === 1 ? "" : "s"}
              </Box>
            </Box>
            {features
              .filter((feature) => (active.costByFeature[feature] ?? 0) > 0)
              .map((feature) => (
                <Box key={feature} sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 12.5 }}>
                  <Box aria-hidden sx={{ width: 12, height: 3, borderRadius: 2, bgcolor: colors.feature(feature), flexShrink: 0 }} />
                  <Box sx={{ fontWeight: 650, fontVariantNumeric: "tabular-nums", color: "text.primary" }}>{formatUsd(active.costByFeature[feature])}</Box>
                  <Box sx={{ color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{featureName(feature)}</Box>
                </Box>
              ))}
            <Box sx={{ fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums", borderTop: `1px solid ${theme.palette.divider}`, pt: "6px" }}>
              {formatTokens(active.inputTokens)} in / {formatTokens(active.outputTokens)} out tokens
            </Box>
          </Box>
        ) : null}
      </Box>
      {/* Table view for screen readers: every value the chart shows. */}
      <Box
        component="table"
        id={tableId}
        sx={{ position: "absolute", width: 1, height: 1, p: 0, m: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }}
      >
        <caption>Cost per {unit}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Cost</th>
            <th scope="col">Requests</th>
            {features.map((feature) => (
              <th key={feature} scope="col">
                {featureName(feature)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {series
            .filter((bucket) => bucket.calls > 0)
            .map((bucket) => (
              <tr key={bucket.start}>
                <th scope="row">{bucketLabel(bucket.start, unit, true)}</th>
                <td>{formatUsd(bucket.costUsd)}</td>
                <td>{bucket.calls}</td>
                {features.map((feature) => (
                  <td key={feature}>{formatUsd(bucket.costByFeature[feature] ?? 0)}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </Box>
    </Box>
  );
}
