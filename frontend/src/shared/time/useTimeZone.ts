import { useAuth } from "@/shared/auth/AuthProvider";
import { setCurrentTimeZone } from "@/shared/time/currentTimeZone";
import { resolveTimeZoneId } from "@/shared/time/timeZones";

/**
 * The one time zone Flexis uses for clocks, timestamps and "today": your own (top bar clock / Settings → Account),
 * otherwise the group's (Settings → Group), otherwise this device's.
 */
export function useTimeZone(): string {
  const auth = useAuth();
  const own = auth.user?.timeZoneId?.trim();
  const group = auth.session?.activeGroup?.timeZoneId?.trim();
  const zone = resolveTimeZoneId(own || group);
  setCurrentTimeZone(zone);
  return zone;
}
