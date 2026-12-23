import Box from "@mui/material/Box";
import { keyframes } from "@mui/material/styles";
import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { appPaths } from "@/shared/config/paths";
import { getInterviews, interviewAttentionCount, interviewsQueryKey } from "@/shared/api/interviews";
import { JobApplicationFinancialTab } from "@/features/jobApplication/JobApplicationFinancialTab";
import { JobApplicationApplicationsTab } from "@/features/jobApplication/JobApplicationApplicationsTab";
import { JobApplicationInterviewsTab } from "@/features/jobApplication/JobApplicationInterviewsTab";
import { JobApplicationOperationsTab } from "@/features/jobApplication/JobApplicationOperationsTab";
import { JobApplicationProfilesTab } from "@/features/jobApplication/JobApplicationProfilesTab";
import { JobApplicationResumeTab } from "@/features/jobApplication/JobApplicationResumeTab";
import { JobApplicationSourcesTab } from "@/features/jobApplication/JobApplicationSourcesTab";
import { JobApplicationSearchTab } from "@/features/jobApplication/JobApplicationSearchTab";
import { PipelineBulkProgress } from "@/features/jobApplication/PipelineBulkProgress";
import { usePipelineBulkRunState } from "@/app/providers/PipelineBulkRunProvider";
import { useResumeRuns } from "@/features/jobApplication/useResumeRuns";
import { PageContainer, PageHeader, PageStagger, PageTabs, type PageTab } from "@/ui/page";
import { reducedMotionQuery } from "@/ui/motion";
import { NoTabsAvailable, TabViewOnlyNote, useTabAccess } from "@/shared/auth/tabAccess";

// Tab content cross-fades in (fast). Panels stay mounted once visited, so the fade restarts each time a
// hidden panel becomes visible again without losing its state.
const panelFade = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;
const panelSx = {
  animation: `${panelFade} 140ms cubic-bezier(.2,.8,.2,1)`,
  [reducedMotionQuery]: { animation: `${panelFade} 120ms linear` },
};

type JobApplicationTab =
  | "operations"
  | "profiles"
  | "sources"
  | "search"
  | "applications"
  | "interviews"
  | "financial"
  | "resume";

const jobApplicationTabs: JobApplicationTab[] = [
  "operations",
  "profiles",
  "sources",
  "search",
  "applications",
  "interviews",
  "financial",
  "resume",
];

function parseJobApplicationTab(raw: string | null): JobApplicationTab {
  return jobApplicationTabs.find((tab) => tab === raw) ?? "operations";
}

const tabLabels: Record<JobApplicationTab, string> = {
  operations: "Pipeline",
  applications: "Applications",
  interviews: "Interviews",
  profiles: "Profiles",
  resume: "Resume",
  sources: "Sources",
  search: "Search",
  financial: "Financial",
};

export function JobApplicationPage() {
  const [searchParams] = useSearchParams();
  const access = useTabAccess("JobApplication", jobApplicationTabs);
  if (searchParams.get("tab") === "statistics") {
    // Statistics moved to its own page.
    return <Navigate to={appPaths.statistics} replace />;
  }

  if (access.allowed.length === 0) {
    return <NoTabsAvailable area="JobApplication" />;
  }

  return <JobApplicationWorkspace />;
}

function JobApplicationWorkspace() {
  const [searchParams, setSearchParams] = useSearchParams();
  const access = useTabAccess("JobApplication", jobApplicationTabs);
  // A tab the member may not open (ADR 066) falls back to the first allowed one.
  const allowedTab = (raw: string | null): JobApplicationTab => access.resolve(parseJobApplicationTab(raw)) ?? "operations";
  const [tab, setTab] = useState<JobApplicationTab>(() => allowedTab(searchParams.get("tab")));
  const [visited, setVisited] = useState({
    profiles: false,
    sources: false,
    search: false,
    applications: false,
    interviews: false,
    financial: false,
    resume: false,
  });
  const urlTab = allowedTab(searchParams.get("tab"));
  useEffect(() => {
    // Follow in-app links such as ?tab=resume while this page is already open.
    setTab(urlTab);
    if (urlTab !== "operations") {
      setVisited((current) => (current[urlTab] ? current : { ...current, [urlTab]: true }));
    }
  }, [urlTab]);
  const bulkRun = usePipelineBulkRunState();
  const resumeRuns = useResumeRuns();
  // Badge on the Interviews tab: scheduled mails to add plus past interviews without an outcome.
  const canSeeInterviews = access.canView("interviews");
  const interviewsQuery = useQuery({
    queryKey: interviewsQueryKey,
    queryFn: getInterviews,
    refetchInterval: 120_000,
    enabled: canSeeInterviews,
  });
  const interviewAttention = interviewAttentionCount(interviewsQuery.data);

  const changeTab = (value: JobApplicationTab) => {
    setTab(value);
    // Keep the tab in the URL so a refresh (or a shared link) reopens the same tab.
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === "operations") {
          next.delete("tab");
        } else {
          next.set("tab", value);
        }
        return next;
      },
      { replace: true },
    );
    if (value !== "operations") {
      setVisited((current) => ({ ...current, [value]: true }));
    }
  };

  const allTabs: PageTab<JobApplicationTab>[] = [
    {
      value: "operations",
      label: tabLabels.operations,
      busy: bulkRun.running || resumeRuns.running,
      busyLabel: bulkRun.running ? "Pipeline run in progress" : "Resume generation in progress",
    },
    { value: "applications", label: "Applications" },
    {
      value: "interviews",
      label: "Interviews",
      count: interviewAttention > 0 ? interviewAttention : undefined,
      countTone: "attention",
    },
    { value: "profiles", label: "Profiles" },
    { value: "resume", label: "Resume" },
    { value: "sources", label: "Sources" },
    { value: "search", label: "Search" },
    { value: "financial", label: "Financial" },
  ];
  const tabs = allTabs.filter((item) => access.canView(item.value));
  const note = (value: JobApplicationTab) => <TabViewOnlyNote area="JobApplication" tab={value} label={tabLabels[value]} />;

  const panel = (value: JobApplicationTab) => ({
    role: "tabpanel" as const,
    id: `tabpanel-${value}`,
    "aria-labelledby": `tab-${value}`,
    hidden: tab !== value,
    sx: panelSx,
  });

  return (
    <PageContainer>
      <PageStagger id="job-application">
        <PageHeader
          title="Job Application"
          description="Run the pipeline, track applications and interviews, and manage profiles, sources and resumes."
        />
        <Box>
          {bulkRun.session ? (
            <Box sx={{ mb: 3 }}>
              <PipelineBulkProgress session={bulkRun.session} />
            </Box>
          ) : null}
          <PageTabs tabs={tabs} value={tab} onChange={changeTab} aria-label="Job Application sections" />
          {access.canView("operations") ? (
            <Box {...panel("operations")}>
              {note("operations")}
              <JobApplicationOperationsTab bulkRun={bulkRun} resumeRuns={resumeRuns} />
            </Box>
          ) : null}
          {access.canView("profiles") && (tab === "profiles" || visited.profiles) ? (
            <Box {...panel("profiles")}>
              {note("profiles")}
              <JobApplicationProfilesTab />
            </Box>
          ) : null}
          {access.canView("sources") && (tab === "sources" || visited.sources) ? (
            <Box {...panel("sources")}>
              {note("sources")}
              <JobApplicationSourcesTab />
            </Box>
          ) : null}
          {access.canView("search") && (tab === "search" || visited.search) ? (
            <Box {...panel("search")}>
              {note("search")}
              <JobApplicationSearchTab />
            </Box>
          ) : null}
          {access.canView("applications") && (tab === "applications" || visited.applications) ? (
            <Box {...panel("applications")}>
              {note("applications")}
              <JobApplicationApplicationsTab />
            </Box>
          ) : null}
          {access.canView("interviews") && (tab === "interviews" || visited.interviews) ? (
            <Box {...panel("interviews")}>
              {note("interviews")}
              <JobApplicationInterviewsTab />
            </Box>
          ) : null}
          {access.canView("financial") && (tab === "financial" || visited.financial) ? (
            <Box {...panel("financial")}>
              {note("financial")}
              <JobApplicationFinancialTab />
            </Box>
          ) : null}
          {access.canView("resume") && (tab === "resume" || visited.resume) ? (
            <Box {...panel("resume")}>
              {note("resume")}
              <JobApplicationResumeTab />
            </Box>
          ) : null}
        </Box>
      </PageStagger>
    </PageContainer>
  );
}
