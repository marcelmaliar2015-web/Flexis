import type { JobStatisticsPoint } from "@/shared/types/jobApplication";

export type StatisticsRangeMode = "today" | "hourly" | "daily" | "weekly" | "monthly";

export type StatisticsPeriodRow = {
  key: string;
  label: string;
  applied: number;
  interviews: number;
  unapplied: number;
  total: number;
  price: number;
};

function startOfIsoWeek(day: Date): string {
  const utc = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
  const weekday = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() - weekday + 1);
  return utc.toISOString().slice(0, 10);
}

/** Hour bucket key in one canonical form (the API may send "+00:00" or "Z"). */
function hourKey(value: string): string {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? value : new Date(parsed).toISOString();
}

function addDays(isoDay: string, days: number): string {
  const date = new Date(`${isoDay}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function todayIn(timeZone: string, now: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

function monthKey(isoDay: string): string {
  return isoDay.slice(0, 7);
}

/** The point's day in the user's time zone (capturedOn is the UTC date, which splits days at UTC midnight). */
function dayKey(point: JobStatisticsPoint, timeZone: string): string {
  if (point.capturedHour) {
    const parsed = new Date(point.capturedHour);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(parsed);
    }
  }
  return point.capturedOn.slice(0, 10);
}

function formatHourLabel(value: string, timeZone: string): string {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
  }).format(new Date(parsed));
}

function formatDayLabel(day: string, timeZone: string): string {
  const parsed = Date.parse(`${day}T12:00:00Z`);
  if (Number.isNaN(parsed)) {
    return day;
  }

  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    month: "short",
    day: "numeric",
  }).format(new Date(parsed));
}

function formatWeekLabel(weekStart: string, timeZone: string): string {
  return `Week of ${formatDayLabel(weekStart, timeZone)}`;
}

function formatMonthLabel(month: string, timeZone: string): string {
  const parsed = Date.parse(`${month}-01T12:00:00Z`);
  if (Number.isNaN(parsed)) {
    return month;
  }

  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    month: "long",
    year: "numeric",
  }).format(new Date(parsed));
}

export function filterStatisticsHistory(
  history: JobStatisticsPoint[],
  profileId: string | "all",
): JobStatisticsPoint[] {
  if (profileId === "all") {
    return history;
  }

  return history.filter((item) => item.profileId === profileId);
}

export function rollupStatisticsPoints(
  points: JobStatisticsPoint[],
  mode: Exclude<StatisticsRangeMode, "today">,
  timeZone: string,
): StatisticsPeriodRow[] {
  const byPeriod = new Map<string, StatisticsPeriodRow>();
  const latestUnappliedByPeriodProfile = new Map<string, { hour: string; unapplied: number }>();

  for (const point of points) {
    const day = dayKey(point, timeZone);
    let period = day;
    if (mode === "hourly") {
      period = hourKey(point.capturedHour);
    } else if (mode === "weekly") {
      period = startOfIsoWeek(new Date(`${day}T12:00:00Z`));
    } else if (mode === "monthly") {
      period = monthKey(day);
    }

    const unappliedKey = `${period}::${point.profileId}`;
    const existingUnapplied = latestUnappliedByPeriodProfile.get(unappliedKey);
    if (!existingUnapplied || Date.parse(point.capturedHour) >= Date.parse(existingUnapplied.hour)) {
      latestUnappliedByPeriodProfile.set(unappliedKey, {
        hour: point.capturedHour,
        unapplied: point.unapplied,
      });
    }

    const current = byPeriod.get(period);
    if (current) {
      current.applied += point.applied;
      current.interviews += point.interviews;
      current.total += point.total;
      current.price += point.price;
      continue;
    }

    let label = period;
    if (mode === "hourly") {
      label = formatHourLabel(period, timeZone);
    } else if (mode === "daily") {
      label = formatDayLabel(period, timeZone);
    } else if (mode === "weekly") {
      label = formatWeekLabel(period, timeZone);
    } else {
      label = formatMonthLabel(period, timeZone);
    }

    byPeriod.set(period, {
      key: period,
      label,
      applied: point.applied,
      interviews: point.interviews,
      unapplied: 0,
      total: point.total,
      price: point.price,
    });
  }

  for (const [mapKey, value] of latestUnappliedByPeriodProfile) {
    const period = mapKey.slice(0, mapKey.indexOf("::"));
    const row = byPeriod.get(period);
    if (row) {
      row.unapplied += value.unapplied;
    }
  }

  return [...byPeriod.values()].sort((left, right) => left.key.localeCompare(right.key));
}

/** Label of a period key in the given mode. */
function periodLabel(key: string, mode: Exclude<StatisticsRangeMode, "today">, timeZone: string): string {
  if (mode === "hourly") return formatHourLabel(key, timeZone);
  if (mode === "daily") return formatDayLabel(key, timeZone);
  if (mode === "weekly") return formatWeekLabel(key, timeZone);
  return formatMonthLabel(key, timeZone);
}

/**
 * History only has buckets where something happened. This fills every hour/day/week/month from the first one up to
 * now with zero rows, so totals "across N days", averages per day and charts cover real calendar time.
 * Hourly: exactly the last `hourlyLimit` hours. Unapplied is a level, not a count, so empty periods carry it forward.
 */
export function fillStatisticsPeriods(
  rows: StatisticsPeriodRow[],
  mode: Exclude<StatisticsRangeMode, "today">,
  timeZone: string,
  options: { now?: number; hourlyLimit?: number } = {},
): StatisticsPeriodRow[] {
  const now = options.now ?? Date.now();
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const keys: string[] = [];
  if (mode === "hourly") {
    const limit = options.hourlyLimit ?? 72;
    const current = new Date(now);
    current.setUTCMinutes(0, 0, 0);
    for (let index = limit - 1; index >= 0; index -= 1) {
      keys.push(new Date(current.getTime() - index * 3_600_000).toISOString());
    }
  } else {
    if (rows.length === 0) return rows;
    const today = todayIn(timeZone, now);
    const last = mode === "daily" ? today : mode === "weekly" ? startOfIsoWeek(new Date(`${today}T12:00:00Z`)) : monthKey(today);
    let key = rows[0].key;
    for (let guard = 0; key <= last && guard < 2000; guard += 1) {
      keys.push(key);
      if (mode === "daily") key = addDays(key, 1);
      else if (mode === "weekly") key = addDays(key, 7);
      else {
        const [year, month] = key.split("-").map(Number);
        key = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
      }
    }
  }
  let unapplied = 0;
  return keys.map((key) => {
    const existing = byKey.get(key);
    if (existing) {
      unapplied = existing.unapplied;
      return existing;
    }
    return { key, label: periodLabel(key, mode, timeZone), applied: 0, interviews: 0, unapplied, total: 0, price: 0 };
  });
}
