import { userFacingError } from "@/shared/api/errors";
import type { MailCheckAction, MailCheckMailboxProvider, MailCheckRunTiming } from "@/shared/types/mailCheck";

export function errorMessage(error: unknown): string | null {
  return userFacingError(error);
}

export function mailboxMessageUrl(
  provider: MailCheckMailboxProvider | string,
  threadId: string,
  id: string,
  mailboxEmail?: string,
): string {
  if (provider === "outlook") {
    const login = mailboxEmail ? `?login_hint=${encodeURIComponent(mailboxEmail)}` : "";
    return `https://outlook.office.com/mail/deeplink/read/${encodeURIComponent(id)}${login}`;
  }

  // authuser picks the connected account; /u/0/ would open whichever Google account is first in the browser.
  const target = threadId.length > 0 ? threadId : id;
  const account = mailboxEmail ? `?authuser=${encodeURIComponent(mailboxEmail)}` : "u/0/";
  return `https://mail.google.com/mail/${account}#all/${target}`;
}

export function providerLabel(provider: MailCheckMailboxProvider | string): string {
  if (provider === "outlook") {
    return "Outlook";
  }
  if (provider === "gmail") {
    return "Gmail";
  }
  return "Mailbox";
}

export const mailCheckActionLabels: Record<string, string> = {
  pin: "Pinned",
  unpin: "Unpinned",
  trash: "Trashed",
  restore: "Restored",
  relabel: "Label changed",
  mark_read: "Marked read",
  mark_unread: "Marked unread",
  keep: "Left in inbox",
  already_checked: "Already labeled",
  error: "Error",
  run_completed: "Run completed",
};

export function actionLabel(action: MailCheckAction | string): string {
  return mailCheckActionLabels[action] ?? action;
}

function formatScanTimestamp(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatMailboxScanStatus(
  mailbox: {
    checkedNewestAt: string | null;
    checkedUntilAt: string | null;
    scanCaughtUp: boolean;
  },
  timeZone: string,
): string {
  const newest = mailbox.checkedNewestAt ?? null;
  const oldest = mailbox.checkedUntilAt ?? null;

  if (!newest && !oldest) {
    return mailbox.scanCaughtUp ? "Caught up" : "Not checked yet";
  }

  const parts: string[] = [];
  if (newest) {
    parts.push(`Latest classified ${formatScanTimestamp(newest, timeZone)}`);
  }

  if (oldest) {
    parts.push(`Earliest in queue ${formatScanTimestamp(oldest, timeZone)}`);
  }

  const status = parts.join(" · ");
  return mailbox.scanCaughtUp ? `${status} · caught up` : status;
}

function formatTimingMs(value: number): string {
  if (value < 1000) {
    return `${value} ms`;
  }

  return `${(value / 1000).toFixed(1)} s`;
}

export type MailCheckTimingRow = {
  label: string;
  ms: number;
  hint: string;
};

export function mailCheckTimingRows(timing: MailCheckRunTiming): MailCheckTimingRow[] {
  return [
    {
      label: "Wait for lock",
      ms: timing.lockMs,
      hint: "Time blocked because only one Mail Check run uses the server at a time",
    },
    {
      label: "Refresh token",
      ms: timing.tokenMs,
      hint: "OAuth access token for Gmail or Outlook",
    },
    {
      label: "Ensure labels",
      ms: timing.labelsMs,
      hint: "List and create Flexis labels or categories",
    },
    {
      label: "Scan",
      ms: timing.scanMs,
      hint: "Finding the next unprocessed message in Gmail or Outlook",
    },
    {
      label: "Fetch",
      ms: timing.fetchMs,
      hint: "Downloading subject and body from the mailbox",
    },
    {
      label: "Classify",
      ms: timing.classifyMs,
      hint: "AI label request",
    },
    {
      label: "Apply",
      ms: timing.applyMs,
      hint: "Label, pin, trash, mark read, and save progress",
    },
  ];
}

export function formatMailCheckTimingSummary(timing: MailCheckRunTiming): string {
  if (timing.totalMs <= 0) {
    return "";
  }

  const rows = mailCheckTimingRows(timing)
    .filter((row) => row.ms > 0)
    .sort((left, right) => right.ms - left.ms)
    .map((row) => `${row.label} ${formatTimingMs(row.ms)}`);

  return `${formatTimingMs(timing.totalMs)} total · ${rows.join(" · ")}`;
}
