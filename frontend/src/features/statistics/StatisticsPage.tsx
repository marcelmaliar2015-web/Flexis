import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { StatisticsApplicationsTab } from "@/features/statistics/StatisticsApplicationsTab";
import { StatisticsJobrightTab } from "@/features/statistics/StatisticsJobrightTab";
import { StatisticsMailCheckTab } from "@/features/statistics/StatisticsMailCheckTab";
import { StatisticsOverviewTab } from "@/features/statistics/StatisticsOverviewTab";
import { StatisticsTrendsTab } from "@/features/statistics/StatisticsTrendsTab";
import { getJobStatisticsBoard, jobStatisticsQueryKey } from "@/shared/api/financial";
import { jobrightStatisticsQueryKey } from "@/shared/api/jobrightStatistics";

const applicationsRootQueryKey = ["job-applications"] as const;

const AccentRule = styled("span")(({ theme }) => ({
  display: "block",
  width: 40,
  height: 2,
  marginTop: theme.spacing(1.5),
  backgroundColor: theme.palette.secondary.main,
}));

type StatisticsTab = "overview" | "trends" | "applications" | "jobright" | "mail-check";

const tabs: { value: StatisticsTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "trends", label: "Trends" },
  { value: "applications", label: "Applications" },
  { value: "jobright", label: "jobright" },
  { value: "mail-check", label: "Mail Check" },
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

  return (
    <Box sx={{ py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        <Stack spacing={3}>
          <Stack direction="row" spacing={2} sx={{ justifyContent: "space-between", alignItems: "flex-end" }}>
            <Stack spacing={1}>
              <Typography variant="overline" color="secondary">
                Insights
              </Typography>
              <Typography variant="h4" component="h1">
                Statistics
              </Typography>
              <AccentRule />
            </Stack>
            <Button variant="outlined" size="small" onClick={refresh} disabled={fetching > 0}>
              {fetching > 0 ? "Refreshing…" : "Refresh"}
            </Button>
          </Stack>

          <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
            <Tabs
              value={tab}
              onChange={(_event, value: StatisticsTab) =>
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
                )
              }
            >
              {tabs.map((item) => (
                <Tab key={item.value} value={item.value} label={item.label} />
              ))}
            </Tabs>
          </Box>

          {profiles.length > 1 && tab !== "mail-check" ? (
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
              <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>
                Profile
              </Typography>
              <Chip
                label="All profiles"
                size="small"
                color={profileId === "all" ? "primary" : "default"}
                variant={profileId === "all" ? "filled" : "outlined"}
                onClick={() => setProfileId("all")}
              />
              {profiles.map((profile) => (
                <Chip
                  key={profile.profileId}
                  size="small"
                  label={profile.profileTitle}
                  color={profileId === profile.profileId ? "primary" : "default"}
                  variant={profileId === profile.profileId ? "filled" : "outlined"}
                  onClick={() => setProfileId(profile.profileId)}
                />
              ))}
            </Stack>
          ) : null}

          {tab === "overview" ? <StatisticsOverviewTab board={boardQuery} profileId={profileId} /> : null}
          {tab === "trends" ? <StatisticsTrendsTab board={boardQuery} profileId={profileId} /> : null}
          {tab === "applications" ? <StatisticsApplicationsTab profileId={profileId} /> : null}
          {tab === "jobright" ? <StatisticsJobrightTab profileId={profileId} /> : null}
          {tab === "mail-check" ? <StatisticsMailCheckTab /> : null}
        </Stack>
      </Container>
    </Box>
  );
}
