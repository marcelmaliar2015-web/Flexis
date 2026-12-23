import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import OutlinedInput from "@mui/material/OutlinedInput";
import TablePagination from "@mui/material/TablePagination";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useTheme } from "@mui/material/styles";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { History, RefreshCw, Search, SearchX, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { jobApplicationLogsQueryKey, listJobApplicationLogs } from "@/shared/api/jobApplicationLogs";
import { formatClockTime, formatFullDate } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { JobApplicationLog, JobApplicationLogQuery } from "@/shared/types/jobApplication";
import { Bone, EmptyState, ErrorState, StatusChip } from "@/ui/page";
import { statusColors, type StatusTone } from "@/ui/status";

type LogCategoryFilter = "all" | "pipeline" | "catalog" | "financial" | "account";

const categoryFilters: { value: LogCategoryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pipeline", label: "Pipeline" },
  { value: "catalog", label: "Catalog" },
  { value: "financial", label: "Financial" },
  { value: "account", label: "Account" },
];

const pageSizeOptions = [25, 50, 100];

const actionLabels: Record<string, string> = {
  create: "Created",
  update: "Edited",
  delete: "Deleted",
  "delete-all": "Deleted all",
  "update-listings": "Updated listings",
  "update-all": "Update all",
  forward: "Forwarded",
  "forward-all": "Forward all",
  "ban-add": "Banned company",
  "ban-edit": "Edited ban",
  "ban-remove": "Removed ban",
  "create-profile": "Profile created",
  "rename-profile": "Profile renamed",
  "delete-profile": "Profile deleted",
  "create-source": "Source created",
  "rename-source": "Source renamed",
  "delete-source": "Source deleted",
  "add-location": "Location added",
  "rename-location": "Location renamed",
  "delete-location": "Location deleted",
  defaults: "Default rates",
  rates: "Row rates",
  "gmail-connect": "Gmail connected",
  "gmail-disconnect": "Gmail disconnected",
};

const categoryLabels: Record<string, string> = {
  pipeline: "Pipeline",
  catalog: "Catalog",
  financial: "Financial",
  account: "Account",
};

function categoryTone(category: string): StatusTone {
  if (category === "pipeline") {
    return "indigo";
  }
  if (category === "financial") {
    return "violet";
  }
  if (category === "account") {
    return "green";
  }
  if (category === "catalog") {
    return "sky";
  }
  return "gray";
}

function groupByDay(
  items: JobApplicationLog[],
  timeZone: string,
): { day: string; items: JobApplicationLog[] }[] {
  const groups = new Map<string, JobApplicationLog[]>();
  for (const item of items) {
    const day = formatFullDate(item.occurredAt, timeZone);
    const current = groups.get(day);
    if (current) {
      current.push(item);
      continue;
    }

    groups.set(day, [item]);
  }

  return [...groups.entries()].map(([day, grouped]) => ({ day, items: grouped }));
}

function useDebouncedValue(value: string, delayMs: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs, value]);
  return debounced;
}

export function JobApplicationLogsTab() {
  const timeZone = useTimeZone();
  const [category, setCategory] = useState<LogCategoryFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const debouncedSearch = useDebouncedValue(query, 300);

  useEffect(() => {
    setPage(0);
  }, [category, debouncedSearch, pageSize]);

  const listQuery: JobApplicationLogQuery = useMemo(
    () => ({
      page: page + 1,
      pageSize,
      category,
      q: debouncedSearch,
    }),
    [category, debouncedSearch, page, pageSize],
  );

  const logsQuery = useQuery({
    queryKey: jobApplicationLogsQueryKey(listQuery),
    queryFn: () => listJobApplicationLogs(listQuery),
    placeholderData: keepPreviousData,
  });

  const items = logsQuery.data?.items ?? [];
  const totalCount = logsQuery.data?.totalCount ?? 0;
  const groups = useMemo(() => groupByDay(items, timeZone), [items, timeZone]);
  const hasFilters = category !== "all" || debouncedSearch.trim().length > 0;

  const theme = useTheme();
  const countLabel =
    logsQuery.isFetching && !logsQuery.isPending
      ? "Updating…"
      : `${totalCount === 1 ? "1 event" : `${totalCount.toLocaleString()} events`}${hasFilters ? " matching filters" : ""}`;

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        <OutlinedInput
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search summaries, details, or actions"
          inputProps={{ "aria-label": "Search activity" }}
          startAdornment={
            <InputAdornment position="start">
              <Search size={16} />
            </InputAdornment>
          }
          endAdornment={
            query ? (
              <InputAdornment position="end">
                <Box component="button" type="button" aria-label="Clear search" onClick={() => setQuery("")} sx={{ all: "unset", cursor: "pointer", display: "inline-flex", color: "text.secondary", borderRadius: "4px", "&:focus-visible": { outline: `2px solid ${theme.palette.primary.main}` } }}>
                  <X size={15} />
                </Box>
              </InputAdornment>
            ) : null
          }
          sx={{ flex: "1 1 260px", minWidth: 0, maxWidth: { md: 420 } }}
        />
        <Box sx={{ maxWidth: "100%", overflowX: "auto" }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={category}
            onChange={(_event, next: LogCategoryFilter | null) => {
              if (next) {
                setCategory(next);
              }
            }}
            aria-label="Category"
          >
            {categoryFilters.map((filter) => (
              <ToggleButton key={filter.value} value={filter.value} sx={{ whiteSpace: "nowrap" }}>
                {filter.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" size="small" startIcon={<RefreshCw size={15} />} onClick={() => void logsQuery.refetch()} disabled={logsQuery.isFetching}>
          Refresh
        </Button>
      </Box>

      <Box sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", bgcolor: "background.paper", overflow: "hidden" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2.5, py: 1.25, borderBottom: `1px solid ${theme.palette.divider}`, bgcolor: theme.palette.surface.subtle, minHeight: 44 }}>
          <Box sx={{ display: "inline-flex", color: "text.secondary" }}>
            <History size={15} />
          </Box>
          <Box aria-live="polite" sx={{ fontSize: 13, fontWeight: 550, color: "text.secondary", fontVariantNumeric: "tabular-nums", flex: 1 }}>
            {logsQuery.isPending ? "Loading activity…" : countLabel}
          </Box>
          {hasFilters ? (
            <Button
              size="small"
              variant="text"
              onClick={() => {
                setCategory("all");
                setQuery("");
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </Box>

        {logsQuery.isPending ? (
          <Box role="status" aria-label="Loading activity">
            {Array.from({ length: 6 }, (_, index) => (
              <Box key={index} sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "104px minmax(0, 1fr)" }, gap: 2, px: 2.5, py: 2, borderBottom: index === 5 ? 0 : `1px solid ${theme.palette.divider}` }}>
                <Bone width={48} height={10} />
                <Box sx={{ display: "grid", gap: 1 }}>
                  <Box sx={{ display: "flex", gap: 1 }}>
                    <Bone width={90} height={20} radius={6} />
                    <Bone width={64} height={20} radius={6} />
                  </Box>
                  <Bone width={["72%", "58%", "66%"][index % 3]} height={12} />
                </Box>
              </Box>
            ))}
          </Box>
        ) : null}
        {logsQuery.isError && !logsQuery.data ? (
          <ErrorState compact message="Activity could not be loaded." onRetry={() => void logsQuery.refetch()} retrying={logsQuery.isFetching} />
        ) : null}
        {logsQuery.isSuccess && totalCount === 0 && !hasFilters ? (
          <EmptyState
            icon={History}
            title="No activity recorded yet"
            description="Pipeline updates, catalog changes, rate edits, and Gmail connect or disconnect will appear here with a timestamp and a detailed description."
          />
        ) : null}
        {logsQuery.isSuccess && totalCount === 0 && hasFilters ? (
          <EmptyState compact animated={false} icon={SearchX} title="No matching activity" description="Try another category or a broader search." />
        ) : null}

        {groups.length > 0 ? (
          <Box sx={{ opacity: logsQuery.isFetching && !logsQuery.isPending ? 0.6 : 1, transition: "opacity 140ms cubic-bezier(.2,.8,.2,1)" }}>
            {groups.map((group) => (
              <Box key={group.day} component="section" aria-label={group.day}>
                <Box
                  sx={{
                    position: "sticky",
                    top: 0,
                    zIndex: 1,
                    px: 2.5,
                    py: 0.75,
                    fontSize: 12,
                    fontWeight: 600,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    color: "text.secondary",
                    bgcolor: "background.paper",
                    borderBottom: `1px solid ${theme.palette.divider}`,
                  }}
                >
                  {group.day}
                </Box>
                {group.items.map((item) => (
                  <LogRow key={item.id} item={item} time={formatClockTime(item.occurredAt, timeZone)} />
                ))}
              </Box>
            ))}
          </Box>
        ) : null}

        {logsQuery.isSuccess && totalCount > 0 ? (
          <Box sx={{ borderTop: `1px solid ${theme.palette.divider}` }}>
            <TablePagination
              component="div"
              count={totalCount}
              page={page}
              onPageChange={(_event, nextPage) => setPage(nextPage)}
              rowsPerPage={pageSize}
              onRowsPerPageChange={(event) => {
                setPageSize(Number.parseInt(event.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={pageSizeOptions}
              labelRowsPerPage="Rows"
              sx={{ "& .MuiTablePagination-toolbar": { minHeight: 48, px: 2 }, "& .MuiTablePagination-displayedRows": { fontVariantNumeric: "tabular-nums" } }}
            />
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}

function LogRow({ item, time }: { item: JobApplicationLog; time: string }) {
  const theme = useTheme();
  const tone = categoryTone(item.category);
  const marker = statusColors(tone, theme.palette.mode).solid;
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "104px minmax(0, 1fr)" },
        columnGap: 2,
        rowGap: 0.5,
        px: 2.5,
        py: 1.75,
        borderBottom: `1px solid ${theme.palette.divider}`,
        transition: "background-color 80ms linear",
        "&:hover": { bgcolor: theme.palette.surface.subtle },
        "&:last-of-type": { borderBottom: 0 },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 12.5, color: "text.secondary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", pt: { sm: "3px" }, alignSelf: "start" }}>
        <Box component="span" aria-hidden sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: marker, flexShrink: 0 }} />
        {time}
      </Box>
      <Box sx={{ minWidth: 0, display: "grid", gap: 0.5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <StatusChip status={actionLabels[item.action] ?? item.action} tone={tone} plain />
          <Box component="span" sx={{ fontSize: 12, fontWeight: 550, color: "text.secondary" }}>
            {categoryLabels[item.category] ?? item.category}
          </Box>
        </Box>
        <Box sx={{ fontSize: 14, fontWeight: 600, color: "text.primary", overflowWrap: "anywhere" }}>{item.summary}</Box>
        {item.detail ? (
          <Box sx={{ fontSize: 13, color: "text.secondary", overflowWrap: "anywhere", whiteSpace: "pre-line" }}>{item.detail}</Box>
        ) : null}
      </Box>
    </Box>
  );
}
