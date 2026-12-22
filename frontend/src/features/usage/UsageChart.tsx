import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useEffect, useMemo, useRef, useState } from "react";
import { featureColor } from "@/features/usage/usageUi";
import { formatTokens, formatUsd, usageFeatureLabels } from "@/shared/api/usage";
import type { UsageBucket, UsageGranularity } from "@/shared/types/usage";

const HEIGHT = 260;
const PAD = { top: 16, right: 12, bottom: 34, left: 64 };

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

/** Cost per bucket, stacked by feature, with a hover readout. */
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
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(900);
  const frame = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);
  const colorFor = featureColor;

  const max = useMemo(() => niceMax(Math.max(0, ...series.map((bucket) => bucket.costUsd))), [series]);
  const innerWidth = Math.max(10, width - PAD.left - PAD.right);
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const slot = series.length > 0 ? innerWidth / series.length : innerWidth;
  const barWidth = Math.max(1, Math.min(40, slot * 0.7));
  const labelEvery = Math.max(1, Math.ceil(series.length / Math.max(1, Math.floor(innerWidth / 70))));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((step) => step * max);
  const active = hover !== null ? series[hover] : null;

  return (
    <Stack spacing={1}>
      <Box
        ref={frame}
        sx={{ position: "relative", width: "100%", height: HEIGHT }}
        onMouseLeave={() => setHover(null)}
      >
        <svg width="100%" height={HEIGHT} role="img" aria-label="Cost over time">
          {ticks.map((tick) => {
            const y = PAD.top + innerHeight - (tick / max) * innerHeight;
            return (
              <g key={tick}>
                <line x1={PAD.left} x2={PAD.left + innerWidth} y1={y} y2={y} stroke={theme.palette.divider} />
                <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize={11} fill={theme.palette.text.secondary}>
                  {formatUsd(tick)}
                </text>
              </g>
            );
          })}
          {series.map((bucket, index) => {
            const x = PAD.left + index * slot + (slot - barWidth) / 2;
            let y = PAD.top + innerHeight;
            return (
              <g key={bucket.start} onMouseEnter={() => setHover(index)}>
                <rect x={PAD.left + index * slot} y={PAD.top} width={slot} height={innerHeight} fill="transparent" />
                {hover === index ? (
                  <rect x={PAD.left + index * slot} y={PAD.top} width={slot} height={innerHeight} fill={theme.palette.action.hover} />
                ) : null}
                {features.map((feature) => {
                  const value = bucket.costByFeature[feature] ?? 0;
                  if (value <= 0) return null;
                  const height = Math.max(1, (value / max) * innerHeight);
                  y -= height;
                  // 2px surface gap between stacked segments.
                  return (
                    <rect
                      key={feature}
                      x={x}
                      y={y}
                      width={barWidth}
                      height={Math.max(1, height - (y + height < PAD.top + innerHeight ? 2 : 0))}
                      fill={colorFor(feature)}
                      rx={Math.min(2, barWidth / 4)}
                    />
                  );
                })}
                {index % labelEvery === 0 ? (
                  <text
                    x={PAD.left + index * slot + slot / 2}
                    y={HEIGHT - 12}
                    textAnchor="middle"
                    fontSize={11}
                    fill={theme.palette.text.secondary}
                  >
                    {bucketLabel(bucket.start, unit)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        {active ? (
          <Box
            sx={{
              position: "absolute",
              top: 4,
              left: Math.min(Math.max(PAD.left, PAD.left + (hover ?? 0) * slot + slot + 8), width - 230),
              width: 220,
              pointerEvents: "none",
              bgcolor: "background.paper",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
              boxShadow: 2,
              p: 1.25,
            }}
          >
            <Typography variant="subtitle2">{bucketLabel(active.start, unit, true)}</Typography>
            <Typography variant="body2">
              {formatUsd(active.costUsd)} · {active.calls.toLocaleString()} request{active.calls === 1 ? "" : "s"}
            </Typography>
            <Typography variant="caption" color="text.secondary" component="div">
              {formatTokens(active.inputTokens)} in / {formatTokens(active.outputTokens)} out tokens
            </Typography>
            {features
              .filter((feature) => (active.costByFeature[feature] ?? 0) > 0)
              .map((feature) => (
                <Stack key={feature} direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Box sx={{ width: 8, height: 8, borderRadius: "2px", bgcolor: colorFor(feature) }} />
                  <Typography variant="caption">
                    {usageFeatureLabels[feature] ?? feature}: {formatUsd(active.costByFeature[feature])}
                  </Typography>
                </Stack>
              ))}
          </Box>
        ) : null}
      </Box>
      {features.length < 2 ? null : (
      <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap", pl: `${PAD.left}px` }}>
        {features.map((feature) => (
          <Stack key={feature} direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
            <Box sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: colorFor(feature) }} />
            <Typography variant="caption">{usageFeatureLabels[feature] ?? feature}</Typography>
          </Stack>
        ))}
      </Stack>
      )}
    </Stack>
  );
}
