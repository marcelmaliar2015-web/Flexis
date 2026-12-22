import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { UsageBreakdownTab } from "@/features/usage/UsageBreakdownTab";
import { UsageFeatureTab } from "@/features/usage/UsageFeatureTab";
import { UsageKeysTab } from "@/features/usage/UsageKeysTab";
import { UsageLogTab } from "@/features/usage/UsageLogTab";
import { UsageOverviewTab } from "@/features/usage/UsageOverviewTab";
import { Panel } from "@/features/usage/usageUi";
import { getUsageSummary, usageRootQueryKey } from "@/shared/api/usage";
import { formatClockTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { UsageGranularity, UsageQuery, UsageRange, UsageSummary } from "@/shared/types/usage";

const AccentRule = styled("span")(({ theme }) => ({
  display: "block",
  width: 40,
  height: 2,
  marginTop: theme.spacing(1.5),
  backgroundColor: theme.palette.secondary.main,
}));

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
  const timeZone = useTimeZone();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseUsageTab(searchParams.get("tab"));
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

  return (
    <Box sx={{ py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        <Stack spacing={3}>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { md: "flex-end" } }}>
            <Stack spacing={1}>
              <Typography variant="overline" color="secondary">
                Usage
              </Typography>
              <Typography variant="h4" component="h1">
                AI usage and cost
              </Typography>
              <AccentRule />
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 860 }}>
                Every request Flexis sends with your API keys (Mail Check and resume generation): tokens, requests and
                the estimated cost at list prices. Your provider's invoice is the final word.
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexShrink: 0 }}>
              <Typography variant="caption" color="text.secondary">
                {summaryQuery.dataUpdatedAt ? `Updated ${formatClockTime(summaryQuery.dataUpdatedAt, timeZone)}` : ""}
              </Typography>
              <Button variant="outlined" size="small" onClick={() => void summaryQuery.refetch()} disabled={summaryQuery.isFetching}>
                {summaryQuery.isFetching ? "Refreshing…" : "Refresh"}
              </Button>
            </Stack>
          </Stack>

          <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
            <Tabs value={tab} onChange={(_event, value: UsageTabId) => openTab(value)} variant="scrollable" allowScrollButtonsMobile>
              {usageTabs.map((item) => (
                <Tab key={item.id} value={item.id} label={item.label} />
              ))}
            </Tabs>
          </Box>

          {/* One filter bar for every tab. */}
          <Panel sx={{ py: 1.75 }}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} useFlexGap sx={{ flexWrap: "wrap", alignItems: { md: "center" } }}>
              <TextField
                select
                size="small"
                label="Period"
                value={query.range}
                onChange={(event) => filter({ range: event.target.value as UsageRange })}
                sx={{ minWidth: 170 }}
              >
                {usageRanges.map((item) => (
                  <MenuItem key={item.value} value={item.value}>
                    {item.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField select size="small" slotProps={emptyShown} label="API key" value={query.key} onChange={(event) => filter({ key: event.target.value })} sx={{ minWidth: 200 }}>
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
                sx={{ minWidth: 240 }}
              >
                <MenuItem value="">{featureTab ? "Everything in this feature" : "Everything"}</MenuItem>
                {featureTab ? null : <MenuItem value="mail-check">Mail Check (all)</MenuItem>}
                {featureTab ? null : <MenuItem value="resume">Resume generation (all)</MenuItem>}
                {purposeOptions.map((group) => (
                  <MenuItem key={group.key} value={group.key}>
                    {featureTab ? group.label : `${group.detail} · ${group.label}`}
                  </MenuItem>
                ))}
                {effective.purpose && !purposeOptions.some((group) => group.key === usedForValue) ? (
                  <MenuItem value={usedForValue}>{effective.purpose}</MenuItem>
                ) : null}
              </TextField>
              <TextField select size="small" slotProps={emptyShown} label="Model" value={query.model} onChange={(event) => filter({ model: event.target.value })} sx={{ minWidth: 190 }}>
                <MenuItem value="">All models</MenuItem>
                {(summary?.byModel ?? []).map((group) => (
                  <MenuItem key={group.key} value={group.key}>
                    {group.label}
                  </MenuItem>
                ))}
                {query.model && !(summary?.byModel ?? []).some((group) => group.key === query.model) ? (
                  <MenuItem value={query.model}>{query.model}</MenuItem>
                ) : null}
              </TextField>
              {tab !== "mail-check" ? (
                <TextField
                  select
                  size="small"
                  slotProps={emptyShown}
                  label="Profile"
                  value={query.profileId}
                  onChange={(event) => filter({ profileId: event.target.value })}
                  sx={{ minWidth: 180 }}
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
                <Button variant="text" onClick={() => setQuery({ ...emptyQuery, range: query.range })}>
                  Clear filters
                </Button>
              ) : null}
            </Stack>
          </Panel>

          {summaryQuery.fetchStatus === "fetching" ? <LinearProgress sx={{ height: 2, mt: -2.75 }} /> : null}
          {summaryQuery.isError ? (
            <Alert severity="error" action={<Button onClick={() => void summaryQuery.refetch()}>Retry</Button>}>
              Could not load usage. Check the connection and try again.
            </Alert>
          ) : null}

          {tab === "overview" ? <UsageOverviewTab view={view} /> : null}
          {tab === "mail-check" ? <UsageFeatureTab view={view} feature="mail-check" /> : null}
          {tab === "resume" ? <UsageFeatureTab view={view} feature="resume" /> : null}
          {tab === "breakdown" ? <UsageBreakdownTab view={view} /> : null}
          {tab === "keys" ? <UsageKeysTab view={view} /> : null}
          {tab === "log" ? <UsageLogTab view={view} /> : null}
        </Stack>
      </Container>
    </Box>
  );
}
