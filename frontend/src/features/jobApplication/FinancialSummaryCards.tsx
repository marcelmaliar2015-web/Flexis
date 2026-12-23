import Box from "@mui/material/Box";
import { Archive, CalendarDays, FileSpreadsheet, Infinity as InfinityIcon } from "lucide-react";
import { StatTile } from "@/ui/page";
import { formatCount, formatFinancialMetrics, formatPrice } from "@/features/jobApplication/financialUi";

type FinancialSummaryCardsProps = {
  loading: boolean;
  todayPrice: number;
  todayTotal: number;
  todayReady: number;
  todayNotReady: number;
  todayApplied: number;
  todayInterviews: number;
  mainPrice: number;
  mainTotal: number;
  mainReady: number;
  mainNotReady: number;
  mainApplied: number;
  mainInterviews: number;
  archivedPrice: number;
  archivedTotal: number;
  archivedReady: number;
  archivedNotReady: number;
  archivedApplied: number;
  archivedInterviews: number;
  lifetimePrice: number;
  lifetimeTotal: number;
  lifetimeReady: number;
  lifetimeNotReady: number;
  lifetimeApplied: number;
  lifetimeInterviews: number;
};

export function FinancialSummaryCards({
  loading,
  todayPrice,
  todayTotal,
  todayReady,
  todayNotReady,
  todayApplied,
  todayInterviews,
  mainPrice,
  mainTotal,
  mainReady,
  mainNotReady,
  mainApplied,
  mainInterviews,
  archivedPrice,
  archivedTotal,
  archivedReady,
  archivedNotReady,
  archivedApplied,
  archivedInterviews,
  lifetimePrice,
  lifetimeTotal,
  lifetimeReady,
  lifetimeNotReady,
  lifetimeApplied,
  lifetimeInterviews,
}: FinancialSummaryCardsProps) {
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
      <StatTile
        label="Today"
        tone="sky"
        icon={<CalendarDays size={16} />}
        loading={loading}
        value={todayPrice}
        format={formatPrice}
        hint={
          loading
            ? "Reading today's activity."
            : <SummaryHint lead="Since midnight: rows marked Applied and interviews finished today. Row counts are rows added by today's Update." metrics={formatFinancialMetrics(todayApplied, todayInterviews, todayTotal, todayReady, todayNotReady)} />
        }
      />
      <StatTile
        label="Main"
        tone="primary"
        icon={<FileSpreadsheet size={16} />}
        loading={loading}
        value={mainPrice}
        format={formatPrice}
        hint={
          loading
            ? "Reading current main tabs."
            : <SummaryHint lead="Full profile main sheet." metrics={formatFinancialMetrics(mainApplied, mainInterviews, mainTotal, mainReady, mainNotReady)} />
        }
      />
      <StatTile
        label="Archived"
        tone="amber"
        icon={<Archive size={16} />}
        loading={loading}
        value={archivedPrice}
        format={formatPrice}
        hint={
          loading
            ? "Reading numbered sheets."
            : <SummaryHint lead="Forwarded sheets named 1, 2, 3…" metrics={formatFinancialMetrics(archivedApplied, archivedInterviews, archivedTotal, archivedReady, archivedNotReady)} />
        }
      />
      <StatTile
        label="Lifetime"
        tone="violet"
        icon={<InfinityIcon size={16} />}
        loading={loading}
        value={lifetimePrice}
        format={formatPrice}
        hint={
          loading
            ? "Combining main and archived."
            : <SummaryHint lead="Main plus every archived sheet." metrics={formatFinancialMetrics(lifetimeApplied, lifetimeInterviews, lifetimeTotal, lifetimeReady, lifetimeNotReady)} />
        }
      />
    </Box>
  );
}

function SummaryHint({ lead, metrics }: { lead: string; metrics: string }) {
  return (
    <Box component="span" sx={{ display: "grid", gap: "2px" }}>
      <span>{lead}</span>
      <Box component="span" sx={{ fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums", opacity: 0.85 }}>
        {metrics}
      </Box>
    </Box>
  );
}

type FinancialMetricCellProps = {
  applied: number;
  interviews: number;
  price: number;
  emphasize?: boolean;
};

export function FinancialMetricCell({ applied, interviews, price, emphasize = false }: FinancialMetricCellProps) {
  return (
    <Box sx={{ display: "grid", gap: "1px", minWidth: 108, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
      <Box component="span" sx={{ fontSize: 13.5, fontWeight: emphasize ? 700 : 600, color: "text.primary" }}>
        {formatPrice(price)}
      </Box>
      <Box component="span" sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
        {formatCount(applied)} app · {formatCount(interviews)} int
      </Box>
    </Box>
  );
}
