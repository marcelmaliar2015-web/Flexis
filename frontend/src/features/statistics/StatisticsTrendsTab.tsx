import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { formatCount, formatPrice } from "@/features/jobApplication/financialUi";
import {
  filterStatisticsHistory,
  rollupStatisticsPoints,
  type StatisticsRangeMode,
} from "@/features/jobApplication/statisticsPeriod";
import { StatisticsPeriodTable } from "@/features/jobApplication/statisticsTables";
import { isQueryLoading } from "@/shared/api/queryState";
import type { JobStatisticsBoard } from "@/shared/types/jobApplication";
import { ColumnChart, Panel, PanelHeader, SERIES_COLORS, StatTile, TileGrid } from "@/shared/ui/charts";
import { useTimeZone } from "@/shared/time/useTimeZone";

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
  const loading = isQueryLoading(board.data, board.isPending);
  const rows = useMemo(() => {
    const all = rollupStatisticsPoints(filterStatisticsHistory(board.data?.history ?? [], profileId), mode, timeZone);
    // Hourly: the last 72 hours stay readable; longer views use Daily and up.
    return mode === "hourly" ? all.slice(-HOURLY_LIMIT) : all;
  }, [board.data, profileId, mode, timeZone]);
  const [shown, setShown] = useState(PAGE);
  const totals = {
    applied: rows.reduce((sum, row) => sum + row.applied, 0),
    interviews: rows.reduce((sum, row) => sum + row.interviews, 0),
    price: rows.reduce((sum, row) => sum + row.price, 0),
  };
  const buckets = rows.map((row) => ({
    key: row.key,
    label: row.label,
    values: { applied: row.applied, interviews: row.interviews, price: row.price },
  }));
  const noun = modes.find((item) => item.value === mode)?.noun ?? "periods";

  return (
    <Stack spacing={3}>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={mode}
        onChange={(_event, value: PeriodMode | null) => {
          if (value) {
            setMode(value);
            setShown(PAGE);
          }
        }}
        sx={{ alignSelf: "flex-start" }}
      >
        {modes.map((item) => (
          <ToggleButton key={item.value} value={item.value}>
            {item.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <TileGrid>
        <StatTile
          label="Applied"
          value={loading ? "…" : formatCount(totals.applied)}
          caption={mode === "hourly" ? `Last ${rows.length} hours` : `Across ${rows.length} ${noun}`}
        />
        <StatTile
          label="Avg. applied"
          value={loading || rows.length === 0 ? "—" : (totals.applied / rows.length).toFixed(1)}
          caption={`Per ${noun.slice(0, -1)}`}
        />
        <StatTile label="Interviews" value={loading ? "…" : formatCount(totals.interviews)} />
        <StatTile label="Price" value={loading ? "…" : formatPrice(totals.price)} />
      </TileGrid>

      <Panel>
        <PanelHeader title="Applied and interviews" caption={`Per ${noun.slice(0, -1)}${mode === "hourly" ? " (last 72 hours)" : ""}, ${profileId === "all" ? "all profiles" : "selected profile"}.`} />
        {loading ? (
          <Typography variant="body2" color="text.secondary">Loading…</Typography>
        ) : (
          <ColumnChart
            buckets={buckets}
            series={[
              { key: "applied", label: "Applied", color: SERIES_COLORS[0] },
              { key: "interviews", label: "Interviews", color: SERIES_COLORS[1] },
            ]}
            empty="No history yet. Points are captured while Statistics or Financial can read the sheets."
          />
        )}
      </Panel>

      <Panel>
        <PanelHeader title="Price" caption="Earned per period, from the Financial rates." />
        {loading ? (
          <Typography variant="body2" color="text.secondary">Loading…</Typography>
        ) : (
          <ColumnChart
            buckets={buckets}
            series={[{ key: "price", label: "Price", color: SERIES_COLORS[2] }]}
            format={(value) => formatPrice(value)}
            height={200}
          />
        )}
      </Panel>

      <Panel>
        <PanelHeader title="Period detail" caption={`Newest first · ${rows.length} ${noun}.`} />
        <StatisticsPeriodTable rows={rows.slice(-shown)} />
        {rows.length > shown ? (
          <Button size="small" sx={{ mt: 1.5 }} onClick={() => setShown((count) => count + PAGE * 2)}>
            Show more ({rows.length - shown} older)
          </Button>
        ) : null}
      </Panel>
    </Stack>
  );
}
