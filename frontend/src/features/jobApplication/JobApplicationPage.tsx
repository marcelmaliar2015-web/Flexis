import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { appPaths } from "@/shared/config/paths";
import { JobApplicationFinancialTab } from "@/features/jobApplication/JobApplicationFinancialTab";
import { JobApplicationApplicationsTab } from "@/features/jobApplication/JobApplicationApplicationsTab";
import { JobApplicationInterviewsTab } from "@/features/jobApplication/JobApplicationInterviewsTab";
import { getInterviews, interviewsQueryKey } from "@/shared/api/interviews";
import { useQuery } from "@tanstack/react-query";
import Badge from "@mui/material/Badge";
import { JobApplicationOperationsTab } from "@/features/jobApplication/JobApplicationOperationsTab";
import { JobApplicationProfilesTab } from "@/features/jobApplication/JobApplicationProfilesTab";
import { JobApplicationResumeTab } from "@/features/jobApplication/JobApplicationResumeTab";
import { JobApplicationSourcesTab } from "@/features/jobApplication/JobApplicationSourcesTab";
import { JobApplicationSearchTab } from "@/features/jobApplication/JobApplicationSearchTab";
import { PipelineBulkProgress } from "@/features/jobApplication/PipelineBulkProgress";
import { usePipelineBulkRunState } from "@/app/providers/PipelineBulkRunProvider";
import { useResumeRuns } from "@/features/jobApplication/useResumeRuns";
import { BusyLabel } from "@/shared/ui/BusyLabel";

const AccentRule = styled("span")(({ theme }) => ({
  display: "block",
  width: 40,
  height: 2,
  marginTop: theme.spacing(1.5),
  backgroundColor: theme.palette.secondary.main,
}));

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

export function JobApplicationPage() {
  const [searchParams] = useSearchParams();
  if (searchParams.get("tab") === "statistics") {
    // Statistics moved to its own page.
    return <Navigate to={appPaths.statistics} replace />;
  }

  return <JobApplicationWorkspace />;
}

function JobApplicationWorkspace() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<JobApplicationTab>(() => parseJobApplicationTab(searchParams.get("tab")));
  const [visited, setVisited] = useState({
    profiles: false,
    sources: false,
    search: false,
    applications: false,
    interviews: false,
    financial: false,
    resume: false,
  });
  const urlTab = parseJobApplicationTab(searchParams.get("tab"));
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
  const interviewsQuery = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, refetchInterval: 120_000 });
  const interviewAttention =
    (interviewsQuery.data?.counts.suggestions ?? 0) +
    (interviewsQuery.data?.counts.needsOutcome ?? 0) +
    (interviewsQuery.data?.counts.rejected ?? 0);

  return (
    <Box sx={{ py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        <Stack spacing={3}>
          <Stack spacing={1}>
            <Typography variant="overline" color="secondary">
              Job Application
            </Typography>
            <Typography variant="h4" component="h1">
              Workspace
            </Typography>
            <AccentRule />
          </Stack>

          {bulkRun.session ? <PipelineBulkProgress session={bulkRun.session} /> : null}

          <Tabs
            value={tab}
            onChange={(_event, value: JobApplicationTab) => {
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
              if (
                value === "profiles"
                || value === "sources"
                || value === "search"
                || value === "applications"
                || value === "interviews"
                || value === "financial"
                || value === "resume"
              ) {
                setVisited((current) => ({ ...current, [value]: true }));
              }
            }}
          >
            <Tab
              label={
                <BusyLabel
                  label="Operations"
                  busy={bulkRun.running || resumeRuns.running}
                  busyTitle={bulkRun.running ? "Pipeline run in progress" : "Resume generation in progress"}
                />
              }
              value="operations"
            />
            <Tab label="Profiles" value="profiles" />
            <Tab label="Sources" value="sources" />
            <Tab label="Search" value="search" />
            <Tab label="Applications" value="applications" />
            <Tab
              label={
                <Badge
                  color="warning"
                  badgeContent={interviewAttention}
                  invisible={interviewAttention === 0}
                  sx={{ pr: interviewAttention > 0 ? 1.5 : 0, "& .MuiBadge-badge": { right: -4, top: 2 } }}
                >
                  Interviews
                </Badge>
              }
              value="interviews"
              aria-label={interviewAttention > 0 ? `Interviews, ${interviewAttention} need attention` : "Interviews"}
            />
            <Tab label="Financial" value="financial" />
            <Tab label="Resume generation" value="resume" />
          </Tabs>
          <Box role="tabpanel" hidden={tab !== "operations"}>
            <JobApplicationOperationsTab bulkRun={bulkRun} resumeRuns={resumeRuns} />
          </Box>
          {tab === "profiles" || visited.profiles ? (
            <Box role="tabpanel" hidden={tab !== "profiles"}>
              <JobApplicationProfilesTab />
            </Box>
          ) : null}
          {tab === "sources" || visited.sources ? (
            <Box role="tabpanel" hidden={tab !== "sources"}>
              <JobApplicationSourcesTab />
            </Box>
          ) : null}
          {tab === "search" || visited.search ? (
            <Box role="tabpanel" hidden={tab !== "search"}>
              <JobApplicationSearchTab />
            </Box>
          ) : null}
          {tab === "applications" || visited.applications ? (
            <Box role="tabpanel" hidden={tab !== "applications"}>
              <JobApplicationApplicationsTab />
            </Box>
          ) : null}
          {tab === "interviews" || visited.interviews ? (
            <Box role="tabpanel" hidden={tab !== "interviews"}>
              <JobApplicationInterviewsTab />
            </Box>
          ) : null}
          {tab === "financial" || visited.financial ? (
            <Box role="tabpanel" hidden={tab !== "financial"}>
              <JobApplicationFinancialTab />
            </Box>
          ) : null}
          {tab === "resume" || visited.resume ? (
            <Box role="tabpanel" hidden={tab !== "resume"}>
              <JobApplicationResumeTab />
            </Box>
          ) : null}
        </Stack>
      </Container>
    </Box>
  );
}
