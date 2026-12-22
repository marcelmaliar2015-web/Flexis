import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import Tooltip from "@mui/material/Tooltip";
import type { KeyboardEvent, ReactNode } from "react";
import { useChartColors } from "@/ui/charts";
import { cssTransition, reducedMotionQuery } from "@/ui/motion";

/**
 * Sequential indigo ramp per mode (one hue, lightness carries the value). Light: pale → deep;
 * dark: deep → light, so "more" always reads as more contrast against the card.
 */
const ramps = {
  light: ["#e0e7ff", "#c7d2fe", "#a5b4fc", "#818cf8", "#6366f1", "#4f46e5", "#4338ca", "#3730a3"],
  dark: ["#26285a", "#312e81", "#3730a3", "#4338ca", "#4f46e5", "#6366f1", "#818cf8", "#a5b4fc"],
} as const;

export type InsightRamp = {
  /** Default bar. */
  bar: string;
  /** Hovered / focused bar. */
  hover: string;
  /** Bars outside the current selection. */
  muted: string;
  /** Heatmap steps, fewer → more. */
  steps: readonly string[];
  /** Empty heatmap cell. */
  empty: string;
  /** Text color that stays readable on a given heatmap step. */
  ink: (stepIndex: number) => string;
};

export function useInsightRamp(): InsightRamp {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const ramp = dark ? ramps.dark : ramps.light;
  const steps = dark ? ramp.slice(1, 7) : ramp.slice(1, 8).filter((_, index) => index !== 2);
  return {
    bar: dark ? "#818cf8" : "#4f46e5",
    hover: dark ? "#a5b4fc" : "#3730a3",
    muted: dark ? "rgba(129,140,248,0.3)" : "#c7d2fe",
    steps,
    empty: dark ? "rgba(163,168,195,0.08)" : "#f1f2f7",
    ink: (index) => (dark ? (index >= steps.length - 1 ? "#14152b" : "#eef0ff") : index >= 2 ? "#ffffff" : "#1e1b4b"),
  };
}

/** Largest value rounded up to a tidy axis top (1, 2, 2.5, 5 × 10^n). */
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

function tickText(value: number): string {
  if (value >= 10_000) return `${Math.round(value / 1000)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * Single-series column chart: bars at most 24px with rounded data ends and 2px gaps, hairline grid,
 * a hover band and tooltip on a full-height hit target. Clicking (or Enter on) a bar selects it.
 */
export function BarChart({ data, height = 200, onSelect, ariaLabel, maxTicks = 12 }: BarChartProps) {
  const colors = useChartColors();
  const ramp = useInsightRamp();
  const max = niceMax(Math.max(0, ...data.map((item) => item.value)));
  const tickEvery = Math.max(1, Math.ceil(data.length / maxTicks));
  const anySelected = data.some((item) => item.selected);
  const gridValues = [max, max / 2, 0];
  const total = data.reduce((sum, item) => sum + item.value, 0);

  function onKey(event: KeyboardEvent<HTMLDivElement>, key: string) {
    if (onSelect && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      onSelect(key);
    }
  }

  return (
    <Box role="group" aria-label={`${ariaLabel}: ${total} in total`} sx={{ display: "flex", gap: 1, width: "100%" }}>
      <Box
        aria-hidden
        sx={{ height, display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-end", minWidth: 24 }}
      >
        {gridValues.map((value) => (
          <Box
            key={value}
            component="span"
            sx={{ fontSize: 11, lineHeight: 1, color: colors.chrome.tick, fontVariantNumeric: "tabular-nums", transform: "translateY(-3px)" }}
          >
            {tickText(value)}
          </Box>
        ))}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ position: "relative", height }}>
          {gridValues.map((value) => (
            <Box
              key={value}
              aria-hidden
              sx={{
                position: "absolute",
                left: 0,
                right: 0,
                top: `${(1 - value / max) * 100}%`,
                borderTop: `1px solid ${value === 0 ? colors.chrome.axis : colors.chrome.grid}`,
              }}
            />
          ))}
          <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "stretch", gap: "2px" }}>
            {data.map((item) => {
              const pct = max === 0 ? 0 : (item.value / max) * 100;
              const dim = anySelected && !item.selected;
              return (
                <Tooltip key={item.key} title={item.tooltip} placement="top" disableInteractive>
                  <Box
                    role={onSelect ? "button" : undefined}
                    tabIndex={onSelect ? 0 : undefined}
                    aria-pressed={onSelect ? Boolean(item.selected) : undefined}
                    aria-label={`${item.axisLabel || item.key}: ${item.value}`}
                    onClick={onSelect ? () => onSelect(item.key) : undefined}
                    onKeyDown={(event) => onKey(event, item.key)}
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "flex-end",
                      borderRadius: "4px",
                      cursor: onSelect ? "pointer" : "default",
                      transition: cssTransition("fast", "background-color"),
                      "&:hover": { backgroundColor: colors.chrome.hover },
                      "&:hover .bar, &:focus-visible .bar": { backgroundColor: ramp.hover },
                      "&:focus-visible": { outline: `2px solid ${ramp.bar}`, outlineOffset: 1 },
                    }}
                  >
                    <Box
                      className="bar"
                      sx={{
                        width: "100%",
                        maxWidth: 24,
                        mx: "auto",
                        height: item.value > 0 ? `max(${pct}%, 2px)` : 0,
                        backgroundColor: dim ? ramp.muted : ramp.bar,
                        borderRadius: "4px 4px 0 0",
                        transition: "height 260ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms ease",
                        [reducedMotionQuery]: { transition: "none" },
                      }}
                    />
                  </Box>
                </Tooltip>
              );
            })}
          </Box>
        </Box>
        <Box aria-hidden sx={{ display: "flex", gap: "2px", mt: 0.75 }}>
          {data.map((item, index) => (
            <Box key={item.key} sx={{ flex: 1, minWidth: 0, textAlign: "center", overflow: "visible", whiteSpace: "nowrap" }}>
              {index % tickEvery === 0 && item.axisLabel ? (
                <Box component="span" sx={{ fontSize: 11, color: colors.chrome.tick }}>
                  {item.axisLabel}
                </Box>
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

/** Label × period grid in one sequential hue: stronger = more mail. Counts print in filled cells when they fit. */
export function LabelHeatmap({ rows, columns, value, onSelectRow, onSelectCell, selectedRow }: HeatmapProps) {
  const ramp = useInsightRamp();
  const colors = useChartColors();
  const max = Math.max(0, ...rows.flatMap((row) => columns.map((column) => value(row.key, column.key))));
  const tickEvery = Math.max(1, Math.ceil(columns.length / 16));
  const stepOf = (count: number) => Math.min(ramp.steps.length - 1, Math.floor((count / max) * ramp.steps.length));

  return (
    <Box>
      <Box sx={{ overflowX: "auto", pb: 0.5 }}>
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
            <Box
              key={column.key}
              component="span"
              aria-hidden
              sx={{ fontSize: 10.5, color: colors.chrome.tick, textAlign: "center", whiteSpace: "nowrap", overflow: "visible", pb: 0.5 }}
            >
              {index % tickEvery === 0 ? column.label : ""}
            </Box>
          ))}
          <Box component="span" sx={{ fontSize: 10.5, color: colors.chrome.tick, textAlign: "right", pb: 0.5 }}>
            Total
          </Box>
          {rows.map((row) => {
            const selected = selectedRow === row.key;
            return (
              <Box key={row.key} sx={{ display: "contents" }}>
                <Box
                  component={onSelectRow ? "button" : "span"}
                  type={onSelectRow ? "button" : undefined}
                  aria-pressed={onSelectRow ? selected : undefined}
                  onClick={onSelectRow ? () => onSelectRow(row.key) : undefined}
                  sx={{
                    all: "unset",
                    boxSizing: "border-box",
                    pr: 1,
                    py: 0.25,
                    borderRadius: "6px",
                    fontSize: 13.5,
                    cursor: onSelectRow ? "pointer" : "default",
                    fontWeight: selected ? 650 : 450,
                    color: row.total === 0 ? "text.disabled" : selected ? "primary.main" : "text.primary",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    "&:hover": onSelectRow ? { color: "primary.main" } : undefined,
                    "&:focus-visible": { outline: `2px solid ${ramp.bar}`, outlineOffset: 1 },
                  }}
                >
                  {row.label}
                </Box>
                {columns.map((column) => {
                  const count = value(row.key, column.key);
                  const step = count > 0 && max > 0 ? stepOf(count) : -1;
                  const clickable = Boolean(onSelectCell) && count > 0;
                  return (
                    <Tooltip
                      key={column.key}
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
                        role={clickable ? "button" : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        aria-label={`${row.label}, ${column.title}: ${count}`}
                        onClick={clickable ? () => onSelectCell!(row.key, column.key) : undefined}
                        onKeyDown={(event) => {
                          if (clickable && (event.key === "Enter" || event.key === " ")) {
                            event.preventDefault();
                            onSelectCell!(row.key, column.key);
                          }
                        }}
                        sx={{
                          height: 26,
                          borderRadius: "4px",
                          backgroundColor: step >= 0 ? ramp.steps[step] : ramp.empty,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: clickable ? "pointer" : "default",
                          boxShadow: selected ? `inset 0 0 0 1px ${ramp.bar}` : "none",
                          transition: cssTransition("fast", "box-shadow"),
                          "&:hover": clickable ? { boxShadow: `inset 0 0 0 2px ${ramp.hover}` } : undefined,
                          "&:focus-visible": { outline: `2px solid ${ramp.bar}`, outlineOffset: 1 },
                        }}
                      >
                        {count > 0 && columns.length <= 40 ? (
                          <Box component="span" sx={{ fontSize: 10.5, fontWeight: 650, color: ramp.ink(step), fontVariantNumeric: "tabular-nums" }}>
                            {count}
                          </Box>
                        ) : null}
                      </Box>
                    </Tooltip>
                  );
                })}
                <Box
                  component="span"
                  sx={{ fontSize: 13.5, textAlign: "right", fontWeight: 650, fontVariantNumeric: "tabular-nums", color: row.total === 0 ? "text.disabled" : "text.primary" }}
                >
                  {row.total}
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>
      <Box aria-hidden sx={{ display: "flex", gap: 0.75, alignItems: "center", mt: 1.5 }}>
        <Box component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
          Fewer
        </Box>
        {ramp.steps.map((color) => (
          <Box key={color} sx={{ width: 18, height: 10, borderRadius: "2px", backgroundColor: color }} />
        ))}
        <Box component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
          More
        </Box>
      </Box>
    </Box>
  );
}
