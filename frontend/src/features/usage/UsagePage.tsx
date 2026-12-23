import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { ListFilter, RefreshCw, X } from "lucide-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { UsageBreakdownTab } from "@/features/usage/UsageBreakdownTab";
import { UsageFeatureTab } from "@/features/usage/UsageFeatureTab";
import { UsageKeysTab } from "@/features/usage/UsageKeysTab";
import { UsageLogTab } from "@/features/usage/UsageLogTab";
import { UsageOverviewTab } from "@/features/usage/UsageOverviewTab";
import { featureName } from "@/features/usage/usageUi";
import { PageContainer, PageHeader, PageTabs, TabPanels } from "@/ui/page";
import { NoTabsAvailable, useTabAccess } from "@/shared/auth/tabAccess";
import { getUsageSummary, usageRootQueryKey } from "@/shared/api/usage";
import { formatClockTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { UsageGranularity, UsageQuery, UsageRange, UsageSummary } from "@/shared/types/usage";

export const usageRanges: { value: UsageRange; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "year", label: "This year" },
  { value: "all", label: "All time" },
];

/** Show the "All …" option when nothing is chosen instead of an empty box. */
const emptyShown = { select: { displayEmpty: true }, inputLabel: { shrink: true } } as const;

const emptyQuery: UsageQuery = { range: "30d", key: "", feature: "", purpose: "", model: "", profileId: "" };

export type UsageTabId = "overview" | "mail-check" | "resume" | "breakdown" | "keys" | "log";

const usageTabs: { id: UsageTabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "mail-check", label: "Mail Check" },
  { id: "resume", label: "Resume generation" },
  { id: "breakdown", label: "Breakdown" },
  { id: "keys", label: "API keys & limits" },
  { id: "log", label: "Request log" },
];

const usageTabIds = usageTabs.map((item) => item.id);

function parseUsageTab(raw: string | null): UsageTabId {
  return usageTabs.find((tab) => tab.id === raw)?.id ?? "overview";
}

/** What every tab gets: the effective filters, the summary for them, and ways to change them. */
export type UsageView = {
  query: UsageQuery;
  summary: UsageSummary | undefined;
  fetching: boolean;
  /** The summary failed to load and there is nothing cached to show. */
  failed: boolean;
  granularity: UsageGranularity | "auto";
  setGranularity: (value: UsageGranularity | "auto") => void;
  /** Narrow the page's filters (e.g. after clicking a breakdown row). */
  filter: (patch: Partial<UsageQuery>) => void;
  openTab: (tab: UsageTabId) => void;
  timeZone: string;
  rangeLabel: string;
  filtered: boolean;
};

/** AI spend across every key and feature, split into tabs: overview, per feature, breakdowns, keys, log. */
export function UsagePage() {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const [searchParams, setSearchParams] = useSearchParams();
  const access = useTabAccess("Usage", usageTabIds);
  // A tab the member may not open (ADR 066) falls back to the first allowed one.
  const tab = access.resolve(parseUsageTab(searchParams.get("tab"))) ?? "overview";
  const [query, setQuery] = useState<UsageQuery>(emptyQuery);
  const [granularity, setGranularity] = useState<UsageGranularity | "auto">("auto");

  // Feature tabs pin the feature; a purpose picked for another feature doesn't apply there.
  const featureTab = tab === "mail-check" || tab === "resume" ? tab : null;
  const effective: UsageQuery = featureTab
    ? {
        ...query,
        feature: featureTab,
        purpose: query.feature === featureTab ? query.purpose : "",
        // Mail Check requests have no profile; a profile picked elsewhere would hide everything here.
        profileId: featureTab === "mail-check" ? "" : query.profileId,
      }
    : query;

  const summaryQuery = useQuery({
    queryKey: [...usageRootQueryKey, "summary", effective, granularity, timeZone],
    queryFn: () => getUsageSummary(effective, granularity, timeZone),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const summary = summaryQuery.data;
  const filtered = Boolean(effective.key || (!featureTab && effective.feature) || effective.purpose || effective.model || effective.profileId);
  const rangeLabel = usageRanges.find((item) => item.value === query.range)?.label ?? "";

  function openTab(next: UsageTabId) {
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next === "overview") params.delete("tab");
        else params.set("tab", next);
        return params;
      },
      { replace: true },
    );
  }

  function filter(patch: Partial<UsageQuery>) {
    setQuery((current) => ({ ...current, ...patch }));
  }

  const view: UsageView = {
    query: effective,
    summary,
    fetching: summaryQuery.isFetching,
    failed: summaryQuery.isError && !summary,
    granularity,
    setGranularity,
    filter,
    openTab,
    timeZone,
    rangeLabel,
    filtered,
  };

  const purposeOptions = (summary?.byPurpose ?? []).filter((group) => !featureTab || group.key.startsWith(`${featureTab}|`));
  const usedForValue = effective.purpose ? `${effective.feature}|${effective.purpose}` : featureTab ? "" : effective.feature;

  if (access.allowed.length === 0) {
    return <NoTabsAvailable area="Usage" />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="AI usage and cost"
        description="Every request Flexis sends with your API keys: tokens, requests and the estimated cost at list prices. Your provider's invoice is the final word."
        actions={
          <>
            <Typography component="span" sx={{ fontSize: 12.5, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
              {summaryQuery.dataUpdatedAt ? `Updated ${formatClockTime(summaryQuery.dataUpdatedAt, timeZone)}` : ""}
            </Typography>
            <Button
              variant="outlined"
              size="small"
              onClick={() => void summaryQuery.refetch()}
              disabled={summaryQuery.isFetching}
              startIcon={<RefreshCw size={15} aria-hidden />}
            >
              {summaryQuery.isFetching ? "Refreshing…" : "Refresh"}
            </Button>
          </>
        }
      />

      <PageTabs
        aria-label="Usage sections"
        tabs={usageTabs.filter((item) => access.canView(item.id)).map((item) => ({ value: item.id, label: item.label }))}
        value={tab}
        onChange={openTab}
      />

      {/* One filter bar for every tab, in one row above the content. */}
      <Box
        role="search"
        aria-label="Usage filters"
        sx={{
          position: "relative",
          mb: 2.5,
          p: "12px 14px",
          border: `1px solid ${theme.palette.divider}`,
          borderRadius: "12px",
          bgcolor: "background.paper",
          overflow: "hidden",
        }}
      >
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
          <Box sx={{ display: { xs: "none", md: "inline-flex" }, alignItems: "center", gap: 0.75, color: "text.secondary", fontSize: 13, fontWeight: 600, pr: 0.5 }}>
            <ListFilter size={16} aria-hidden />
            Filters
          </Box>
          <TextField
            select
            size="small"
            label="Period"
            value={query.range}
            onChange={(event) => filter({ range: event.target.value as UsageRange })}
            sx={{ minWidth: { xs: 0, sm: 160 }, flex: { xs: "1 1 calc(50% - 6px)", sm: "0 0 auto" } }}
          >
            {usageRanges.map((item) => (
              <MenuItem key={item.value} value={item.value}>
                {item.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" slotProps={emptyShown} label="API key" value={query.key} onChange={(event) => filter({ key: event.target.value })} sx={{ minWidth: { xs: 0, sm: 180 }, flex: { xs: "1 1 calc(50% - 6px)", sm: "0 0 auto" } }}>
            <MenuItem value="">All keys</MenuItem>
            {(summary?.keys ?? []).map((key) => (
              <MenuItem key={key.id} value={key.id}>
                {key.name}
                {key.provider ? ` (${key.provider === "anthropic" ? "Claude" : "OpenAI"})` : ""}
                {key.deleted && key.id !== "none" ? " · deleted" : ""}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            slotProps={emptyShown}
            label="Used for"
            value={usedForValue}
            onChange={(event) => {
              const [feature, purpose = ""] = event.target.value.split("|");
              filter(featureTab ? (purpose ? { feature: featureTab, purpose } : { purpose: "" }) : { feature, purpose });
            }}
            sx={{ minWidth: { xs: 0, sm: 220 }, flex: { xs: "1 1 calc(50% - 6px)", sm: "0 0 auto" } }}
          >
            <MenuItem value="">{featureTab ? "Everything in this feature" : "Everything"}</MenuItem>
            {featureTab ? null : <MenuItem value="mail-check">Mail Check (all)</MenuItem>}
            {featureTab ? null : <MenuItem value="resume">Resume generation (all)</MenuItem>}
            {featureTab ? null : <MenuItem value="assistant">{featureName("assistant")} (all)</MenuItem>}
            {purposeOptions.map((group) => (
              <MenuItem key={group.key} value={group.key}>
                {featureTab ? group.label : `${group.detail ?? featureName(group.key.split("|")[0])} · ${group.label}`}
              </MenuItem>
            ))}
            {effective.purpose && !purposeOptions.some((group) => group.key === usedForValue) ? (
              <MenuItem value={usedForValue}>{effective.purpose}</MenuItem>
            ) : null}
          </TextField>
          <TextField select size="small" slotProps={emptyShown} label="Model" value={query.model} onChange={(event) => filter({ model: event.target.value })} sx={{ minWidth: { xs: 0, sm: 170 }, flex: { xs: "1 1 calc(50% - 6px)", sm: "0 0 auto" } }}>
            <MenuItem value="">All models</MenuItem>
            {(summary?.byModel ?? []).map((group) => (
              <MenuItem key={group.key} value={group.key}>
                {group.label}
              </MenuItem>
            ))}
            {query.model && !(summary?.byModel ?? []).some((group) => group.key === query.model) ? <MenuItem value={query.model}>{query.model}</MenuItem> : null}
          </TextField>
          {tab !== "mail-check" ? (
            <TextField
              select
              size="small"
              slotProps={emptyShown}
              label="Profile"
              value={query.profileId}
              onChange={(event) => filter({ profileId: event.target.value })}
              sx={{ minWidth: { xs: 0, sm: 160 }, flex: { xs: "1 1 calc(50% - 6px)", sm: "0 0 auto" } }}
            >
              <MenuItem value="">All profiles</MenuItem>
              {(summary?.byProfile ?? []).map((group) => (
                <MenuItem key={group.key} value={group.key}>
                  {group.label}
                </MenuItem>
              ))}
              {query.profileId && !(summary?.byProfile ?? []).some((group) => group.key === query.profileId) ? (
                <MenuItem value={query.profileId}>Selected profile</MenuItem>
              ) : null}
            </TextField>
          ) : null}
          {filtered ? (
            <Button variant="text" size="small" startIcon={<X size={15} aria-hidden />} onClick={() => setQuery({ ...emptyQuery, range: query.range })}>
              Clear filters
            </Button>
          ) : null}
        </Box>
        {summaryQuery.fetchStatus === "fetching" ? (
          <LinearProgress aria-label="Loading usage" sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 2 }} />
        ) : null}
      </Box>

      {summaryQuery.isError ? (
        <Alert
          severity="error"
          sx={{ mb: 2.5 }}
          action={
            <Button variant="outlined" color="inherit" size="small" startIcon={<RefreshCw size={14} aria-hidden />} onClick={() => void summaryQuery.refetch()}>
              Retry
            </Button>
          }
        >
          Could not load usage. Check the connection and try again.
        </Alert>
      ) : null}

      <TabPanels value={tab}>
        {tab === "overview" ? <UsageOverviewTab view={view} /> : null}
        {tab === "mail-check" ? <UsageFeatureTab view={view} feature="mail-check" /> : null}
        {tab === "resume" ? <UsageFeatureTab view={view} feature="resume" /> : null}
        {tab === "breakdown" ? <UsageBreakdownTab view={view} /> : null}
        {tab === "keys" ? <UsageKeysTab view={view} /> : null}
        {tab === "log" ? <UsageLogTab view={view} /> : null}
      </TabPanels>
    </PageContainer>
  );
}
