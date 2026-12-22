import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { Archive, KeyRound, Settings2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import type { UsageView } from "@/features/usage/UsagePage";
import { CardHint, EmptyState, UsageCard, numeric, requestsText } from "@/features/usage/usageUi";
import { DataTableFrame, NumericCell, StatusChip, TableSkeleton } from "@/ui/page";
import { statusColors } from "@/ui/status";
import { aiKeysQueryKey, getAiKeyBoard } from "@/shared/api/aiKeys";
import { formatUsd } from "@/shared/api/usage";
import { formatDateTime } from "@/shared/time/formatTime";
import { aiProviderNames, type AiApiKey } from "@/shared/types/aiKeys";

const manageKeysPath = "/settings?tab=api-keys";

function useKeyBoard() {
  return useQuery({ queryKey: aiKeysQueryKey, queryFn: getAiKeyBoard, refetchInterval: 60_000 });
}

function LimitStatus({ apiKey, compact = false }: { apiKey: AiApiKey; compact?: boolean }) {
  if (!apiKey.dailyLimitEnabled) {
    return <StatusChip status="No daily limit" tone="gray" plain />;
  }

  if (apiKey.limitReached) {
    // Status color plus a label: never color alone.
    return <StatusChip status={compact ? "Limit reached" : "Limit reached · paused today"} tone="red" />;
  }

  const share = apiKey.dailyLimitUsd > 0 ? apiKey.spentTodayUsd / apiKey.dailyLimitUsd : 0;
  return share >= 0.8 ? <StatusChip status="Near limit" tone="amber" /> : <StatusChip status="Within limit" tone="green" />;
}

/** Today's spend against the daily limit, as a meter. */
function BudgetMeter({ apiKey }: { apiKey: AiApiKey }) {
  const theme = useTheme();
  const mode = theme.palette.mode;
  const limit = apiKey.dailyLimitEnabled ? apiKey.dailyLimitUsd : 0;
  const share = limit > 0 ? Math.min(1, apiKey.spentTodayUsd / limit) : 0;
  const color = apiKey.limitReached ? statusColors("red", mode).solid : share >= 0.8 ? statusColors("amber", mode).solid : theme.palette.primary.main;
  return (
    <Box sx={{ display: "grid", gap: 0.5, minWidth: 150 }}>
      <Typography sx={{ ...numeric, fontSize: 13.5, fontWeight: 650, color: "text.primary" }}>
        {formatUsd(apiKey.spentTodayUsd)}
        <Box component="span" sx={{ fontSize: 12, fontWeight: 500, color: "text.secondary" }}>
          {limit > 0 ? ` of ${formatUsd(limit)}` : " today"}
        </Box>
      </Typography>
      {limit > 0 ? (
        <Box
          sx={{ height: 6, borderRadius: 3, bgcolor: theme.palette.surface.subtle, overflow: "hidden" }}
          role="meter"
          aria-label={`${apiKey.name} spend today`}
          aria-valuenow={Math.round(share * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <Box sx={{ width: `${share * 100}%`, height: "100%", bgcolor: color, borderRadius: 3 }} />
        </Box>
      ) : null}
    </Box>
  );
}

/** Compact list for the Overview tab. */
export function KeyBudgets({ compact = false }: { compact?: boolean }) {
  const board = useKeyBoard();
  const theme = useTheme();
  const keys = board.data?.keys ?? [];
  if (board.isError) return <Alert severity="error">Could not load API keys.</Alert>;
  if (!board.data) return <EmptyState>Loading…</EmptyState>;
  if (keys.length === 0) {
    return (
      <EmptyState>
        No API keys yet.{" "}
        <Button component={RouterLink} to={manageKeysPath} size="small" variant="text">
          Add one
        </Button>
      </EmptyState>
    );
  }

  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {keys.slice(0, compact ? 4 : undefined).map((apiKey) => (
        <Box
          component="li"
          key={apiKey.id}
          sx={{ display: "flex", gap: 2, justifyContent: "space-between", alignItems: "center", py: 1.25, "&:first-of-type": { pt: 0 }, "&:last-of-type": { pb: 0 }, "& + &": { borderTop: `1px solid ${theme.palette.divider}` } }}
        >
          <Box sx={{ minWidth: 0, display: "grid", gap: 0.5, justifyItems: "start" }}>
            <Typography noWrap title={apiKey.name} sx={{ fontSize: 13.5, fontWeight: 600, color: "text.primary", maxWidth: "100%" }}>
              {apiKey.name}
            </Typography>
            <LimitStatus apiKey={apiKey} compact />
          </Box>
          <BudgetMeter apiKey={apiKey} />
        </Box>
      ))}
    </Box>
  );
}

/** Every key: provider, what uses it, today against its limit, and period totals. */
export function UsageKeysTab({ view }: { view: UsageView }) {
  const board = useKeyBoard();
  const { summary, timeZone, filter } = view;
  const keys = board.data?.keys ?? [];
  const byKey = new Map((summary?.byKey ?? []).map((group) => [group.key, group]));
  const retired = (summary?.byKey ?? []).filter((group) => !keys.some((apiKey) => apiKey.id === group.key));

  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      <UsageCard
        title="API keys and daily limits"
        icon={<KeyRound size={18} aria-hidden />}
        subtitle={`Today runs midnight to midnight in ${keys[0]?.timeZone ?? timeZone}. When a key reaches its limit, Flexis stops using it until tomorrow.`}
        action={
          <Button component={RouterLink} to={manageKeysPath} variant="outlined" size="small" startIcon={<Settings2 size={15} aria-hidden />}>
            Manage keys
          </Button>
        }
      >
        <Box sx={{ display: "grid", gap: 2 }}>
          {board.isError ? <Alert severity="error">Could not load API keys.</Alert> : null}
          {!board.data && !board.isError ? (
            <Box sx={{ border: 1, borderColor: "divider", borderRadius: "12px", overflow: "hidden" }}>
              <TableSkeleton rows={3} columns={4} />
            </Box>
          ) : null}
          {board.data && keys.length === 0 ? (
            <EmptyState
              title="No API keys yet"
              icon={KeyRound}
            >
              Add one in Settings → API keys.
            </EmptyState>
          ) : null}
          {keys.length > 0 ? (
            <DataTableFrame>
              <Table size="small" sx={{ minWidth: 680 }}>
                <TableHead>
                  <TableRow>
                    <TableCell align="left">Key</TableCell>
                    <TableCell align="left">Used by</TableCell>
                    <TableCell align="left">Today and limit</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      {view.rangeLabel}
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {keys.map((apiKey) => {
                    const usage = byKey.get(apiKey.id);
                    return (
                      <TableRow
                        key={apiKey.id}
                        hover
                        tabIndex={0}
                        aria-label={`Filter by ${apiKey.name}`}
                        sx={{ cursor: "pointer", "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 } }}
                        onClick={() => filter({ key: apiKey.id })}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            filter({ key: apiKey.id });
                          }
                        }}
                      >
                        <TableCell align="left" sx={{ verticalAlign: "top", py: 1.25 }}>
                          <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: "text.primary" }}>{apiKey.name}</Typography>
                          <Typography component="div" sx={{ fontSize: 12, color: "text.secondary", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", whiteSpace: "nowrap" }}>
                            {aiProviderNames[apiKey.provider]} · {apiKey.hint}
                          </Typography>
                        </TableCell>
                        <TableCell align="left" sx={{ minWidth: 120, maxWidth: 260, verticalAlign: "top", py: 1.25 }}>
                          <Typography sx={{ fontSize: 13.5, color: apiKey.usedBy.length > 0 ? "text.primary" : "text.secondary" }}>
                            {apiKey.usedBy.length > 0 ? apiKey.usedBy.join(", ") : "Not assigned"}
                          </Typography>
                        </TableCell>
                        <TableCell align="left" sx={{ verticalAlign: "top", py: 1.25 }}>
                          <Box sx={{ display: "grid", gap: 0.75, justifyItems: "start" }}>
                            <BudgetMeter apiKey={apiKey} />
                            <LimitStatus apiKey={apiKey} />
                          </Box>
                        </TableCell>
                        <NumericCell sx={{ verticalAlign: "top", py: 1.25 }}>
                          <Typography sx={{ ...numeric, fontSize: 13.5, fontWeight: 650, color: "text.primary" }}>{summary ? formatUsd(usage?.costUsd ?? 0) : "—"}</Typography>
                          <Typography component="div" sx={{ ...numeric, fontSize: 12, color: "text.secondary" }}>
                            {summary ? requestsText(usage?.calls ?? 0) : ""}
                          </Typography>
                          <Typography component="div" sx={{ ...numeric, fontSize: 12, color: "text.secondary" }}>
                            {usage?.lastAt ? `Last ${formatDateTime(usage.lastAt, timeZone)}` : ""}
                          </Typography>
                        </NumericCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </DataTableFrame>
          ) : null}
          <CardHint>Click a key to filter every tab by it. Period columns follow the Period filter.</CardHint>
        </Box>
      </UsageCard>
      {retired.length > 0 ? (
        <UsageCard
          title="Deleted or unrecorded keys"
          icon={<Archive size={18} aria-hidden />}
          subtitle="Usage in this period from keys that no longer exist, or from before keys were recorded."
        >
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
            {retired.map((group) => (
              <Box component="li" key={group.key} sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                <Typography sx={{ fontSize: 13.5, color: "text.primary" }}>{group.label}</Typography>
                <Typography sx={{ ...numeric, fontSize: 13.5, fontWeight: 650, color: "text.primary" }}>
                  {formatUsd(group.costUsd)} · {group.calls.toLocaleString()} requests
                </Typography>
              </Box>
            ))}
          </Box>
        </UsageCard>
      ) : null}
    </Box>
  );
}
