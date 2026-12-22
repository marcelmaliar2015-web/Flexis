import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import type { UsageView } from "@/features/usage/UsagePage";
import { EmptyState, Panel, PanelHeader, numeric, requestsText, seriesPalette } from "@/features/usage/usageUi";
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
    return <Chip size="small" variant="outlined" label="No daily limit" />;
  }

  if (apiKey.limitReached) {
    // Status color plus a label: never color alone.
    return <Chip size="small" color="error" label={compact ? "Limit reached" : "Limit reached · paused today"} />;
  }

  const share = apiKey.dailyLimitUsd > 0 ? apiKey.spentTodayUsd / apiKey.dailyLimitUsd : 0;
  return share >= 0.8 ? <Chip size="small" color="warning" label="Near limit" /> : <Chip size="small" color="success" variant="outlined" label="Within limit" />;
}

/** Today's spend against the daily limit, as a meter. */
function BudgetMeter({ apiKey }: { apiKey: AiApiKey }) {
  const limit = apiKey.dailyLimitEnabled ? apiKey.dailyLimitUsd : 0;
  const share = limit > 0 ? Math.min(1, apiKey.spentTodayUsd / limit) : 0;
  const color = apiKey.limitReached ? "#ec4647" : share >= 0.8 ? "#f2a600" : seriesPalette[0];
  return (
    <Stack spacing={0.5} sx={{ minWidth: 160 }}>
      <Typography variant="body2" sx={numeric}>
        {formatUsd(apiKey.spentTodayUsd)}
        <Typography component="span" variant="caption" color="text.secondary">
          {limit > 0 ? ` of ${formatUsd(limit)}` : " today"}
        </Typography>
      </Typography>
      {limit > 0 ? (
        <Box sx={{ height: 6, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden" }} role="meter" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
          <Box sx={{ width: `${share * 100}%`, height: "100%", bgcolor: color, borderRadius: 3 }} />
        </Box>
      ) : null}
    </Stack>
  );
}

/** Compact list for the Overview tab. */
export function KeyBudgets({ compact = false }: { compact?: boolean }) {
  const board = useKeyBoard();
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
    <Stack spacing={1.5}>
      {keys.slice(0, compact ? 4 : undefined).map((apiKey) => (
        <Stack key={apiKey.id} direction="row" spacing={2} sx={{ justifyContent: "space-between", alignItems: "center" }}>
          <Stack spacing={0.25} sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap title={apiKey.name} sx={{ fontWeight: 500 }}>
              {apiKey.name}
            </Typography>
            <Box>
              <LimitStatus apiKey={apiKey} compact />
            </Box>
          </Stack>
          <BudgetMeter apiKey={apiKey} />
        </Stack>
      ))}
    </Stack>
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
    <Stack spacing={2.5}>
      <Panel>
        <Stack spacing={2}>
          <PanelHeader
            title="API keys and daily limits"
            subtitle={`Today runs midnight to midnight in ${keys[0]?.timeZone ?? timeZone}. When a key reaches its limit, Flexis stops using it until tomorrow.`}
            action={
              <Button component={RouterLink} to={manageKeysPath} variant="outlined" size="small">
                Manage keys
              </Button>
            }
          />
          {board.isError ? <Alert severity="error">Could not load API keys.</Alert> : null}
          {!board.data && !board.isError ? <EmptyState>Loading…</EmptyState> : null}
          {board.data && keys.length === 0 ? <EmptyState>No API keys yet. Add one in Settings → API keys.</EmptyState> : null}
          {keys.length > 0 ? (
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small" sx={{ minWidth: 640 }}>
                <TableHead>
                  <TableRow>
                    <TableCell align="left">Key</TableCell>
                    <TableCell align="left">Used by</TableCell>
                    <TableCell align="left">Today and limit</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>{view.rangeLabel}</TableCell>


                  </TableRow>
                </TableHead>
                <TableBody>
                  {keys.map((apiKey) => {
                    const usage = byKey.get(apiKey.id);
                    return (
                      <TableRow key={apiKey.id} hover sx={{ cursor: "pointer" }} onClick={() => filter({ key: apiKey.id })}>
                        <TableCell align="left">
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {apiKey.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" component="div" sx={{ fontFamily: "monospace", whiteSpace: "nowrap" }}>
                            {aiProviderNames[apiKey.provider]} · {apiKey.hint}
                          </Typography>
                        </TableCell>
                        <TableCell align="left" sx={{ minWidth: 120, maxWidth: 260 }}>
                          <Typography variant="body2">{apiKey.usedBy.length > 0 ? apiKey.usedBy.join(", ") : "Not assigned"}</Typography>
                        </TableCell>
                        <TableCell align="left">
                          <Stack spacing={0.75} sx={{ alignItems: "flex-start" }}>
                            <BudgetMeter apiKey={apiKey} />
                            <LimitStatus apiKey={apiKey} />
                          </Stack>
                        </TableCell>
                        <TableCell align="right" sx={numeric}>
                          <Typography variant="body2" sx={{ ...numeric, fontWeight: 600 }}>
                            {summary ? formatUsd(usage?.costUsd ?? 0) : "—"}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" component="div" sx={numeric}>
                            {summary ? requestsText(usage?.calls ?? 0) : ""}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" component="div" sx={numeric}>
                            {usage?.lastAt ? `Last ${formatDateTime(usage.lastAt, timeZone)}` : ""}
                          </Typography>
                        </TableCell>




                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          ) : null}
          <Typography variant="caption" color="text.secondary">
            Click a key to filter every tab by it. Period columns follow the Period filter.
          </Typography>
        </Stack>
      </Panel>
      {retired.length > 0 ? (
        <Panel>
          <Stack spacing={1.5}>
            <PanelHeader title="Deleted or unrecorded keys" subtitle="Usage in this period from keys that no longer exist, or from before keys were recorded." />
            {retired.map((group) => (
              <Stack key={group.key} direction="row" sx={{ justifyContent: "space-between" }}>
                <Typography variant="body2">{group.label}</Typography>
                <Typography variant="body2" sx={{ ...numeric, fontWeight: 600 }}>
                  {formatUsd(group.costUsd)} · {group.calls.toLocaleString()} requests
                </Typography>
              </Stack>
            ))}
          </Stack>
        </Panel>
      ) : null}
    </Stack>
  );
}
