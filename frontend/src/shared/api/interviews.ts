import { deleteRequest, getJson, postJson, putJson } from "@/shared/api/client";

/** "not-billed": the interview took place but must not count on Financial (otherwise behaves like "finished"). */
export type InterviewStatus = "not-started" | "finished" | "not-billed" | "cancelled";

/** Took place (finished or finished but not billed). */
export function interviewHeld(status: InterviewStatus): boolean {
  return status === "finished" || status === "not-billed";
}

export interface InterviewRowOption {
  profileId: string;
  profileTitle: string;
  listingKey: string;
  /** Permanent job ID (FX-00123), or "". */
  listingId: string;
  company: string;
  position: string;
  link: string;
  status: string;
  /** "" = profile main tab, else the archive tab. */
  tab: string;
  /** For mail suggestions: how the row matched: the company (exact or close), or only the job title. */
  match: "exact" | "close" | "title" | null;
}

export interface Interview {
  id: string;
  profileId: string;
  profileTitle: string;
  listingKey: string;
  listingId: string;
  company: string;
  position: string;
  link: string;
  resumeUrl: string;
  /** False when the interview names a row that is no longer on the profile sheet. */
  linked: boolean;
  title: string;
  scheduledAt: string | null;
  durationMinutes: number;
  status: InterviewStatus;
  statusChangedAt: string | null;
  /** Not started and its time has passed. */
  needsOutcome: boolean;
  notes: string;
  source: "mail" | "manual";
  mailConnectionId: string | null;
  messageId: string;
  createdAt: string;
  /** True when the save matched an interview already on the list and was merged into it. */
  merged?: boolean;
  /** The newest rejection mail for this interview's application (same company, similar or unknown role). */
  rejection?: InterviewRejection | null;
  /** Rejected while still Not started, and not kept: ask whether to cancel it. */
  rejectionNeedsAttention?: boolean;
}

export interface InterviewSuggestion {
  id: string;
  mailConnectionId: string;
  messageId: string;
  subject: string;
  from: string;
  receivedAt: string | null;
  /** False while the mail is still being read. */
  read: boolean;
  company: string;
  position: string;
  title: string;
  scheduledAt: string | null;
  durationMinutes: number | null;
  candidates: InterviewRowOption[];
  /** An upcoming or undated interview for the same application: this mail most likely changes it. */
  sameAsInterviewId: string | null;
}

export interface InterviewBoard {
  profiles: { id: string; title: string }[];
  interviews: Interview[];
  suggestions: InterviewSuggestion[];
  counts: { notStarted: number; finished: number; notBilled?: number; cancelled: number; needsOutcome: number; suggestions: number; rejected?: number };
}

export interface InterviewSaveRequest {
  profileId: string;
  listingKey: string | null;
  company: string | null;
  position: string | null;
  link: string | null;
  title: string | null;
  scheduledAt: string | null;
  durationMinutes: number | null;
  notes: string | null;
  status: InterviewStatus | null;
  suggestionId: string | null;
}

export const interviewsQueryKey = ["job-interviews"] as const;

export function getInterviews(): Promise<InterviewBoard> {
  return getJson<InterviewBoard>("/api/job-application/interviews");
}

export function searchInterviewRows(query: string, profileId: string | null): Promise<InterviewRowOption[]> {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set("q", query.trim());
  }
  if (profileId) {
    params.set("profileId", profileId);
  }
  const text = params.toString();
  return getJson<InterviewRowOption[]>(`/api/job-application/interviews/rows${text ? `?${text}` : ""}`);
}

export function createInterview(request: InterviewSaveRequest): Promise<Interview> {
  return postJson<Interview>("/api/job-application/interviews", request);
}

export function updateInterview(id: string, request: InterviewSaveRequest): Promise<Interview> {
  return putJson<Interview>(`/api/job-application/interviews/${id}`, request);
}

export function setInterviewStatus(id: string, status: InterviewStatus): Promise<Interview> {
  return putJson<Interview>(`/api/job-application/interviews/${id}/status`, { status });
}

export function deleteInterview(id: string): Promise<void> {
  return deleteRequest(`/api/job-application/interviews/${id}`);
}

export function dismissInterviewSuggestion(id: string): Promise<void> {
  return postJson<void>(`/api/job-application/interviews/suggestions/${id}/dismiss`, {});
}

/** Copy a mail suggestion's time, name and length to an interview already on the list (a reschedule). */
export function mergeInterviewSuggestion(id: string, interviewId: string): Promise<Interview> {
  return postJson<Interview>(`/api/job-application/interviews/suggestions/${id}/merge`, { interviewId });
}

export interface InterviewRejection {
  mailboxId: string;
  messageId: string;
  receivedAt: string;
  subject: string;
  from: string;
}

/** "Keep interview": this rejection mail doesn't end it. */
export function keepInterviewDespiteRejection(id: string, messageId: string): Promise<Interview> {
  return postJson<Interview>(`/api/job-application/interviews/${id}/rejection/keep`, { messageId });
}

/**
 * Interviews that need the user: scheduled mails to add, past interviews without an outcome, and rejections to
 * confirm. One number for the Interviews tab badge and the side bar.
 */
export function interviewAttentionCount(data: Awaited<ReturnType<typeof getInterviews>> | undefined): number {
  return (data?.counts.suggestions ?? 0) + (data?.counts.needsOutcome ?? 0) + (data?.counts.rejected ?? 0);
}
