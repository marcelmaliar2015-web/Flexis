import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import type { UsageTabId, UsageView } from "@/features/usage/UsagePage";
import { UsageChart } from "@/features/usage/UsageChart";
import { KeyBudgets } from "@/features/usage/UsageKeysTab";
import {
  BarList,
  EmptyState,
  KpiGrid,
  KpiTile,
  Panel,
  PanelHeader,
  featureItems,
  groupItems,
  featureColor,
  usageFeatureOrder,
} from "@/features/usage/usageUi";
import { formatTokens, formatUsd } from "@/shared/api/usage";
import { formatDateTime } from "@/shared/time/formatTime";
import type { UsageGranularity } from "@/shared/types/usage";

/** Today / this month / chosen period / all time, all following the current filters. */
export function UsageKpis({ view, scopeLabel }: { view: UsageView; scopeLabel?: string }) {
  const { summary, rangeLabel, filtered, timeZone } = view;
  const suffix = filtered ? " · filtered" : "";
  return (
    <KpiGrid>
      <KpiTile failed={view.failed} label={`Today${suffix}`} totals={summary?.today} note={scopeLabel} />
      <KpiTile failed={view.failed} label={`This month${suffix}`} totals={summary?.thisMonth} note={scopeLabel} />
      <KpiTile failed={view.failed} label={`${rangeLabel}${suffix}`} totals={summary?.range} note="Selected period" emphasis />
      <KpiTile
        failed={view.failed}
        label={`All time${suffix}`}
        totals={summary?.allTime}
        note={summary?.firstAt ? `Tracking since ${formatDateTime(summary.firstAt, timeZone)}` : undefined}
      />
    </KpiGrid>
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
    <Panel>
      <Stack spacing={2}>
        <PanelHeader
          title={title}
          subtitle={
            summary
              ? `${formatUsd(summary.range.costUsd)} · ${summary.range.calls.toLocaleString()} requests · ${formatTokens(summary.range.inputTokens)} in / ${formatTokens(summary.range.outputTokens)} out tokens`
              : view.failed
                ? "Not available right now."
                : "Loading…"
          }
          action={
            <ToggleButtonGroup
              size="small"
              exclusive
              value={granularity}
              onChange={(_event, value: UsageGranularity | "auto" | null) => value && setGranularity(value)}
            >
              <ToggleButton value="auto">Auto</ToggleButton>
              <ToggleButton value="hour">Hourly</ToggleButton>
              <ToggleButton value="day">Daily</ToggleButton>
              <ToggleButton value="month">Monthly</ToggleButton>
            </ToggleButtonGroup>
          }
        />
        {summary && summary.series.length > 0 && summary.range.calls > 0 ? (
          <UsageChart series={summary.series} unit={summary.granularity} features={features} />
        ) : summary ? (
          <EmptyState>No AI requests in this period. Try a longer period or clear the filters.</EmptyState>
        ) : view.failed ? (
          <EmptyState>Usage could not be loaded. Use Retry above.</EmptyState>
        ) : (
          <Box sx={{ height: 260 }} />
        )}
      </Stack>
    </Panel>
  );
}

/** Empty-list wording: loading, failed, or genuinely nothing. */
export function emptyText(view: UsageView): string {
  if (view.summary) return "Nothing in this period.";
  return view.failed ? "Not available right now." : "Loading…";
}

function SeeAll({ view, tab }: { view: UsageView; tab: UsageTabId }) {
  return (
    <Button size="small" variant="text" onClick={() => view.openTab(tab)}>
      See all
    </Button>
  );
}

export function UsageOverviewTab({ view }: { view: UsageView }) {
  const { summary, filter } = view;
  const total = summary?.range.costUsd ?? 0;
  return (
    <Stack spacing={2.5}>
      <UsageKpis view={view} />
      <CostOverTimePanel view={view} />
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", lg: "repeat(3, minmax(0, 1fr))" } }}>
        <Panel>
          <Stack spacing={2}>
            <PanelHeader title="By feature" subtitle="What the money went to in this period." />
            <BarList
              items={featureItems(summary?.byPurpose)}
              total={total}
              empty={emptyText(view)}
              onPick={(item) => view.openTab(item.key as UsageTabId)}
            />
            <Typography variant="caption" color="text.secondary">
              Click a feature to open its tab.
            </Typography>
          </Stack>
        </Panel>
        <Panel>
          <Stack spacing={2}>
            <PanelHeader title="Top purposes" subtitle="Largest kinds of request." action={<SeeAll view={view} tab="breakdown" />} />
            <BarList
              items={groupItems(summary?.byPurpose, (group) => featureColor(group.key.split("|")[0]))}
              total={total}
              limit={5}
              empty={emptyText(view)}
              onPick={(item) => {
                const [feature, purpose] = item.key.split("|");
                filter({ feature, purpose });
              }}
            />
          </Stack>
        </Panel>
        <Panel>
          <Stack spacing={2}>
            <PanelHeader title="API keys today" subtitle="Spend against each key's daily limit." action={<SeeAll view={view} tab="keys" />} />
            <KeyBudgets compact />
          </Stack>
        </Panel>
      </Box>
    </Stack>
  );
}
