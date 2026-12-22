import { getJson } from "@/shared/api/client";

export type JobrightFetchRunStat = {
  startedAt: string;
  finishedAt: string;
  trigger: "schedule" | "manual" | string;
  status: "ok" | "partial" | "failed" | "expired" | string;
  read: number;
  added: number;
  alreadyThere: number;
  filtered: number;
  reasons: Record<string, number>;
  message: string;
};

export type JobrightListingStat = {
  profileId: string;
  profileTitle: string;
  postedAt: string;
  status: string;
  applied: boolean;
  appliedAt: string | null;
};

export type JobrightStatistics = {
  runs: JobrightFetchRunStat[];
  listings: JobrightListingStat[];
};

export const jobrightStatisticsQueryKey = ["jobright-statistics"] as const;

export function getJobrightStatistics(): Promise<JobrightStatistics> {
  return getJson<JobrightStatistics>("/api/job-application/jobright/statistics");
}
