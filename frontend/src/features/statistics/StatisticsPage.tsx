import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Briefcase, LineChart, Mail, RotateCw, Zap } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { StatisticsApplicationsTab } from "@/features/statistics/StatisticsApplicationsTab";
import { StatisticsJobrightTab } from "@/features/statistics/StatisticsJobrightTab";
import { StatisticsMailCheckTab } from "@/features/statistics/StatisticsMailCheckTab";
import { StatisticsOverviewTab } from "@/features/statistics/StatisticsOverviewTab";
import { StatisticsTrendsTab } from "@/features/statistics/StatisticsTrendsTab";
import { getJobStatisticsBoard, jobStatisticsQueryKey } from "@/shared/api/financial";
import { jobrightStatisticsQueryKey } from "@/shared/api/jobrightStatistics";
import { PageContainer, PageHeader, PageStagger, PageTabs, SegmentedControl, TabPanels, type PageTab } from "@/ui/page";

const applicationsRootQueryKey = ["job-applications"] as const;

type StatisticsTab = "overview" | "trends" | "applications" | "jobright" | "mail-check";

const tabs: PageTab<StatisticsTab>[] = [
  { value: "overview", label: "Overview", icon: <BarChart3 size={16} /> },
  { value: "trends", label: "Trends", icon: <LineChart size={16} /> },
  { value: "applications", label: "Applications", icon: <Briefcase size={16} /> },
  { value: "jobright", label: "jobright", icon: <Zap size={16} /> },
  { value: "mail-check", label: "Mail Check", icon: <Mail size={16} /> },
];

function parseTab(raw: string | null): StatisticsTab {
  return tabs.find((tab) => tab.value === raw)?.value ?? "overview";
}

/** Statistics: today's numbers, trends over time, application confirmation, and jobright fetch history. */
export function StatisticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));
  const [profileId, setProfileId] = useState<string | "all">("all");
  const queryClient = useQueryClient();
  const boardQuery = useQuery({ queryKey: jobStatisticsQueryKey, queryFn: getJobStatisticsBoard });
  const profiles = boardQuery.data?.profiles ?? [];
  const fetching =
    useIsFetching({ queryKey: jobStatisticsQueryKey })
    + useIsFetching({ queryKey: jobrightStatisticsQueryKey })
    + useIsFetching({ queryKey: applicationsRootQueryKey });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: jobStatisticsQueryKey });
    void queryClient.invalidateQueries({ queryKey: jobrightStatisticsQueryKey });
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

  return (
    <PageContainer>
      <PageStagger id="statistics">
        <PageHeader
          overline="Insights"
          title="Statistics"
          description="Today's numbers, trends over time, mail confirmations and jobright fetches."
          actions={
            <Button variant="outlined" size="small" onClick={refresh} loading={fetching > 0} loadingPosition="start" startIcon={<RotateCw size={15} />}>
              Refresh
            </Button>
          }
        />
        <Box>
          <PageTabs tabs={tabs} value={tab} onChange={selectTab} aria-label="Statistics sections" />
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
            {tab === "jobright" ? <StatisticsJobrightTab profileId={profileId} /> : null}
            {tab === "mail-check" ? <StatisticsMailCheckTab /> : null}
          </TabPanels>
        </Box>
      </PageStagger>
    </PageContainer>
  );
}
