import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Briefcase, LineChart, Mail, RotateCw, Zap } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { StatisticsApplicationsTab } from "@/features/statistics/StatisticsApplicationsTab";
import { StatisticsJobFetchTab } from "@/features/statistics/StatisticsJobFetchTab";
import { StatisticsMailCheckTab } from "@/features/statistics/StatisticsMailCheckTab";
import { StatisticsOverviewTab } from "@/features/statistics/StatisticsOverviewTab";
import { StatisticsTrendsTab } from "@/features/statistics/StatisticsTrendsTab";
import { getJobStatisticsBoard, jobStatisticsQueryKey } from "@/shared/api/financial";
import { jobFetchStatisticsQueryKey } from "@/shared/api/jobFetch";
import { PageContainer, PageHeader, PageStagger, PageTabs, SegmentedControl, TabPanels, type PageTab } from "@/ui/page";
import { NoTabsAvailable, useTabAccess } from "@/shared/auth/tabAccess";

const applicationsRootQueryKey = ["job-applications"] as const;

type StatisticsTab = "overview" | "trends" | "applications" | "jobright" | "mail-check";

const tabs: PageTab<StatisticsTab>[] = [
  { value: "overview", label: "Overview", icon: <BarChart3 size={16} /> },
  { value: "trends", label: "Trends", icon: <LineChart size={16} /> },
  { value: "applications", label: "Applications", icon: <Briefcase size={16} /> },
  { value: "jobright", label: "Job fetch", icon: <Zap size={16} /> },
  { value: "mail-check", label: "Mail Check", icon: <Mail size={16} /> },
];

const statisticsTabs = tabs.map((item) => item.value);

function parseTab(raw: string | null): StatisticsTab {
  return tabs.find((tab) => tab.value === raw)?.value ?? "overview";
}

/** Statistics: today's numbers, trends over time, application confirmation, and job fetch history. */
export function StatisticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const access = useTabAccess("Statistics", statisticsTabs);
  // A tab the member may not open (ADR 066) falls back to the first allowed one.
  const tab = access.resolve(parseTab(searchParams.get("tab"))) ?? "overview";
  const visibleTabs = tabs.filter((item) => access.canView(item.value));
  const [profileId, setProfileId] = useState<string | "all">("all");
  const queryClient = useQueryClient();
  const boardQuery = useQuery({ queryKey: jobStatisticsQueryKey, queryFn: getJobStatisticsBoard });
  const profiles = boardQuery.data?.profiles ?? [];
  const fetching =
    useIsFetching({ queryKey: jobStatisticsQueryKey })
    + useIsFetching({ queryKey: jobFetchStatisticsQueryKey })
    + useIsFetching({ queryKey: applicationsRootQueryKey });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: jobStatisticsQueryKey });
    void queryClient.invalidateQueries({ queryKey: jobFetchStatisticsQueryKey });
    void queryClient.invalidateQueries({ queryKey: applicationsRootQueryKey });
    void queryClient.invalidateQueries({ queryKey: ["mail-check", "insights"] });
    void queryClient.invalidateQueries({ queryKey: ["mail-check", "messages"] });
  }

  function selectTab(value: StatisticsTab) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === "overview") {
          next.delete("tab");
        } else {
          next.set("tab", value);
        }
        return next;
      },
      { replace: true },
    );
  }

  if (access.allowed.length === 0) {
    return <NoTabsAvailable area="Statistics" />;
  }

  return (
    <PageContainer>
      <PageStagger id="statistics">
        <PageHeader
          overline="Insights"
          title="Statistics"
          description="Today's numbers, trends over time, mail confirmations and job fetches."
          actions={
            <Button variant="outlined" size="small" onClick={refresh} loading={fetching > 0} loadingPosition="start" startIcon={<RotateCw size={15} />}>
              Refresh
            </Button>
          }
        />
        <Box>
          <PageTabs tabs={visibleTabs} value={tab} onChange={selectTab} aria-label="Statistics sections" />
          {profiles.length > 1 && tab !== "mail-check" ? (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mt: -1, mb: 3 }}>
              <Box component="span" sx={{ fontSize: 13, fontWeight: 600, color: "text.secondary" }}>
                Profile
              </Box>
              <SegmentedControl
                aria-label="Profile"
                value={profileId}
                onChange={setProfileId}
                options={[{ value: "all", label: "All profiles" }, ...profiles.map((profile) => ({ value: profile.profileId, label: profile.profileTitle }))]}
              />
            </Box>
          ) : null}
          <TabPanels value={tab}>
            {tab === "overview" ? <StatisticsOverviewTab board={boardQuery} profileId={profileId} /> : null}
            {tab === "trends" ? <StatisticsTrendsTab board={boardQuery} profileId={profileId} /> : null}
            {tab === "applications" ? <StatisticsApplicationsTab profileId={profileId} /> : null}
            {tab === "jobright" ? <StatisticsJobFetchTab profileId={profileId} /> : null}
            {tab === "mail-check" ? <StatisticsMailCheckTab /> : null}
          </TabPanels>
        </Box>
      </PageStagger>
    </PageContainer>
  );
}
