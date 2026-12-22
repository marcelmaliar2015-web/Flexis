import type { MailCheckAiProvider } from "@/shared/types/mailCheck";

export type AiProvider = MailCheckAiProvider;

export const aiProviderNames: Record<AiProvider, string> = {
  anthropic: "Claude",
  openai: "OpenAI",
};

export type AiApiKey = {
  id: string;
  name: string;
  provider: AiProvider;
  /** Masked key, e.g. sk-ant-api…x7Qa. */
  hint: string;
  /** Set when the saved secret does not look like a key for its type. */
  warning: string | null;
  /** "Mail Check" and "Resume: <profile>" entries that use this key. */
  usedBy: string[];
  createdAt: string;
  updatedAt: string;
  /** When on, Flexis stops using the key for the rest of the day once today's spend reaches the limit. */
  dailyLimitEnabled: boolean;
  dailyLimitUsd: number;
  /** Estimated spend today (midnight to midnight in timeZone). */
  spentTodayUsd: number;
  limitReached: boolean;
  timeZone: string;
};

export type AiKeyAssignmentStatus = "ready" | "unassigned" | "problem";

export type AiKeyAssignment = {
  feature: string;
  profileId: string | null;
  apiKeyId: string | null;
  status: AiKeyAssignmentStatus;
  detail: string | null;
  /** Model in use (the default one when modelIsDefault). */
  model: string | null;
  modelIsDefault: boolean;
  /** Resume profiles only: the cost-effective model used when no model is picked. */
  defaultModel: string | null;
};

export type AiApiKeyBoard = {
  keys: AiApiKey[];
  mailCheck: AiKeyAssignment;
  resumeProfiles: AiKeyAssignment[];
};

export type AiApiKeyCreate = {
  name: string;
  provider: AiProvider;
  key: string;
};

export type AiApiKeyUpdate = {
  name?: string | null;
  provider?: AiProvider | null;
  /** New secret; empty keeps the saved one. */
  key?: string | null;
  dailyLimitEnabled?: boolean | null;
  dailyLimitUsd?: number | null;
};

export type AiModels = {
  models: {
    id: string;
    recommended: boolean;
    /** List price in USD per 1M tokens; null when Flexis has no price for the model. */
    inputPerMillion: number | null;
    outputPerMillion: number | null;
    priceNote: string | null;
  }[];
};
