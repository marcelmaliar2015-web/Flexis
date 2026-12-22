import Box from "@mui/material/Box";
import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { ChartEmpty, ChartLegend, ChartTooltip, barPath, compactTick, niceMax, useMeasuredWidth } from "@/ui/charts/ChartParts";
import { useChartColors } from "@/ui/charts/palette";
import { duration, easing } from "@/ui/motion";

export type ColumnSeries = {
  key: string;
  label: string;
  /** Explicit color; otherwise the categorical slot at the series' index (fixed order). */
  color?: string;
};

export type ColumnBucket = { key: string; label: string; tooltipLabel?: string; values: Record<string, number> };

type ColumnChartProps = {
  buckets: ColumnBucket[];
  series: ColumnSeries[];
  stacked?: boolean;
  height?: number;
  /** Value formatter for ticks and tooltip. */
  format?: (value: number) => string;
  /** Tick formatter (defaults to compact counts, or `format` when given). */
  tickFormat?: (value: number) => string;
  empty?: string;
  /** Accessible description of the chart. */
  ariaLabel?: string;
  /** Emphasize the last bucket's x label (e.g. "Today"). */
  emphasizeLast?: boolean;
  /** Integer data (counts): small ranges get whole-number ticks. */
  integer?: boolean;
  /** Show the legend (default: when ≥ 2 series). */
  legend?: boolean;
  /** Show a total row in the tooltip for stacked charts. */
  tooltipTotal?: boolean;
};

const PAD = { top: 10, right: 8, bottom: 28, left: 40 };

/**
 * Column chart over time buckets: grouped or stacked, one y-axis. Thin bars (≤ 24 px) with 4 px rounded data
 * ends and 2 px surface gaps, recessive hairline grid, crosshair band + tooltip on hover, arrow keys move the
 * focus bucket. Bars grow from the baseline once per data change (slow); reduced motion: no growth.
 */
export function ColumnChart({
  buckets,
  series,
  stacked = false,
  height = 240,
  format = (value) => value.toLocaleString(),
  tickFormat,
  empty = "No data in this range.",
  ariaLabel,
  emphasizeLast = false,
  integer = true,
  legend,
  tooltipTotal = false,
}: ColumnChartProps) {
  const colors = useChartColors();
  const reduced = useReducedMotion() ?? false;
  const { ref, width: measured } = useMeasuredWidth();
  const [hover, setHover] = useState<number | null>(null);
  const resolved = series.map((item, index) => ({ ...item, color: item.color ?? colors.slot(index) }));
  const hasData = buckets.some((bucket) => series.some((item) => (bucket.values[item.key] ?? 0) > 0));
  // Bars grow once per data change, not on every render or hover.
  const signature = useMemo(
    () => buckets.map((bucket) => `${bucket.key}:${series.map((item) => bucket.values[item.key] ?? 0).join(",")}`).join("|"),
    [buckets, series],
  );

  if (buckets.length === 0 || !hasData) {
    return <ChartEmpty height={height}>{empty}</ChartEmpty>;
  }

  const width = Math.max(280, measured);
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const rawMax = Math.max(
    ...buckets.map((bucket) =>
      stacked
        ? series.reduce((sum, item) => sum + (bucket.values[item.key] ?? 0), 0)
        : Math.max(...series.map((item) => bucket.values[item.key] ?? 0)),
    ),
  );
  const max = integer && rawMax <= 4 ? 4 : niceMax(rawMax);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const slot = plotW / buckets.length;
  const gap = 2;
  const groupCap = stacked ? 24 : Math.min(24 * series.length + gap * (series.length - 1), 52);
  const groupW = Math.max(2, Math.min(slot * (buckets.length > 40 ? 0.8 : 0.64), groupCap));
  const barW = stacked ? groupW : Math.max(1.5, (groupW - (series.length - 1) * gap) / series.length);
  const y = (value: number) => PAD.top + plotH - (value / max) * plotH;
  const base = PAD.top + plotH;
  // Thin x labels by their real width so they never collide (≈ 6.4 px per character at 11 px).
  const longest = Math.max(...buckets.map((bucket) => bucket.label.length), 1);
  const labelEvery = Math.max(1, Math.ceil((longest * 6.4 + 12) / slot));
  const showLabel = (index: number) => {
    const fromEnd = buckets.length - 1 - index;
    if (emphasizeLast && index === buckets.length - 1) return true;
    if (emphasizeLast && fromEnd > 0 && fromEnd < labelEvery) return false;
    return fromEnd % labelEvery === 0;
  };
  const ticksText = tickFormat ?? (integer ? compactTick : format);
  const hovered = hover === null ? null : buckets[hover];
  const showLegend = legend ?? resolved.length > 1;

  function onKey(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setHover((current) => {
        const start = current ?? (event.key === "ArrowRight" ? -1 : buckets.length);
        return Math.min(buckets.length - 1, Math.max(0, start + (event.key === "ArrowRight" ? 1 : -1)));
      });
    } else if (event.key === "Escape") {
      setHover(null);
    }
  }

  const grow = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: duration.reduced / 1000 } }
    : { initial: { scaleY: 0 }, animate: { scaleY: 1 }, transition: { duration: duration.slow / 1000, ease: easing.emphasized } };

  return (
    <Box>
      {showLegend ? <ChartLegend items={resolved.map((item) => ({ key: item.key, label: item.label, color: item.color }))} sx={{ mb: 1.5 }} /> : null}
      <Box ref={ref} sx={{ position: "relative" }}>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{ display: "block", width: "100%", height, outline: "none" }}
          role="img"
          aria-label={ariaLabel ?? `${resolved.map((item) => item.label).join(" and ")} per period`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          onMouseLeave={() => setHover(null)}
        >
          {ticks.map((tick, index) => (
            <g key={tick}>
              {index > 0 ? <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={colors.chrome.grid} strokeWidth={1} shapeRendering="crispEdges" /> : null}
              <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11} fill={colors.chrome.tick} style={{ fontVariantNumeric: "tabular-nums" }}>
                {ticksText(tick)}
              </text>
            </g>
          ))}
          {hover !== null ? <rect x={PAD.left + slot * hover} y={PAD.top} width={slot} height={plotH} rx={4} fill={colors.chrome.hover} /> : null}
          <motion.g key={signature} {...grow} style={{ transformBox: "view-box", transformOrigin: `0px ${base}px` }}>
            {buckets.map((bucket, index) => {
              const x0 = PAD.left + slot * index + (slot - groupW) / 2;
              let stackTop = 0;
              const visible = resolved.filter((item) => (bucket.values[item.key] ?? 0) > 0);
              return (
                <g key={bucket.key}>
                  {resolved.map((item, seriesIndex) => {
                    const value = bucket.values[item.key] ?? 0;
                    if (value <= 0) return null;
                    if (stacked) {
                      const bottom = stackTop;
                      const top = bottom + value;
                      stackTop = top;
                      const isTop = visible[visible.length - 1]?.key === item.key;
                      const yTop = y(top);
                      // 2 px surface gap between stacked segments; only the top segment gets the rounded end.
                      const h = Math.max(1, y(bottom) - yTop - (bottom > 0 ? gap : 0));
                      return isTop ? (
                        <path key={item.key} d={barPath(x0, yTop, barW, h)} fill={item.color} />
                      ) : (
                        <rect key={item.key} x={x0} y={yTop} width={barW} height={h} fill={item.color} />
                      );
                    }
                    const yTop = y(value);
                    const h = Math.max(1.5, base - yTop);
                    return <path key={item.key} d={barPath(x0 + seriesIndex * (barW + gap), base - h, barW, h)} fill={item.color} />;
                  })}
                </g>
              );
            })}
          </motion.g>
          <line x1={PAD.left} x2={width - PAD.right} y1={base + 0.5} y2={base + 0.5} stroke={colors.chrome.axis} strokeWidth={1} />
          {buckets.map((bucket, index) =>
            showLabel(index) ? (
              <text
                key={bucket.key}
                x={PAD.left + slot * index + slot / 2}
                y={height - 9}
                textAnchor="middle"
                fontSize={11}
                fontWeight={emphasizeLast && index === buckets.length - 1 ? 650 : 400}
                fill={colors.chrome.tick}
              >
                {bucket.label}
              </text>
            ) : null,
          )}
          {buckets.map((bucket, index) => (
            <rect key={bucket.key} x={PAD.left + slot * index} y={0} width={slot} height={height} fill="transparent" onMouseEnter={() => setHover(index)} onMouseMove={() => hover !== index && setHover(index)} />
          ))}
        </svg>
        {hovered && hover !== null ? (
          <ChartTooltip
            leftPercent={((PAD.left + slot * hover + slot / 2) / width) * 100}
            flip={hover > buckets.length / 2}
            title={hovered.tooltipLabel ?? hovered.label}
            rows={[
              ...resolved.map((item) => ({ key: item.key, label: item.label, value: format(hovered.values[item.key] ?? 0), color: item.color })),
              ...(stacked && tooltipTotal && resolved.length > 1
                ? [{ key: "__total", label: "Total", value: format(resolved.reduce((sum, item) => sum + (hovered.values[item.key] ?? 0), 0)), strong: true }]
                : []),
            ]}
          />
        ) : null}
      </Box>
    </Box>
  );
}
