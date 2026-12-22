// Label kinds: one color and icon per Mail Check label, used by badges, the Activity timeline and popups.
// Colors follow the ADR 062 status palette (Schedule / Interview = violet, Availability = sky, Need action = amber).

import {
  CalendarClock20Regular,
  CalendarPerson20Regular,
  Flag20Regular,
  Important20Regular,
  Mail20Regular,
  News20Regular,
  PeopleChat20Regular,
  PersonAvailable20Regular,
  Receipt20Regular,
  Trophy20Regular,
  DismissCircle20Regular,
  Info20Regular,
  Briefcase20Regular,
  type FluentIcon,
} from "@fluentui/react-icons";
import { useIsDark } from "../theme/mode";

export interface LabelColor {
  /** Tinted background (badges, icon circles). */
  bg: string;
  /** Text / icon color on that background. */
  fg: string;
  /** Solid accent (dots, bars). */
  solid: string;
}

type Hue = "indigo" | "violet" | "sky" | "amber" | "green" | "red" | "slate" | "pink" | "teal" | "orange";

const HUES: Record<Hue, { light: LabelColor; dark: LabelColor }> = {
  indigo: { light: { bg: "#e0e7ff", fg: "#4338ca", solid: "#4f46e5" }, dark: { bg: "rgba(129,140,248,.18)", fg: "#a5b4fc", solid: "#818cf8" } },
  violet: { light: { bg: "#ede9fe", fg: "#6d28d9", solid: "#7c3aed" }, dark: { bg: "rgba(167,139,250,.18)", fg: "#c4b5fd", solid: "#a78bfa" } },
  sky: { light: { bg: "#e0f2fe", fg: "#0369a1", solid: "#0ea5e9" }, dark: { bg: "rgba(56,189,248,.16)", fg: "#7dd3fc", solid: "#38bdf8" } },
  amber: { light: { bg: "#fef3c7", fg: "#b45309", solid: "#f59e0b" }, dark: { bg: "rgba(251,191,36,.16)", fg: "#fcd34d", solid: "#fbbf24" } },
  green: { light: { bg: "#dcfce7", fg: "#15803d", solid: "#16a34a" }, dark: { bg: "rgba(74,222,128,.15)", fg: "#86efac", solid: "#4ade80" } },
  red: { light: { bg: "#fee2e2", fg: "#b91c1c", solid: "#dc2626" }, dark: { bg: "rgba(248,113,113,.16)", fg: "#fca5a5", solid: "#f87171" } },
  slate: { light: { bg: "#eef0f5", fg: "#475569", solid: "#64748b" }, dark: { bg: "rgba(148,163,184,.16)", fg: "#cbd5e1", solid: "#94a3b8" } },
  pink: { light: { bg: "#fce7f3", fg: "#be185d", solid: "#db2777" }, dark: { bg: "rgba(244,114,182,.16)", fg: "#f9a8d4", solid: "#f472b6" } },
  teal: { light: { bg: "#ccfbf1", fg: "#0f766e", solid: "#14b8a6" }, dark: { bg: "rgba(45,212,191,.15)", fg: "#5eead4", solid: "#2dd4bf" } },
  orange: { light: { bg: "#ffedd5", fg: "#c2410c", solid: "#f97316" }, dark: { bg: "rgba(251,146,60,.16)", fg: "#fdba74", solid: "#fb923c" } },
};

type IconType = FluentIcon;

const KINDS: Record<string, { hue: Hue; icon: IconType }> = {
  schedule: { hue: "violet", icon: CalendarClock20Regular },
  interview: { hue: "violet", icon: PeopleChat20Regular },
  availability: { hue: "sky", icon: PersonAvailable20Regular },
  meeting: { hue: "indigo", icon: CalendarPerson20Regular },
  "need-action": { hue: "amber", icon: Flag20Regular },
  urgent: { hue: "red", icon: Important20Regular },
  rejected: { hue: "red", icon: DismissCircle20Regular },
  offer: { hue: "green", icon: Trophy20Regular },
  applied: { hue: "indigo", icon: Briefcase20Regular },
  invoice: { hue: "orange", icon: Receipt20Regular },
  newsletter: { hue: "slate", icon: News20Regular },
  fyi: { hue: "slate", icon: Info20Regular },
};

const ROTATION: Hue[] = ["teal", "pink", "orange", "indigo", "green", "sky", "violet"];

function kind(slug: string): { hue: Hue; icon: IconType } {
  const k = KINDS[slug.toLowerCase()];
  if (k) return k;
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { hue: ROTATION[h % ROTATION.length], icon: Mail20Regular };
}

export function labelColor(slug: string, dark: boolean): LabelColor {
  const hue = HUES[kind(slug).hue];
  return dark ? hue.dark : hue.light;
}

export function useLabelColor(slug: string): LabelColor {
  return labelColor(slug, useIsDark());
}

export function LabelIcon({ slug, className }: { slug: string; className?: string }) {
  const Icon = kind(slug).icon;
  return <Icon className={className} />;
}

export function labelDisplayName(slug: string, name?: string | null): string {
  if (name) return name;
  return slug.charAt(0).toUpperCase() + slug.slice(1).replace(/[-_]/g, " ");
}
