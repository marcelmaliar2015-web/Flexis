/**
 * Calendar date math. Pure functions, no dependencies.
 *
 * Calendar days are "day numbers": whole days since 1970-01-01 (a civil date, no time zone). Instants are converted
 * to wall-clock parts in the calendar's time zone with Intl, so DST and zone offsets are handled by the platform.
 */

export const MINUTES_PER_DAY = 1440;
const MS_PER_DAY = 86_400_000;

export type WallParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const partFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
    });
    partFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Wall-clock parts of an instant in a time zone. */
export function wallParts(instant: number, timeZone: string): WallParts {
  const out: WallParts = { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0 };
  for (const part of partsFormatter(timeZone).formatToParts(new Date(instant))) {
    switch (part.type) {
      case "year":
        out.year = Number(part.value);
        break;
      case "month":
        out.month = Number(part.value);
        break;
      case "day":
        out.day = Number(part.value);
        break;
      case "hour":
        out.hour = Number(part.value) % 24;
        break;
      case "minute":
        out.minute = Number(part.value);
        break;
      case "second":
        out.second = Number(part.value);
        break;
    }
  }
  return out;
}

export function dayFromYmd(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

export function ymdOf(dayNumber: number): { year: number; month: number; day: number } {
  const date = new Date(dayNumber * MS_PER_DAY);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(dayNumber: number): number {
  return (((dayNumber + 4) % 7) + 7) % 7;
}

/** Calendar day and minute-of-day of an instant, in a time zone. */
export function zonedDayAndMinute(instant: number, timeZone: string): { day: number; minute: number } {
  const parts = wallParts(instant, timeZone);
  return { day: dayFromYmd(parts.year, parts.month, parts.day), minute: parts.hour * 60 + parts.minute + parts.second / 60 };
}

export function todayIn(timeZone: string, now: number = Date.now()): number {
  return zonedDayAndMinute(now, timeZone).day;
}

/**
 * The instant at a wall-clock time in a time zone (minute may exceed 1440 to roll into the next day).
 * Gaps (spring forward) resolve to the later offset; overlaps (fall back) to the first occurrence.
 */
export function instantAt(dayNumber: number, minute: number, timeZone: string): number {
  const wall = dayNumber * MS_PER_DAY + Math.round(minute * 60_000);
  const offsetAt = (instant: number) => {
    const p = wallParts(instant, timeZone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(instant / 1000) * 1000;
  };
  const first = wall - offsetAt(wall);
  const second = wall - offsetAt(first);
  if (first === second) return first;
  // Two candidate offsets: prefer the one whose wall clock matches; otherwise (a gap) the earlier instant pushed forward.
  const matches = (instant: number) => offsetAt(instant) === wall - instant;
  if (matches(Math.min(first, second))) return Math.min(first, second);
  if (matches(Math.max(first, second))) return Math.max(first, second);
  return Math.max(first, second);
}

export function startOfWeek(dayNumber: number, weekStartsOn: number): number {
  return dayNumber - ((weekdayOf(dayNumber) - weekStartsOn + 7) % 7);
}

export function startOfMonth(dayNumber: number): number {
  const { year, month } = ymdOf(dayNumber);
  return dayFromYmd(year, month, 1);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Same day of month `delta` months away, clamped to the month's length (Jan 31 + 1 → Feb 28/29). */
export function addMonths(dayNumber: number, delta: number): number {
  const { year, month, day } = ymdOf(dayNumber);
  const index = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return dayFromYmd(nextYear, nextMonth, Math.min(day, daysInMonth(nextYear, nextMonth)));
}

/** ISO 8601 week number (weeks start Monday; week 1 holds the year's first Thursday). */
export function isoWeek(dayNumber: number): number {
  const weekday = (weekdayOf(dayNumber) + 6) % 7; // Monday = 0
  const thursday = dayNumber - weekday + 3;
  const { year } = ymdOf(thursday);
  const firstThursdayWeekStart = dayFromYmd(year, 1, 1);
  return Math.floor((thursday - firstThursdayWeekStart) / 7) + 1;
}

export function dayKey(dayNumber: number): string {
  const { year, month, day } = ymdOf(dayNumber);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseDayKey(value: string | null | undefined): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return dayFromYmd(year, month, day);
}

/** A Date whose UTC fields are the civil day; format it with timeZone "UTC". */
export function civilDate(dayNumber: number): Date {
  return new Date(dayNumber * MS_PER_DAY);
}

export function range(start: number, endInclusive: number): number[] {
  const out: number[] = [];
  for (let day = start; day <= endInclusive; day++) out.push(day);
  return out;
}

/** "in 2h 15m", "in 45m", "in 3d 4h", "now". */
export function countdown(ms: number): string {
  if (ms <= 30_000) return "now";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `in ${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest ? `in ${hours}h ${rest}m` : `in ${hours}h`;
  const days = Math.floor(hours / 24);
  const hoursLeft = hours % 24;
  return hoursLeft ? `in ${days}d ${hoursLeft}h` : `in ${days}d`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Minute of day as a clock label ("9:30 AM" / "09:30"). */
export function formatMinute(minute: number, format: "12h" | "24h", compact = false): string {
  const total = ((Math.round(minute) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour = Math.floor(total / 60);
  const mins = total % 60;
  if (format === "24h") return `${String(hour).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  const suffix = hour < 12 ? "AM" : "PM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  if (compact) return mins ? `${h12}:${String(mins).padStart(2, "0")}${suffix === "AM" ? "a" : "p"}` : `${h12}${suffix === "AM" ? "a" : "p"}`;
  return `${h12}:${String(mins).padStart(2, "0")} ${suffix}`;
}

/** Hour label for the time grid gutter ("9 AM" / "09:00"). */
export function formatHour(hour: number, format: "12h" | "24h"): string {
  const h = ((hour % 24) + 24) % 24;
  if (format === "24h") return `${String(h).padStart(2, "0")}:00`;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
}

export type Placement = { column: number; columns: number; span: number };

/**
 * Side-by-side layout for overlapping events in one day column. Events that overlap (transitively) form a cluster;
 * each gets the first free column, and the cluster's width is split into as many columns as it needs. An event
 * stretches right over columns that stay free for its whole time (span).
 */
export function layoutOverlaps<T extends { id: string; start: number; end: number }>(items: T[]): Map<string, Placement> {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));
  const result = new Map<string, Placement>();
  let cluster: { item: T; column: number }[] = [];
  let columnsEnd: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    const columns = columnsEnd.length;
    for (const entry of cluster) {
      let span = 1;
      for (let next = entry.column + 1; next < columns; next++) {
        const blocked = cluster.some((other) => other.column === next && other.item.start < entry.item.end && other.item.end > entry.item.start);
        if (blocked) break;
        span++;
      }
      result.set(entry.item.id, { column: entry.column, columns, span });
    }
    cluster = [];
    columnsEnd = [];
  };

  for (const item of sorted) {
    const end = Math.max(item.end, item.start + 1);
    if (cluster.length > 0 && item.start >= clusterEnd) {
      flush();
    }
    let column = columnsEnd.findIndex((columnEnd) => columnEnd <= item.start);
    if (column === -1) {
      column = columnsEnd.length;
      columnsEnd.push(end);
    } else {
      columnsEnd[column] = end;
    }
    cluster.push({ item, column });
    clusterEnd = cluster.length === 1 ? end : Math.max(clusterEnd, end);
  }
  if (cluster.length > 0) flush();
  return result;
}
