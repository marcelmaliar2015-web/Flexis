import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

/** Sequential blue ramp (validated reference palette): light = near zero, dark = most. */
export const ramp = {
  100: "#cce3fd",
  150: "#b6d5f8",
  200: "#9dc8f7",
  250: "#84b9f3",
  300: "#6aabf1",
  400: "#338ced",
  500: "#2370cd",
  600: "#1757ac",
  700: "#0e3d7e",
} as const;

export const barColor = ramp[500];
export const barHover = ramp[700];
export const barMuted = ramp[150];

/** Largest value rounded up to a tidy axis top (1, 2, 5 × 10^n). */
export function niceMax(value: number): number {
  if (value <= 4) {
    return Math.max(1, Math.ceil(value));
  }
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= value) {
      return step * power;
    }
  }
  return 10 * power;
}

export type BarDatum = {
  key: string;
  value: number;
  /** Short axis label; empty to leave the tick out. */
  axisLabel: string;
  tooltip: ReactNode;
  selected?: boolean;
};

type BarChartProps = {
  data: BarDatum[];
  height?: number;
  onSelect?: (key: string) => void;
  ariaLabel: string;
  /** How many x labels at most. */
  maxTicks?: number;
};

/**
 * Single-series bar chart: thin bars with rounded data ends on the baseline, a 2px gap between bars,
 * three recessive gridlines, and a hover tooltip on a full-height hit target. Clicking a bar selects it.
 */
export function BarChart({ data, height = 200, onSelect, ariaLabel, maxTicks = 12 }: BarChartProps) {
  const max = niceMax(Math.max(0, ...data.map((item) => item.value)));
  const tickEvery = Math.max(1, Math.ceil(data.length / maxTicks));
  const anySelected = data.some((item) => item.selected);
  const gridValues = [max, max / 2, 0];

  return (
    <Box role="img" aria-label={ariaLabel} sx={{ display: "flex", gap: 1, width: "100%" }}>
      <Box
        sx={{
          height,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "flex-end",
          pb: 0,
          minWidth: 28,
        }}
      >
        {gridValues.map((value) => (
          <Typography key={value} variant="caption" color="text.secondary" sx={{ lineHeight: 1, transform: "translateY(-2px)" }}>
            {Number.isInteger(value) ? value : value.toFixed(1)}
          </Typography>
        ))}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ position: "relative", height }}>
          {gridValues.map((value) => (
            <Box
              key={value}
              sx={{
                position: "absolute",
                left: 0,
                right: 0,
                top: `${(1 - value / max) * 100}%`,
                borderTop: 1,
                borderColor: value === 0 ? "rgba(14, 39, 68, 0.25)" : "divider",
                borderStyle: value === 0 ? "solid" : "dashed",
              }}
            />
          ))}
          <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "stretch", gap: "2px" }}>
            {data.map((item) => {
              const pct = max === 0 ? 0 : (item.value / max) * 100;
              const dim = anySelected && !item.selected;
              return (
                <Tooltip key={item.key} title={item.tooltip} placement="top" arrow disableInteractive>
                  <Box
                    onClick={onSelect ? () => onSelect(item.key) : undefined}
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "flex-end",
                      cursor: onSelect ? "pointer" : "default",
                      "&:hover .bar": { backgroundColor: barHover },
                    }}
                  >
                    <Box
                      className="bar"
                      sx={{
                        width: "100%",
                        maxWidth: 28,
                        mx: "auto",
                        height: item.value > 0 ? `max(${pct}%, 3px)` : 0,
                        backgroundColor: dim ? barMuted : barColor,
                        borderRadius: "4px 4px 0 0",
                        transition: "height 200ms ease, background-color 120ms ease",
                      }}
                    />
                  </Box>
                </Tooltip>
              );
            })}
          </Box>
        </Box>
        <Box sx={{ display: "flex", gap: "2px", mt: 0.75 }}>
          {data.map((item, index) => (
            <Box key={item.key} sx={{ flex: 1, minWidth: 0, textAlign: "center", overflow: "visible", whiteSpace: "nowrap" }}>
              {index % tickEvery === 0 && item.axisLabel ? (
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
                  {item.axisLabel}
                </Typography>
              ) : null}
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

type HeatmapProps = {
  rows: { key: string; label: string; total: number }[];
  columns: { key: string; label: string; title: string }[];
  value: (rowKey: string, columnKey: string) => number;
  onSelectRow?: (rowKey: string) => void;
  onSelectCell?: (rowKey: string, columnKey: string) => void;
  selectedRow?: string | null;
};

function heatColor(value: number, max: number): string {
  if (value <= 0 || max <= 0) {
    return "rgba(14, 39, 68, 0.04)";
  }
  const steps = [ramp[150], ramp[250], ramp[400], ramp[500], ramp[600], ramp[700]];
  const index = Math.min(steps.length - 1, Math.floor((value / max) * steps.length));
  return steps[index];
}

/** Label × period grid, one sequential hue: darker = more mail. Numbers are printed in each filled cell. */
export function LabelHeatmap({ rows, columns, value, onSelectRow, onSelectCell, selectedRow }: HeatmapProps) {
  const max = Math.max(0, ...rows.flatMap((row) => columns.map((column) => value(row.key, column.key))));
  const tickEvery = Math.max(1, Math.ceil(columns.length / 16));
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: `minmax(120px, 150px) repeat(${columns.length}, minmax(22px, 1fr)) 52px`,
          gap: "2px",
          alignItems: "center",
          minWidth: 150 + columns.length * 24 + 52,
        }}
      >
        <Box />
        {columns.map((column, index) => (
          <Typography
            key={column.key}
            variant="caption"
            color="text.secondary"
            sx={{ fontSize: 10.5, textAlign: "center", whiteSpace: "nowrap", overflow: "visible" }}
          >
            {index % tickEvery === 0 ? column.label : ""}
          </Typography>
        ))}
        <Typography variant="caption" color="text.secondary" sx={{ textAlign: "right", fontSize: 10.5 }}>
          Total
        </Typography>
        {rows.map((row) => (
          <Box key={row.key} sx={{ display: "contents" }}>
            <Typography
              variant="body2"
              onClick={onSelectRow ? () => onSelectRow(row.key) : undefined}
              sx={{
                pr: 1,
                cursor: onSelectRow ? "pointer" : "default",
                fontWeight: selectedRow === row.key ? 700 : 400,
                color: row.total === 0 ? "text.disabled" : "text.primary",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                "&:hover": onSelectRow ? { textDecoration: "underline" } : undefined,
              }}
            >
              {row.label}
            </Typography>
            {columns.map((column) => {
              const count = value(row.key, column.key);
              const strong = max > 0 && count / max > 0.45;
              return (
                <Tooltip
                  key={column.key}
                  arrow
                  disableInteractive
                  title={
                    <span>
                      <b>{row.label}</b> · {column.title}
                      <br />
                      {count} mail{count === 1 ? "" : "s"}
                    </span>
                  }
                >
                  <Box
                    onClick={onSelectCell && count > 0 ? () => onSelectCell(row.key, column.key) : undefined}
                    sx={{
                      height: 26,
                      borderRadius: "4px",
                      backgroundColor: heatColor(count, max),
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: onSelectCell && count > 0 ? "pointer" : "default",
                      outline: selectedRow === row.key ? `1px solid ${ramp[600]}` : "none",
                      "&:hover": count > 0 ? { boxShadow: `inset 0 0 0 2px ${ramp[700]}` } : undefined,
                    }}
                  >
                    {count > 0 && columns.length <= 40 ? (
                      <Typography variant="caption" sx={{ fontSize: 10.5, fontWeight: 600, color: strong ? "#fff" : "#14202E" }}>
                        {count}
                      </Typography>
                    ) : null}
                  </Box>
                </Tooltip>
              );
            })}
            <Typography variant="body2" sx={{ textAlign: "right", fontWeight: 600, color: row.total === 0 ? "text.disabled" : "text.primary" }}>
              {row.total}
            </Typography>
          </Box>
        ))}
      </Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 1.5 }}>
        <Typography variant="caption" color="text.secondary">
          Fewer
        </Typography>
        {[ramp[150], ramp[250], ramp[400], ramp[500], ramp[600], ramp[700]].map((color) => (
          <Box key={color} sx={{ width: 18, height: 10, borderRadius: "2px", backgroundColor: color }} />
        ))}
        <Typography variant="caption" color="text.secondary">
          More
        </Typography>
      </Stack>
    </Box>
  );
}
