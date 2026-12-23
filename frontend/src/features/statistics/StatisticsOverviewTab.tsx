import Box from "@mui/material/Box";
import type { UseQueryResult } from "@tanstack/react-query";
import { CalendarDays, CircleCheck, CircleDashed, Clock3, DollarSign, FileText, Hourglass, Layers, Send, Users } from "lucide-react";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { formatPrice } from "@/features/jobApplication/financialUi";
import { StatisticsTodayTable } from "@/features/jobApplication/statisticsTables";
import { isQueryLoading } from "@/shared/api/queryState";
import type { JobStatisticsBoard } from "@/shared/types/jobApplication";
import { ErrorState, SectionCard, StatTile, TableSkeleton } from "@/ui/page";

function percent(part: number, whole: number): string {
  return whole === 0 ? "—" : `${Math.round((part / whole) * 100)}%`;
}

/** Responsive tile grid used inside statistics cards. */
export function TileGrid({ children, min = 180 }: { children: ReactNode; min?: number }) {
  return <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: `repeat(auto-fill, minmax(min(${min}px, 100%), 1fr))` }}>{children}</Box>;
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
      <SectionCard>
        <ErrorState
          title="Statistics could not be loaded"
          message="Check the Google connection, then try again."
          onRetry={() => void board.refetch()}
          retrying={board.isFetching}
        />
      </SectionCard>
    );
  }

  const price = (value: number) => formatPrice(value);
  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <SectionCard
        icon={<CalendarDays size={17} />}
        title="Today"
        description="Since midnight. Applied = rows marked Applied today, wherever they sit now. Listings, Ready, Not ready and Unapplied are rows your Update added today (Ready = Download filled)."
      >
        <TileGrid>
          <StatTile loading={loading} label="Listings" value={today.total} icon={<Layers size={15} />} hint="Added by today's Update" />
          <StatTile loading={loading} label="Ready" value={today.ready} icon={<CircleCheck size={15} />} tone="green" hint={`${percent(today.ready, today.total)} of listings`} />
          <StatTile loading={loading} label="Not ready" value={today.notReady} icon={<CircleDashed size={15} />} tone="amber" hint="No resume yet" />
          <StatTile loading={loading} label="Applied" value={today.applied} icon={<Send size={15} />} tone="primary" hint="Marked Applied since midnight" />
          <StatTile loading={loading} label="Unapplied" value={today.unapplied} icon={<Hourglass size={15} />} tone="amber" hint="Ready, blank Status" />
          <StatTile loading={loading} label="Interviews" value={today.interviews} icon={<Users size={15} />} tone="violet" />
          <StatTile loading={loading} label="Price" value={today.price} format={price} icon={<DollarSign size={15} />} tone="sky" />
        </TileGrid>
      </SectionCard>

      <SectionCard icon={<Clock3 size={17} />} title="On the main sheets" description="Every row currently on each profile's main tab. Forwarded (archived) tabs are not included; Job Application → Financial shows lifetime totals.">
        <TileGrid>
          <StatTile loading={loading} label="Listings" value={all.total} icon={<Layers size={15} />} />
          <StatTile loading={loading} label="Applied" value={all.applied} icon={<Send size={15} />} hint={`${percent(all.applied, all.total)} of listings`} />
          <StatTile loading={loading} label="Unapplied" value={all.unapplied} icon={<Hourglass size={15} />} tone="amber" />
          <StatTile loading={loading} label="Interviews" value={all.interviews} icon={<Users size={15} />} tone="violet" hint={`${percent(all.interviews, all.applied)} of applied`} />
          <StatTile loading={loading} label="Price" value={all.price} format={price} icon={<DollarSign size={15} />} tone="sky" />
        </TileGrid>
      </SectionCard>

      <SectionCard icon={<FileText size={17} />} title="Today by profile" flush>
        {loading ? <TableSkeleton rows={4} columns={6} /> : <StatisticsTodayTable profiles={profiles} />}
      </SectionCard>
    </Box>
  );
}
