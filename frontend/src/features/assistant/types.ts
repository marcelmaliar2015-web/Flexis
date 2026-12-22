import type { JobSearchHit } from "@/shared/types/jobSearch";

/** Search hit: the Job Application → Search hit plus the dates the assistant shows. */
export type AssistantJobHit = JobSearchHit & {
  addedAt: string | null;
  statusChangedAt: string | null;
};

export type AssistantSource = "profile" | "archive" | "search-base";

export type AssistantSearchRequest = {
  query: string | null;
  profile?: string | null;
  status?: string | null;
  source?: AssistantSource | string | null;
  limit?: number | null;
};

export type AssistantQueryKind = "empty" | "id" | "link" | "text" | "fields";

export type AssistantQuery = {
  kind: AssistantQueryKind;
  text: string;
  id: string | null;
  link: string | null;
  company: string | null;
  position: string | null;
  status: string | null;
  profile: string | null;
};

export type AssistantSearchResult = {
  items: AssistantJobHit[];
  total: number;
  scanned: number;
  query: AssistantQuery;
};

export type AssistantSearchMeta = {
  profiles: string[];
  statuses: string[];
  sources: string[];
};

export type AssistantFilters = {
  profile: string | null;
  status: string | null;
  source: AssistantSource | null;
};

// ---- Chat stream ----

export type AssistantChatRole = "user" | "assistant";

export type AssistantToolEvent = {
  id: string;
  name: string;
  label: string;
  phase: "start" | "end";
  count?: number | null;
};

export type AssistantTimelineItem = { status: string; at: string };
export type AssistantInterview = { title: string; scheduledAt: string | null; status: string };

export type AssistantCard = {
  ref: number;
  job: AssistantJobHit;
  timeline?: AssistantTimelineItem[] | null;
  interviews?: AssistantInterview[] | null;
};

export type AssistantStatsBucket = { key: string; label: string; count: number };

export type AssistantStats = {
  metric: string;
  period: string;
  groupBy: string;
  from: string;
  to: string;
  total: number;
  buckets: AssistantStatsBucket[];
};

export type AssistantResultsEvent = {
  toolCallId: string;
  kind: "list" | "detail" | "stats";
  title: string;
  cards: AssistantCard[];
  stats?: AssistantStats | null;
  total: number;
  openInSearch?: AssistantSearchRequest | null;
};

export type AssistantDoneEvent = {
  provider: string;
  model: string;
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  stopReason: string;
};

export type AssistantErrorCode =
  | "disabled"
  | "no-key"
  | "key-problem"
  | "limit"
  | "member-limit"
  | "permission"
  | "provider"
  | "refusal"
  | "too-long"
  | "cancelled"
  | "internal"
  | "network";

export type AssistantErrorEvent = { code: AssistantErrorCode; message: string };

export type AssistantStreamEvent =
  | { type: "tool"; data: AssistantToolEvent }
  | { type: "delta"; data: { text: string } }
  | { type: "results"; data: AssistantResultsEvent }
  | { type: "done"; data: AssistantDoneEvent }
  | { type: "error"; data: AssistantErrorEvent };

export type AssistantStatus = {
  status: "ready" | "disabled" | "no-key" | "problem";
  message: string | null;
  provider: string | null;
  model: string | null;
  maxResults: number;
  dailyMessageLimit: number | null;
  messagesLeftToday: number | null;
};

// ---- Settings ----

export type AssistantKeyOption = { id: string; name: string; provider: "anthropic" | "openai" };

export type AssistantSettings = {
  enabled: boolean;
  apiKeyId: string | null;
  provider: "anthropic" | "openai" | null;
  model: string;
  effectiveModel: string;
  modelIsDefault: boolean;
  answerStyle: "concise" | "detailed";
  maxResults: number;
  dailyMessageLimit: number | null;
  updatedAt: string | null;
  status: "ready" | "disabled" | "no-key" | "problem";
  statusDetail: string | null;
  canEdit: boolean;
  keys: AssistantKeyOption[];
  defaultModels: Record<string, string>;
};

export type AssistantSettingsUpdate = {
  enabled: boolean;
  apiKeyId: string | null;
  model: string | null;
  answerStyle: "concise" | "detailed";
  maxResults: number;
  dailyMessageLimit: number | null;
};

export type AssistantTestResult = {
  ok: boolean;
  question: string;
  answer: string;
  provider: string;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  toolCalls: number;
  error: string | null;
};
