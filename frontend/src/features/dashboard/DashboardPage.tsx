import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useQueryClient } from "@tanstack/react-query";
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
  formatUsdAmount,
  serviceRows,
  statusSlices,
  unavailableItem,
  type CheckedSource,
} from "@/features/dashboard/dashboardStats";
import { ConnectionsPanel } from "@/features/dashboard/DashboardConnectionsPanel";
import { AccentRule, KpiTile, SectionTitle } from "@/features/dashboard/dashboardUi";
import { useDashboardData } from "@/features/dashboard/useDashboardData";
import { isQueryLoading } from "@/shared/api/queryState";
import { useTimeZone } from "@/shared/time/useTimeZone";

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

function deltaCaption(today: number, yesterday: number): string {
  if (today === yesterday) return `Same as yesterday (${formatCount(yesterday)})`;
  const diff = today - yesterday;
  return `${diff > 0 ? "▲" : "▼"} ${formatCount(Math.abs(diff))} vs yesterday (${formatCount(yesterday)})`;
}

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
        jobright: data.jobright.data,
        automation: data.automation.data,
        mail: data.mail.data,
        resumeRuns: data.resumeRuns.data,
        now,
        failed: {
          jobright: data.jobright.isError,
          pipelines: data.automation.isError,
          resume: data.resumeRuns.isError,
          mail: data.mail.isError,
        },
      }),
    [
      data.jobright.data,
      data.automation.data,
      data.mail.data,
      data.resumeRuns.data,
      data.jobright.isError,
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
        jobright: data.jobright.data,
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
      data.jobright.data,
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
    { name: "jobright", query: data.jobright },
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

  return (
    <Box sx={{ py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        <Stack spacing={3.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { sm: "flex-end" } }}>
            <Stack spacing={1}>
              <Typography variant="overline" color="secondary">
                Dashboard
              </Typography>
              <Typography variant="h4" component="h1">
                {greeting(timeZone)}
                {firstName ? `, ${firstName}` : ""}
              </Typography>
              <AccentRule />
              <Typography variant="body2" color="text.secondary">
                {today} · updates automatically
              </Typography>
            </Stack>
            <Button
              variant="outlined"
              size="small"
              disabled={refreshing}
              onClick={refresh}
              sx={{ alignSelf: { xs: "flex-start", sm: "flex-end" } }}
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </Button>
          </Stack>

          <AttentionPanel items={attentionList} loading={attentionLoading} onRetry={refresh} retrying={refreshing} />

          <Stack spacing={1.25}>
            <SectionTitle>Today</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 6, md: 4, lg: 2 }}>
                <KpiTile
                  label="Rows added"
                  value={formatCount(totals?.addedToday)}
                  caption={totals ? deltaCaption(totals.addedToday, totals.addedYesterday) : ""}
                  failed={googleFailed || (Boolean(data.applications.error) && !totals)}
                  blocked={sheetsBlocked}
                  to={dashboardLinks.applications}
                  loading={loading.applications || (data.connected && data.can.applications && !totals)}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 4, lg: 2 }}>
                <KpiTile
                  label="Applied"
                  value={formatCount(totals?.appliedToday)}
                  caption={totals ? deltaCaption(totals.appliedToday, totals.appliedYesterday) : ""}
                  failed={googleFailed || (Boolean(data.applications.error) && !totals)}
                  blocked={sheetsBlocked}
                  to={dashboardLinks.applications}
                  loading={loading.applications || (data.connected && data.can.applications && !totals)}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 4, lg: 2 }}>
                <KpiTile
                  label="Waiting to apply"
                  value={formatCount(financial?.allUnapplied)}
                  caption="Ready rows with a blank Status"
                  failed={googleFailed || (Boolean(data.financial.error) && !financial)}
                  blocked={sheetsBlocked}
                  to={dashboardLinks.applications}
                  loading={loading.financial}
                  tone={(financial?.allUnapplied ?? 0) > 0 ? "warning" : "default"}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 4, lg: 2 }}>
                <KpiTile
                  label="Interviews"
                  value={formatCount(financial?.allInterviews)}
                  caption="Rows with Status Interview"
                  failed={googleFailed || (Boolean(data.financial.error) && !financial)}
                  blocked={sheetsBlocked}
                  to={dashboardLinks.statistics}
                  loading={loading.financial}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 4, lg: 2 }}>
                <KpiTile
                  label="Mail needing action"
                  value={formatCount(needCount)}
                  caption={needCount > 0 ? "Open Mail Check to reply" : "Nothing waiting"}
                  failed={Boolean(data.needAction.error) && !data.needAction.data}
                  to={dashboardLinks.mailCheck}
                  loading={loading.needAction}
                  tone={needCount > 0 ? "warning" : "default"}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 4, lg: 2 }}>
                <KpiTile
                  label="AI spend today"
                  value={formatUsdAmount(usage?.today.costUsd)}
                  caption={usage ? `${formatUsdAmount(usage.thisMonth.costUsd)} this month` : ""}
                  failed={Boolean(data.usage.error) && !usage}
                  to={dashboardLinks.usage}
                  loading={loading.usage}
                />
              </Grid>
            </Grid>
          </Stack>

          <Stack spacing={1.25}>
            <SectionTitle>Progress</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, lg: 8 }}>
                <ActivityChartPanel
                  totals={totals}
                  loading={loading.applications}
                  error={data.applications.error}
                  profileTitle={profileTitle}
                  connected={data.connected}
                  googleFailed={googleFailed}
                />
              </Grid>
              <Grid size={{ xs: 12, lg: 4 }}>
                <PipelineStatusPanel
                  board={financial}
                  slices={slices}
                  totals={totals}
                  loading={loading.financial}
                  error={data.financial.error}
                  connected={data.connected}
                  googleFailed={googleFailed}
                />
              </Grid>
            </Grid>
          </Stack>

          <Stack spacing={1.25}>
            <SectionTitle>Operations</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, lg: 7 }}>
                <ServicesPanel rows={services} loading={data.jobright.isLoading || data.automation.isLoading} />
              </Grid>
              {data.can.mail ? (
              <Grid size={{ xs: 12, lg: 5 }}>
                <NeedActionPanel
                  items={data.needAction.data?.items}
                  loading={loading.needAction}
                  error={data.needAction.error}
                  timeZone={timeZone}
                />
              </Grid>
              ) : null}
              <Grid size={{ xs: 12, lg: 5 }}>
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
              </Grid>
              {data.can.logs ? (
              <Grid size={{ xs: 12, lg: 7 }}>
                <RecentActivityPanel
                  logs={data.logs.data}
                  loading={loading.logs}
                  error={data.logs.error}
                  timeZone={timeZone}
                  now={now}
                />
              </Grid>
              ) : null}
              <Grid size={12}>
                <ConnectionsPanel now={now} />
              </Grid>
            </Grid>
          </Stack>
        </Stack>
      </Container>
    </Box>
  );
}
