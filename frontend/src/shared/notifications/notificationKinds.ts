import {
  Bell,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  FileText,
  Globe,
  Info,
  Mail,
  PlugZap,
  Sheet,
  Sparkles,
  TriangleAlert,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { ColorMode } from "@/ui/theme/tokens";

export type NotificationTone = "critical" | "warning" | "info" | "success";

type KindStyle = { icon: LucideIcon; light: string; dark: string };

/** Icon and hue per notification category (ids from the API's notification categories). */
const kinds: Record<string, KindStyle> = {
  interviews: { icon: CalendarClock, light: "#7c3aed", dark: "#a78bfa" },
  mail: { icon: Mail, light: "#4f46e5", dark: "#818cf8" },
  ai: { icon: Sparkles, light: "#9333ea", dark: "#c084fc" },
  // "jobright" is the API id of the Job fetch category (expired jobright session, failed feed runs).
  jobright: { icon: Globe, light: "#0284c7", dark: "#38bdf8" },
  automation: { icon: Workflow, light: "#4338ca", dark: "#a5b4fc" },
  resume: { icon: FileText, light: "#0f766e", dark: "#5eead4" },
  integrations: { icon: PlugZap, light: "#0369a1", dark: "#7dd3fc" },
  sheets: { icon: Sheet, light: "#15803d", dark: "#4ade80" },
};

const fallback: KindStyle = { icon: Bell, light: "#4f46e5", dark: "#818cf8" };

const toneColor: Record<Exclude<NotificationTone, "info">, { light: string; dark: string }> = {
  critical: { light: "#dc2626", dark: "#f87171" },
  warning: { light: "#d97706", dark: "#fbbf24" },
  success: { light: "#16a34a", dark: "#4ade80" },
};

export const toneIcon: Record<NotificationTone, LucideIcon> = {
  critical: CircleAlert,
  warning: TriangleAlert,
  info: Info,
  success: CircleCheck,
};

export function kindIcon(category: string): LucideIcon {
  return (kinds[category] ?? fallback).icon;
}

/** Circle tint: problems use the status color, everything else the kind's hue. */
export function kindColor(category: string, tone: NotificationTone, mode: ColorMode): string {
  if (tone === "critical" || tone === "warning") {
    return toneColor[tone][mode];
  }
  const style = kinds[category] ?? fallback;
  return style[mode];
}

export const toneLabel: Record<NotificationTone, string> = {
  critical: "Needs fixing",
  warning: "Needs attention",
  info: "For your information",
  success: "Done",
};
