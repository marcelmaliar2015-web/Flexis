import { useMemo } from "react";
import { formatCount, type DayPoint } from "@/features/dashboard/dashboardStats";
import { ColumnChart } from "@/ui/charts";

const SERIES = [
  { key: "added", label: "Rows added" },
  { key: "applied", label: "Marked Applied" },
];

/** Grouped columns per day: rows added to the profile sheet and rows first marked Applied. One axis (counts). */
export function DashboardDailyChart({ days }: { days: DayPoint[] }) {
  const buckets = useMemo(
    () =>
      days.map((day, index) => ({
        key: day.key,
        label: index === days.length - 1 ? "Today" : day.label,
        tooltipLabel: `${day.weekday}, ${day.label}`,
        values: { added: day.added, applied: day.applied },
      })),
    [days],
  );
  return (
    <ColumnChart
      buckets={buckets}
      series={SERIES}
      height={232}
      format={(value) => formatCount(value)}
      emphasizeLast
      ariaLabel="Rows added and marked Applied per day, last 14 days. Use the arrow keys to read each day."
      empty="No rows were added or applied in the last 14 days."
    />
  );
}
