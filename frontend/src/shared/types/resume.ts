import type { MailCheckAiProvider } from "@/shared/types/mailCheck";

export type JobResumeMethodId = "generic" | "two-step";

export type JobResumeProfileRow = {
  profileId: string;
  title: string;
  url: string;
  method: JobResumeMethodId | string;
  prompt: string;
  resumeStyle: number | null;
  owner: string;
  /** Key assigned on Settings → API keys, or null. */
  apiKeyId: string | null;
  apiKeyName: string | null;
  /** Assigned key's provider, or null when no key is assigned. */
  provider: MailCheckAiProvider | null;
  /** Effective model (empty without a key). When modelIsDefault is true nothing is saved and this is the cost-effective default. */
  model: string;
  modelIsDefault: boolean;
  /** Two step generation, step 1 prompt (career list). */
  careerPrompt: string;
  /** Two step generation, step 2 prompt (resume, with {${Career}$}). */
  twoStepResumePrompt: string;
};

export type JobResumeMethod = {
  id: JobResumeMethodId | string;
  name: string;
  description: string;
};

export type JobResumeStyle = {
  id: number;
  name: string;
  description: string;
};

export type JobResumeModelDefaults = {
  openAiDefaultModel: string;
  anthropicDefaultModel: string;
};

export type JobResumeBoard = {
  jobMasterUrl: string | null;
  ownerOptions: string[];
  profiles: JobResumeProfileRow[];
  methods: JobResumeMethod[];
  styles: JobResumeStyle[];
  modelDefaults: JobResumeModelDefaults;
};

export type JobResumeOwnerOptionsWrite = {
  ownerOptions: string[];
};

export type JobResumeProfileWrite = {
  prompt?: string | null;
  resumeStyle?: number | null;
  owner?: string | null;
  method?: JobResumeMethodId | string | null;
  /** Empty or null keeps the cost-effective default for the assigned key's provider. The key itself is assigned on Settings → API keys. */
  model?: string | null;
  careerPrompt?: string | null;
  twoStepResumePrompt?: string | null;
};

export type JobResumeListingStatus = "none" | "generated" | "failed" | "queued" | "running";

export type JobResumeListing = {
  rowNumber: number;
  listingKey: string;
  companyName: string;
  position: string;
  link: string;
  jd: string;
  downloadUrl: string;
  status: JobResumeListingStatus;
  error: string | null;
  generatedAt: string | null;
  /** True when the prompt and AI reply of the latest attempt were saved. */
  hasContent: boolean;
  /** Row no longer in the source after the last pipeline update; its Status cell is locked in the sheet. */
  locked: boolean;
};

export type JobResumeContent = {
  companyName: string;
  position: string;
  generatedAt: string;
  succeeded: boolean;
  error: string | null;
  provider: string;
  model: string;
  styleId: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  systemPrompt: string;
  userPrompt: string;
  response: string;
  resumeUrl: string | null;
  /** Private Drive text file with the prompt and reply. */
  promptFileUrl: string | null;
  method: JobResumeMethodId | string;
  /** Two step only: step 1 prompt sent, its raw reply, and the career text put in place of {${Career}$}. */
  careerPrompt: string | null;
  careerResponse: string | null;
  careerText: string | null;
};

export type JobResumeRunItemState = "queued" | "running" | "succeeded" | "failed" | "skipped";

export type JobResumeRunItem = {
  listingKey: string;
  rowNumber: number;
  companyName: string;
  position: string;
  state: JobResumeRunItemState;
  url: string | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  /** Live steps of this listing (empty until it starts). */
  steps: JobResumeRunStep[];
};

export type JobResumeRunStepState = "pending" | "running" | "done" | "failed" | "skipped";

export type JobResumeRunStep = {
  key: string;
  label: string;
  state: JobResumeRunStepState;
  startedAt: string | null;
  finishedAt: string | null;
  /** Tokens used, jobs found, failure reason, and so on. */
  detail: string | null;
};

export type JobResumeRun = {
  runId: string;
  profileId: string;
  profileTitle: string;
  state: "running" | "completed" | "cancelled";
  total: number;
  completed: number;
  succeeded: number;
  failed: number;
  provider: string;
  model: string;
  startedAt: string;
  finishedAt: string | null;
  items: JobResumeRunItem[];
};

export type JobResumeListings = {
  profileId: string;
  profileTitle: string;
  listings: JobResumeListing[];
  generatedCount: number;
  ready: boolean;
  notReadyReason: string | null;
  provider: string;
  model: string;
  styleId: number;
  activeRun: JobResumeRun | null;
};

export type JobResumeGenerateRequest = {
  items: { rowNumber: number; listingKey: string }[];
};

export type JobResumeProfileSummary = {
  profileId: string;
  profileTitle: string;
  totalRows: number;
  generated: number;
  /** Rows still to generate, locked rows excluded. */
  toGenerate: number;
  error: string | null;
  /** Not-generated rows that are locked (left out of toGenerate). */
  locked: number;
};
