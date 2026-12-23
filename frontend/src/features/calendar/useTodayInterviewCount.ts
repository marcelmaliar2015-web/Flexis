import { useQuery } from "@tanstack/react-query";
import { getInterviews, interviewsQueryKey } from "@/shared/api/interviews";
import { useNow } from "@/shared/time/useNow";
import { todayIn, zonedDayAndMinute } from "@/features/calendar/dateMath";
import { useCalendarSettings, useCalendarTimeZone } from "@/features/calendar/useCalendarSettings";

/** Interviews today (not cancelled) in the calendar's time zone, for the side bar pill. */
export function useTodayInterviewCount(enabled: boolean): number {
  const { settings } = useCalendarSettings(enabled);
  const timeZone = useCalendarTimeZone(settings);
  const now = useNow(60_000).getTime();
  const query = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, enabled, refetchInterval: 120_000, staleTime: 60_000 });
  if (!query.data) return 0;
  const today = todayIn(timeZone, now);
  let count = 0;
  for (const item of query.data.interviews) {
    if (item.status === "cancelled" || !item.scheduledAt) continue;
    const start = Date.parse(item.scheduledAt);
    if (Number.isFinite(start) && zonedDayAndMinute(start, timeZone).day === today) count++;
  }
  return count;
}
