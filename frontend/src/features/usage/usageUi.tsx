import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import type { ReactNode } from "react";
import { formatTokens, formatUsd, usageFeatureLabels } from "@/shared/api/usage";
import { formatDateTime } from "@/shared/time/formatTime";
import type { UsageGroup, UsageTotals } from "@/shared/types/usage";

/** Fixed categorical order (validated palette). Color follows the entity, never its rank. */
export const seriesPalette = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

/** Features keep the same color on every tab and chart. */
export const usageFeatureOrder = ["resume", "mail-check"] as const;

export function featureColor(feature: string): string {
  const index = usageFeatureOrder.indexOf(feature as (typeof usageFeatureOrder)[number]);
  return seriesPalette[index >= 0 ? index : usageFeatureOrder.length % seriesPalette.length];
}

export function featureName(feature: string): string {
  return usageFeatureLabels[feature] ?? feature;
}

export const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(2.5),
  minWidth: 0,
}));

export const numeric = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" } as const;

/** Panel heading: title, one-line explanation, optional controls on the right. */
export function PanelHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      spacing={1}
      sx={{ justifyContent: "space-between", alignItems: { sm: "flex-start" } }}
    >
      <Stack spacing={0.25} sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        {subtitle ? (
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        ) : null}
      </Stack>
      {action ? <Box sx={{ flexShrink: 0 }}>{action}</Box> : null}
    </Stack>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body2" color="text.secondary" sx={{ py: 5, textAlign: "center" }}>
      {children}
    </Typography>
  );
}

export function requestsText(calls: number): string {
  return `${calls.toLocaleString()} request${calls === 1 ? "" : "s"}`;
}

/** A KPI tile: label, headline cost, requests and tokens underneath. */
export function KpiTile({
  label,
  totals,
  note,
  emphasis = false,
  failed = false,
}: {
  label: string;
  totals: UsageTotals | undefined;
  note?: string;
  emphasis?: boolean;
  failed?: boolean;
}) {
  return (
    <Panel sx={{ py: 2, ...(emphasis ? { borderColor: "primary.main", boxShadow: "inset 3px 0 0 0 #257de0" } : null) }}>
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography variant="h5" component="p" sx={{ ...numeric, mt: 0.5, fontWeight: 600 }}>
        {totals ? formatUsd(totals.costUsd) : failed ? "—" : "…"}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={numeric}>
        {totals ? `${requestsText(totals.calls)} · ${formatTokens(totals.inputTokens + totals.outputTokens)} tokens` : " "}
      </Typography>
      {note ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.25 }}>
          {note}
        </Typography>
      ) : null}
    </Panel>
  );
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" } }}>
      {children}
    </Box>
  );
}

export type BarListItem = {
  key: string;
  label: string;
  detail?: string | null;
  value: number;
  calls: number;
  color?: string;
};

/**
 * Ranked horizontal bars: label on the left, cost and share on the right. Clicking a row (when onPick is
 * given) filters the page by it.
 */
export function BarList({
  items,
  total,
  limit,
  onPick,
  empty = "Nothing in this period.",
}: {
  items: BarListItem[];
  total: number;
  limit?: number;
  onPick?: (item: BarListItem) => void;
  empty?: string;
}) {
  const shown = limit ? items.slice(0, limit) : items;
  const max = Math.max(0, ...shown.map((item) => item.value));
  if (shown.length === 0) {
    return <EmptyState>{empty}</EmptyState>;
  }

  return (
    <Stack spacing={1.25} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {shown.map((item) => {
        const share = total > 0 ? item.value / total : 0;
        return (
          <Box
            component="li"
            key={item.key}
            onClick={onPick ? () => onPick(item) : undefined}
            sx={{
              cursor: onPick ? "pointer" : "default",
              borderRadius: 1,
              px: 1,
              py: 0.5,
              mx: -1,
              "&:hover": onPick ? { bgcolor: "action.hover" } : undefined,
            }}
          >
            <Stack direction="row" spacing={1.5} sx={{ justifyContent: "space-between", alignItems: "baseline" }}>
              <Tooltip title={item.detail ? `${item.label} · ${item.detail}` : item.label} placement="top-start">
                <Typography variant="body2" noWrap sx={{ minWidth: 0, fontWeight: 500 }}>
                  {item.label}
                </Typography>
              </Tooltip>
              <Typography variant="body2" sx={{ ...numeric, fontWeight: 600 }}>
                {formatUsd(item.value)}
                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1, display: "inline-block", width: 34, textAlign: "right" }}>
                  {Math.round(share * 100)}%
                </Typography>
              </Typography>
            </Stack>
            <Box sx={{ mt: 0.5, height: 6, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden" }}>
              <Box
                sx={{
                  height: "100%",
                  width: `${max > 0 ? Math.max(1, (item.value / max) * 100) : 0}%`,
                  bgcolor: item.color ?? seriesPalette[0],
                  borderRadius: 3,
                }}
              />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={numeric}>
              {item.detail ? `${item.detail} · ` : ""}
              {requestsText(item.calls)}
            </Typography>
          </Box>
        );
      })}
    </Stack>
  );
}

export function groupItems(groups: UsageGroup[] | undefined, color?: (group: UsageGroup) => string): BarListItem[] {
  return [...(groups ?? [])].sort((a, b) => b.costUsd - a.costUsd).map((group) => ({
    key: group.key,
    label: group.label,
    detail: group.detail,
    value: group.costUsd,
    calls: group.calls,
    color: color?.(group),
  }));
}

/** Sums the by-purpose groups ("feature|purpose") into one entry per feature. */
export function featureItems(byPurpose: UsageGroup[] | undefined): BarListItem[] {
  const totals = new Map<string, { value: number; calls: number }>();
  for (const group of byPurpose ?? []) {
    const feature = group.key.split("|")[0];
    const current = totals.get(feature) ?? { value: 0, calls: 0 };
    totals.set(feature, { value: current.value + group.costUsd, calls: current.calls + group.calls });
  }

  return Array.from(totals.entries())
    .map(([feature, value]) => ({ key: feature, label: featureName(feature), value: value.value, calls: value.calls, color: featureColor(feature) }))
    .sort((a, b) => b.value - a.value);
}

/** Full breakdown table with share bars; click a row to filter by it. */
export function GroupTable({
  groups,
  total,
  timeZone,
  firstColumn,
  onPick,
}: {
  groups: UsageGroup[];
  total: number;
  timeZone: string;
  firstColumn: string;
  onPick: (group: UsageGroup) => void;
}) {
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Table size="small" sx={{ minWidth: 760 }}>
        <TableHead>
          <TableRow>
            <TableCell align="left">{firstColumn}</TableCell>
            <TableCell align="right">Cost</TableCell>
            <TableCell align="left" sx={{ width: 200 }}>Share of cost</TableCell>
            <TableCell align="right">Requests</TableCell>
            <TableCell align="right">Tokens in / out</TableCell>
            <TableCell align="right">Avg per request</TableCell>
            <TableCell align="left">Last used</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {[...groups].sort((a, b) => b.costUsd - a.costUsd).map((group) => {
            const share = total > 0 ? group.costUsd / total : 0;
            return (
              <TableRow key={group.key} hover sx={{ cursor: "pointer" }} onClick={() => onPick(group)}>
                <TableCell align="left">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {group.label}
                  </Typography>
                  {group.detail ? (
                    <Typography variant="caption" color="text.secondary">
                      {group.detail}
                    </Typography>
                  ) : null}
                </TableCell>
                <TableCell align="right" sx={{ ...numeric, fontWeight: 600 }}>
                  {formatUsd(group.costUsd)}
                </TableCell>
                <TableCell align="left">
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Box sx={{ flexGrow: 1, height: 6, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden" }}>
                      <Box sx={{ width: `${share * 100}%`, height: "100%", bgcolor: seriesPalette[0], borderRadius: 3 }} />
                    </Box>
                    <Typography variant="caption" sx={{ ...numeric, width: 36, textAlign: "right" }}>
                      {Math.round(share * 100)}%
                    </Typography>
                  </Stack>
                </TableCell>
                <TableCell align="right" sx={numeric}>
                  {group.calls.toLocaleString()}
                </TableCell>
                <TableCell align="right" sx={numeric}>
                  {formatTokens(group.inputTokens)} / {formatTokens(group.outputTokens)}
                </TableCell>
                <TableCell align="right" sx={numeric}>
                  {formatUsd(group.calls > 0 ? group.costUsd / group.calls : 0)}
                </TableCell>
                <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>{group.lastAt ? formatDateTime(group.lastAt, timeZone) : "—"}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Box>
  );
}
