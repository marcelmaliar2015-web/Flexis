import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { calendarActivityQueryKey, getCalendarActivity } from "@/shared/api/calendar";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { buildActivityIndex, emptyActivity, type ActivityIndex } from "@/features/calendar/activityModel";
import { instantAt } from "@/features/calendar/dateMath";

export type ActivityLayers = { jobFetches: boolean; resumes: boolean };

/** Which activity layers this member may see (job fetches: Automation › Sources; resumes: Job Application › Resume). */
export function useActivityAccess(): ActivityLayers {
  const permissions = usePermissions();
  return { jobFetches: permissions.canViewTab("Automation", "sources"), resumes: permissions.canViewTab("JobApplication", "resume") };
}

const MAX_DAYS = 62;

/**
 * Activity for calendar days first..last (inclusive) in a time zone, bucketed by day and hour.
 * Keeps the previous range's data while the next loads. `available` is false for a layer the server hid (null list).
 */
export function useCalendarActivity(
  first: number,
  last: number,
  timeZone: string,
  layers: ActivityLayers,
): { index: ActivityIndex; available: ActivityLayers; loading: boolean } {
  const end = Math.min(last, first + MAX_DAYS - 1);
  const from = new Date(instantAt(first, 0, timeZone)).toISOString();
  const to = new Date(instantAt(end + 1, 0, timeZone)).toISOString();
  const enabled = layers.jobFetches || layers.resumes;
  const query = useQuery({
    queryKey: [...calendarActivityQueryKey, from, to, layers.jobFetches, layers.resumes],
    queryFn: () => getCalendarActivity(from, to, layers.jobFetches, layers.resumes),
    enabled,
    staleTime: 60_000,
    refetchInterval: 120_000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
  const data = enabled ? query.data : undefined;
  const index = useMemo(() => (data ? buildActivityIndex(data, timeZone, layers) : emptyActivity), [data, timeZone, layers.jobFetches, layers.resumes]);
  return {
    index,
    available: { jobFetches: data ? data.jobFetches !== null : true, resumes: data ? data.resumes !== null : true },
    loading: enabled && query.isFetching,
  };
}
