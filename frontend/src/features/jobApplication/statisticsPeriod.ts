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
      period = point.capturedHour;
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
