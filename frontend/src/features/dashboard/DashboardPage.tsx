import Box from "@mui/material/Box";
import { DashboardSummaryTiles, UpcomingInterviewsTile } from "@/features/dashboard/DashboardSummaryCards";
import Button from "@mui/material/Button";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarClock, FilePlus2, Hourglass, MailWarning, RotateCw, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityChartPanel,
  AttentionPanel,
  MoneyPanel,
  NeedActionPanel,
  PipelineStatusPanel,
  RecentActivityPanel,
  ServicesPanel,
} from "@/features/dashboard/DashboardSections";
import {
  applicationTotals,
  attentionItems,
  dashboardLinks,
  formatCount,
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


/** Section group label between rows of cards. */
function GroupLabel({ children }: { children: string }) {
  return (
    <Box component="h2" sx={{ m: 0, mb: 1.5, fontSize: 12, lineHeight: "16px", fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary" }}>
      {children}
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
  const data = useDashboardData(timeZone);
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
    usage: isQueryLoading(data.usage.data, data.usage.isPending && data.can.usage),
    logs: isQueryLoading(data.logs.data, data.logs.isPending && data.can.logs),
  };

  const totals = useMemo(
    () => (data.applications.data ? applicationTotals(data.applications.data, timeZone) : null),
    [data.applications.data, timeZone],
  );
  const slices = useMemo(() => statusSlices(data.financial.data), [data.financial.data]);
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
        applications: totals ?? undefined,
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
      totals,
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

  const financial = data.financial.data;
  // Sheet-based numbers need Google. Unknown (status failed) and not connected are both shown as a dash, never 0.
  const googleFailed = data.google.isError && !data.google.data;
  const sheetsBlocked = googleFailed ? undefined : data.google.data && !data.google.data.connected ? "Connect Google first" : undefined;
  const usage = data.usage.data;
  const needCount = data.needAction.data?.items.length ?? 0;
  const profileTitle =
    data.applications.data?.profiles.find((profile) => profile.id === data.applications.data?.profileId)?.title ?? null;
  const today = new Intl.DateTimeFormat(undefined, { timeZone, weekday: "long", month: "long", day: "numeric" }).format(now);
  const firstName = data.user?.displayName?.split(" ")[0];

  const sheetsFailedApps = googleFailed || (Boolean(data.applications.error) && !totals);
  const sheetsFailedBoard = googleFailed || (Boolean(data.financial.error) && !financial);
  const appsLoading = loading.applications || (data.connected && data.can.applications && !totals);

  return (
    <PageContainer>
      <PageStagger id="dashboard">
        <PageHeader
          overline={today}
          title={`${greeting(timeZone)}${firstName ? `, ${firstName}` : ""}`}
          description="Here is what needs you today. Numbers update automatically."
          actions={
            <Button variant="outlined" size="small" loading={refreshing} onClick={refresh} startIcon={<RotateCw size={15} />}>
              Refresh
            </Button>
          }
        />

        <Box sx={{ mb: 3 }}>
          <AttentionPanel items={attentionList} loading={attentionLoading} onRetry={refresh} retrying={refreshing} />
        </Box>

        <Box component="section" aria-label="At a glance" sx={{ mb: 3.5 }}>
          <GroupLabel>At a glance</GroupLabel>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))", xl: "repeat(5, minmax(0, 1fr))" } }}>
            <DashboardKpi
              label="Rows added"
              icon={<FilePlus2 size={15} />}
              value={totals?.addedToday}
              delta={totals ? delta(totals.addedToday, totals.addedYesterday) : undefined}
              hint={totals ? (totals.addedToday === totals.addedYesterday ? "Same as yesterday" : `Yesterday ${formatCount(totals.addedYesterday)}`) : ""}
              failed={sheetsFailedApps}
              blocked={sheetsBlocked}
              to={dashboardLinks.applications}
              loading={appsLoading}
            />
            <DashboardKpi
              label="Applied"
              icon={<Send size={15} />}
              value={totals?.appliedToday}
              delta={totals && totals.appliedToday !== totals.appliedYesterday ? { ...delta(totals.appliedToday, totals.appliedYesterday)!, positive: totals.appliedToday > totals.appliedYesterday } : undefined}
              hint={totals ? (totals.appliedToday === totals.appliedYesterday ? "Same as yesterday" : `Yesterday ${formatCount(totals.appliedYesterday)}`) : ""}
              failed={sheetsFailedApps}
              blocked={sheetsBlocked}
              to={dashboardLinks.applications}
              loading={appsLoading}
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
            <DashboardKpi
              label="Mail needing action"
              icon={<MailWarning size={15} />}
              value={needCount}
              hint={needCount > 0 ? "Open Mail Check to reply" : "Nothing waiting"}
              failed={Boolean(data.needAction.error) && !data.needAction.data}
              to={dashboardLinks.mailCheck}
              loading={loading.needAction}
              tone={needCount > 0 ? "amber" : "green"}
            />
          </Box>
        </Box>

        <Box component="section" aria-label="Money and pace" sx={{ mb: 3.5 }}>
          <GroupLabel>Money & pace</GroupLabel>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" } }}>
            <DashboardSummaryTiles />
            <UpcomingInterviewsTile timeZone={timeZone} now={now} />
          </Box>
          {data.can.applications ? (
            <Box sx={{ mt: 2 }}>
              <DashboardTimelineChart
                board={data.applications.data}
                loading={appsLoading}
                failed={sheetsFailedApps}
                blocked={sheetsBlocked ?? (data.google.data && !data.connected ? "Connect Google first" : undefined)}
                timeZone={timeZone}
                now={now}
              />
            </Box>
          ) : null}
        </Box>

        <Box component="section" aria-label="Progress" sx={{ mb: 3.5 }}>
          <GroupLabel>Progress</GroupLabel>
          <Box sx={{ ...cardGrid, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 2fr) minmax(0, 1fr)" } }}>
            <ActivityChartPanel
              totals={totals}
              loading={loading.applications}
              error={data.applications.error}
              profileTitle={profileTitle}
              connected={data.connected}
              googleFailed={googleFailed}
            />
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
          <GroupLabel>Operations</GroupLabel>
          <Box sx={{ ...cardGrid, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
            <ServicesPanel rows={services} loading={data.jobFetch.isLoading || data.automation.isLoading} />
            {data.can.mail ? (
              <NeedActionPanel items={data.needAction.data?.items} loading={loading.needAction} error={data.needAction.error} timeZone={timeZone} />
            ) : null}
            <MoneyPanel
              financial={financial}
              financialLoading={loading.financial}
              financialError={data.financial.error}
              usage={usage}
              usageLoading={loading.usage}
              usageError={data.usage.error}
              connected={data.connected}
              googleFailed={googleFailed}
            />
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
