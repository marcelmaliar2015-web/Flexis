export type MailCheckMailboxProvider = "gmail" | "outlook";

export type MailCheckLabelSlug =
  | "rejected"
  | "applied"
  | "schedule"
  | "scheduled"
  | "assessment"
  | "availability"
  | "ai_interview"
  | "code"
  | "success"
  | "need_action"
  | "other"
  | "less_important";

export type MailCheckMailboxAction = "pin" | "trash" | "keep";

export type MailCheckAction = MailCheckMailboxAction | "already_checked" | "error";

export type MailCheckMailboxItem = {
  id: string;
  provider: MailCheckMailboxProvider;
  email: string;
  connectedAt: string;
  checkedNewestAt: string | null;
  checkedUntilAt: string | null;
  lastScanAt: string | null;
  scanCaughtUp: boolean;
};

export type MailCheckAiProvider = "openai" | "anthropic";

export const mailCheckAiProviderNames: Record<MailCheckAiProvider, string> = {
  openai: "OpenAI",
  anthropic: "Claude",
};

export type MailCheckSettings = {
  /** True when an API key is assigned (Settings → API keys). */
  hasApiKey: boolean;
  /** OpenAI model. */
  model: string;
  /** Provider of the assigned key. */
  provider: MailCheckAiProvider;
  apiKeyId: string | null;
  apiKeyName: string | null;
  anthropicModel: string;
  classifierPrompt: string;
  defaultClassifierPrompt: string;
  labelActions: Record<MailCheckLabelSlug, MailCheckMailboxAction>;
  defaultLabelActions: Record<MailCheckLabelSlug, MailCheckMailboxAction>;
  /** Pin labels only: label → seconds before a pinned mail is deleted. Missing = never. */
  pinDeleteAfterSeconds: Partial<Record<MailCheckLabelSlug, number>>;
  needActionLabels: MailCheckLabelSlug[];
  defaultNeedActionLabels: MailCheckLabelSlug[];
  autoCheckEnabled: boolean;
  autoCheckIntervalSeconds: number;
  lastRunAt: string | null;
  lastError: string;
  lastLabeled: number;
  lastTrashed: number;
  lastSkipped: number;
  lastProcessed: number;
  lastErrors: number;
  lastHasMore: boolean;
  totalLabeled: number;
  totalTrashed: number;
  mailboxes: MailCheckMailboxItem[];
  outlookAvailable: boolean;
};

export type MailCheckMailboxStatus = {
  outlookAvailable: boolean;
  mailboxes: MailCheckMailboxItem[];
};

/** The API key is assigned on Settings → API keys, not here. */
export type MailCheckSettingsWrite = {
  model?: string | null;
  anthropicModel?: string | null;
  classifierPrompt?: string | null;
  labelActions?: Record<MailCheckLabelSlug, MailCheckMailboxAction> | null;
  pinDeleteAfterSeconds?: Partial<Record<MailCheckLabelSlug, number>> | null;
  needActionLabels?: MailCheckLabelSlug[] | null;
  autoCheckEnabled?: boolean | null;
};

export type MailCheckModel = {
  id: string;
  recommended: boolean;
};

export type MailCheckModels = {
  models: MailCheckModel[];
};

export type MailCheckRunItem = {
  messageId: string;
  subject: string;
  from: string;
  action: MailCheckAction | string;
  reason: string;
  label: string;
  mailboxId: string;
  mailboxEmail: string;
  mailboxProvider: MailCheckMailboxProvider | string;
};

export type MailCheckRunTiming = {
  totalMs: number;
  lockMs: number;
  tokenMs: number;
  labelsMs: number;
  scanMs: number;
  fetchMs: number;
  classifyMs: number;
  applyMs: number;
};

export type MailCheckRunProgress = {
  active: boolean;
  stage: string;
  message: string;
  mailboxEmail: string | null;
  processed: number;
  scanned: number;
  alreadySeen: number;
  scanPage: number;
  elapsedMs: number;
  waitingForLock: boolean;
  activeRunKind: string | null;
  waitingRequestKind: string | null;
};

export type MailCheckRun = {
  busy: boolean;
  processed: number;
  labeled: number;
  trashed: number;
  skipped: number;
  errors: number;
  hasMore: boolean;
  scanned: number;
  alreadySeen: number;
  mailboxId: string | null;
  mailboxEmail: string | null;
  mailboxProvider: MailCheckMailboxProvider | string | null;
  items: MailCheckRunItem[];
  timing: MailCheckRunTiming;
};

export type MailCheckInboxItem = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  label: string;
  labelSlug: MailCheckLabelSlug | string;
  starred: boolean;
  mailboxId: string;
  mailboxEmail: string;
  mailboxProvider: MailCheckMailboxProvider | string;
};

export type MailCheckInbox = {
  items: MailCheckInboxItem[];
};

export type MailCheckLogSource = "auto" | "manual" | "reader";

export type MailCheckLogAction =
  | MailCheckAction
  | "run_completed"
  | string;

export type MailCheckActionLog = {
  id: string;
  runId: string;
  occurredAt: string;
  source: MailCheckLogSource | string;
  mailboxId: string | null;
  mailboxEmail: string;
  mailboxProvider: MailCheckMailboxProvider | string;
  messageId: string;
  subject: string;
  from: string;
  action: MailCheckLogAction;
  label: string;
  detail: string;
  durationMs: number;
};

export type MailCheckActionLogPage = {
  items: MailCheckActionLog[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

export type MailCheckActionLogQuery = {
  page?: number;
  pageSize?: number;
  source?: MailCheckLogSource | "all";
  action?: string;
  mailboxId?: string | null;
  q?: string;
};

export const mailCheckLabels: { slug: MailCheckLabelSlug; name: string }[] = [
  { slug: "rejected", name: "Rejected" },
  { slug: "applied", name: "Applied" },
  { slug: "schedule", name: "Schedule" },
  { slug: "scheduled", name: "Scheduled" },
  { slug: "assessment", name: "Assessment" },
  { slug: "availability", name: "Availability" },
  { slug: "ai_interview", name: "AI Interview" },
  { slug: "code", name: "Code" },
  { slug: "success", name: "Success" },
  { slug: "need_action", name: "Need Action" },
  { slug: "other", name: "Other" },
  { slug: "less_important", name: "Less Important" },
];

export const mailCheckMailboxActions: { value: MailCheckMailboxAction; label: string }[] = [
  { value: "pin", label: "Pin" },
  { value: "trash", label: "Trash" },
  { value: "keep", label: "Keep" },
];

export function mailCheckPinLabelFilters(
  labelActions: Record<MailCheckLabelSlug, MailCheckMailboxAction> | undefined,
): { slug: MailCheckLabelSlug; name: string }[] {
  if (!labelActions) {
    return mailCheckLabels.filter((item) =>
      [
        "schedule",
        "scheduled",
        "assessment",
        "availability",
        "ai_interview",
        "code",
        "success",
      ].includes(item.slug),
    );
  }

  return mailCheckLabels.filter((item) => labelActions[item.slug] === "pin");
}

export type MailInsightsBucketSize = "hour" | "day" | "month";

export type MailInsightLabel = {
  slug: MailCheckLabelSlug;
  name: string;
  count: number;
  previousCount: number;
};

export type MailInsightBucket = {
  start: string;
  from: string;
  to: string;
  total: number;
  counts: Partial<Record<MailCheckLabelSlug, number>>;
};

export type MailInsights = {
  bucket: MailInsightsBucketSize;
  from: string;
  to: string;
  timeZone: string;
  total: number;
  previousTotal: number;
  labels: MailInsightLabel[];
  series: MailInsightBucket[];
  hourOfDay: number[];
  weekday: number[];
  firstRecordedAt: string | null;
};

export type MailInsightsQuery = {
  from: string;
  to: string;
  bucket: MailInsightsBucketSize;
  timeZone: string;
  mailboxId?: string | null;
};

export type MailListItem = {
  id: string;
  threadId: string;
  mailboxId: string;
  mailboxEmail: string;
  mailboxProvider: string;
  subject: string;
  from: string;
  snippet: string;
  labelSlug: MailCheckLabelSlug;
  labelName: string;
  at: string;
  receivedTimeKnown: boolean;
};

export type MailList = {
  items: MailListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type MailListQuery = {
  from: string;
  to: string;
  mailboxId?: string | null;
  label?: MailCheckLabelSlug | null;
  search?: string | null;
  page: number;
  pageSize: number;
};

export type MailMessageView = {
  id: string;
  threadId: string;
  mailboxId: string;
  mailboxEmail: string;
  mailboxProvider: string;
  subject: string;
  from: string;
  to: string;
  cc: string;
  receivedAt: string | null;
  html: string;
  text: string;
  attachments: string[];
  labelSlug: MailCheckLabelSlug | null;
  labelName: string | null;
  /** The calendar invitation this mail carries (iCalendar part / .ics, or Outlook's meeting message). */
  invitation?: MailInvitation | null;
};

export type MailInvitationMethod = "request" | "cancel" | "reply" | "publish" | "unknown";

/**
 * A calendar invitation. `start`/`end` are UTC ISO times; for all-day events they are the dates at midnight UTC
 * and `end` is exclusive. `timeZoneId` is the event's own zone (usually IANA), null when UTC or unknown.
 */
export type MailInvitation = {
  method: MailInvitationMethod;
  title: string | null;
  start: string | null;
  end: string | null;
  timeZoneId: string | null;
  allDay: boolean;
  location: string | null;
  meetingUrl: string | null;
  meetingProvider: string | null;
  organizer: { name: string | null; email: string | null } | null;
  attendeeCount: number;
  uid: string | null;
  sequence: number | null;
  updated: boolean;
};

/** A mail in the mailbox trash (Gmail Trash, Outlook Deleted Items). */
export type MailCheckTrashItem = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  receivedAt: string | null;
  snippet: string;
  /** Mail Check label name; empty when the mail has none. */
  label: string;
  labelSlug: MailCheckLabelSlug | string;
  read: boolean;
  /** Mail Check labeled this mail. */
  checked: boolean;
  mailboxId: string;
  mailboxEmail: string;
  mailboxProvider: MailCheckMailboxProvider | string;
};

export type MailCheckTrash = {
  items: MailCheckTrashItem[];
  /** Mailboxes that could not be read. */
  failed: string[];
  /** Pass back for the next page; null when everything is listed. */
  cursor?: string | null;
  /** Mails in the trash (first page, no search); null when unknown. */
  total?: number | null;
};
