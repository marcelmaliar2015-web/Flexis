import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";
import { formatCount, formatPrice } from "@/features/jobApplication/financialUi";
import { StatisticsTodayTable } from "@/features/jobApplication/statisticsTables";
import { isQueryLoading } from "@/shared/api/queryState";
import type { JobStatisticsBoard } from "@/shared/types/jobApplication";
import { Panel, PanelHeader, StatTile, TileGrid } from "@/shared/ui/charts";

function percent(part: number, whole: number): string {
  return whole === 0 ? "—" : `${Math.round((part / whole) * 100)}%`;
}

/** Today's batch and all-time totals, plus the per-profile table. */
export function StatisticsOverviewTab({
  board,
  profileId,
}: {
  board: UseQueryResult<JobStatisticsBoard>;
  profileId: string | "all";
}) {
  const loading = isQueryLoading(board.data, board.isPending);
  const profiles = useMemo(() => {
    const all = board.data?.profiles ?? [];
    return profileId === "all" ? all : all.filter((item) => item.profileId === profileId);
  }, [board.data, profileId]);
  const sum = (pick: (item: (typeof profiles)[number]) => number) =>
    profiles.reduce((total, item) => total + pick(item), 0);
  const show = (value: number, format = formatCount) => (loading ? "…" : format(value));

  const today = {
    ready: sum((item) => item.todayReady),
    notReady: sum((item) => item.todayNotReady),
    applied: sum((item) => item.todayApplied),
    unapplied: sum((item) => item.todayUnapplied),
    interviews: sum((item) => item.todayInterviews),
    total: sum((item) => item.todayTotal),
    price: sum((item) => item.todayPrice),
  };
  const all = {
    applied: sum((item) => item.applied),
    unapplied: sum((item) => item.unapplied),
    interviews: sum((item) => item.interviews),
    total: sum((item) => item.total),
    price: sum((item) => item.price),
  };

  if (board.isError && !board.data) {
    return (
      <Panel>
        <Typography variant="body2" color="error">
          Statistics could not be loaded. Check the Google connection, then press Refresh.
        </Typography>
      </Panel>
    );
  }

  return (
    <Stack spacing={3}>
      <Panel>
        <PanelHeader
          title="Today"
          caption="The rows added by today's Update. Ready = Download filled; Not ready = blank Download and blank Status. Applied and Unapplied count only ready rows."
        />
        <TileGrid>
          <StatTile label="Listings" value={show(today.total)} caption="Added by today's Update" />
          <StatTile label="Ready" value={show(today.ready)} caption={`${percent(today.ready, today.total)} of listings`} />
          <StatTile
            label="Not ready"
            value={show(today.notReady)}
            tone={today.notReady > 0 ? "warning" : "default"}
            caption="No resume yet"
          />
          <StatTile
            label="Applied"
            value={show(today.applied)}
            tone="good"
            caption={`${percent(today.applied, today.ready)} of ready rows`}
          />
          <StatTile label="Unapplied" value={show(today.unapplied)} caption="Ready, blank Status" />
          <StatTile label="Interviews" value={show(today.interviews)} />
          <StatTile label="Price" value={show(today.price, formatPrice)} />
        </TileGrid>
      </Panel>

      <Panel>
        <PanelHeader title="All time" caption="Every row currently on the profile sheets." />
        <TileGrid>
          <StatTile label="Listings" value={show(all.total)} />
          <StatTile label="Applied" value={show(all.applied)} caption={`${percent(all.applied, all.total)} of listings`} />
          <StatTile label="Unapplied" value={show(all.unapplied)} />
          <StatTile
            label="Interviews"
            value={show(all.interviews)}
            caption={`${percent(all.interviews, all.applied)} of applied`}
          />
          <StatTile label="Price" value={show(all.price, formatPrice)} />
        </TileGrid>
      </Panel>

      <Panel>
        <PanelHeader title="Today by profile" />
        {loading ? (
          <Typography variant="body2" color="text.secondary">
            Loading…
          </Typography>
        ) : (
          <StatisticsTodayTable profiles={profiles} />
        )}
      </Panel>
    </Stack>
  );
}
