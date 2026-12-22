import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { styled, useTheme } from "@mui/material/styles";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Categorical slots in fixed order (validated palette). Never cycle: fold extra series into "Other". */
export const SERIES_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

export const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(2.5),
  minWidth: 0,
}));

export function PanelHeader({ title, caption, action }: { title: string; caption?: ReactNode; action?: ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start", justifyContent: "space-between", mb: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        {caption ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {caption}
          </Typography>
        ) : null}
      </Box>
      {action ? <Box sx={{ flexShrink: 0 }}>{action}</Box> : null}
    </Stack>
  );
}

const TileRoot = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(1.75, 2),
  minWidth: 0,
}));

/** A headline number with a label and an optional caption line. */
export function StatTile({
  label,
  value,
  caption,
  tone,
}: {
  label: string;
  value: ReactNode;
  caption?: ReactNode;
  tone?: "default" | "good" | "warning" | "critical";
}) {
  const theme = useTheme();
  const toneColor =
    tone === "good"
      ? theme.palette.success.main
      : tone === "warning"
        ? theme.palette.warning.main
        : tone === "critical"
          ? theme.palette.error.main
          : undefined;
  return (
    <TileRoot sx={toneColor ? { borderLeft: `3px solid ${toneColor}` } : undefined}>
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: "uppercase", letterSpacing: 0.4 }}>
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontVariantNumeric: "tabular-nums", lineHeight: 1.3, mt: 0.25 }}>
        {value}
      </Typography>
      {caption ? (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>
          {caption}
        </Typography>
      ) : null}
    </TileRoot>
  );
}

export function TileGrid({ children, min = 170 }: { children: ReactNode; min?: number }) {
  return (
    <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}>
      {children}
    </Box>
  );
}

export type ChartSeries = { key: string; label: string; color: string };
export type ChartBucket = { key: string; label: string; tooltipLabel?: string; values: Record<string, number> };

function niceMax(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

function Legend({ series }: { series: ChartSeries[] }) {
  return (
    <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap", mb: 1 }}>
      {series.map((item) => (
        <Stack key={item.key} direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "2px", backgroundColor: item.color }} />
          <Typography variant="caption" color="text.secondary">
            {item.label}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

/**
 * Column chart over time buckets: grouped or stacked bars, one y-axis, hover tooltip per bucket.
 * Labels are thinned automatically so they never collide.
 */
export function ColumnChart({
  buckets,
  series,
  stacked = false,
  height = 260,
  format = (value: number) => value.toLocaleString(),
  empty = "No data in this range.",
}: {
  buckets: ChartBucket[];
  series: ChartSeries[];
  stacked?: boolean;
  height?: number;
  format?: (value: number) => string;
  empty?: string;
}) {
  const theme = useTheme();
  const [hover, setHover] = useState<number | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [measured, setMeasured] = useState(760);
  useEffect(() => {
    const element = frameRef.current;
    if (!element) {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) {
        setMeasured(next);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  });
  const hasData = buckets.some((bucket) => series.some((item) => (bucket.values[item.key] ?? 0) > 0));
  if (buckets.length === 0 || !hasData) {
    return (
      <Box sx={{ py: 6, textAlign: "center" }}>
        <Typography variant="body2" color="text.secondary">
          {empty}
        </Typography>
      </Box>
    );
  }

  const width = Math.max(320, measured);
  const pad = { top: 12, right: 12, bottom: 30, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const rawMax = Math.max(
    ...buckets.map((bucket) =>
      stacked
        ? series.reduce((sum, item) => sum + (bucket.values[item.key] ?? 0), 0)
        : Math.max(...series.map((item) => bucket.values[item.key] ?? 0)),
    ),
  );
  const max = niceMax(rawMax);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const slot = plotW / buckets.length;
  const groupW = Math.min(slot * 0.72, 56);
  const barW = stacked ? groupW : Math.max(2, (groupW - (series.length - 1) * 2) / series.length);
  // Thin x labels by their real width so they never collide (≈6.5px per character at 11px).
  const longestLabel = Math.max(...buckets.map((bucket) => bucket.label.length), 1);
  const labelEvery = Math.max(1, Math.ceil((longestLabel * 6.5 + 14) / slot));
  const y = (value: number) => pad.top + plotH - (value / max) * plotH;
  const hovered = hover === null ? null : buckets[hover];

  return (
    <Box>
      {series.length > 1 ? <Legend series={series} /> : null}
      <Box ref={frameRef} sx={{ position: "relative" }}>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{ display: "block", width: "100%", height }}
          role="img"
          onMouseLeave={() => setHover(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke={theme.palette.divider}
                strokeDasharray={tick === 0 ? undefined : "3 3"}
              />
              <text
                x={pad.left - 8}
                y={y(tick) + 4}
                textAnchor="end"
                fontSize={11}
                fill={theme.palette.text.secondary}
              >
                {format(tick)}
              </text>
            </g>
          ))}
          {buckets.map((bucket, index) => {
            const x0 = pad.left + slot * index + (slot - groupW) / 2;
            let stackTop = 0;
            return (
              <g key={bucket.key}>
                {hover === index ? (
                  <rect
                    x={pad.left + slot * index}
                    y={pad.top}
                    width={slot}
                    height={plotH}
                    fill={theme.palette.action.hover}
                  />
                ) : null}
                {series.map((item, sIndex) => {
                  const value = bucket.values[item.key] ?? 0;
                  if (value <= 0) {
                    return null;
                  }
                  if (stacked) {
                    const top = stackTop + value;
                    const rect = (
                      <rect
                        key={item.key}
                        x={x0}
                        y={y(top)}
                        width={barW}
                        height={Math.max(0, y(stackTop) - y(top) - (stackTop > 0 ? 1 : 0))}
                        fill={item.color}
                        rx={1.5}
                      />
                    );
                    stackTop = top;
                    return rect;
                  }
                  return (
                    <rect
                      key={item.key}
                      x={x0 + sIndex * (barW + 2)}
                      y={y(value)}
                      width={barW}
                      height={Math.max(0, y(0) - y(value))}
                      fill={item.color}
                      rx={1.5}
                    />
                  );
                })}
                {index % labelEvery === 0 ? (
                  <text
                    x={pad.left + slot * index + slot / 2}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize={11}
                    fill={theme.palette.text.secondary}
                  >
                    {bucket.label}
                  </text>
                ) : null}
                <rect
                  x={pad.left + slot * index}
                  y={pad.top}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHover(index)}
                />
              </g>
            );
          })}
        </svg>
        {hovered && hover !== null ? (
          <Box
            sx={{
              position: "absolute",
              top: 8,
              left: `${Math.min(78, Math.max(2, ((pad.left + slot * hover + slot / 2) / width) * 100))}%`,
              transform: hover > buckets.length / 2 ? "translateX(-105%)" : "translateX(8px)",
              pointerEvents: "none",
              bgcolor: "background.paper",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
              boxShadow: 2,
              px: 1.5,
              py: 1,
              minWidth: 140,
              zIndex: 1,
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 600, display: "block", mb: 0.5 }}>
              {hovered.tooltipLabel ?? hovered.label}
            </Typography>
            {series.map((item) => (
              <Stack key={item.key} direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box sx={{ width: 8, height: 8, borderRadius: "2px", backgroundColor: item.color }} />
                  <Typography variant="caption" color="text.secondary">
                    {item.label}
                  </Typography>
                </Stack>
                <Typography variant="caption" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {format(hovered.values[item.key] ?? 0)}
                </Typography>
              </Stack>
            ))}
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}

export type BarListItem = { key: string; label: string; value: number; caption?: string; color?: string };

/** Ranked horizontal bars with value and share of the total; numbers right-aligned. */
export function BarList({
  items,
  format = (value: number) => value.toLocaleString(),
  showShare = true,
  empty = "Nothing to show.",
}: {
  items: BarListItem[];
  format?: (value: number) => string;
  showShare?: boolean;
  empty?: string;
}) {
  const theme = useTheme();
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(...items.map((item) => item.value), 1);
  if (items.length === 0 || total === 0) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
        {empty}
      </Typography>
    );
  }
  return (
    <Stack spacing={1.25}>
      {items.map((item) => (
        <Box key={item.key} title={item.caption}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
              {item.label}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: "baseline", flexShrink: 0 }}>
              <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                {format(item.value)}
              </Typography>
              {showShare ? (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontVariantNumeric: "tabular-nums", minWidth: 36, textAlign: "right" }}
                >
                  {Math.round((item.value / total) * 100)}%
                </Typography>
              ) : null}
            </Stack>
          </Stack>
          <Box sx={{ mt: 0.5, height: 6, borderRadius: 3, backgroundColor: theme.palette.action.hover }}>
            <Box
              sx={{
                height: "100%",
                width: `${(item.value / max) * 100}%`,
                borderRadius: 3,
                backgroundColor: item.color ?? SERIES_COLORS[0],
              }}
            />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
