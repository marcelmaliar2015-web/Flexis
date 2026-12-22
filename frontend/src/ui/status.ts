/**
 * Status palette (ADR 062): one mapping used by every chip, row marker and chart.
 * Applied = indigo, Interview/Schedule = violet, Availability = sky, Offer = green, Rejected = red,
 * Invalid/Archived = gray, Need action = amber.
 */
import type { ColorMode } from "@/ui/theme/tokens";

export type StatusTone = "indigo" | "violet" | "sky" | "green" | "red" | "gray" | "amber";

export type StatusColors = {
  /** Text / icon color on the soft background. */
  fg: string;
  /** Soft chip background. */
  bg: string;
  /** Border for the chip. */
  border: string;
  /** Solid color for dots, row markers and chart series. */
  solid: string;
};

export const statusTones: Record<StatusTone, Record<ColorMode, StatusColors>> = {
  indigo: {
    light: { fg: "#4338ca", bg: "#eef0ff", border: "#d9dcfc", solid: "#4f46e5" },
    dark: { fg: "#c7d2fe", bg: "rgba(129, 140, 248, 0.16)", border: "rgba(129, 140, 248, 0.32)", solid: "#818cf8" },
  },
  violet: {
    light: { fg: "#6d28d9", bg: "#f4effe", border: "#e4d8fc", solid: "#7c3aed" },
    dark: { fg: "#ddd6fe", bg: "rgba(167, 139, 250, 0.16)", border: "rgba(167, 139, 250, 0.32)", solid: "#a78bfa" },
  },
  sky: {
    light: { fg: "#0369a1", bg: "#e9f6fd", border: "#cbe9f9", solid: "#0ea5e9" },
    dark: { fg: "#bae6fd", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.3)", solid: "#38bdf8" },
  },
  green: {
    light: { fg: "#15803d", bg: "#eaf7ee", border: "#cdebd6", solid: "#16a34a" },
    dark: { fg: "#bbf7d0", bg: "rgba(74, 222, 128, 0.13)", border: "rgba(74, 222, 128, 0.28)", solid: "#4ade80" },
  },
  red: {
    light: { fg: "#b91c1c", bg: "#fdeeee", border: "#f8d4d4", solid: "#dc2626" },
    dark: { fg: "#fecaca", bg: "rgba(248, 113, 113, 0.14)", border: "rgba(248, 113, 113, 0.3)", solid: "#f87171" },
  },
  gray: {
    light: { fg: "#4b5068", bg: "#f1f2f6", border: "#e2e4ec", solid: "#8b90a7" },
    dark: { fg: "#c9ccdd", bg: "rgba(163, 168, 195, 0.12)", border: "rgba(163, 168, 195, 0.24)", solid: "#7a7f9c" },
  },
  amber: {
    light: { fg: "#b45309", bg: "#fdf4e6", border: "#f7e0bd", solid: "#d97706" },
    dark: { fg: "#fde68a", bg: "rgba(251, 191, 36, 0.13)", border: "rgba(251, 191, 36, 0.28)", solid: "#fbbf24" },
  },
};

/** Known job / mail statuses → tone. Anything else falls back to gray. */
const statusToneMap: Record<string, StatusTone> = {
  applied: "indigo",
  interview: "violet",
  schedule: "violet",
  scheduled: "violet",
  availability: "sky",
  offer: "green",
  rejected: "red",
  rejection: "red",
  invalid: "gray",
  archived: "gray",
  "need action": "amber",
  needaction: "amber",
  "need-action": "amber",
};

export function statusTone(status: string): StatusTone {
  return statusToneMap[status.trim().toLowerCase()] ?? "gray";
}

export function statusColors(status: string | StatusTone, mode: ColorMode): StatusColors {
  const tone = (status in statusTones ? status : statusTone(status)) as StatusTone;
  return statusTones[tone][mode];
}

/** Chart series order with good CVD separation (indigo, amber, sky, violet, green, red, gray). */
export const statusChartOrder: StatusTone[] = ["indigo", "amber", "sky", "violet", "green", "red", "gray"];
