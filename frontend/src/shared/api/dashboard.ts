import { getJson } from "@/shared/api/client";

export type DashboardMoney = { amount: number; applied: number; interviews: number };
export type DashboardDuration = { averageMinutes: number | null; medianMinutes: number | null; count: number };
export type DashboardSpend = { costUsd: number; calls: number };
/** Jobs added to the profile sheets and jobs marked Applied in a period (each job once). */
export type DashboardPaceCounts = { added: number; applied: number };
export type DashboardActivityEvent = { kind: "added" | "applied" | "interview"; at: string; profileId: string; company: string; position: string };
export type DashboardPace = {
  today: DashboardPaceCounts;
  yesterday: DashboardPaceCounts;
  /** Since Monday. */
  week: DashboardPaceCounts;
  /** Last 14 group days, oldest first; `start` = the day's first instant. */
  days: { start: string; added: number; applied: number }[];
  /** Last 31 days, oldest first. */
  events: DashboardActivityEvent[];
};

/** Dashboard figures; a section is null when the member can't see its source. */
export type DashboardSummary = {
  /** The profile the figures are for; null = all profiles. Owed and paid are always for the whole group. */
  profileId: string | null;
  timeZone: string;
  dayStart: string;
  weekStart: string;
  financial: {
    today: DashboardMoney;
    week: DashboardMoney;
    owed: DashboardMoney;
    owedSince: string | null;
    paidTotal: number;
    paidCount: number;
    lastPaidAt: string | null;
    lastPaidAmount: number;
  } | null;
  timeToApply: { today: DashboardDuration; week: DashboardDuration; all: DashboardDuration } | null;
  aiSpend: { today: DashboardSpend; week: DashboardSpend; all: DashboardSpend } | null;
  /** Added and applied from Flexis's records, in the group's days (agrees with the money figures). */
  pace: DashboardPace | null;
};

export const dashboardSummaryQueryKey = ["dashboard-summary"] as const;

export function dashboardSummaryKey(profileId: string | null) {
  return [...dashboardSummaryQueryKey, profileId ?? "all"] as const;
}

/** Summary for all profiles, or for one (`profileId`). */
export function getDashboardSummary(profileId: string | null = null): Promise<DashboardSummary> {
  return getJson<DashboardSummary>(`/api/dashboard/summary${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`);
}
