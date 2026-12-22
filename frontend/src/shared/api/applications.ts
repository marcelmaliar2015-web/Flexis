import { getJson } from "@/shared/api/client";

export type ApplicationCheck = "confirmed" | "no-mail" | "not-marked" | "none";

export interface ApplicationMail {
  mailboxId: string;
  messageId: string;
  receivedAt: string;
  subject: string;
  from: string;
  company: string;
  role: string;
  /** "mail" = named in the mail, "sender" = only the sender's domain. */
  companySource: "mail" | "sender";
  companyMatch: "exact" | "close";
  roleMatch: "same" | "similar" | "different" | "missing";
  tiedRows: number;
}

export interface ApplicationRow {
  tab: string;
  rowNumber: number;
  company: string;
  position: string;
  link: string;
  salaryRange: string;
  status: string;
  /** The row's Added cell (UTC); null when blank or unreadable. */
  addedAt: string | null;
  markedAppliedAt: string | null;
  appliedBeforeTracking: boolean;
  mail: ApplicationMail | null;
  mailCount: number;
  check: ApplicationCheck;
  /** Permanent job ID (FX-00123); empty when the row has no resume or link. */
  listingId: string;
  /** Resume (Download) link; empty when there is none. */
  resumeUrl: string;
  /** The newest rejection mail matched to this row, or null. */
  rejection?: ApplicationMail | null;
}

export interface ApplicationUnmatchedMail {
  mailboxId: string;
  messageId: string;
  receivedAt: string;
  subject: string;
  from: string;
  company: string;
  role: string;
  reason: "pending" | "no-company" | "no-row";
}

export interface ApplicationsBoard {
  profiles: { id: string; title: string }[];
  profileId: string | null;
  mainTab: string;
  rows: ApplicationRow[];
  mailsWithoutRow: ApplicationUnmatchedMail[];
  summary: { mailsPending: number; mails: number; rejected?: number };
  trackingSince: string | null;
}

export const applicationsQueryKey = (profileId: string | null) => ["job-applications", profileId ?? "default"] as const;

export function getApplications(profileId: string | null): Promise<ApplicationsBoard> {
  return getJson<ApplicationsBoard>(
    `/api/job-application/applications${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`,
  );
}
