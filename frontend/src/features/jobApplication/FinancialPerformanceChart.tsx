import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { ChartColumn } from "lucide-react";
import { useMemo, useState } from "react";
import { formatPrice } from "@/features/jobApplication/financialUi";
import { fillStatisticsPeriods, rollupStatisticsPoints } from "@/features/jobApplication/statisticsPeriod";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { JobStatisticsBoard } from "@/shared/types/jobApplication";
import { ColumnChart, type ColumnBucket } from "@/ui/charts";
import { Bone, SectionCard } from "@/ui/page";

type RangeMode = "hourly" | "daily" | "weekly";

const RANGE: Record<RangeMode, { limit: number; per: string }> = {
  hourly: { limit: 48, per: "hour, last 48 hours" },
  daily: { limit: 30, per: "day, last 30 days" },
  weekly: { limit: 13, per: "week, last 13 weeks" },
};

const SERIES = [
  { key: "applies", label: "Applies" },
  { key: "bonus", label: "Interview bonus" },
];

type FinancialPerformanceChartProps = {
  statistics: JobStatisticsBoard | undefined;
  loading: boolean;
};

/**
 * Money earned in each hour/day/week (not a running total): rows marked Applied in that period × apply rate, plus
 * interviews finished in that period × bonus rate. Stacked columns, one money axis; empty periods show as zero.
 */
export function FinancialPerformanceChart({ statistics, loading }: FinancialPerformanceChartProps) {
  const timeZone = useTimeZone();
  const [mode, setMode] = useState<RangeMode>("daily");

  const buckets = useMemo<ColumnBucket[]>(() => {
    const history = statistics?.history ?? [];
    const rates = new Map((statistics?.profiles ?? []).map((profile) => [profile.profileId, profile]));
    // Same points priced with the apply rate only, so each period splits into applies and interview bonus.
    const appliesOnly = history.map((point) => ({
      ...point,
      price: point.applied * (rates.get(point.profileId)?.applyRate ?? 0),
    }));
    const { limit } = RANGE[mode];
    const fill = (rows: ReturnType<typeof rollupStatisticsPoints>) =>
      fillStatisticsPeriods(rows, mode, timeZone, { hourlyLimit: limit }).slice(-limit);
    const all = fill(rollupStatisticsPoints(history, mode, timeZone));
    const applies = new Map(fill(rollupStatisticsPoints(appliesOnly, mode, timeZone)).map((row) => [row.key, row.price]));
    return all.map((row) => {
      const fromApplies = Math.min(row.price, applies.get(row.key) ?? 0);
      return {
        key: row.key,
        label: row.label,
        tooltipLabel: `${row.label} · ${row.applied.toLocaleString()} applied, ${row.interviews.toLocaleString()} interviews`,
        values: { applies: fromApplies, bonus: Math.max(0, row.price - fromApplies) },
      };
    });
  }, [statistics, mode, timeZone]);

  return (
    <SectionCard
      icon={<ChartColumn size={17} />}
      title="Performance"
      description={`Earned per ${RANGE[mode].per}: rows marked Applied × apply rate, plus interviews finished × bonus rate. Each column is that period only, not a running total.`}
      actions={
        <ToggleButtonGroup
          exclusive
          size="small"
          value={mode}
          onChange={(_event, next: RangeMode | null) => {
            if (next) setMode(next);
          }}
          aria-label="Performance chart range"
        >
          <ToggleButton value="hourly">Hourly</ToggleButton>
          <ToggleButton value="daily">Daily</ToggleButton>
          <ToggleButton value="weekly">Weekly</ToggleButton>
        </ToggleButtonGroup>
      }
    >
      {loading ? (
        <Bone height={240} width="100%" />
      ) : (
        <ColumnChart
          buckets={buckets}
          series={SERIES}
          stacked
          tooltipTotal
          integer={false}
          height={260}
          format={(value) => formatPrice(value)}
          emphasizeLast
          ariaLabel={`Money earned per ${RANGE[mode].per}, split into applies and interview bonus. Use the arrow keys to read each period.`}
          empty="Nothing was applied or interviewed in this range yet."
        />
      )}
    </SectionCard>
  );
}
