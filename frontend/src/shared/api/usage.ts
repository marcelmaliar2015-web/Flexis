import { getJson } from "@/shared/api/client";
import type { UsageEventPage, UsageGranularity, UsageQuery, UsageSummary } from "@/shared/types/usage";

export const usageRootQueryKey = ["usage"] as const;

function params(query: UsageQuery, timeZone: string): URLSearchParams {
  const result = new URLSearchParams();
  if (query.range !== "all") result.set("range", query.range);
  result.set("tz", timeZone);
  if (query.key) result.set("key", query.key);
  if (query.feature) result.set("feature", query.feature);
  if (query.purpose) result.set("purpose", query.purpose);
  if (query.model) result.set("model", query.model);
  if (query.profileId) result.set("profileId", query.profileId);
  return result;
}

export function getUsageSummary(
  query: UsageQuery,
  granularity: UsageGranularity | "auto",
  timeZone: string,
): Promise<UsageSummary> {
  const search = params(query, timeZone);
  if (granularity !== "auto") search.set("granularity", granularity);
  return getJson<UsageSummary>(`/api/usage/summary?${search.toString()}`);
}

export function listUsageEvents(
  query: UsageQuery,
  search: string,
  page: number,
  pageSize: number,
  timeZone: string,
): Promise<UsageEventPage> {
  const result = params(query, timeZone);
  if (search.trim()) result.set("q", search.trim());
  result.set("page", String(page));
  result.set("pageSize", String(pageSize));
  return getJson<UsageEventPage>(`/api/usage/events?${result.toString()}`);
}

/** "$0.0123" for small amounts, "$12.34" otherwise. */
export function formatUsd(value: number): string {
  if (value === 0) return "$0";
  if (Math.abs(value) < 0.01) return `$${value.toFixed(4)}`;
  if (Math.abs(value) < 1) return `$${value.toFixed(3)}`;
  return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1000)}K`;
  return value.toLocaleString();
}

export const usageFeatureLabels: Record<string, string> = {
  "mail-check": "Mail Check",
  resume: "Resume generation",
  assistant: "AI assistant",
};
