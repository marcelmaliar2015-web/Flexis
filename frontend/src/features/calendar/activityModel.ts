import type { CalendarActivity, JobFetchActivity, ResumeActivity } from "@/shared/types/calendar";
import { zonedDayAndMinute } from "@/features/calendar/dateMath";

/** Job fetch runs and resumes in one day or hour, in the calendar's time zone. */
export type ActivityBucket = {
  fetches: JobFetchActivity[];
  resumes: ResumeActivity[];
  /** Jobs added / read by the fetch runs. */
  added: number;
  read: number;
  /** Fetch runs that failed or expired. */
  failedRuns: number;
  resumesFailed: number;
};

export type DayActivity = ActivityBucket & {
  /** Hour of day (0–23) → bucket. */
  hours: Map<number, ActivityBucket>;
};

export type ActivityIndex = {
  days: Map<number, DayActivity>;
  /** Largest hourly count in the data, per kind (scales the rails). */
  maxHourFetches: number;
  maxHourResumes: number;
};

function emptyBucket(): ActivityBucket {
  return { fetches: [], resumes: [], added: 0, read: 0, failedRuns: 0, resumesFailed: 0 };
}

/** A run that didn't finish well ("ok", "partial" and runs still going are fine). */
export function fetchFailed(status: string): boolean {
  const value = (status ?? "").toLowerCase();
  return value !== "ok" && value !== "partial" && value !== "running" && value !== "succeeded" && value !== "cancelled" && value !== "";
}

export const emptyActivity: ActivityIndex = { days: new Map(), maxHourFetches: 0, maxHourResumes: 0 };

/** Per-day and per-hour buckets. Items with an unreadable time are skipped. */
export function buildActivityIndex(activity: CalendarActivity | undefined, timeZone: string, include: { jobFetches: boolean; resumes: boolean }): ActivityIndex {
  if (!activity) return emptyActivity;
  const days = new Map<number, DayActivity>();
  const bucketsFor = (instant: number) => {
    const { day, minute } = zonedDayAndMinute(instant, timeZone);
    let dayBucket = days.get(day);
    if (!dayBucket) {
      dayBucket = { ...emptyBucket(), hours: new Map() };
      days.set(day, dayBucket);
    }
    const hour = Math.min(23, Math.floor(minute / 60));
    let hourBucket = dayBucket.hours.get(hour);
    if (!hourBucket) {
      hourBucket = emptyBucket();
      dayBucket.hours.set(hour, hourBucket);
    }
    return [dayBucket, hourBucket] as const;
  };

  if (include.jobFetches) {
    for (const run of activity.jobFetches ?? []) {
      const at = Date.parse(run.at);
      if (!Number.isFinite(at)) continue;
      const failed = fetchFailed(run.status) ? 1 : 0;
      for (const bucket of bucketsFor(at)) {
        bucket.fetches.push(run);
        bucket.added += run.added || 0;
        bucket.read += run.read || 0;
        bucket.failedRuns += failed;
      }
    }
  }
  if (include.resumes) {
    for (const resume of activity.resumes ?? []) {
      const at = Date.parse(resume.at);
      if (!Number.isFinite(at)) continue;
      for (const bucket of bucketsFor(at)) {
        bucket.resumes.push(resume);
        if (!resume.succeeded) bucket.resumesFailed++;
      }
    }
  }

  let maxHourFetches = 0;
  let maxHourResumes = 0;
  for (const day of days.values()) {
    day.fetches.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    day.resumes.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    for (const hour of day.hours.values()) {
      maxHourFetches = Math.max(maxHourFetches, hour.fetches.length);
      maxHourResumes = Math.max(maxHourResumes, hour.resumes.length);
    }
  }
  return { days, maxHourFetches, maxHourResumes };
}

export function hasActivity(bucket: ActivityBucket | undefined): bucket is ActivityBucket {
  return Boolean(bucket && (bucket.fetches.length > 0 || bucket.resumes.length > 0));
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "+12 jobs · 48 resumes" (short) for chips. */
export function shortSummary(bucket: ActivityBucket): string {
  const parts: string[] = [];
  if (bucket.fetches.length > 0) parts.push(`+${bucket.added} job${bucket.added === 1 ? "" : "s"}`);
  if (bucket.resumes.length > 0) parts.push(plural(bucket.resumes.length, "resume"));
  return parts.join(" · ");
}

/** "3 fetches added 21 jobs · 64 resumes · 1 failed run" for labels and agenda rows. */
export function longSummary(bucket: ActivityBucket): string {
  const parts: string[] = [];
  if (bucket.fetches.length > 0) parts.push(`${plural(bucket.fetches.length, "fetch", "fetches")} added ${plural(bucket.added, "job")}`);
  if (bucket.resumes.length > 0) parts.push(plural(bucket.resumes.length, "resume"));
  if (bucket.failedRuns > 0) parts.push(plural(bucket.failedRuns, "failed run"));
  if (bucket.resumesFailed > 0) parts.push(plural(bucket.resumesFailed, "failed resume"));
  return parts.join(" · ");
}
