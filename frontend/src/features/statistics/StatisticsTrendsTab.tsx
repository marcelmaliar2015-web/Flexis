import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import type { UseQueryResult } from "@tanstack/react-query";
import { BarChart3, ChevronDown, DollarSign, Divide, Send, Table2, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { formatPrice } from "@/features/jobApplication/financialUi";
import {
  fillStatisticsPeriods,
  filterStatisticsHistory,
  rollupStatisticsPoints,
  type StatisticsRangeMode,
} from "@/features/jobApplication/statisticsPeriod";
import { StatisticsPeriodTable } from "@/features/jobApplication/statisticsTables";
import { TileGrid } from "@/features/statistics/StatisticsOverviewTab";
import { isQueryLoading } from "@/shared/api/queryState";
import type { JobStatisticsBoard } from "@/shared/types/jobApplication";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { ColumnChart } from "@/ui/charts";
import { Bone, SectionCard, SegmentedControl, StatTile } from "@/ui/page";

const HOURLY_LIMIT = 72;
const PAGE = 24;

type PeriodMode = Exclude<StatisticsRangeMode, "today">;

const modes: { value: PeriodMode; label: string; noun: string }[] = [
  { value: "hourly", label: "Hourly", noun: "hours" },
  { value: "daily", label: "Daily", noun: "days" },
  { value: "weekly", label: "Weekly", noun: "weeks" },
  { value: "monthly", label: "Monthly", noun: "months" },
];

/** Applied, Interview and Price over time from the captured statistics history. */
export function StatisticsTrendsTab({
  board,
  profileId,
}: {
  board: UseQueryResult<JobStatisticsBoard>;
  profileId: string | "all";
}) {
  const timeZone = useTimeZone();
  const [mode, setMode] = useState<PeriodMode>("daily");
  const [tableOpen, setTableOpen] = useState(false);
  const loading = isQueryLoading(board.data, board.isPending);
  const rows = useMemo(() => {
    const all = rollupStatisticsPoints(filterStatisticsHistory(board.data?.history ?? [], profileId), mode, timeZone);
    // Every calendar period counts (days without activity are zeros), so averages and "across N days" are real.
    // Hourly: exactly the last 72 hours; longer views use Daily and up.
    return fillStatisticsPeriods(all, mode, timeZone, { hourlyLimit: HOURLY_LIMIT });
  }, [board.data, profileId, mode, timeZone]);
  const [shown, setShown] = useState(PAGE);
  const totals = {
    applied: rows.reduce((sum, row) => sum + row.applied, 0),
    interviews: rows.reduce((sum, row) => sum + row.interviews, 0),
    price: rows.reduce((sum, row) => sum + row.price, 0),
  };
  const buckets = useMemo(
    () => rows.map((row) => ({ key: row.key, label: row.label, values: { applied: row.applied, interviews: row.interviews, price: row.price } })),
    [rows],
  );
  const noun = modes.find((item) => item.value === mode)?.noun ?? "periods";
  const unit = noun.slice(0, -1);
  const chartSkeleton = <Bone height={240} radius={10} />;

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        <Box component="span" sx={{ fontSize: 13, fontWeight: 600, color: "text.secondary" }}>
          Period
        </Box>
        <SegmentedControl
          aria-label="Period"
          value={mode}
          onChange={(value) => {
            setMode(value);
            setShown(PAGE);
          }}
          options={modes.map((item) => ({ value: item.value, label: item.label }))}
        />
      </Box>

      <TileGrid min={200}>
        <StatTile loading={loading} label="Applied" value={totals.applied} icon={<Send size={15} />} hint={mode === "hourly" ? `Last ${rows.length} hours` : `Across ${rows.length} ${noun}`} />
        <StatTile
          loading={loading}
          label="Avg. applied"
          value={rows.length === 0 ? 0 : totals.applied / rows.length}
          format={(value) => (rows.length === 0 ? "—" : value.toFixed(1))}
          icon={<Divide size={15} />}
          tone="sky"
          hint={`Per ${unit}`}
        />
        <StatTile loading={loading} label="Interviews" value={totals.interviews} icon={<Users size={15} />} tone="violet" />
        <StatTile loading={loading} label="Price" value={totals.price} format={(value) => formatPrice(value)} icon={<DollarSign size={15} />} tone="green" />
      </TileGrid>

      <SectionCard
        icon={<BarChart3 size={17} />}
        title="Applied and interviews"
        description={`Per ${unit}${mode === "hourly" ? " (last 72 hours)" : ""}, ${profileId === "all" ? "all profiles" : "selected profile"}.`}
      >
        {loading ? (
          chartSkeleton
        ) : (
          <ColumnChart
            buckets={buckets}
            series={[
              { key: "applied", label: "Applied" },
              { key: "interviews", label: "Interviews" },
            ]}
            ariaLabel={`Applied and interviews per ${unit}. Use the arrow keys to read each ${unit}.`}
            empty="No history yet. Points are captured while Statistics or Financial can read the sheets."
          />
        )}
      </SectionCard>

      <SectionCard icon={<DollarSign size={17} />} title="Price" description="Earned per period, from the Financial rates.">
        {loading ? (
          chartSkeleton
        ) : (
          <ColumnChart
            buckets={buckets}
            series={[{ key: "price", label: "Price" }]}
            format={(value) => formatPrice(value)}
            integer={false}
            height={200}
            ariaLabel={`Price earned per ${unit}.`}
          />
        )}
      </SectionCard>

      <SectionCard
        icon={<Table2 size={17} />}
        title="Period detail"
        description={`Newest first · ${rows.length} ${noun}.`}
        flush={tableOpen}
        actions={
          <Button
            size="small"
            variant="text"
            onClick={() => setTableOpen((open) => !open)}
            aria-expanded={tableOpen}
            endIcon={<ChevronDown size={15} style={{ transform: tableOpen ? "rotate(180deg)" : "none", transition: "transform 200ms" }} />}
          >
            {tableOpen ? "Hide table" : "Show table"}
          </Button>
        }
      >
        {tableOpen ? (
          <>
            <StatisticsPeriodTable rows={rows.slice(-shown)} />
            {rows.length > shown ? (
              <Box sx={{ px: 2.5, py: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
                <Button size="small" variant="outlined" onClick={() => setShown((count) => count + PAGE * 2)}>
                  Show more ({rows.length - shown} older)
                </Button>
              </Box>
            ) : null}
          </>
        ) : null}
      </SectionCard>
    </Box>
  );
}
