export type UsageTotals = { costUsd: number; calls: number; inputTokens: number; outputTokens: number };

export type UsageGroup = UsageTotals & {
  key: string;
  label: string;
  detail: string | null;
  lastAt: string | null;
};

export type UsageBucket = UsageTotals & {
  /** Bucket start in the user's time zone, "yyyy-MM-ddTHH:mm". */
  start: string;
  costByFeature: Record<string, number>;
};

export type UsageKeyOption = { id: string; name: string; provider: string; deleted: boolean };

export type UsageGranularity = "hour" | "day" | "month";

export type UsageSummary = {
  from: string | null;
  to: string;
  granularity: UsageGranularity;
  timeZone: string;
  range: UsageTotals;
  today: UsageTotals;
  thisMonth: UsageTotals;
  allTime: UsageTotals;
  firstAt: string | null;
  byKey: UsageGroup[];
  byPurpose: UsageGroup[];
  byModel: UsageGroup[];
  byProfile: UsageGroup[];
  series: UsageBucket[];
  keys: UsageKeyOption[];
};

export type UsageEvent = {
  id: string;
  occurredAt: string;
  apiKeyId: string | null;
  apiKeyName: string;
  provider: string;
  model: string;
  feature: string;
  purpose: string;
  profileName: string;
  subject: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  imported: boolean;
};

export type UsageEventPage = {
  items: UsageEvent[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  totals: UsageTotals;
};

export type UsageRange = "today" | "yesterday" | "24h" | "7d" | "30d" | "90d" | "month" | "last-month" | "year" | "all";

export type UsageQuery = {
  range: UsageRange;
  key: string;
  feature: string;
  purpose: string;
  model: string;
  profileId: string;
};
