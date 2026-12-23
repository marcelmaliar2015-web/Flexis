import { getJson, putJson } from "@/shared/api/client";
import { defaultCalendarSettings, type CalendarSettings } from "@/shared/types/calendar";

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
