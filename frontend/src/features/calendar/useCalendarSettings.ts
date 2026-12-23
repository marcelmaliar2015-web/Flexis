import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { calendarSettingsQueryKey, getCalendarSettings, withCalendarDefaults } from "@/shared/api/calendar";
import type { CalendarSettings } from "@/shared/types/calendar";
import { browserTimeZoneId } from "@/shared/time/timeZones";
import { useTimeZone } from "@/shared/time/useTimeZone";

/** Calendar settings; defaults while loading or when the request fails, so the calendar always renders. */
export function useCalendarSettings(enabled = true): { settings: CalendarSettings; loaded: boolean } {
  const query = useQuery({ queryKey: calendarSettingsQueryKey, queryFn: getCalendarSettings, enabled, staleTime: 5 * 60_000, retry: 1 });
  const settings = useMemo(() => withCalendarDefaults(query.data), [query.data]);
  return { settings, loaded: query.isSuccess };
}

/** The zone the calendar draws in: the app's (yours, else the group's) or this device's. */
export function useCalendarTimeZone(settings: Pick<CalendarSettings, "timeZoneSource">): string {
  const appZone = useTimeZone();
  return settings.timeZoneSource === "device" ? browserTimeZoneId() : appZone;
}
