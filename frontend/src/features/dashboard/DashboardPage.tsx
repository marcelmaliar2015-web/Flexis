import Box from "@mui/material/Box";
import { DashboardSummaryTiles, UpcomingInterviewsTile } from "@/features/dashboard/DashboardSummaryCards";
import Button from "@mui/material/Button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import { CalendarClock, FilePlus2, Hourglass, RotateCw, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ActivityChartPanel,
  AttentionPanel,
  NeedActionPanel,
  PipelineStatusPanel,
  RecentActivityPanel,
  ServicesPanel,
} from "@/features/dashboard/DashboardSections";
import {
  applicationTotals,
  attentionItems,
  dashboardLinks,
  dashboardProfiles,
  formatCount,
  mergeBoards,
  paceDays,
  scopeFinancial,
  serviceRows,
  statusSlices,
  unavailableItem,
  type CheckedSource,
} from "@/features/dashboard/dashboardStats";
import { ConnectionsPanel } from "@/features/dashboard/DashboardConnectionsPanel";
import { DashboardKpi } from "@/features/dashboard/dashboardUi";
import { DashboardTimelineChart } from "@/features/dashboard/DashboardTimelineChart";
import { useDashboardData } from "@/features/dashboard/useDashboardData";
import { isQueryLoading } from "@/shared/api/queryState";
import { dashboardSummaryKey, getDashboardSummary } from "@/shared/api/dashboard";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { PageContainer, PageHeader, PageStagger } from "@/ui/page";

function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function greeting(timeZone: string): string {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function delta(today: number, yesterday: number) {
  const diff = today - yesterday;
  if (diff === 0) return undefined;
  return {
    value: diff === 0 ? "0" : `${diff > 0 ? "+" : "\u2212"}${formatCount(Math.abs(diff))}`,
    direction: diff > 0 ? ("up" as const) : diff < 0 ? ("down" as const) : ("flat" as const),
    label: "vs yesterday",
  };
}


/** Section group label between rows of cards, with what the numbers cover ("All profiles", a profile, the group). */
function GroupLabel({ children, scope }: { children: string; scope?: string }) {
  return (
    <Box component="h2" sx={{ m: 0, mb: 1.5, display: "flex", alignItems: "baseline", gap: 1, flexWrap: "wrap", fontSize: 12, lineHeight: "16px", fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary" }}>
      {children}
      {scope ? (
        <Box component="span" sx={{ textTransform: "none", letterSpacing: 0, fontWeight: 500, fontSize: 12.5, color: "text.secondary" }}>
          · {scope}
        </Box>
      ) : null}
    </Box>
  );
}

const cardGrid = { display: "grid", gap: 2, "& > section": { height: "100%" }, "& > *": { minWidth: 0 } } as const;

/**
 * The daily overview: what needs action, today's numbers, the last two weeks, automation health, mail that
 * needs a reply, money in and out, and recent activity. Every block links to the page with the full detail.
 */
export function DashboardPage() {
  const timeZone = useTimeZone();
  const now = useNow();
  const data = useDashboardData();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    void queryClient.refetchQueries({ type: "active" }).finally(() => setRefreshing(false));
  };

  const loading = {
    financial: isQueryLoading(data.financial.data, data.financial.isPending && data.connected),
    applications: isQueryLoading(data.applications.data, data.applications.isPending && data.connected),
    needAction: isQueryLoading(data.needAction.data, data.needAction.isPending && data.can.mail),
    logs: isQueryLoading(data.logs.data, data.logs.isPending && data.can.logs),
  };

  // Profile filter (?profile=<id>); empty = all profiles. Group-level cards (attention, services, mail, connections)
  // never filter.
  const [searchParams, setSearchParams] = useSearchParams();
  const profiles = useMemo(() => dashboardProfiles(data.applications.data, data.financial.data), [data.applications.data, data.financial.data]);
  const requested = searchParams.get("profile");
  const profileId = requested && (profiles.length === 0 || profiles.some((profile) => profile.id === requested)) ? requested : null;
  const scopeLabel = profileId ? (profiles.find((profile) => profile.id === profileId)?.title ?? "One profile") : "All profiles";
  const selectProfile = (value: string) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === "") next.delete("profile");
        else next.set("profile", value);
        return next;
      },
      { replace: true },
    );

  // Applications boards: every profile (for attention) and the chosen ones (for the cards).
  const boardStates = data.applicationBoards;
  const scopedStates = profileId ? boardStates.filter((state) => state.profileId === profileId) : boardStates;
  const scopedPending = data.applications.isPending || scopedStates.some((state) => state.isPending);
  const allPending = data.applications.isPending || boardStates.some((state) => state.isPending);
  // No profiles listed (an empty group): the default board is all there is.
  const loadedBoards = (states: typeof boardStates) => states.flatMap((state) => (state.board ? [state.board] : []));
  const scopedBoard = boardStates.length === 0 ? data.applications.data : mergeBoards(loadedBoards(scopedStates));
  const groupBoard = boardStates.length === 0 ? data.applications.data : mergeBoards(loadedBoards(boardStates));
  // Mail confirmation rate (Profile sheets card): only when every chosen board loaded, never from part of them.
  const scopedFailed = scopedStates.some((state) => state.error);
  const totals = useMemo(
    () => (scopedBoard && !scopedPending && !scopedFailed ? applicationTotals(scopedBoard, timeZone) : null),
    [scopedBoard, scopedPending, scopedFailed, timeZone],
  );
  const groupTotals = useMemo(
    () => (groupBoard && !allPending && !boardStates.some((state) => state.error) ? applicationTotals(groupBoard, timeZone) : null),
    [groupBoard, allPending, boardStates, timeZone],
  );
  // Added / applied today, yesterday, this week, per day and the timeline: from the dashboard summary (Flexis's own
  // records, the group's days), shared with the Money & pace tiles.
  const summary = useQuery({
    queryKey: dashboardSummaryKey(profileId),
    queryFn: () => getDashboardSummary(profileId),
    refetchInterval: 120_000,
    staleTime: 60_000,
  });
  const pace = summary.data?.pace ?? null;
  const paceLoading = summary.isPending;
  const paceFailed = summary.isError && !summary.data;
  const days = useMemo(() => paceDays(pace, summary.data?.timeZone ?? timeZone), [pace, summary.data?.timeZone, timeZone]);
  const scopedFinancial = useMemo(() => scopeFinancial(data.financial.data, profileId), [data.financial.data, profileId]);
  const slices = useMemo(() => statusSlices(scopedFinancial), [scopedFinancial]);
  const services = useMemo(
    () =>
      serviceRows({
        jobFetch: data.jobFetch.data,
        automation: data.automation.data,
        mail: data.mail.data,
        resumeRuns: data.resumeRuns.data,
        now,
        failed: {
          jobFetch: data.jobFetch.isError,
          pipelines: data.automation.isError,
          resume: data.resumeRuns.isError,
          mail: data.mail.isError,
        },
      }),
    [
      data.jobFetch.data,
      data.automation.data,
      data.mail.data,
      data.resumeRuns.data,
      data.jobFetch.isError,
      data.automation.isError,
      data.resumeRuns.isError,
      data.mail.isError,
      now,
    ],
  );
  const attention = useMemo(
    () =>
      attentionItems({
        health: data.health.data,
        google: data.google.data,
        pipeline: data.pipeline.data,
        financial: data.financial.data,
        jobFetch: data.jobFetch.data,
        automation: data.automation.data,
        mail: data.mail.data,
        needAction: data.needAction.data,
        resumeRuns: data.resumeRuns.data,
        applications: groupTotals ?? undefined,
        isAdmin: data.isAdmin,
        now,
      }),
    [
      data.health.data,
      data.google.data,
      data.pipeline.data,
      data.financial.data,
      data.jobFetch.data,
      data.automation.data,
      data.mail.data,
      data.needAction.data,
      data.resumeRuns.data,
      groupTotals,
      data.isAdmin,
      now,
    ],
  );
  // Needs attention may only say "All clear" when every source it checks has loaded.
  const checked: CheckedSource[] = [
    { name: "Health", query: data.health },
    { name: "Google connection", query: data.google },
    { name: "Mail Check", query: data.mail },
    { name: "Mail needing action", query: data.needAction },
    { name: "Job fetch", query: data.jobFetch },
    { name: "Automation", query: data.automation },
    ...(data.connected
      ? [
          { name: "Pipelines", query: data.pipeline },
          { name: "Profile sheets", query: data.financial },
          { name: "Applications", query: data.applications },
          { name: "Resume runs", query: data.resumeRuns },
        ]
      : []),
  ].map(({ name, query }) => ({
    name,
    failed: query.isError && query.data === undefined,
    pending: query.isPending && query.fetchStatus !== "idle",
  }));
  const unavailable = unavailableItem(checked);
  const attentionList = unavailable ? [unavailable, ...attention] : attention;
  const attentionLoading = checked.some((source) => source.pending);

  const financial = scopedFinancial;
  // Sheet-based numbers need Google. Unknown (status failed) and not connected are both shown as a dash, never 0.
  const googleFailed = data.google.isError && !data.google.data;
  const sheetsBlocked = googleFailed ? undefined : data.google.data && !data.google.data.connected ? "Connect Google first" : undefined;
  const today = new Intl.DateTimeFormat(undefined, { timeZone, weekday: "long", month: "long", day: "numeric" }).format(now);
  const firstName = data.user?.displayName?.split(" ")[0];

  const sheetsFailedBoard = googleFailed || (Boolean(data.financial.error) && !financial);

  return (
    <PageContainer>
      <PageStagger id="dashboard">
        <PageHeader
          overline={today}
          title={`${greeting(timeZone)}${firstName ? `, ${firstName}` : ""}`}
          description="Here is what needs you today. Numbers update automatically."
          actions={
            <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
              {profiles.length > 0 ? (
                <TextField
                  select
                  size="small"
                  label="Profile"
                  value={profileId ?? ""}
                  onChange={(event) => selectProfile(event.target.value)}
                  sx={{ minWidth: 200 }}
                  slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                >
                  <MenuItem value="">All profiles</MenuItem>
                  {profiles.map((profile) => (
                    <MenuItem key={profile.id} value={profile.id}>
                      {profile.title}
                    </MenuItem>
                  ))}
                </TextField>
              ) : null}
              <Button variant="outlined" size="small" loading={refreshing} onClick={refresh} startIcon={<RotateCw size={15} />}>
                Refresh
              </Button>
            </Box>
          }
        />

        <Box sx={{ mb: 3 }}>
          <AttentionPanel items={attentionList} loading={attentionLoading} onRetry={refresh} retrying={refreshing} />
        </Box>

        <Box component="section" aria-label="At a glance" sx={{ mb: 3.5 }}>
          <GroupLabel scope={scopeLabel}>At a glance</GroupLabel>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
            <DashboardKpi
              label="Jobs added today"
              icon={<FilePlus2 size={15} />}
              value={pace?.today.added}
              delta={pace ? delta(pace.today.added, pace.yesterday.added) : undefined}
              hint={pace ? `Yesterday ${formatCount(pace.yesterday.added)} · this week ${formatCount(pace.week.added)}` : ""}
              failed={paceFailed}
              to={dashboardLinks.applications}
              loading={paceLoading}
            />
            <DashboardKpi
              label="Applied today"
              icon={<Send size={15} />}
              value={pace?.today.applied}
              delta={pace && pace.today.applied !== pace.yesterday.applied ? { ...delta(pace.today.applied, pace.yesterday.applied)!, positive: pace.today.applied > pace.yesterday.applied } : undefined}
              hint={pace ? `Yesterday ${formatCount(pace.yesterday.applied)} · this week ${formatCount(pace.week.applied)}` : ""}
              failed={paceFailed}
              to={dashboardLinks.applications}
              loading={paceLoading}
              tone="violet"
            />
            <DashboardKpi
              label="Waiting to apply"
              icon={<Hourglass size={15} />}
              value={financial?.allUnapplied}
              hint="Ready rows with a blank Status"
              failed={sheetsFailedBoard}
              blocked={sheetsBlocked}
              to={dashboardLinks.applications}
              loading={loading.financial}
              tone="amber"
            />
            <DashboardKpi
              label="Interviews"
              icon={<CalendarClock size={15} />}
              value={financial?.allInterviews}
              hint="Finished, for rows on the main tabs"
              failed={sheetsFailedBoard}
              blocked={sheetsBlocked}
              to={dashboardLinks.statistics}
              loading={loading.financial}
              tone="violet"
            />
          </Box>
        </Box>

        <Box component="section" aria-label="Money and pace" sx={{ mb: 3.5 }}>
          <GroupLabel scope={scopeLabel}>Money & pace</GroupLabel>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" } }}>
            <DashboardSummaryTiles profileId={profileId} />
            <UpcomingInterviewsTile timeZone={timeZone} now={now} profileId={profileId} />
          </Box>
          {data.can.applications ? (
            <Box sx={{ mt: 2 }}>
              <DashboardTimelineChart
                events={pace?.events}
                loading={paceLoading}
                failed={paceFailed}
                timeZone={timeZone}
                now={now}
              />
            </Box>
          ) : null}
        </Box>

        <Box component="section" aria-label="Progress" sx={{ mb: 3.5 }}>
          <GroupLabel scope={scopeLabel}>Progress</GroupLabel>
          <Box sx={{ ...cardGrid, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 2fr) minmax(0, 1fr)" } }}>
            <ActivityChartPanel days={days} loading={paceLoading} failed={paceFailed} />
            <PipelineStatusPanel
              board={financial}
              slices={slices}
              totals={totals}
              loading={loading.financial}
              error={data.financial.error}
              connected={data.connected}
              googleFailed={googleFailed}
            />
          </Box>
        </Box>

        <Box component="section" aria-label="Operations">
          <GroupLabel scope="whole group, not filtered by profile">Operations</GroupLabel>
          <Box sx={{ ...cardGrid, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
            <ServicesPanel rows={services} loading={data.jobFetch.isLoading || data.automation.isLoading} />
            {data.can.mail ? (
              <NeedActionPanel items={data.needAction.data?.items} loading={loading.needAction} error={data.needAction.error} timeZone={timeZone} />
            ) : null}
            {data.can.logs ? <RecentActivityPanel logs={data.logs.data} loading={loading.logs} error={data.logs.error} timeZone={timeZone} now={now} /> : null}
            <Box sx={{ gridColumn: "1 / -1" }}>
              <ConnectionsPanel now={now} />
            </Box>
          </Box>
        </Box>
      </PageStagger>
    </PageContainer>
  );
}
