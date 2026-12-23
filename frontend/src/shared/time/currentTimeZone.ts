import { browserTimeZoneId } from "@/shared/time/timeZones";

let current = browserTimeZoneId();

/** The effective time zone (see useTimeZone), for API calls made outside React. */
export function getCurrentTimeZone(): string {
  return current;
}

export function setCurrentTimeZone(timeZone: string): void {
  current = timeZone;
}
