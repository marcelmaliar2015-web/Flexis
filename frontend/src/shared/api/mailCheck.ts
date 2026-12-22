import { deleteRequest, getJson, postJson, putJson } from "@/shared/api/client";
import type { QueryClient } from "@tanstack/react-query";
import type {
  MailCheckActionLogPage,
  MailCheckActionLogQuery,
  MailCheckInbox,
  MailCheckLabelSlug,
  MailCheckMailboxStatus,
  MailCheckModels,
  MailCheckRun,
  MailCheckRunProgress,
  MailCheckSettings,
  MailCheckSettingsWrite,
  MailInsights,
  MailInsightsQuery,
  MailList,
  MailListQuery,
  MailMessageView,
  MailCheckTrash,
} from "@/shared/types/mailCheck";
export const mailCheckSettingsQueryKey = ["mail-check-settings"] as const;

export const mailCheckMailboxQueryKey = ["mail-check-mailbox"] as const;

export const mailCheckModelsQueryKey = ["mail-check-models"] as const;



export const mailCheckLastRunQueryKey = ["mail-check-last-run"] as const;

export const mailCheckRunProgressQueryKey = ["mail-check-run-progress"] as const;

export const mailCheckNeedActionQueryKey = ["mail-check-need-action"] as const;

export const mailCheckInboxRootQueryKey = ["mail-check-inbox"] as const;

export const mailCheckLogsRootQueryKey = ["mail-check-logs"] as const;


export const mailCheckInboxQueryKey = (label: MailCheckLabelSlug | "all") =>
  [...mailCheckInboxRootQueryKey, label] as const;

export const mailCheckLogsQueryKey = (query: MailCheckActionLogQuery) =>
  [
    ...mailCheckLogsRootQueryKey,
    query.page ?? 1,
    query.pageSize ?? 50,
    query.source ?? "all",
    query.action ?? "all",
    query.mailboxId ?? "all",
    query.q ?? "",
  ] as const;

export const mailCheckSettingsRevisionQueryKey = ["mail-check-settings-revision"] as const;

export const defaultAutoCheckIntervalSeconds = 20;

export function mailCheckAutoIntervalMs(intervalSeconds: number): number {
  return Math.max(intervalSeconds, 1) * 1000;
}

export function bumpMailCheckSettingsRevision(queryClient: QueryClient): void {
  const current = queryClient.getQueryData<number>(mailCheckSettingsRevisionQueryKey) ?? 0;
  queryClient.setQueryData(mailCheckSettingsRevisionQueryKey, current + 1);
}

export function getMailCheckSettings(): Promise<MailCheckSettings> {
  return getJson<MailCheckSettings>("/api/mail-check/settings");
}

export function updateMailCheckSettings(
  request: MailCheckSettingsWrite,
): Promise<MailCheckSettings> {
  return putJson<MailCheckSettings>("/api/mail-check/settings", request);
}

/** Models available to the key assigned to Mail Check. */
export function listMailCheckModels(): Promise<MailCheckModels> {
  return getJson<MailCheckModels>("/api/mail-check/models");
}

export function runMailCheck(options?: {
  force?: boolean;
  mailboxId?: string | null;
  resetCursor?: boolean;
  signal?: AbortSignal;
}): Promise<MailCheckRun> {
  return postJson<MailCheckRun>(
    "/api/mail-check/run",
    {
      force: options?.force ?? false,
      mailboxId: options?.mailboxId ?? null,
      resetCursor: options?.resetCursor ?? false,
    },
    { signal: options?.signal },
  );
}

export function getMailCheckRunProgress(): Promise<MailCheckRunProgress> {
  return getJson<MailCheckRunProgress>("/api/mail-check/run/progress");
}

export function getMailCheckInbox(label: MailCheckLabelSlug | "all"): Promise<MailCheckInbox> {
  const query = label === "all" ? "" : `?label=${encodeURIComponent(label)}`;
  return getJson<MailCheckInbox>(`/api/mail-check/inbox${query}`);
}

export const mailCheckTrashQueryKey = (mailboxId: string, search: string) =>
  ["mail-check-trash", mailboxId, search] as const;

/** Live view of the mailbox trash, newest first; `search` uses the provider's own search. */
export function getMailCheckTrash(mailboxId: string, search: string, cursor?: string | null): Promise<MailCheckTrash> {
  const params = new URLSearchParams();
  if (mailboxId !== "all") {
    params.set("mailboxId", mailboxId);
  }
  if (search.trim()) {
    params.set("search", search.trim());
  }
  params.set("take", "100");
  if (cursor) {
    params.set("cursor", cursor);
  }
  return getJson<MailCheckTrash>(`/api/mail-check/trash?${params.toString()}`);
}

export function getMailCheckNeedAction(): Promise<MailCheckInbox> {
  return getJson<MailCheckInbox>("/api/mail-check/need-action");
}

export function listMailCheckLogs(query: MailCheckActionLogQuery): Promise<MailCheckActionLogPage> {
  const params = new URLSearchParams();
  params.set("page", String(query.page ?? 1));
  params.set("pageSize", String(query.pageSize ?? 50));
  if (query.source && query.source !== "all") {
    params.set("source", query.source);
  }
  if (query.action && query.action !== "all") {
    params.set("action", query.action);
  }
  if (query.mailboxId) {
    params.set("mailboxId", query.mailboxId);
  }
  if (query.q?.trim()) {
    params.set("q", query.q.trim());
  }
  return getJson<MailCheckActionLogPage>(`/api/mail-check/logs?${params.toString()}`);
}

export function getMailCheckMailbox(): Promise<MailCheckMailboxStatus> {
  return getJson<MailCheckMailboxStatus>("/api/mail-check/mailbox");
}

export function startMailCheckGmail(returnUrl: string): Promise<{ authorizationUrl: string }> {
  return postJson<{ authorizationUrl: string }>("/api/mail-check/mailbox/gmail/start", { returnUrl });
}

export function startMailCheckOutlook(returnUrl: string): Promise<{ authorizationUrl: string }> {
  return postJson<{ authorizationUrl: string }>("/api/mail-check/mailbox/outlook/start", { returnUrl });
}

export function disconnectMailCheckMailbox(id: string): Promise<void> {
  return deleteRequest(`/api/mail-check/mailbox/${id}`);
}

function queryString(values: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  return params.toString();
}

export const mailInsightsQueryKey = (query: MailInsightsQuery) => ["mail-check", "insights", query] as const;

export function getMailInsights(query: MailInsightsQuery): Promise<MailInsights> {
  return getJson<MailInsights>(`/api/mail-check/insights?${queryString(query)}`);
}

export const mailListQueryKey = (query: MailListQuery) => ["mail-check", "messages", query] as const;

export function listMailMessages(query: MailListQuery): Promise<MailList> {
  return getJson<MailList>(`/api/mail-check/messages?${queryString(query)}`);
}

export const mailMessageViewQueryKey = (mailboxId: string, id: string) =>
  ["mail-check", "message-view", mailboxId, id] as const;

export function getMailMessageView(mailboxId: string, id: string): Promise<MailMessageView> {
  return getJson<MailMessageView>(
    `/api/mail-check/messages/${encodeURIComponent(mailboxId)}/view?${queryString({ id })}`,
  );
}

export type MailMessageState = {
  /** The message id now (Outlook gives a new id when a mail moves to or out of Deleted Items). */
  id: string;
  pinned: boolean;
  read: boolean;
  inTrash: boolean;
  labelSlug: MailCheckLabelSlug | null;
  labelName: string | null;
};

export type MailMessageAction = "pin" | "unpin" | "read" | "unread" | "trash" | "restore" | "label";

export const mailMessageStateQueryKey = (mailboxId: string, id: string) =>
  ["mail-check", "message-state", mailboxId, id] as const;

export function getMailMessageState(mailboxId: string, id: string): Promise<MailMessageState> {
  return getJson<MailMessageState>(
    `/api/mail-check/messages/${encodeURIComponent(mailboxId)}/state?${queryString({ id })}`,
  );
}

export function actOnMailMessage(
  mailboxId: string,
  id: string,
  action: MailMessageAction,
  label?: MailCheckLabelSlug,
): Promise<MailMessageState> {
  return postJson<MailMessageState>(`/api/mail-check/messages/${encodeURIComponent(mailboxId)}/actions`, {
    id,
    action,
    label: label ?? null,
  });
}

export type MailApplicationRow = {
  profileId: string;
  profileTitle: string;
  listingKey: string;
  /** Permanent job ID (FX-00123), or "". */
  listingId: string;
  company: string;
  position: string;
  status: string;
  /** "" = profile main tab, else the archive tab. */
  tab: string;
  link: string;
  resumeUrl: string;
  match: "exact" | "close" | "sender";
  roleMatch: "same" | "similar" | "different" | "missing";
};

export type MailApplication = {
  state: "matched" | "pending" | "no-company" | "no-row" | "not-read";
  company: string;
  position: string;
  rows: MailApplicationRow[];
};

export const mailApplicationQueryKey = (mailboxId: string, id: string) =>
  ["mail-check", "message-application", mailboxId, id] as const;

export function getMailApplication(mailboxId: string, id: string): Promise<MailApplication> {
  return getJson<MailApplication>(
    `/api/mail-check/messages/${encodeURIComponent(mailboxId)}/application?${queryString({ id })}`,
  );
}
