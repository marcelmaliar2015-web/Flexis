import { useQueries, useQuery } from "@tanstack/react-query";
import { applicationsQueryKey, getApplications, type ApplicationsBoard } from "@/shared/api/applications";
import { automationPipelinesQueryKey, getAutomationPipelines } from "@/shared/api/automation";
import { getJobFinancialBoard, jobFinancialQueryKey } from "@/shared/api/financial";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import { getHealthStatus, healthQueryKey } from "@/shared/api/health";
import { jobApplicationLogsQueryKey, listJobApplicationLogs } from "@/shared/api/jobApplicationLogs";
import { getJobrightAccount, listFetchFeeds } from "@/shared/api/jobFetch";
import {
  getMailCheckNeedAction,
  getMailCheckSettings,
  mailCheckNeedActionQueryKey,
  mailCheckSettingsQueryKey,
} from "@/shared/api/mailCheck";
import { getJobPipelineBoard, jobPipelineQueryKey } from "@/shared/api/pipeline";
import { jobResumeRunsQueryKey, listJobResumeRuns } from "@/shared/api/resume";
import { useAuth, usePermissions } from "@/shared/auth/AuthProvider";
import type { JobApplicationLogQuery } from "@/shared/types/jobApplication";
import type { JobFetchStatus } from "@/features/dashboard/dashboardStats";

/** One profile's Applications board as the dashboard loads it. */
export type ProfileBoardState = { profileId: string; board: ApplicationsBoard | undefined; isPending: boolean; error: unknown };

const recentLogsQuery: JobApplicationLogQuery = { page: 1, pageSize: 8 };


/**
 * Every query the dashboard reads. Keys are the same ones the detail pages use, so opening the dashboard
 * after another page is instant and both stay in sync. Each section renders on its own query, so one slow
 * or failing source never blanks the whole page.
 */
export function useDashboardData() {
  const auth = useAuth();
  const permissions = usePermissions();
  // "Admin" here means: may change the group's Google/Microsoft clients (Settings → Group).
  const isAdmin = permissions.canEdit("Integrations");
  // Only ask for what the active group lets this user see (ADR 061); hidden areas would answer 403.
  const can = {
    jobApplication: permissions.canView("JobApplication"),
    applications: permissions.canView("JobApplication") || permissions.canView("Statistics"),
    mail: permissions.canView("MailCheck"),
    automation: permissions.canView("Automation"),
    usage: permissions.canView("Usage"),
    logs: permissions.canView("Logs"),
    google:
      permissions.canView("Integrations") ||
      permissions.canView("JobApplication") ||
      permissions.canView("MailCheck") ||
      permissions.canView("Automation"),
  };

  const google = useQuery({ queryKey: googleConnectionQueryKey, queryFn: getGoogleConnection, enabled: can.google });
  const connected = google.data?.connected === true;

  const health = useQuery({ queryKey: healthQueryKey, queryFn: getHealthStatus, refetchInterval: 120_000 });
  const pipeline = useQuery({ queryKey: jobPipelineQueryKey, queryFn: getJobPipelineBoard, enabled: connected && can.jobApplication });
  const financial = useQuery({ queryKey: jobFinancialQueryKey, queryFn: getJobFinancialBoard, enabled: connected && can.jobApplication });
  const applications = useQuery({
    queryKey: applicationsQueryKey(null),
    queryFn: () => getApplications(null),
    enabled: connected && can.applications,
    // Mail matching makes this the heaviest call on the page; a minute-old copy is fine for an overview.
    staleTime: 60_000,
  });
  // The default board lists every profile; the other profiles' boards are loaded too, so the dashboard can show
  // all profiles together or any one of them.
  const otherProfileIds = (applications.data?.profiles ?? [])
    .map((profile) => profile.id)
    .filter((id) => id !== applications.data?.profileId);
  const otherApplications = useQueries({
    queries: otherProfileIds.map((id) => ({
      queryKey: applicationsQueryKey(id),
      queryFn: () => getApplications(id),
      enabled: connected && can.applications,
      staleTime: 60_000,
    })),
  });
  const applicationBoards: ProfileBoardState[] = [
    ...(applications.data?.profileId
      ? [{ profileId: applications.data.profileId, board: applications.data, isPending: false, error: applications.error }]
      : []),
    ...otherProfileIds.map((id, index) => ({
      profileId: id,
      board: otherApplications[index]?.data,
      isPending: otherApplications[index]?.isPending ?? true,
      error: otherApplications[index]?.error ?? null,
    })),
  ];

  // Feeds + jobright account only: the full overview seeds presets, which the dashboard should not do.
  const jobFetch = useQuery({
    queryKey: ["job-fetch", "dashboard"],
    queryFn: async (): Promise<JobFetchStatus> => {
      const [feeds, jobright] = await Promise.all([listFetchFeeds(), getJobrightAccount()]);
      return { feeds, jobright };
    },
    enabled: can.automation || can.jobApplication,
    refetchInterval: (query) => (query.state.data?.feeds.some((feed) => feed.running) ? 3_000 : 60_000),
  });
  const automation = useQuery({
    queryKey: automationPipelinesQueryKey,
    queryFn: getAutomationPipelines,
    enabled: can.automation,
    refetchInterval: (query) => (query.state.data?.running ? 2_000 : 60_000),
  });
  const resumeRuns = useQuery({
    queryKey: jobResumeRunsQueryKey,
    queryFn: listJobResumeRuns,
    enabled: connected && can.jobApplication,
    refetchInterval: (query) => ((query.state.data ?? []).some((run) => run.state === "running") ? 2_500 : 60_000),
  });
  const mail = useQuery({ queryKey: mailCheckSettingsQueryKey, queryFn: getMailCheckSettings, enabled: can.mail });
  const needAction = useQuery({ queryKey: mailCheckNeedActionQueryKey, queryFn: getMailCheckNeedAction, enabled: can.mail });
  const logs = useQuery({
    queryKey: jobApplicationLogsQueryKey(recentLogsQuery),
    queryFn: () => listJobApplicationLogs(recentLogsQuery),
    select: (page) => page.items,
    enabled: can.logs,
    refetchInterval: 60_000,
  });

  return {
    user: auth.user,
    isAdmin,
    can,
    connected,
    google,
    health,
    pipeline,
    financial,
    applications,
    applicationBoards,
    jobFetch,
    automation,
    resumeRuns,
    mail,
    needAction,
    logs,
  };
}

export type DashboardData = ReturnType<typeof useDashboardData>;
