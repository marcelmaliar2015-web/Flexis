import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { Cpu, Gauge, ListTree, UserRound } from "lucide-react";
import type { UsageView } from "@/features/usage/UsagePage";
import { CostOverTimePanel, UsageKpis, emptyText } from "@/features/usage/UsageOverviewTab";
import { BarList, UsageCard, featureName, groupItems, numeric, useSeriesColors } from "@/features/usage/usageUi";
import { formatTokens, formatUsd } from "@/shared/api/usage";

const featureNotes: Record<string, string> = {
  "mail-check":
    "Mail Check sends one request to classify each new mail, and one more to find the company in mail that confirms an application.",
  resume: "Resume generation sends one or two requests per job (career summary, then the resume) for each profile.",
};

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const theme = useTheme();
  return (
    <Box
      component="div"
      sx={{ display: "flex", gap: 2, justifyContent: "space-between", alignItems: "baseline", py: 1.25, "& + &": { borderTop: `1px solid ${theme.palette.divider}` } }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 13.5, color: "text.primary" }}>{label}</Typography>
        {hint ? <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{hint}</Typography> : null}
      </Box>
      <Typography sx={{ ...numeric, fontSize: 13.5, fontWeight: 650, color: "text.primary", whiteSpace: "normal", textAlign: "right" }}>{value}</Typography>
    </Box>
  );
}

/** One feature (Mail Check or Resume generation): its KPIs, cost over time and what it was spent on. */
export function UsageFeatureTab({ view, feature }: { view: UsageView; feature: "mail-check" | "resume" }) {
  const { summary, filter } = view;
  const total = summary?.range.costUsd ?? 0;
  const range = summary?.range;
  const calls = range?.calls ?? 0;
  const perDay = summary?.granularity !== "month";
  const days = Math.max(1, new Set(summary?.series.filter((bucket) => bucket.calls > 0).map((bucket) => bucket.start.slice(0, 10)) ?? []).size);
  const name = featureName(feature);
  const colors = useSeriesColors();

  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      <Typography sx={{ fontSize: 13.5, color: "text.secondary", maxWidth: 820, mt: -0.5 }}>{featureNotes[feature]}</Typography>
      <UsageKpis view={view} scopeLabel={`${name} only`} />
      <CostOverTimePanel view={view} title={`${name} cost over time`} />
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", lg: "repeat(3, minmax(0, 1fr))" } }}>
        <UsageCard title="By purpose" subtitle="Click one to filter the page by it." icon={<ListTree size={18} aria-hidden />}>
            <BarList
              items={groupItems(summary?.byPurpose, () => colors.feature(feature))}
              total={total}
              empty={emptyText(view)}
              onPick={(item) => {
                const [itemFeature, purpose] = item.key.split("|");
                filter({ feature: itemFeature, purpose });
              }}
            />
        </UsageCard>
        {feature === "resume" ? (
          <UsageCard title="By profile" subtitle="Which profile's resumes cost what." icon={<UserRound size={18} aria-hidden />}>
              <BarList
                items={groupItems(summary?.byProfile, () => colors.slot(2))}
                total={total}
                onPick={(item) => filter({ profileId: item.key })}
                empty={summary ? "No resume generation in this period." : emptyText(view)}
              />
          </UsageCard>
        ) : (
          <UsageCard title="By model" subtitle="Models that answered." icon={<Cpu size={18} aria-hidden />}>
              <BarList
                items={groupItems(summary?.byModel, () => colors.slot(2))}
                total={total}
                onPick={(item) => filter({ model: item.key })}
                empty={emptyText(view)}
              />
          </UsageCard>
        )}
        <UsageCard title="Efficiency" subtitle={`Selected period (${view.rangeLabel.toLowerCase()}).`} icon={<Gauge size={18} aria-hidden />}>
            <Box sx={{ mt: -1.25, mb: -1.25 }}>
              <Metric label="Average cost per request" value={formatUsd(calls > 0 ? total / calls : 0)} />
              <Metric
                label="Average tokens per request"
                value={calls > 0 ? `${formatTokens(Math.round((range?.inputTokens ?? 0) / calls))} in / ${formatTokens(Math.round((range?.outputTokens ?? 0) / calls))} out` : "—"}
              />
              {perDay ? (
                <>
                  <Metric label="Average per active day" value={formatUsd(total / days)} hint={`${days} day${days === 1 ? "" : "s"} with requests`} />
                  <Metric label="Requests per active day" value={calls > 0 ? Math.round(calls / days).toLocaleString() : "0"} />
                </>
              ) : null}
              {feature === "resume" ? (
                <Metric label="Models used" value={(summary?.byModel ?? []).map((group) => group.label).join(", ") || "—"} />
              ) : (
                <Metric
                  label="Mails classified"
                  value={(summary?.byPurpose ?? [])
                    .filter((group) => group.label === "Classify mail")
                    .reduce((sum, group) => sum + group.calls, 0)
                    .toLocaleString()}
                  hint="Requests for Classify mail"
                />
              )}
            </Box>
        </UsageCard>
      </Box>
    </Box>
  );
}
