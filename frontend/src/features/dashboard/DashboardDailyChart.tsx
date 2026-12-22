import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useState } from "react";
import { formatCount, type DayPoint } from "@/features/dashboard/dashboardStats";

const SERIES = [
  { key: "added", label: "Rows added", color: "#257de0" },
  { key: "applied", label: "Marked Applied", color: "#f47230" },
] as const;

const WIDTH = 720;
const HEIGHT = 240;
const PAD = { top: 12, right: 8, bottom: 30, left: 36 };

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((candidate) => candidate * 4 >= value) ?? magnitude * 10;
  return step * 4;
}

/** Grouped bars per day: rows added to the profile sheet and rows first marked Applied. One axis (counts). */
export function DashboardDailyChart({ days }: { days: DayPoint[] }) {
  const theme = useTheme();
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...days.flatMap((day) => [day.added, day.applied]), 0));
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(days.length, 1);
  const barW = Math.min(14, (slot - 10) / 2);
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const y = (value: number) => PAD.top + plotH - (value / max) * plotH;
  const hovered = hover === null ? null : days[hover];
  const grid = theme.palette.divider;
  const muted = theme.palette.text.secondary;

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={2.5} sx={{ flexWrap: "wrap" }} role="list" aria-label="Legend">
        {SERIES.map((series) => (
          <Stack key={series.key} direction="row" spacing={0.75} sx={{ alignItems: "center" }} role="listitem">
            <Box sx={{ width: 10, height: 10, borderRadius: "2px", backgroundColor: series.color }} />
            <Typography variant="caption" color="text.secondary">
              {series.label}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <Box sx={{ position: "relative", width: "100%" }}>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          width="100%"
          role="img"
          aria-label="Rows added and marked Applied per day, last 14 days"
          style={{ display: "block", height: "auto" }}
          onMouseLeave={() => setHover(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} stroke={grid} strokeWidth={1} />
              <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11} fill={muted}>
                {formatCount(tick)}
              </text>
            </g>
          ))}
          {days.map((day, index) => {
            const x0 = PAD.left + index * slot + slot / 2 - barW - 1;
            const isToday = index === days.length - 1;
            return (
              <g key={day.key}>
                {hover === index ? (
                  <rect x={PAD.left + index * slot} y={PAD.top} width={slot} height={plotH} fill={theme.palette.action.hover} />
                ) : null}
                {SERIES.map((series, seriesIndex) => {
                  const value = day[series.key];
                  const top = y(value);
                  const height = Math.max(PAD.top + plotH - top, value > 0 ? 2 : 0);
                  const x = x0 + seriesIndex * (barW + 2);
                  const base = PAD.top + plotH;
                  const corner = Math.min(3, height);
                  return height > 0 ? (
                    <g key={series.key} fill={series.color}>
                      <rect x={x} y={base - height} width={barW} height={height} rx={corner} />
                      <rect x={x} y={base - corner} width={barW} height={corner} />
                    </g>
                  ) : null;
                })}
                <text
                  x={PAD.left + index * slot + slot / 2}
                  y={HEIGHT - 10}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={isToday ? 600 : 400}
                  fill={isToday ? theme.palette.text.primary : muted}
                >
                  {index % 2 === days.length % 2 || isToday ? (isToday ? "Today" : day.label) : ""}
                </text>
                <rect
                  x={PAD.left + index * slot}
                  y={0}
                  width={slot}
                  height={HEIGHT}
                  fill="transparent"
                  onMouseEnter={() => setHover(index)}
                  onFocus={() => setHover(index)}
                  tabIndex={0}
                  aria-label={`${day.weekday} ${day.label}: ${day.added} added, ${day.applied} marked Applied`}
                />
              </g>
            );
          })}
          <line x1={PAD.left} x2={WIDTH - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke={muted} strokeWidth={1} />
        </svg>
        {hovered && hover !== null ? (
          <Box
            sx={{
              position: "absolute",
              top: 4,
              left: `${((PAD.left + hover * slot + slot / 2) / WIDTH) * 100}%`,
              transform: hover > days.length / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)",
              pointerEvents: "none",
              backgroundColor: "background.paper",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
              boxShadow: 2,
              px: 1.5,
              py: 1,
              minWidth: 150,
              zIndex: 1,
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 600, display: "block", mb: 0.5 }}>
              {hovered.weekday}, {hovered.label}
            </Typography>
            {SERIES.map((series) => (
              <Stack key={series.key} direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box sx={{ width: 8, height: 8, borderRadius: "2px", backgroundColor: series.color }} />
                  <Typography variant="caption" color="text.secondary">
                    {series.label}
                  </Typography>
                </Stack>
                <Typography variant="caption" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                  {formatCount(hovered[series.key])}
                </Typography>
              </Stack>
            ))}
          </Box>
        ) : null}
      </Box>
    </Stack>
  );
}
