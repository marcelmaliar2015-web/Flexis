/**
 * Chart colors (ADR 062 + dataviz checks). Categorical slots in a fixed order, never cycled:
 * indigo, amber, sky, violet, green. Validated per mode (lightness band, chroma, CVD separation ≥ 8 ΔE on
 * adjacent pairs, contrast vs the card surface). Light: sky sits under 3:1 on white, so every chart ships a
 * legend / tooltip and a table or labels (relief). A 6th series folds into "Other" (neutral gray).
 */
import { useTheme } from "@mui/material/styles";
import { statusColors, type StatusTone } from "@/ui/status";
import type { ColorMode } from "@/ui/theme/tokens";

export const chartSlots: Record<ColorMode, string[]> = {
  light: ["#4f46e5", "#d97706", "#0ea5e9", "#7c3aed", "#16a34a"],
  dark: ["#818cf8", "#d97706", "#0ea5e9", "#8b5cf6", "#16a34a"],
};

/** "Other" / context gray — never a series slot. */
export const chartOther: Record<ColorMode, string> = { light: "#a3a8bd", dark: "#5d627f" };

export type ChartChrome = {
  /** Hairline grid. */
  grid: string;
  /** Baseline / axis. */
  axis: string;
  /** Tick and axis label text. */
  tick: string;
  /** Hover band behind a bucket. */
  hover: string;
  /** Empty track for bar lists and meters. */
  track: string;
  /** Surface color, used for the 2px gaps between touching marks. */
  surface: string;
};

export type ChartColors = {
  mode: ColorMode;
  /** Categorical slot by index (fixed order). Index ≥ 5 returns the "Other" gray. */
  slot: (index: number) => string;
  other: string;
  /** Status tone solid (for status-coded charts such as run outcomes). */
  tone: (tone: StatusTone) => string;
  chrome: ChartChrome;
};

export function useChartColors(): ChartColors {
  const theme = useTheme();
  const mode = theme.palette.mode as ColorMode;
  const slots = chartSlots[mode];
  const dark = mode === "dark";
  return {
    mode,
    slot: (index: number) => slots[index] ?? chartOther[mode],
    other: chartOther[mode],
    tone: (tone: StatusTone) => statusColors(tone, mode).solid,
    chrome: {
      grid: dark ? "rgba(163,168,195,0.12)" : "#eceef4",
      axis: dark ? "rgba(163,168,195,0.32)" : "#d5d8e5",
      tick: theme.palette.text.secondary,
      hover: dark ? "rgba(129,140,248,0.08)" : "rgba(79,70,229,0.05)",
      track: dark ? "rgba(163,168,195,0.12)" : "#eef0f5",
      surface: theme.palette.background.paper,
    },
  };
}
