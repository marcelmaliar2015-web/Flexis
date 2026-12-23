import { alpha, lighten } from "@mui/material/styles";
import type { CalendarColorBy, CalendarTheme } from "@/shared/types/calendar";
import type { ColorMode } from "@/ui/theme/tokens";
import type { CalendarEvent, EventState } from "@/features/calendar/calendarModel";

type ThemeDefinition = {
  label: string;
  description: string;
  /** Today ring, now line, selection. */
  accent: string;
  status: Record<EventState, string>;
  /** Profile / company colors. */
  categorical: string[];
  /** How much to lighten solids on dark backgrounds. */
  darkLift: number;
};

export const calendarThemes: Record<CalendarTheme, ThemeDefinition> = {
  aurora: {
    label: "Aurora",
    description: "Indigo and violet, the Flexis look.",
    accent: "#6366f1",
    status: { upcoming: "#6366f1", "needs-outcome": "#f59e0b", finished: "#10b981", "not-billed": "#06b6d4", cancelled: "#94a3b8", tentative: "#a855f7" },
    categorical: ["#6366f1", "#8b5cf6", "#ec4899", "#14b8a6", "#0ea5e9", "#f59e0b", "#22c55e", "#f43f5e"],
    darkLift: 0.18,
  },
  ocean: {
    label: "Ocean",
    description: "Calm blues and teals.",
    accent: "#0284c7",
    status: { upcoming: "#0284c7", "needs-outcome": "#f97316", finished: "#0d9488", "not-billed": "#8b5cf6", cancelled: "#94a3b8", tentative: "#6366f1" },
    categorical: ["#0284c7", "#0891b2", "#0d9488", "#2563eb", "#4f46e5", "#0ea5e9", "#14b8a6", "#3b82f6"],
    darkLift: 0.22,
  },
  graphite: {
    label: "Graphite",
    description: "Quiet neutrals, color only where it matters.",
    accent: "#475569",
    status: { upcoming: "#475569", "needs-outcome": "#d97706", finished: "#15803d", "not-billed": "#0e7490", cancelled: "#a1a1aa", tentative: "#64748b" },
    categorical: ["#334155", "#52525b", "#57534e", "#475569", "#3f3f46", "#64748b", "#78716c", "#71717a"],
    darkLift: 0.45,
  },
  sunset: {
    label: "Sunset",
    description: "Warm corals, oranges and magentas.",
    accent: "#f43f5e",
    status: { upcoming: "#f97316", "needs-outcome": "#e11d48", finished: "#a855f7", "not-billed": "#14b8a6", cancelled: "#a8a29e", tentative: "#f59e0b" },
    categorical: ["#f97316", "#f43f5e", "#ec4899", "#a855f7", "#f59e0b", "#ef4444", "#d946ef", "#fb923c"],
    darkLift: 0.15,
  },
  forest: {
    label: "Forest",
    description: "Greens and earthy golds.",
    accent: "#16a34a",
    status: { upcoming: "#16a34a", "needs-outcome": "#ca8a04", finished: "#0f766e", "not-billed": "#0891b2", cancelled: "#a8a29e", tentative: "#65a30d" },
    categorical: ["#16a34a", "#0d9488", "#65a30d", "#ca8a04", "#059669", "#4d7c0f", "#0f766e", "#84cc16"],
    darkLift: 0.2,
  },
};

export const calendarThemeIds = Object.keys(calendarThemes) as CalendarTheme[];

export type EventColors = {
  /** Accent bar, dots. */
  solid: string;
  /** Block fill. */
  bg: string;
  bgHover: string;
  border: string;
  /** Glow for "starting soon". */
  glow: string;
};

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index++) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

export function accentColor(theme: CalendarTheme, mode: ColorMode): string {
  const definition = calendarThemes[theme] ?? calendarThemes.aurora;
  return mode === "dark" ? lighten(definition.accent, definition.darkLift) : definition.accent;
}

export function solidColor(base: string, theme: CalendarTheme, mode: ColorMode): string {
  const definition = calendarThemes[theme] ?? calendarThemes.aurora;
  return mode === "dark" ? lighten(base, definition.darkLift) : base;
}

export function colorsFrom(solid: string, mode: ColorMode): EventColors {
  const dark = mode === "dark";
  return {
    solid,
    bg: alpha(solid, dark ? 0.2 : 0.11),
    bgHover: alpha(solid, dark ? 0.28 : 0.17),
    border: alpha(solid, dark ? 0.42 : 0.3),
    glow: alpha(solid, dark ? 0.55 : 0.45),
  };
}

const cache = new Map<string, EventColors>();

/** Colors for an event: by status, or a stable hue per profile / company from the theme's palette. */
export function eventColors(
  event: Pick<CalendarEvent, "state" | "profileId" | "company">,
  colorBy: CalendarColorBy,
  theme: CalendarTheme,
  mode: ColorMode,
): EventColors {
  const definition = calendarThemes[theme] ?? calendarThemes.aurora;
  let base: string;
  if (colorBy === "status" || event.state === "cancelled") {
    base = definition.status[event.state];
  } else {
    const key = colorBy === "profile" ? event.profileId || "none" : (event.company || "none").trim().toLowerCase();
    base = definition.categorical[hash(key) % definition.categorical.length];
  }
  const cacheKey = `${base}|${theme}|${mode}`;
  let colors = cache.get(cacheKey);
  if (!colors) {
    colors = colorsFrom(solidColor(base, theme, mode), mode);
    cache.set(cacheKey, colors);
  }
  return colors;
}

/** Diagonal hatch for tentative (mail suggestion) events. */
export function hatch(color: string, mode: ColorMode): string {
  const stripe = alpha(color, mode === "dark" ? 0.16 : 0.1);
  return `repeating-linear-gradient(135deg, ${stripe} 0 6px, transparent 6px 12px)`;
}
