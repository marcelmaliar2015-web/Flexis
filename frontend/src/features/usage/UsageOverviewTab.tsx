import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { ArrowRight, CalendarDays, CalendarRange, ChartColumn, Coins, History, KeyRound, Layers, ListTree } from "lucide-react";
import type { UsageTabId, UsageView } from "@/features/usage/UsagePage";
import { UsageChart } from "@/features/usage/UsageChart";
import { KeyBudgets } from "@/features/usage/UsageKeysTab";
import { BarList, CardHint, EmptyState, UsageCard, featureItems, groupItems, totalsHint, useSeriesColors, usageFeatureOrder } from "@/features/usage/usageUi";
import { formatTokens, formatUsd } from "@/shared/api/usage";
import { formatDateTime } from "@/shared/time/formatTime";
import { Bone, StatTile } from "@/ui/page";
import type { UsageGranularity, UsageTotals } from "@/shared/types/usage";
import type { ReactNode } from "react";

function Kpi({ label, totals, hint, failed, tone, icon }: { label: string; totals: UsageTotals | undefined; hint?: string; failed: boolean; tone: "primary" | "violet" | "sky" | "green"; icon: ReactNode }) {
  if (!totals && failed) {
    return <StatTile label={label} value={0} format={() => "—"} hint="Not available right now" tone={tone} icon={icon} />;
  }
  return (
    <StatTile
      label={label}
      value={totals?.costUsd ?? 0}
      format={formatUsd}
      loading={!totals}
      tone={tone}
      icon={icon}
      hint={
        totals ? (
          <>
            <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>{totalsHint(totals)}</Box>
            {hint ? <Box component="span" sx={{ display: "block", color: "text.secondary" }}>{hint}</Box> : null}
          </>
        ) : undefined
      }
    />
  );
}

/** Today / this month / chosen period / all time, all following the current filters. */
export function UsageKpis({ view, scopeLabel }: { view: UsageView; scopeLabel?: string }) {
  const { summary, rangeLabel, filtered, timeZone } = view;
  const suffix = filtered ? " · filtered" : "";
  return (
    <Box sx={{ display: "grid", gap: { xs: 1.5, sm: 2 }, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
      <Kpi failed={view.failed} label={`Today${suffix}`} totals={summary?.today} hint={scopeLabel} tone="primary" icon={<CalendarDays size={16} aria-hidden />} />
      <Kpi failed={view.failed} label={`This month${suffix}`} totals={summary?.thisMonth} hint={scopeLabel} tone="violet" icon={<CalendarRange size={16} aria-hidden />} />
      <Kpi failed={view.failed} label={`${rangeLabel}${suffix}`} totals={summary?.range} hint="Selected period" tone="sky" icon={<Coins size={16} aria-hidden />} />
      <Kpi
        failed={view.failed}
        label={`All time${suffix}`}
        totals={summary?.allTime}
        hint={summary?.firstAt ? `Tracking since ${formatDateTime(summary.firstAt, timeZone)}` : undefined}
        tone="green"
        icon={<History size={16} aria-hidden />}
      />
    </Box>
  );
}

/** Cost per hour/day/month, stacked by feature. */
export function CostOverTimePanel({ view, title = "Cost over time" }: { view: UsageView; title?: string }) {
  const { summary, granularity, setGranularity } = view;
  const present = new Set(summary?.series.flatMap((bucket) => Object.keys(bucket.costByFeature).filter((key) => bucket.costByFeature[key] > 0)) ?? []);
  const features = [
    ...usageFeatureOrder.filter((feature) => present.has(feature)),
    ...Array.from(present).filter((feature) => !(usageFeatureOrder as readonly string[]).includes(feature)),
  ];
  return (
    <UsageCard
      title={title}
      icon={<ChartColumn size={18} aria-hidden />}
      subtitle={
        summary ? (
          <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {formatUsd(summary.range.costUsd)} · {summary.range.calls.toLocaleString()} requests · {formatTokens(summary.range.inputTokens)} in /{" "}
            {formatTokens(summary.range.outputTokens)} out tokens
          </Box>
        ) : view.failed ? (
          "Not available right now."
        ) : (
          "Loading…"
        )
      }
      action={
        <ToggleButtonGroup
          size="small"
          exclusive
          value={granularity}
          aria-label="Bucket size"
          onChange={(_event, value: UsageGranularity | "auto" | null) => value && setGranularity(value)}
          sx={{ display: { xs: "none", sm: "inline-flex" } }}
        >
          <ToggleButton value="auto">Auto</ToggleButton>
          <ToggleButton value="hour">Hourly</ToggleButton>
          <ToggleButton value="day">Daily</ToggleButton>
          <ToggleButton value="month">Monthly</ToggleButton>
        </ToggleButtonGroup>
      }
    >
      <Box sx={{ display: { xs: "flex", sm: "none" }, mb: 2 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={granularity}
          aria-label="Bucket size"
          onChange={(_event, value: UsageGranularity | "auto" | null) => value && setGranularity(value)}
        >
          <ToggleButton value="auto">Auto</ToggleButton>
          <ToggleButton value="hour">Hourly</ToggleButton>
          <ToggleButton value="day">Daily</ToggleButton>
          <ToggleButton value="month">Monthly</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      {summary && summary.series.length > 0 && summary.range.calls > 0 ? (
        <UsageChart series={summary.series} unit={summary.granularity} features={features} />
      ) : summary ? (
        <EmptyState title="No AI requests in this period" icon={ChartColumn}>
          Try a longer period or clear the filters.
        </EmptyState>
      ) : view.failed ? (
        <EmptyState>Usage could not be loaded. Use Retry above.</EmptyState>
      ) : (
        <Box role="status" aria-label="Loading chart" sx={{ height: 260, display: "flex", alignItems: "flex-end", gap: 1.5, px: 8, pb: 4 }}>
          {[38, 62, 45, 80, 30, 55, 70, 42, 64, 50, 36, 58].map((height, index) => (
            <Bone key={index} width="100%" height={`${height}%`} radius={4} />
          ))}
        </Box>
      )}
    </UsageCard>
  );
}

/** Empty-list wording: loading, failed, or genuinely nothing. */
export function emptyText(view: UsageView): string {
  if (view.summary) return "Nothing in this period.";
  return view.failed ? "Not available right now." : "Loading…";
}

function SeeAll({ view, tab }: { view: UsageView; tab: UsageTabId }) {
  return (
    <Button size="small" variant="text" endIcon={<ArrowRight size={14} aria-hidden />} onClick={() => view.openTab(tab)}>
      See all
    </Button>
  );
}

/** Features that have their own tab; others (e.g. the AI assistant) filter the page instead. */
const featureTabs: string[] = ["mail-check", "resume"];

export function UsageOverviewTab({ view }: { view: UsageView }) {
  const { summary, filter } = view;
  const colors = useSeriesColors();
  const total = summary?.range.costUsd ?? 0;
  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      <UsageKpis view={view} />
      <CostOverTimePanel view={view} />
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", lg: "repeat(3, minmax(0, 1fr))" } }}>
        <UsageCard title="By feature" subtitle="What the money went to in this period." icon={<Layers size={18} aria-hidden />}>
          <Box sx={{ display: "grid", gap: 1.5 }}>
            <BarList
              items={featureItems(summary?.byPurpose, colors.mode)}
              total={total}
              empty={emptyText(view)}
              onPick={(item) => (featureTabs.includes(item.key) ? view.openTab(item.key as UsageTabId) : filter({ feature: item.key, purpose: "" }))}
            />
            <CardHint>Click a feature to open its tab.</CardHint>
          </Box>
        </UsageCard>
        <UsageCard title="Top purposes" subtitle="Largest kinds of request." icon={<ListTree size={18} aria-hidden />} action={<SeeAll view={view} tab="breakdown" />}>
          <BarList
            items={groupItems(summary?.byPurpose, (group) => colors.feature(group.key.split("|")[0]))}
            total={total}
            limit={5}
            empty={emptyText(view)}
            onPick={(item) => {
              const [feature, purpose] = item.key.split("|");
              filter({ feature, purpose });
            }}
          />
        </UsageCard>
        <UsageCard title="API keys today" subtitle="Spend against each key's daily limit." icon={<KeyRound size={18} aria-hidden />} action={<SeeAll view={view} tab="keys" />}>
          <KeyBudgets compact />
        </UsageCard>
      </Box>
    </Box>
  );
}
