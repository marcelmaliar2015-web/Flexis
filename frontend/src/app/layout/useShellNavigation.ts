import { useIsMutating, useQuery } from "@tanstack/react-query";
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartColumn,
  CircleHelp,
  Gauge,
  LayoutDashboard,
  Mail,
  ScrollText,
  Settings,
  Workflow,
} from "lucide-react";
import { useMailCheckRunState } from "@/app/providers/MailCheckRunProvider";
import { usePipelineBulkRunState } from "@/app/providers/PipelineBulkRunProvider";
import { useAutomationRun } from "@/features/automation/useAutomationRun";
import { useResumeRuns } from "@/features/jobApplication/useResumeRuns";
import {
  getMailCheckNeedAction,
  getMailCheckSettings,
  mailCheckNeedActionQueryKey,
  mailCheckSettingsQueryKey,
} from "@/shared/api/mailCheck";
import { getInterviews, interviewAttentionCount, interviewsQueryKey } from "@/shared/api/interviews";
import { useTodayInterviewCount } from "@/features/calendar/useTodayInterviewCount";
import { jobPipelineRunMutationKey } from "@/shared/api/pipeline";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { appPaths } from "@/shared/config/paths";
import type { PermissionArea } from "@/shared/types/groups";
import type { ShellBreadcrumb, ShellNavItem, ShellNavSection } from "@/ui/shell/types";

type NavDefinition = Omit<ShellNavItem, "busy" | "busyTitle" | "count" | "countTone" | "viewOnly"> & { area?: PermissionArea };

// Items with an area are hidden when the user's access to it in the active group is Hidden (ADR 061).
const sectionDefinitions: { id: string; label: string; items: NavDefinition[] }[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { id: "dashboard", label: "Dashboard", path: appPaths.dashboard, icon: LayoutDashboard },
      { id: "job-application", label: "Job Application", path: appPaths.jobApplication, icon: BriefcaseBusiness, area: "JobApplication" },
      { id: "calendar", label: "Calendar", path: appPaths.calendar, icon: CalendarDays, area: "JobApplication" },
      { id: "mail-check", label: "Mail Check", path: appPaths.mailCheck, icon: Mail, area: "MailCheck" },
      { id: "statistics", label: "Statistics", path: appPaths.statistics, icon: ChartColumn, area: "Statistics" },
    ],
  },
  {
    id: "automate",
    label: "Automate",
    items: [{ id: "automation", label: "Automation", path: appPaths.automation, icon: Workflow, area: "Automation" }],
  },
  {
    id: "insights",
    label: "Insights",
    items: [
      { id: "usage", label: "Usage", path: appPaths.usage, icon: Gauge, area: "Usage" },
      { id: "logs", label: "Logs", path: appPaths.logs, icon: ScrollText, area: "Logs" },
    ],
  },
];

const footerDefinitions: NavDefinition[] = [
  {
    id: "settings",
    label: "Settings",
    path: appPaths.settings,
    icon: Settings,
    match: (pathname) => pathname.startsWith("/devices/") || pathname === appPaths.users || pathname === appPaths.health,
  },
  { id: "help", label: "Help", path: appPaths.help, icon: CircleHelp },
];

type NavActivity = { busy: boolean; busyTitle: string };

function useNavActivity(): Record<string, NavActivity | undefined> {
  const bulkRun = usePipelineBulkRunState();
  const mailCheckRun = useMailCheckRunState();
  const pipelineRowRuns = useIsMutating({ mutationKey: jobPipelineRunMutationKey });
  const resumeRuns = useResumeRuns();
  const automation = useAutomationRun(usePermissions().canView("Automation"));
  const pipelineBusy = bulkRun.running || pipelineRowRuns > 0 || automation.running !== null;

  return {
    "job-application": {
      busy: pipelineBusy || resumeRuns.running,
      busyTitle: pipelineBusy ? "Pipeline run in progress" : "Resume generation in progress",
    },
    "mail-check": {
      busy: mailCheckRun.checking,
      busyTitle: "Manual check in progress",
    },
    automation: {
      busy: automation.running !== null,
      busyTitle: automation.running?.trigger === "schedule" ? "Scheduled pipeline run in progress" : "Pipeline run in progress",
    },
  };
}

/** Need-action mail count for the Mail Check nav pill (same query the Mail Check page uses). */
function useNeedActionCount(enabled: boolean): number {
  const settingsQuery = useQuery({ queryKey: mailCheckSettingsQueryKey, queryFn: getMailCheckSettings, enabled });
  const hasMailbox = (settingsQuery.data?.mailboxes?.length ?? 0) > 0;
  const needActionQuery = useQuery({
    queryKey: mailCheckNeedActionQueryKey,
    queryFn: getMailCheckNeedAction,
    enabled: enabled && hasMailbox,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  return needActionQuery.data?.items.length ?? 0;
}

/** Interviews needing attention, for the Job Application nav pill (same query as the Interviews tab badge). */
function useInterviewAttentionCount(enabled: boolean): number {
  const query = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, enabled, refetchInterval: 120_000, staleTime: 60_000 });
  return interviewAttentionCount(query.data);
}

export function useShellNavigation(): { sections: ShellNavSection[]; footerItems: ShellNavItem[] } {
  const permissions = usePermissions();
  const activity = useNavActivity();
  const needAction = useNeedActionCount(permissions.canView("MailCheck"));
  // Interviews are their own tab (ADR 066): the calendar and both badges follow it, not the whole page.
  const interviewsVisible = permissions.canViewTab("JobApplication", "interviews");
  const interviewAttention = useInterviewAttentionCount(interviewsVisible);
  const interviewsToday = useTodayInterviewCount(interviewsVisible);

  const build = (definition: NavDefinition): ShellNavItem | null => {
    const { area, ...item } = definition;
    if (area && !permissions.canView(area)) {
      return null;
    }
    if (item.id === "calendar" && !interviewsVisible) {
      return null;
    }
    const state = activity[item.id];
    return {
      ...item,
      busy: state?.busy ?? false,
      busyTitle: state?.busyTitle,
      viewOnly:
        item.id === "calendar"
          ? !permissions.canEditTab("JobApplication", "interviews")
          : area
            ? !permissions.canEdit(area)
            : false,
      ...(item.id === "mail-check" && needAction > 0 ? { count: needAction, countTone: "warning" as const } : {}),
      ...(item.id === "job-application" && interviewAttention > 0
        ? { count: interviewAttention, countTone: "warning" as const }
        : {}),
      ...(item.id === "calendar" && interviewsToday > 0 ? { count: interviewsToday, countTone: "neutral" as const } : {}),
    };
  };

  return {
    sections: sectionDefinitions.map((section) => ({
      id: section.id,
      label: section.label,
      items: section.items.map(build).filter((item): item is ShellNavItem => item !== null),
    })),
    footerItems: footerDefinitions.map(build).filter((item): item is ShellNavItem => item !== null),
  };
}

const areaLabels: Record<string, string> = {
  dashboard: "Dashboard",
  "job-application": "Job Application",
  calendar: "Calendar",
  "mail-check": "Mail Check",
  statistics: "Statistics",
  automation: "Automation",
  usage: "Usage",
  logs: "Logs",
  settings: "Settings",
  help: "Help",
  health: "Health",
  devices: "Devices",
};

const tabLabels: Record<string, string> = {
  "ai-keys": "AI keys",
  ai: "AI assistant",
  assistant: "AI assistant",
  "need-action": "Need action",
};

function labelOf(slug: string): string {
  if (tabLabels[slug]) return tabLabels[slug];
  const words = slug.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "Job Application / Profiles" from the path and the ?tab= query. */
export function breadcrumbsFor(pathname: string, search: string): ShellBreadcrumb[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return [{ label: "Dashboard" }];
  const [first, second, third] = segments;
  if (!areaLabels[first]) return [{ label: "Page not found" }];
  const area = areaLabels[first];
  const crumbs: ShellBreadcrumb[] = [{ label: area, path: `/${first}` }];

  if (first === "job-application" && second === "pipeline" && third) {
    crumbs.push({ label: "Pipeline", path: `${appPaths.jobApplication}?tab=pipeline` }, { label: "Pipeline entry" });
    return crumbs;
  }
  if (first === "job-application" && second === "profiles" && third) {
    crumbs.push({ label: "Profiles", path: appPaths.jobApplicationProfilesTab }, { label: "Profile" });
    return crumbs;
  }
  if (first === "devices" && second === "pair") {
    return [{ label: "Settings", path: appPaths.settings }, { label: "Devices", path: "/settings?tab=devices" }, { label: "Pair a device" }];
  }

  const tab = new URLSearchParams(search).get("tab");
  if (tab) {
    crumbs.push({ label: labelOf(tab) });
  } else {
    delete crumbs[0].path;
  }
  return crumbs;
}
