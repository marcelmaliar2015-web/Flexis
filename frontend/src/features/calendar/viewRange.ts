import type { CalendarSettings, CalendarView } from "@/shared/types/calendar";
import { addMonths, civilDate, range, startOfMonth, startOfWeek, weekdayOf, ymdOf } from "@/features/calendar/dateMath";

export const viewLabels: Record<CalendarView, string> = {
  month: "Month",
  week: "Week",
  workweek: "Work week",
  day: "Day",
  agenda: "Agenda",
};

export const viewShortcuts: Record<CalendarView, string> = { month: "M", week: "W", workweek: "X", day: "D", agenda: "A" };

type RangeSettings = Pick<CalendarSettings, "weekStartsOn" | "showWeekends" | "workingDays" | "agendaDays">;

const isWeekend = (day: number) => {
  const weekday = weekdayOf(day);
  return weekday === 0 || weekday === 6;
};

export function workingDaysOrDefault(workingDays: number[]): number[] {
  const valid = workingDays.filter((day) => day >= 0 && day <= 6);
  return valid.length > 0 ? valid : [1, 2, 3, 4, 5];
}

export type ViewRange = {
  /** Days shown (columns for week views, cells for month). */
  days: number[];
  /** First and last day covered (inclusive), for event filtering. */
  first: number;
  last: number;
  /** Month view: columns per row. */
  columns: number;
};

export function viewRange(view: CalendarView, anchor: number, settings: RangeSettings): ViewRange {
  switch (view) {
    case "month": {
      const first = startOfWeek(startOfMonth(anchor), settings.weekStartsOn);
      const all = range(first, first + 41);
      const days = settings.showWeekends ? all : all.filter((day) => !isWeekend(day));
      return { days, first, last: first + 41, columns: settings.showWeekends ? 7 : 5 };
    }
    case "week":
    case "workweek": {
      const first = startOfWeek(anchor, settings.weekStartsOn);
      const all = range(first, first + 6);
      const working = new Set(workingDaysOrDefault(settings.workingDays));
      const days = view === "workweek" ? all.filter((day) => working.has(weekdayOf(day))) : settings.showWeekends ? all : all.filter((day) => !isWeekend(day));
      const shown = days.length > 0 ? days : all;
      return { days: shown, first: shown[0], last: shown[shown.length - 1], columns: shown.length };
    }
    case "day":
      return { days: [anchor], first: anchor, last: anchor, columns: 1 };
    case "agenda":
      return { days: range(anchor, anchor + settings.agendaDays - 1), first: anchor, last: anchor + settings.agendaDays - 1, columns: 1 };
  }
}

export function stepAnchor(view: CalendarView, anchor: number, direction: 1 | -1, settings: RangeSettings): number {
  switch (view) {
    case "month":
      return addMonths(anchor, direction);
    case "week":
    case "workweek":
      return anchor + 7 * direction;
    case "day":
      return anchor + direction;
    case "agenda":
      return anchor + settings.agendaDays * direction;
  }
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
/** Format a civil day (timeZone UTC on purpose: day numbers are UTC midnights). */
export function formatDay(day: number, options: Intl.DateTimeFormatOptions): string {
  const key = JSON.stringify(options);
  let formatter = fmtCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" });
    fmtCache.set(key, formatter);
  }
  return formatter.format(civilDate(day));
}

/** Toolbar title: "December 2026", "Dec 21 – 27, 2026", "Wednesday, December 23, 2026". */
export function rangeTitle(view: CalendarView, anchor: number, current: ViewRange): string {
  if (view === "month") return formatDay(anchor, { month: "long", year: "numeric" });
  if (view === "day") return formatDay(anchor, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  return spanTitle(current.first, current.last);
}

export function spanTitle(first: number, last: number): string {
  const a = ymdOf(first);
  const b = ymdOf(last);
  if (first === last) return formatDay(first, { month: "short", day: "numeric", year: "numeric" });
  if (a.year !== b.year) {
    return `${formatDay(first, { month: "short", day: "numeric", year: "numeric" })} – ${formatDay(last, { month: "short", day: "numeric", year: "numeric" })}`;
  }
  if (a.month !== b.month) {
    return `${formatDay(first, { month: "short", day: "numeric" })} – ${formatDay(last, { month: "short", day: "numeric" })}, ${b.year}`;
  }
  return `${formatDay(first, { month: "short", day: "numeric" })} – ${b.day}, ${b.year}`;
}
