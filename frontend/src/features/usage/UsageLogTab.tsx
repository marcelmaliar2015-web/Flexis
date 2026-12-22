import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import Pagination from "@mui/material/Pagination";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Download, ScrollText, Search } from "lucide-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { UsageView } from "@/features/usage/UsagePage";
import { EmptyState, UsageCard, featureName, numeric, purposeName, useSeriesColors } from "@/features/usage/usageUi";
import { formatUsd, listUsageEvents, usageRootQueryKey } from "@/shared/api/usage";
import { DataTableFrame, ErrorState, NumericCell, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";
import { formatDateTime } from "@/shared/time/formatTime";
import type { UsageEvent } from "@/shared/types/usage";

const PAGE_SIZE = 50;
const EXPORT_PAGE_SIZE = 200;
const EXPORT_MAX_PAGES = 25;

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(items: UsageEvent[]): string {
  const header = ["When (UTC)", "Feature", "Purpose", "Profile", "About", "API key", "Provider", "Model", "Requests", "Input tokens", "Output tokens", "Cost USD"];
  const rows = items.map((item) => [
    item.occurredAt,
    featureName(item.feature),
    item.purpose,
    item.profileName,
    item.subject,
    item.apiKeyName,
    item.provider,
    item.model,
    item.calls,
    item.inputTokens,
    item.outputTokens,
    item.costUsd.toFixed(6),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

/** Every request, newest first, with search, pagination and CSV export of the filtered list. */
export function UsageLogTab({ view }: { view: UsageView }) {
  const { query, timeZone } = view;
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(search), 300);
    return () => window.clearTimeout(handle);
  }, [search]);
  const queryKey = JSON.stringify(query);
  useEffect(() => setPage(1), [queryKey, debounced]);

  const eventsQuery = useQuery({
    queryKey: [...usageRootQueryKey, "events", query, debounced, page, timeZone],
    queryFn: () => listUsageEvents(query, debounced, page, PAGE_SIZE, timeZone),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const events = eventsQuery.data;
  const colors = useSeriesColors();

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      const items: UsageEvent[] = [];
      for (let next = 1; next <= EXPORT_MAX_PAGES; next++) {
        const result = await listUsageEvents(query, debounced, next, EXPORT_PAGE_SIZE, timeZone);
        items.push(...result.items);
        if (next >= result.totalPages) break;
      }

      const url = URL.createObjectURL(new Blob([toCsv(items)], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `flexis-ai-usage-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Could not export. Try again.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <UsageCard
      title="Request log"
      icon={<ScrollText size={18} aria-hidden />}
      subtitle={
        events ? (
          <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {events.totalCount.toLocaleString()} entr{events.totalCount === 1 ? "y" : "ies"} · {formatUsd(events.totals.costUsd)} · {view.rangeLabel}
          </Box>
        ) : eventsQuery.isError ? (
          "Not available right now."
        ) : (
          "Loading…"
        )
      }
      action={
        <Button
          variant="outlined"
          size="small"
          startIcon={<Download size={15} aria-hidden />}
          onClick={() => void exportCsv()}
          disabled={exporting || !events || events.totalCount === 0}
          sx={{ whiteSpace: "nowrap" }}
        >
          {exporting ? "Exporting…" : "Export CSV"}
        </Button>
      }
    >
      <Box sx={{ display: "grid", gap: 2 }}>
        <TextField
          size="small"
          placeholder="Search company, mail subject, model, key…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          slotProps={{
            htmlInput: { "aria-label": "Search the request log" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={16} aria-hidden />
                </InputAdornment>
              ),
            },
          }}
          sx={{ maxWidth: { sm: 420 } }}
        />
        {exportError ? <Alert severity="error">{exportError}</Alert> : null}
        {eventsQuery.isError && !events ? (
          <ErrorState compact message="Could not load the request log." onRetry={() => void eventsQuery.refetch()} retrying={eventsQuery.isFetching} />
        ) : (
          <>
            {eventsQuery.isError ? (
              <Alert severity="error" action={<Button variant="text" color="inherit" size="small" onClick={() => void eventsQuery.refetch()}>Retry</Button>}>
                Could not load the request log.
              </Alert>
            ) : null}
            <DataTableFrame>
              {!events ? (
                <TableSkeleton rows={8} columns={5} />
              ) : (
                <Table size="small" sx={{ minWidth: 680 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                        When
                      </TableCell>
                      <TableCell align="left" sx={{ minWidth: 160 }}>
                        Used for
                      </TableCell>
                      <TableCell align="left" sx={{ minWidth: 160 }}>
                        About
                      </TableCell>
                      <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                        Key · model
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        Cost · tokens
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {events.items.map((item) => (
                      <TableRow key={item.id} hover>
                        <TableCell align="left" sx={{ ...numeric, verticalAlign: "top", py: 1.25, color: "text.secondary" }}>
                          {formatDateTime(item.occurredAt, timeZone)}
                        </TableCell>
                        <TableCell align="left" sx={{ verticalAlign: "top", py: 1.25 }}>
                          <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
                            <Box aria-hidden sx={{ width: 8, height: 8, mt: "6px", borderRadius: "2px", flexShrink: 0, bgcolor: colors.feature(item.feature) }} />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: "text.primary" }}>{purposeName(item.purpose)}</Typography>
                              <Typography component="div" sx={{ fontSize: 12, color: "text.secondary" }}>
                                {featureName(item.feature)}
                                {item.profileName ? ` · ${item.profileName}` : ""}
                                {item.calls > 1 ? ` · ${item.calls} requests` : ""}
                              </Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell align="left" sx={{ verticalAlign: "top", maxWidth: 360, py: 1.25 }}>
                          <Typography sx={{ fontSize: 13.5, overflowWrap: "anywhere", color: item.subject ? "text.primary" : "text.secondary" }}>{item.subject || "—"}</Typography>
                          {item.imported ? (
                            <Tooltip title="Recorded before per-request tracking existed, so the key wasn't saved.">
                              <Box component="span" sx={{ display: "inline-flex", mt: 0.5 }} tabIndex={0}>
                                <StatusChip status="Imported" tone="gray" plain />
                              </Box>
                            </Tooltip>
                          ) : null}
                        </TableCell>
                        <TableCell align="left" sx={{ verticalAlign: "top", minWidth: 120, maxWidth: 220, py: 1.25 }}>
                          <Typography sx={{ fontSize: 13.5, overflowWrap: "anywhere", color: "text.primary" }}>{item.apiKeyName}</Typography>
                          <Typography component="div" sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
                            {item.model}
                          </Typography>
                        </TableCell>
                        <NumericCell sx={{ verticalAlign: "top", py: 1.25 }}>
                          <Typography sx={{ ...numeric, fontSize: 13.5, fontWeight: 650, color: "text.primary" }}>{formatUsd(item.costUsd)}</Typography>
                          <Typography component="div" sx={{ ...numeric, fontSize: 12, color: "text.secondary" }}>
                            {item.inputTokens.toLocaleString()} in / {item.outputTokens.toLocaleString()} out
                          </Typography>
                        </NumericCell>
                      </TableRow>
                    ))}
                    {events.items.length === 0 ? (
                      <TableEmptyRow colSpan={5}>
                        <EmptyState title="No requests match" icon={ScrollText}>
                          Try a longer period, another search, or clear the filters.
                        </EmptyState>
                      </TableEmptyRow>
                    ) : null}
                  </TableBody>
                </Table>
              )}
            </DataTableFrame>
          </>
        )}
        {events && events.totalPages > 1 ? (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, justifyContent: "space-between", alignItems: "center" }}>
            <Typography sx={{ ...numeric, fontSize: 12.5, color: "text.secondary" }}>
              {((page - 1) * PAGE_SIZE + 1).toLocaleString()}–{Math.min(page * PAGE_SIZE, events.totalCount).toLocaleString()} of {events.totalCount.toLocaleString()}
            </Typography>
            <Pagination count={events.totalPages} page={page} onChange={(_event, value) => setPage(value)} shape="rounded" size="small" />
          </Box>
        ) : null}
      </Box>
    </UsageCard>
  );
}
