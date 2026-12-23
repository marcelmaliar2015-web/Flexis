import { getJson, putJson } from "@/shared/api/client";
import { defaultCalendarSettings, type CalendarActivity, type CalendarSettings } from "@/shared/types/calendar";

export const calendarSettingsQueryKey = ["calendar-settings"] as const;

export function getCalendarSettings(): Promise<CalendarSettings> {
  return getJson<CalendarSettings>("/api/calendar/settings");
}

export function saveCalendarSettings(settings: CalendarSettings): Promise<CalendarSettings> {
  return putJson<CalendarSettings>("/api/calendar/settings", settings);
}

/** Fills any field the server left out with its default, so the UI never sees undefined. */
export function withCalendarDefaults(settings: Partial<CalendarSettings> | null | undefined): CalendarSettings {
  return { ...defaultCalendarSettings, ...(settings ?? {}) };
}

export const calendarActivityQueryKey = ["calendar-activity"] as const;

/** Job fetch runs and resumes between two instants (at most 62 days). */
export function getCalendarActivity(from: string, to: string, jobFetches: boolean, resumes: boolean): Promise<CalendarActivity> {
  const params = new URLSearchParams({ from, to, jobFetches: String(jobFetches), resumes: String(resumes) });
  return getJson<CalendarActivity>(`/api/calendar/activity?${params.toString()}`);
}
