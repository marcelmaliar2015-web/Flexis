import { userFacingError } from "@/shared/api/errors";
import type { ApplicationsBoard } from "@/shared/api/applications";
import type { DashboardPace } from "@/shared/api/dashboard";
import { appPaths } from "@/shared/config/paths";
import type { AutomationPipelines } from "@/shared/types/automation";
import type { GoogleConnectionStatus } from "@/shared/types/google";
import type { HealthStatusDto } from "@/shared/types/health";
import type { JobFinancialBoard } from "@/shared/types/jobApplication";
import type { FetchFeed, JobrightAccount } from "@/shared/types/jobFetch";
import type { MailCheckInbox, MailCheckSettings } from "@/shared/types/mailCheck";
import type { JobPipelineBoard } from "@/shared/types/pipeline";
import type { JobResumeRun } from "@/shared/types/resume";

/** Links into the detailed pages. Statistics is its own page now (literal until paths.ts carries it everywhere). */
export const dashboardLinks = {
  statistics: "/statistics",
  applications: "/job-application?tab=applications",
  operations: appPaths.jobApplication,
  financial: "/job-application?tab=financial",
  resume: "/job-application?tab=resume",
  mailCheck: appPaths.mailCheck,
  automation: appPaths.automation,
  automationSources: appPaths.automationSourcesTab,
  automationPipelines: appPaths.automationPipelinesTab,
  automationMail: appPaths.automationMailTab,
  usage: appPaths.usage,
  logs: appPaths.logs,
  settings: appPaths.settingsGroupTab,
  health: appPaths.health,
} as const;

export type Severity = "critical" | "warning" | "info";

export type AttentionItem = {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  to: string;
  action: string;
  /** The button re-fetches instead of navigating (used for data that failed to load). */
  retry?: boolean;
};

/** A data source Needs attention depends on; "All clear" is only shown when every one of them loaded. */
export type CheckedSource = { name: string; failed: boolean; pending: boolean };

/** One item naming the sources that could not be loaded, or null when all loaded. */
export function unavailableItem(sources: CheckedSource[]): AttentionItem | null {
  const failed = sources.filter((source) => source.failed).map((source) => source.name);
  if (failed.length === 0) {
    return null;
  }
  return {
    id: "unavailable",
    severity: "critical",
    title: failed.length === sources.length ? "Flexis could not load your data" : "Some data could not be loaded",
    detail: `Not available: ${failed.join(", ")}. Problems in these areas can't be checked until they load.`,
    to: "",
    action: "Retry",
    retry: true,
  };
}

export function errorText(error: unknown): string {
  return userFacingError(error) ?? "Could not load this section.";
}

const countFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const moneyFormat = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatCount(value: number | null | undefined): string {
  return countFormat.format(typeof value === "number" && Number.isFinite(value) ? value : 0);
}

export function formatMoney(value: number | null | undefined): string {
  return moneyFormat.format(typeof value === "number" && Number.isFinite(value) ? value : 0);
}

export function formatUsdAmount(value: number | null | undefined): string {
  const amount = typeof value === "number" && Number.isFinite(value) ? value : 0;
  if (amount > 0 && amount < 0.01) {
    return "< $0.01";
  }
  return `$${amount.toFixed(2)}`;
}

export function formatShare(part: number, whole: number): string {
  if (whole <= 0) {
    return "—";
  }
  return `${Math.round((part / whole) * 100)}%`;
}

/** "in 12 min", "3 h ago" — short relative time for status lines. */
export function relativeTime(iso: string | null | undefined, now: number): string {
  if (!iso) {
    return "—";
  }
  const at = Date.parse(iso);
  if (Number.isNaN(at)) {
    return "—";
  }
  const diff = at - now;
  const minutes = Math.round(Math.abs(diff) / 60_000);
  let text: string;
  if (minutes < 1) {
    return diff >= 0 ? "now" : "just now";
  } else if (minutes < 60) {
    text = `${minutes} min`;
  } else if (minutes < 48 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    text = rest > 0 && hours < 10 ? `${hours} h ${rest} min` : `${hours} h`;
  } else {
    text = `${Math.round(minutes / 1440)} d`;
  }
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

/** A profile the dashboard can be filtered to. */
export type DashboardProfile = { id: string; title: string };

/** Every profile the dashboard knows, from the Applications board list and the Financial rows. */
export function dashboardProfiles(applications: ApplicationsBoard | undefined, financial: JobFinancialBoard | undefined): DashboardProfile[] {
  const byId = new Map<string, string>();
  for (const profile of applications?.profiles ?? []) byId.set(profile.id, profile.title);
  for (const row of financial?.rows ?? []) if (!byId.has(row.profileId)) byId.set(row.profileId, row.profileTitle);
  return [...byId].map(([id, title]) => ({ id, title: title || "Untitled profile" })).sort((a, b) => a.title.localeCompare(b.title));
}

/** Rows of several profiles' Applications boards as one board (summary counts added up). */
export function mergeBoards(boards: ApplicationsBoard[]): ApplicationsBoard | undefined {
  if (boards.length === 0) return undefined;
  if (boards.length === 1) return boards[0];
  return {
    ...boards[0],
    profileId: null,
    rows: boards.flatMap((board) => board.rows),
    mailsWithoutRow: boards.flatMap((board) => board.mailsWithoutRow),
    summary: {
      mailsPending: boards.reduce((sum, board) => sum + board.summary.mailsPending, 0),
      mails: boards.reduce((sum, board) => sum + board.summary.mails, 0),
    },
  };
}

/**
 * The Financial board for one profile (null = all profiles, unchanged). A profile with two sources has two rows
 * that each report the whole sheet, so its numbers come from one row, as the server does for the totals.
 */
export function scopeFinancial(board: JobFinancialBoard | undefined, profileId: string | null): JobFinancialBoard | undefined {
  if (!board || profileId === null) return board;
  const rows = board.rows.filter((row) => row.profileId === profileId);
  const row = rows[0];
  const pick = (value: number | undefined) => value ?? 0;
  return {
    ...board,
    rows,
    allPrice: pick(row?.price),
    allTotal: pick(row?.total),
    allReady: pick(row?.ready),
    allNotReady: pick(row?.notReady),
    allApplied: pick(row?.applied),
    allInterviews: pick(row?.interviews),
    allUnapplied: pick(row?.unapplied),
    todayAllPrice: pick(row?.todayPrice),
    todayAllTotal: pick(row?.todayTotal),
    todayAllReady: pick(row?.todayReady),
    todayAllNotReady: pick(row?.todayNotReady),
    todayAllApplied: pick(row?.todayApplied),
    todayAllInterviews: pick(row?.todayInterviews),
    todayAllUnapplied: pick(row?.todayUnapplied),
    archivedAllPrice: pick(row?.archivedPrice),
    archivedAllTotal: pick(row?.archivedTotal),
    archivedAllReady: pick(row?.archivedReady),
    archivedAllNotReady: pick(row?.archivedNotReady),
    archivedAllApplied: pick(row?.archivedApplied),
    archivedAllInterviews: pick(row?.archivedInterviews),
    archivedAllUnapplied: pick(row?.archivedUnapplied),
    lifetimeAllPrice: pick(row?.lifetimePrice),
    lifetimeAllTotal: pick(row?.lifetimeTotal),
    lifetimeAllReady: pick(row?.lifetimeReady),
    lifetimeAllNotReady: pick(row?.lifetimeNotReady),
    lifetimeAllApplied: pick(row?.lifetimeApplied),
    lifetimeAllInterviews: pick(row?.lifetimeInterviews),
    lifetimeAllUnapplied: pick(row?.lifetimeUnapplied),
  };
}

/** The server's 14 group days as chart points (labels in the group's time zone). */
export function paceDays(pace: DashboardPace | null | undefined, timeZone: string): DayPoint[] | null {
  if (!pace) return null;
  const label = new Intl.DateTimeFormat(undefined, { timeZone, month: "short", day: "numeric" });
  const weekday = new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short" });
  // Noon of the day, so a label never falls on the previous date.
  return pace.days.map((day) => {
    const middle = new Date(Date.parse(day.start) + 12 * 3_600_000);
    return { key: day.start, label: label.format(middle), weekday: weekday.format(middle), added: day.added, applied: day.applied };
  });
}

/** yyyy-MM-dd of an instant in the user's time zone. */
export function dayKey(value: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof value === "string" ? new Date(value) : value);
}

export type DayPoint = {
  key: string;
  label: string;
  weekday: string;
  added: number;
  applied: number;
};

export type ApplicationTotals = {
  addedToday: number;
  appliedToday: number;
  addedYesterday: number;
  appliedYesterday: number;
  applied: number;
  confirmed: number;
  noMail: number;
  notMarked: number;
  mailsPending: number;
  days: DayPoint[];
};

/** Calendar-day counts (user time zone) from the Applications board: rows added and rows first marked Applied. */
export function applicationTotals(
  board: ApplicationsBoard | undefined,
  timeZone: string,
  dayCount = 14,
): ApplicationTotals {
  const rows = board?.rows ?? [];
  const now = new Date();
  const days: DayPoint[] = [];
  const index = new Map<string, DayPoint>();
  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const at = new Date(now.getTime() - offset * 86_400_000);
    const key = dayKey(at, timeZone);
    if (index.has(key)) {
      continue;
    }
    const point: DayPoint = {
      key,
      label: new Intl.DateTimeFormat(undefined, { timeZone, month: "short", day: "numeric" }).format(at),
      weekday: new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short" }).format(at),
      added: 0,
      applied: 0,
    };
    days.push(point);
    index.set(key, point);
  }

  let applied = 0;
  let confirmed = 0;
  let noMail = 0;
  let notMarked = 0;
  for (const row of rows) {
    if (row.addedAt) {
      const point = index.get(dayKey(row.addedAt, timeZone));
      if (point) point.added += 1;
    }
    if (row.markedAppliedAt) {
      const point = index.get(dayKey(row.markedAppliedAt, timeZone));
      if (point) point.applied += 1;
    }
    if (row.check === "confirmed") {
      confirmed += 1;
      applied += 1;
    } else if (row.check === "no-mail") {
      noMail += 1;
      applied += 1;
    } else if (row.check === "not-marked") {
      notMarked += 1;
    }
  }

  const today = days.at(-1);
  const yesterday = days.at(-2);
  return {
    addedToday: today?.added ?? 0,
    appliedToday: today?.applied ?? 0,
    addedYesterday: yesterday?.added ?? 0,
    appliedYesterday: yesterday?.applied ?? 0,
    applied,
    confirmed,
    noMail,
    notMarked,
    mailsPending: board?.summary.mailsPending ?? 0,
    days,
  };
}

/** `slot` is the categorical chart slot (ui/charts), null for the neutral "Other" gray. */
export type StatusSlice = { key: string; label: string; value: number; slot: number | null };

/**
 * Main-sheet status mix. Fixed order so colors never move between visits; adjacent colors are CVD-checked
 * (indigo · amber · violet · sky · gray).
 */
export function statusSlices(board: JobFinancialBoard | undefined): StatusSlice[] {
  if (!board) {
    return [];
  }
  // A partition of the rows: rows with Status Interview are already in Applied (interviews themselves are counted
  // from Job Application → Interviews, not from rows), so they get no slice of their own.
  const known = board.allApplied + board.allUnapplied + board.allNotReady;
  return [
    { key: "applied", label: "Applied (incl. Interview)", value: board.allApplied, slot: 0 },
    { key: "waiting", label: "Ready, not applied", value: board.allUnapplied, slot: 1 },
    { key: "notReady", label: "Not ready (no resume)", value: board.allNotReady, slot: 2 },
    { key: "closed", label: "Other (Invalid, Expired…)", value: Math.max(board.allTotal - known, 0), slot: null },
  ];
}

/** Dashboard view of job fetch: feeds (no preset seeding) plus the jobright account. */
export type JobFetchStatus = { feeds: FetchFeed[]; jobright: JobrightAccount };

/** The jobright session expired and an enabled feed still uses the jobright engine. */
export function jobrightExpiredInUse(status: JobFetchStatus): boolean {
  return (
    status.jobright.hasSession
    && status.jobright.sessionState === "expired"
    && status.feeds.some((feed) => feed.engines.some((engine) => engine.engine === "jobright" && engine.enabled))
  );
}

export type ServiceState = "running" | "ok" | "warning" | "error" | "off";

export type ServiceRow = {
  id: string;
  name: string;
  state: ServiceState;
  stateLabel: string;
  detail: string;
  next: string;
  to: string;
};

export function serviceRows(input: {
  jobFetch: JobFetchStatus | undefined;
  automation: AutomationPipelines | undefined;
  mail: MailCheckSettings | undefined;
  resumeRuns: JobResumeRun[] | undefined;
  now: number;
  /** Sources that failed to load; each still gets a row so nothing silently disappears. */
  failed?: Partial<Record<"jobFetch" | "pipelines" | "resume" | "mail", boolean>>;
}): ServiceRow[] {
  const rows: ServiceRow[] = [];
  const { jobFetch, automation, mail, resumeRuns, now } = input;
  const failed = input.failed ?? {};
  const unavailable = (id: string, name: string, to: string): ServiceRow => ({
    id,
    name,
    state: "error",
    stateLabel: "Unavailable",
    detail: "Status could not be loaded. Use Refresh to try again.",
    next: "—",
    to,
  });

  if (!jobFetch && failed.jobFetch) rows.push(unavailable("job-fetch", "Job fetch", dashboardLinks.automationSources));
  if (jobFetch) {
    const { feeds } = jobFetch;
    const running = feeds.filter((feed) => feed.running);
    const jobrightExpired = jobrightExpiredInUse(jobFetch);
    const lastRuns = feeds.filter((feed) => feed.lastRun).map((feed) => ({ feed, run: feed.lastRun! }));
    let state: ServiceState;
    let stateLabel: string;
    let detail: string;
    if (running.length > 0) {
      const progress = running[0].running!;
      state = "running";
      stateLabel = "Fetching";
      detail = `${running[0].name}: ${progress.message} · read ${formatCount(progress.read)}, added ${formatCount(progress.added)}${running.length > 1 ? ` (+${running.length - 1} more feed${running.length > 2 ? "s" : ""})` : ""}`;
    } else if (feeds.length === 0) {
      state = "off";
      stateLabel = "No feeds";
      detail = "Create a feed to fetch jobs into a source tab.";
    } else if (jobrightExpired) {
      state = "error";
      stateLabel = "Session expired";
      detail = "Paste a fresh jobright session; other engines keep running.";
    } else if (lastRuns.length > 0) {
      const failedRun = lastRuns.some(({ run }) => run.status === "failed");
      const partialRun = lastRuns.some(({ run }) => run.status !== "ok");
      state = failedRun ? "error" : partialRun ? "warning" : "ok";
      stateLabel = failedRun ? "Failed" : partialRun ? "Partly done" : "Healthy";
      detail = lastRuns
        .map(({ feed, run }) => `${feed.name} ${relativeTime(run.at, now)}: ${run.status === "failed" ? "failed" : `added ${formatCount(run.added)}`}`)
        .join(" · ");
    } else {
      state = "ok";
      stateLabel = "Ready";
      detail = `${feeds.length} feed${feeds.length === 1 ? "" : "s"}; no run yet.`;
    }
    const next = feeds
      .filter((feed) => feed.enabled && feed.intervalHours > 0 && feed.nextRunAt)
      .map((feed) => feed.nextRunAt!)
      .sort()[0];
    rows.push({
      id: "job-fetch",
      name: "Job fetch",
      state,
      stateLabel,
      detail,
      next: feeds.length === 0 ? "—" : next ? nextRunLabel(next, now) : feeds.some((feed) => feed.enabled && feed.intervalHours > 0) ? "Within a minute" : "Manual only",
      to: dashboardLinks.automationSources,
    });
  }

  if (!automation && failed.pipelines) rows.push(unavailable("pipelines", "Pipeline updates", dashboardLinks.automationPipelines));
  if (automation) {
    const enabled = automation.pipelines.filter((item) => item.enabled);
    const next = enabled
      .map((item) => item.nextRunAt)
      .filter((value): value is string => Boolean(value))
      .sort()[0];
    let state: ServiceState;
    let stateLabel: string;
    let detail: string;
    if (automation.running) {
      state = "running";
      stateLabel = "Running";
      const done = automation.running.items.filter((item) => item.state === "done" || item.state === "warning" || item.state === "failed").length;
      detail = `${done} of ${automation.running.items.length} pipelines updated`;
    } else if (enabled.length === 0) {
      state = "off";
      stateLabel = "Off";
      detail = `${automation.pipelines.length} pipeline${automation.pipelines.length === 1 ? "" : "s"}, none scheduled`;
    } else if (automation.lastRun) {
      const run = automation.lastRun;
      state = run.outcome === "failed" ? "error" : run.outcome === "warning" ? "warning" : "ok";
      stateLabel = run.outcome === "failed" ? "Failed" : run.outcome === "warning" ? "Warnings" : "Healthy";
      detail = `Last run ${relativeTime(run.finishedAt ?? run.queuedAt, now)}: ${formatCount(run.added)} added, ${formatCount(run.resumesQueued)} resumes queued`;
    } else {
      state = "ok";
      stateLabel = "Scheduled";
      detail = `${enabled.length} pipeline${enabled.length === 1 ? "" : "s"} scheduled`;
    }
    rows.push({
      id: "pipelines",
      name: "Pipeline updates",
      state,
      stateLabel,
      detail,
      next: next ? nextRunLabel(next, now) : enabled.length > 0 ? "—" : "Manual only",
      to: dashboardLinks.automationPipelines,
    });
  }

  if (!resumeRuns && failed.resume) rows.push(unavailable("resume", "Resume generation", dashboardLinks.resume));
  if (resumeRuns) {
    const running = resumeRuns.filter((run) => run.state === "running");
    const latest = [...resumeRuns].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    let state: ServiceState;
    let stateLabel: string;
    let detail: string;
    if (running.length > 0) {
      const total = running.reduce((sum, run) => sum + run.total, 0);
      const completed = running.reduce((sum, run) => sum + run.completed, 0);
      state = "running";
      stateLabel = "Generating";
      detail = `${formatCount(completed)} of ${formatCount(total)} resumes done`;
    } else if (latest) {
      state = latest.failed > 0 ? "warning" : "ok";
      stateLabel = latest.failed > 0 ? `${latest.failed} failed` : "Healthy";
      detail = `Last run ${relativeTime(latest.finishedAt ?? latest.startedAt, now)}: ${formatCount(latest.succeeded)} of ${formatCount(latest.total)} succeeded`;
    } else {
      state = "off";
      stateLabel = "Idle";
      detail = "No resume run yet.";
    }
    rows.push({
      id: "resume",
      name: "Resume generation",
      state,
      stateLabel,
      detail,
      next: running.length > 0 ? "In progress" : "With pipeline runs",
      to: dashboardLinks.resume,
    });
  }

  if (!mail && failed.mail) rows.push(unavailable("mail", "Mail Check", dashboardLinks.automationMail));
  if (mail) {
    let state: ServiceState;
    let stateLabel: string;
    let detail: string;
    if (mail.mailboxes.length === 0) {
      state = "off";
      stateLabel = "No mailbox";
      detail = "Connect Gmail or Outlook on Mail Check.";
    } else if (!mail.hasApiKey) {
      state = "error";
      stateLabel = "No API key";
      detail = "Assign an AI key on Settings → API keys.";
    } else if (mail.lastError) {
      state = "error";
      stateLabel = "Error";
      detail = mail.lastError;
    } else if (!mail.autoCheckEnabled) {
      state = "off";
      stateLabel = "Auto-check off";
      detail = mail.lastRunAt ? `Last check ${relativeTime(mail.lastRunAt, now)}` : "Not checked yet.";
    } else {
      state = mail.lastErrors > 0 ? "warning" : "ok";
      stateLabel = mail.lastErrors > 0 ? `${mail.lastErrors} errors` : "Healthy";
      detail = mail.lastRunAt
        ? `Last check ${relativeTime(mail.lastRunAt, now)} · ${mail.mailboxes.length} mailbox${mail.mailboxes.length === 1 ? "" : "es"}`
        : "Waiting for the first check.";
    }
    rows.push({
      id: "mail",
      name: "Mail Check",
      state,
      stateLabel,
      detail,
      next: mail.autoCheckEnabled && mail.mailboxes.length > 0 ? `Every ${mail.autoCheckIntervalSeconds} s` : "Manual only",
      to: dashboardLinks.automationMail,
    });
  }

  return rows;
}

const severityRank: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/** Only things the user should act on. Healthy states are shown in the status panel, not here. */
export function attentionItems(input: {
  health: HealthStatusDto | undefined;
  google: GoogleConnectionStatus | undefined;
  pipeline: JobPipelineBoard | undefined;
  financial: JobFinancialBoard | undefined;
  jobFetch: JobFetchStatus | undefined;
  automation: AutomationPipelines | undefined;
  mail: MailCheckSettings | undefined;
  needAction: MailCheckInbox | undefined;
  resumeRuns: JobResumeRun[] | undefined;
  applications: ApplicationTotals | undefined;
  isAdmin: boolean;
  now: number;
}): AttentionItem[] {
  const items: AttentionItem[] = [];
  const { health, google, pipeline, financial, jobFetch, automation, mail, needAction, resumeRuns, applications, now } = input;

  if (health && health.status !== "Healthy") {
    const failing = health.checks.filter((check) => check.status !== "Healthy").map((check) => check.name);
    items.push({
      id: "health",
      severity: "critical",
      title: "A platform check is failing",
      detail: failing.length > 0 ? failing.join(", ") : "A dependency check failed.",
      to: dashboardLinks.health,
      action: "Open Health",
    });
  }

  if (google && !google.configured) {
    items.push({
      id: "google-client",
      severity: "critical",
      title: "Google client is not set up",
      detail: input.isAdmin
        ? "Save the Google Cloud client in Settings → Group before anyone can connect."
        : "An Admin of your group must save the Google Cloud client in Settings → Group.",
      to: dashboardLinks.settings,
      action: "Open Settings",
    });
  } else if (google && !google.connected) {
    items.push({
      id: "google",
      severity: "critical",
      title: "Google is not connected",
      detail: "Sheets, Drive and counts on this page stay empty until you connect Google.",
      to: dashboardLinks.operations,
      action: "Connect",
    });
  } else if (google) {
    const limited = google.fallbackClients.filter(
      (client) => client.rateLimitedUntil && Date.parse(client.rateLimitedUntil) > now,
    );
    if (limited.length > 0) {
      items.push({
        id: "google-limit",
        severity: "info",
        title: "Google is rate limiting a client",
        detail: `${limited.map((client) => client.label).join(", ")} paused until ${relativeTime(limited[0].rateLimitedUntil, now).replace("in ", "")} from now.`,
        to: dashboardLinks.settings,
        action: "Open Settings",
      });
    }
  }

  const needCount = needAction?.items.length ?? 0;
  if (needCount > 0) {
    items.push({
      id: "need-action",
      severity: "warning",
      title: `${formatCount(needCount)} mail${needCount === 1 ? "" : "s"} need your action`,
      detail: "Interviews, assessments or replies the classifier marked as needing you.",
      to: dashboardLinks.mailCheck,
      action: "Open Mail Check",
    });
  }

  if (jobFetch && jobrightExpiredInUse(jobFetch)) {
    items.push({
      id: "jobright-session",
      severity: "critical",
      title: "jobright session expired",
      detail: "Feeds skip the jobright engine until you paste a fresh session.",
      to: dashboardLinks.automationSources,
      action: "Fix session",
    });
  }
  for (const feed of jobFetch?.feeds ?? []) {
    const run = feed.lastRun;
    if (run && !feed.running && (run.status === "failed" || run.status === "partial")) {
      items.push({
        id: `job-fetch-run:${feed.id}`,
        severity: run.status === "failed" ? "warning" : "info",
        title: run.status === "failed" ? `${feed.name}: fetch failed` : `${feed.name}: some engines stopped early`,
        detail: run.message,
        to: dashboardLinks.automationSources,
        action: "View feeds",
      });
    }
  }

  if (automation?.lastRun && !automation.running && automation.lastRun.outcome === "failed") {
    items.push({
      id: "automation-run",
      severity: "warning",
      title: "Last pipeline run failed",
      detail: automation.lastRun.message || "Open Automation to see which pipeline failed.",
      to: dashboardLinks.automationPipelines,
      action: "View run",
    });
  }

  if (mail && mail.mailboxes.length > 0 && !mail.hasApiKey) {
    items.push({
      id: "mail-key",
      severity: "warning",
      title: "Mail Check has no AI key",
      detail: "Mail cannot be classified until a key is assigned on Settings → API keys.",
      to: "/settings?tab=api-keys",
      action: "Assign key",
    });
  } else if (mail?.lastError) {
    items.push({
      id: "mail-error",
      severity: "warning",
      title: "Mail Check reported an error",
      detail: mail.lastError,
      to: dashboardLinks.mailCheck,
      action: "Open Mail Check",
    });
  }

  const recentFailed = (resumeRuns ?? []).filter(
    (run) => run.state !== "running" && run.failed > 0 && now - Date.parse(run.finishedAt ?? run.startedAt) < 86_400_000,
  );
  if (recentFailed.length > 0) {
    const failed = recentFailed.reduce((sum, run) => sum + run.failed, 0);
    items.push({
      id: "resume-failed",
      severity: "info",
      title: `${formatCount(failed)} resume${failed === 1 ? "" : "s"} failed in the last 24 h`,
      detail: "Retry them from Resume generation.",
      to: dashboardLinks.resume,
      action: "Open Resume",
    });
  }

  if (applications && applications.notMarked > 0) {
    items.push({
      id: "not-marked",
      severity: "info",
      title: `${formatCount(applications.notMarked)} confirmation mail${applications.notMarked === 1 ? "" : "s"} for rows not marked Applied`,
      detail: "A company confirmed your application but the row's Status is still blank.",
      to: dashboardLinks.applications,
      action: "Review",
    });
  }

  if (google?.connected && pipeline) {
    if (pipeline.profiles.length === 0) {
      items.push({
        id: "profiles",
        severity: "info",
        title: "No profiles yet",
        detail: "Create a profile on Job Application → Profiles.",
        to: appPaths.jobApplicationProfilesTab,
        action: "Create profile",
      });
    } else if (pipeline.sources.length === 0) {
      items.push({
        id: "sources",
        severity: "info",
        title: "No sources yet",
        detail: "Create a source with a location tab on Job Application → Sources.",
        to: appPaths.jobApplicationSourcesTab,
        action: "Create source",
      });
    } else if (pipeline.entries.length === 0) {
      items.push({
        id: "pipeline",
        severity: "info",
        title: "No pipeline yet",
        detail: "Pair a profile with a source location on Pipeline.",
        to: dashboardLinks.operations,
        action: "Open Pipeline",
      });
    } else if (financial && financial.allTotal === 0) {
      items.push({
        id: "listings",
        severity: "info",
        title: "Profile sheets are empty",
        detail: "Run Update on Pipeline to copy listings onto the profile sheet.",
        to: dashboardLinks.operations,
        action: "Open Pipeline",
      });
    }
  }

  return items.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
}

export const categoryLabels: Record<string, string> = {
  pipeline: "Pipeline",
  catalog: "Catalog",
  financial: "Financial",
  account: "Account",
  automation: "Automation",
  resume: "Resume",
  sources: "Sources",
};

/** A next-run time that already passed means the run is due (e.g. the server was busy or restarting), not "x ago". */
function nextRunLabel(iso: string | null | undefined, now: number): string {
  const time = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(time) && time <= now ? "Due now" : relativeTime(iso, now);
}
