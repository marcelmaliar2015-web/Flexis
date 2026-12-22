import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { UsageView } from "@/features/usage/UsagePage";
import { EmptyState, Panel, PanelHeader, featureColor, numeric } from "@/features/usage/usageUi";
import { formatUsd, listUsageEvents, usageFeatureLabels, usageRootQueryKey } from "@/shared/api/usage";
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
    usageFeatureLabels[item.feature] ?? item.feature,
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
    <Panel>
      <Stack spacing={2}>
        <PanelHeader
          title="Request log"
          subtitle={
            events
              ? `${events.totalCount.toLocaleString()} entr${events.totalCount === 1 ? "y" : "ies"} · ${formatUsd(events.totals.costUsd)} · ${view.rangeLabel}`
              : eventsQuery.isError
                ? "Not available right now."
                : "Loading…"
          }
          action={
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField
                size="small"
                placeholder="Search company, mail subject, model, key…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                sx={{ minWidth: { sm: 320 } }}
              />
              <Button variant="outlined" size="small" onClick={() => void exportCsv()} disabled={exporting || !events || events.totalCount === 0}>
                {exporting ? "Exporting…" : "Export CSV"}
              </Button>
            </Stack>
          }
        />
        {exportError ? <Alert severity="error">{exportError}</Alert> : null}
        {eventsQuery.isError ? (
          <Alert severity="error" action={<Button onClick={() => void eventsQuery.refetch()}>Retry</Button>}>
            Could not load the request log.
          </Alert>
        ) : null}
        {eventsQuery.isError && !events ? null : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" stickyHeader sx={{ minWidth: 620 }}>
            <TableHead>
              <TableRow>
                <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>When</TableCell>
                <TableCell align="left" sx={{ minWidth: 140 }}>Used for</TableCell>
                <TableCell align="left" sx={{ minWidth: 160 }}>About</TableCell>
                <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>Key · model</TableCell>


                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>Cost · tokens</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(events?.items ?? []).map((item) => (
                <TableRow key={item.id} hover>
                  <TableCell align="left" sx={{ whiteSpace: "nowrap", verticalAlign: "top" }}>{formatDateTime(item.occurredAt, timeZone)}</TableCell>
                  <TableCell align="left" sx={{ verticalAlign: "top" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
                      <Box sx={{ width: 8, height: 8, mt: 0.75, borderRadius: "2px", flexShrink: 0, bgcolor: featureColor(item.feature) }} />
                      <Box>
                        <Typography variant="body2">{item.purpose}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {usageFeatureLabels[item.feature] ?? item.feature}
                          {item.profileName ? ` · ${item.profileName}` : ""}
                          {item.calls > 1 ? ` · ${item.calls} requests` : ""}
                        </Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell align="left" sx={{ verticalAlign: "top", maxWidth: 360 }}>
                    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                      {item.subject || "—"}
                    </Typography>
                    {item.imported ? (
                      <Tooltip title="Recorded before per-request tracking existed, so the key wasn't saved.">
                        <Chip size="small" variant="outlined" label="Imported" sx={{ mt: 0.5 }} />
                      </Tooltip>
                    ) : null}
                  </TableCell>
                  <TableCell align="left" sx={{ verticalAlign: "top", minWidth: 120, maxWidth: 200 }}>
                    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{item.apiKeyName}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                      {item.model}
                    </Typography>
                  </TableCell>

                  <TableCell align="right" sx={{ ...numeric, verticalAlign: "top" }}>
                    <Typography variant="body2" sx={{ ...numeric, fontWeight: 600 }}>
                      {formatUsd(item.costUsd)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={numeric}>
                      {item.inputTokens.toLocaleString()} in / {item.outputTokens.toLocaleString()} out
                    </Typography>
                  </TableCell>



                </TableRow>
              ))}
              {events && events.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <EmptyState>No requests match. Try a longer period, another search, or clear the filters.</EmptyState>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </Box>
        )}
        {events && events.totalPages > 1 ? (
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
            <Typography variant="caption" color="text.secondary" sx={numeric}>
              {((page - 1) * PAGE_SIZE + 1).toLocaleString()}–{Math.min(page * PAGE_SIZE, events.totalCount).toLocaleString()} of{" "}
              {events.totalCount.toLocaleString()}
            </Typography>
            <Pagination count={events.totalPages} page={page} onChange={(_event, value) => setPage(value)} />
          </Stack>
        ) : null}
      </Stack>
    </Panel>
  );
}
