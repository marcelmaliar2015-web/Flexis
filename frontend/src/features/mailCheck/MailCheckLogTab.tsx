import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { useTheme } from "@mui/material/styles";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterX, History, RotateCw, SearchX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MailboxSelect, SearchField, mailLabelTone } from "@/features/mailCheck/mailCheckParts";
import { actionLabel, errorMessage, providerLabel } from "@/features/mailCheck/mailCheckUi";
import {
  getMailCheckSettings,
  listMailCheckLogs,
  mailCheckLogsQueryKey,
  mailCheckSettingsQueryKey,
} from "@/shared/api/mailCheck";
import { formatDateTimeSeconds } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type {
  MailCheckActionLog,
  MailCheckActionLogQuery,
  MailCheckLogSource,
} from "@/shared/types/mailCheck";
import { EmptyState, ErrorState, SectionCard, SegmentedControl, StatusChip, TableSkeleton } from "@/ui/page";
import type { StatusTone } from "@/ui/status";
import { monoFamily } from "@/ui/theme/tokens";

const sourceFilters: { value: MailCheckLogSource | "all"; label: string }[] = [
  { value: "all", label: "All sources" },
  { value: "auto", label: "Auto-check" },
  { value: "manual", label: "Manual check" },
  { value: "reader", label: "Mail reader (by you)" },
];

const actionFilters: { value: string; label: string }[] = [
  { value: "all", label: "All actions" },
  { value: "pin", label: "Pinned" },
  { value: "trash", label: "Trashed" },
  { value: "relabel", label: "Label changed" },
  { value: "unpin", label: "Unpinned" },
  { value: "restore", label: "Restored" },
  { value: "keep", label: "Left in inbox" },
  { value: "already_checked", label: "Already labeled" },
  { value: "error", label: "Errors" },
  { value: "run_completed", label: "Run summaries" },
];

const pageSizeOptions = [25, 50, 100];

function sourceTone(source: string): StatusTone {
  return source === "auto" ? "violet" : source === "manual" ? "indigo" : "gray";
}

function actionTone(action: string): StatusTone {
  if (action === "pin") return "green";
  if (action === "trash") return "amber";
  if (action === "error") return "red";
  if (action === "run_completed") return "sky";
  return "gray";
}

function formatDuration(ms: number): string {
  if (ms <= 0) {
    return "—";
  }
  if (ms < 1000) {
    return `${ms} ms`;
  }
  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(1)} s`;
  }
  const minutes = Math.floor(ms / 60_000);
  const seconds = ((ms % 60_000) / 1000).toFixed(0);
  return `${minutes}m ${seconds}s`;
}

function sourceLabel(source: string): string {
  if (source === "auto") {
    return "Auto";
  }
  if (source === "manual") {
    return "Manual";
  }
  if (source === "reader") {
    return "By you";
  }
  return source;
}

function logActionLabel(action: string): string {
  if (action === "run_completed") {
    return "Run completed";
  }
  return actionLabel(action);
}

function isRunSummary(item: MailCheckActionLog): boolean {
  return item.action === "run_completed" || item.messageId.length === 0;
}

function useDebouncedValue(value: string, delayMs: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs, value]);
  return debounced;
}


export function MailCheckLogTab() {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const settingsQuery = useQuery({
    queryKey: mailCheckSettingsQueryKey,
    queryFn: getMailCheckSettings,
  });
  const mailboxes = settingsQuery.data?.mailboxes ?? [];
  const [source, setSource] = useState<MailCheckLogSource | "all">("all");
  const [action, setAction] = useState("all");
  const [mailboxId, setMailboxId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    setPage(0);
  }, [source, action, mailboxId, debouncedSearch, pageSize]);

  const query: MailCheckActionLogQuery = useMemo(
    () => ({
      page: page + 1,
      pageSize,
      source,
      action,
      mailboxId: mailboxId === "all" ? null : mailboxId,
      q: debouncedSearch,
    }),
    [action, debouncedSearch, mailboxId, page, pageSize, source],
  );

  const logsQuery = useQuery({
    queryKey: mailCheckLogsQueryKey(query),
    queryFn: () => listMailCheckLogs(query),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });

  const items = logsQuery.data?.items ?? [];
  const totalCount = logsQuery.data?.totalCount ?? 0;
  const hasFilters =
    source !== "all" || action !== "all" || mailboxId !== "all" || debouncedSearch.trim().length > 0;
  const clearFilters = () => {
    setSource("all");
    setAction("all");
    setMailboxId("all");
    setSearch("");
  };

  return (
    <SectionCard
      icon={<History size={17} />}
      title="Mail Check activity"
      description="Durable history of auto-check, manual check and reader actions across every mailbox."
      flush
      actions={
        <Button variant="outlined" size="small" onClick={() => void logsQuery.refetch()} loading={logsQuery.isFetching} loadingPosition="start" startIcon={<RotateCw size={14} />}>
          Refresh
        </Button>
      }
    >
      <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.5, borderBottom: `1px solid ${theme.palette.divider}` }}>
        <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>
          <SearchField value={search} onChange={setSearch} label="Search logs" placeholder="Subject, sender, mailbox, label, detail or message id" />
          <Select size="small" value={action} onChange={(event) => setAction(event.target.value)} inputProps={{ "aria-label": "Action" }} sx={{ minWidth: 170, flex: { xs: "1 1 100%", sm: "0 0 auto" } }}>
            {actionFilters.map((filter) => (
              <MenuItem key={filter.value} value={filter.value}>
                {filter.label}
              </MenuItem>
            ))}
          </Select>
          {mailboxes.length > 1 ? <MailboxSelect mailboxes={mailboxes} value={mailboxId} onChange={setMailboxId} /> : null}
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <Box sx={{ maxWidth: "100%", overflowX: "auto" }}>
            <SegmentedControl aria-label="Source" value={source} onChange={setSource} options={sourceFilters} />
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box sx={{ fontSize: 12.5, color: "text.secondary", fontVariantNumeric: "tabular-nums" }} aria-live="polite">
              {logsQuery.isFetching && !logsQuery.isPending ? "Updating…" : totalCount === 1 ? "1 event" : `${totalCount.toLocaleString()} events`}
              {hasFilters ? " matching filters" : ""}
            </Box>
            {hasFilters ? (
              <Button size="small" variant="text" onClick={clearFilters} startIcon={<FilterX size={14} />}>
                Clear filters
              </Button>
            ) : null}
          </Box>
        </Box>
      </Box>

      {logsQuery.isPending ? <TableSkeleton rows={8} columns={7} /> : null}

      {logsQuery.isError && !logsQuery.data ? (
        <ErrorState compact message={errorMessage(logsQuery.error) ?? "The activity log could not be loaded."} onRetry={() => void logsQuery.refetch()} retrying={logsQuery.isFetching} />
      ) : null}

      {logsQuery.isSuccess && totalCount === 0 && !hasFilters ? (
        <EmptyState
          compact
          icon={History}
          title="No Mail Check activity yet"
          description="Auto-check and manual Check runs record each message action here with source, mailbox, subject, label, action and duration."
        />
      ) : null}

      {logsQuery.isSuccess && totalCount === 0 && hasFilters ? (
        <EmptyState
          compact
          animated={false}
          icon={SearchX}
          title="No matching events"
          description="Try another source, action, mailbox, or a broader search."
          action={
            <Button variant="outlined" size="small" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : null}

      {logsQuery.isSuccess && items.length > 0 ? (
        <Box>
          <Box sx={{ overflow: "auto", maxHeight: 640, opacity: logsQuery.isPlaceholderData ? 0.6 : 1, transition: "opacity 140ms" }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell align="left">When</TableCell>
                  <TableCell align="left">Source</TableCell>
                  <TableCell align="left">Mailbox</TableCell>
                  <TableCell align="left">From</TableCell>
                  <TableCell align="left">Subject</TableCell>
                  <TableCell align="left">Label</TableCell>
                  <TableCell align="left">Action</TableCell>
                  <TableCell align="right">Duration</TableCell>
                  <TableCell align="left">Detail</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => {
                  const runRow = isRunSummary(item);
                  return (
                    <TableRow key={item.id} hover sx={{ bgcolor: runRow ? theme.palette.surface.subtle : undefined, "& td": { verticalAlign: "top", py: 1.25 } }}>
                      <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                        <Box sx={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{formatDateTimeSeconds(item.occurredAt, timeZone)}</Box>
                        <Tooltip title={`Run ${item.runId}`}>
                          <Box sx={{ fontFamily: monoFamily, fontSize: 11.5, color: "text.secondary" }}>#{item.runId.slice(0, 8)}</Box>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="left">
                        <StatusChip status={sourceLabel(item.source)} tone={sourceTone(item.source)} />
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 170 }}>
                        {item.mailboxEmail ? (
                          <>
                            <Box sx={{ fontSize: 13 }}>{providerLabel(item.mailboxProvider)}</Box>
                            <Box sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.mailboxEmail}</Box>
                          </>
                        ) : (
                          <Box sx={{ fontSize: 13, color: "text.secondary" }}>{runRow ? "All mailboxes in round" : "—"}</Box>
                        )}
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 160 }}>
                        <Box title={item.from} sx={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {runRow ? "—" : item.from || "(unknown)"}
                        </Box>
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 260, minWidth: 180 }}>
                        <Box title={item.subject} sx={{ fontSize: 13, fontWeight: runRow ? 600 : 500 }}>
                          {runRow ? "Server round summary" : item.subject || "(no subject)"}
                        </Box>
                        {!runRow && item.messageId ? (
                          <Box title={item.messageId} sx={{ fontFamily: monoFamily, fontSize: 11.5, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {item.messageId.length > 28 ? `${item.messageId.slice(0, 28)}…` : item.messageId}
                          </Box>
                        ) : null}
                      </TableCell>
                      <TableCell align="left">
                        {item.label ? <StatusChip status={item.label} tone={mailLabelTone(labelSlugOf(item.label))} /> : <Box sx={{ color: "text.secondary" }}>—</Box>}
                      </TableCell>
                      <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                        <StatusChip status={logActionLabel(item.action)} tone={actionTone(item.action)} plain={item.action !== "error"} />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: 13 }}>
                        {formatDuration(item.durationMs)}
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 340, minWidth: 200 }}>
                        <Box title={item.detail} sx={{ fontSize: 13, color: "text.secondary", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                          {item.detail || "—"}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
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
            sx={{ borderTop: `1px solid ${theme.palette.divider}` }}
          />
        </Box>
      ) : null}
    </SectionCard>
  );
}

/** Log rows carry the label name; map it back to a slug for the tone. */
function labelSlugOf(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "_");
}
