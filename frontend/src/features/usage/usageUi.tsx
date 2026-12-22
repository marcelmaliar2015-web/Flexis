import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { ChevronRight, Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cssTransition } from "@/ui/motion";
import { DataTableFrame, EmptyState as PageEmptyState, NumericCell, PrimaryCell, SectionCard } from "@/ui/page";
import { formatTokens, formatUsd, usageFeatureLabels } from "@/shared/api/usage";
import { formatDateTime } from "@/shared/time/formatTime";
import type { UsageGroup, UsageTotals } from "@/shared/types/usage";

/** Fixed categorical order (validated palette, light steps). Color follows the entity, never its rank. */
export const seriesPalette = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
/** The same eight hues stepped for the dark surface (validated against #12142a). */
export const seriesPaletteDark = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

/** Features keep the same color on every tab and chart. */
export const usageFeatureOrder = ["resume", "mail-check", "assistant"] as const;

/** Friendly names for usage features; falls back to the shared map, then the raw key. */
const featureLabels: Record<string, string> = usageFeatureLabels;

/** Friendly names for request purposes (the server already sends readable text for most). */
const purposeLabels: Record<string, string> = {
  "Ask AI": "Ask AI questions",
  "Ask AI test": "Ask AI test (Settings)",
};

export function purposeName(purpose: string): string {
  return purposeLabels[purpose] ?? purpose;
}

export function seriesColor(slot: number, mode: "light" | "dark" = "light"): string {
  const palette = mode === "dark" ? seriesPaletteDark : seriesPalette;
  return palette[slot % palette.length];
}

export function featureColor(feature: string, mode: "light" | "dark" = "light"): string {
  const index = usageFeatureOrder.indexOf(feature as (typeof usageFeatureOrder)[number]);
  return seriesColor(index >= 0 ? index : usageFeatureOrder.length, mode);
}

/** Theme-aware color helpers for components. */
export function useSeriesColors() {
  const mode = useTheme().palette.mode;
  return { mode, feature: (feature: string) => featureColor(feature, mode), slot: (slot: number) => seriesColor(slot, mode) };
}

export function featureName(feature: string): string {
  return featureLabels[feature] ?? feature;
}

export const numeric = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" } as const;

/** Card used for every usage panel: SectionCard with the page's card conventions. */
export function UsageCard({
  title,
  subtitle,
  action,
  icon,
  flush,
  footer,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  flush?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <SectionCard title={title} description={subtitle} actions={action} icon={icon} flush={flush} footer={footer}>
      {children}
    </SectionCard>
  );
}

/** Small note under a card's content ("Click a row to filter…"). */
export function CardHint({ children }: { children: ReactNode }) {
  return <Typography sx={{ fontSize: 12.5, color: "text.secondary", lineHeight: "16px" }}>{children}</Typography>;
}

/** Quiet empty / loading text inside a card. */
export function EmptyState({ children, icon, title }: { children: ReactNode; icon?: LucideIcon; title?: string }) {
  if (title) {
    return <PageEmptyState compact animated={false} icon={icon ?? Inbox} title={title} description={children} />;
  }
  return (
    <Typography component="div" sx={{ py: 4, textAlign: "center", fontSize: 13.5, color: "text.secondary" }}>
      {children}
    </Typography>
  );
}

export function requestsText(calls: number): string {
  return `${calls.toLocaleString()} request${calls === 1 ? "" : "s"}`;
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
 * given) filters the page by it. Rows are buttons, so they work with the keyboard.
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
  const theme = useTheme();
  const colors = useSeriesColors();
  const shown = limit ? items.slice(0, limit) : items;
  const max = Math.max(0, ...shown.map((item) => item.value));
  if (shown.length === 0) {
    return <EmptyState>{empty}</EmptyState>;
  }

  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 0.5 }}>
      {shown.map((item) => {
        const share = total > 0 ? item.value / total : 0;
        const content = (
          <>
            <Box sx={{ display: "flex", gap: 1.5, justifyContent: "space-between", alignItems: "baseline", minWidth: 0 }}>
              <Tooltip title={item.detail ? `${item.label} · ${item.detail}` : item.label} placement="top-start" enterDelay={400}>
                <Typography noWrap sx={{ minWidth: 0, fontSize: 13.5, fontWeight: 550, color: "text.primary" }}>
                  {item.label}
                </Typography>
              </Tooltip>
              <Typography component="span" sx={{ ...numeric, fontSize: 13.5, fontWeight: 650, color: "text.primary" }}>
                {formatUsd(item.value)}
                <Box component="span" sx={{ ml: 1, display: "inline-block", width: 36, textAlign: "right", fontSize: 12, fontWeight: 500, color: "text.secondary" }}>
                  {Math.round(share * 100)}%
                </Box>
              </Typography>
            </Box>
            <Box sx={{ mt: 0.75, height: 6, borderRadius: 3, bgcolor: theme.palette.surface.subtle, overflow: "hidden" }}>
              <Box
                sx={{
                  height: "100%",
                  width: `${max > 0 ? Math.max(1, (item.value / max) * 100) : 0}%`,
                  bgcolor: item.color ?? colors.slot(0),
                  borderRadius: 3,
                  transition: cssTransition("slow", "width"),
                }}
              />
            </Box>
            <Typography component="div" sx={{ ...numeric, mt: 0.5, fontSize: 12, color: "text.secondary", overflow: "hidden", textOverflow: "ellipsis" }}>
              {item.detail ? `${item.detail} · ` : ""}
              {requestsText(item.calls)}
            </Typography>
          </>
        );
        return (
          <Box component="li" key={item.key}>
            {onPick ? (
              <Box
                component="button"
                type="button"
                onClick={() => onPick(item)}
                sx={{
                  all: "unset",
                  boxSizing: "border-box",
                  display: "block",
                  width: "calc(100% + 16px)",
                  mx: -1,
                  px: 1,
                  py: 0.75,
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: cssTransition("instant", "background-color"),
                  "&:hover": { bgcolor: theme.palette.surface.subtle },
                  "&:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 0 },
                }}
              >
                {content}
              </Box>
            ) : (
              <Box sx={{ py: 0.75 }}>{content}</Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

export function groupItems(groups: UsageGroup[] | undefined, color?: (group: UsageGroup) => string): BarListItem[] {
  return [...(groups ?? [])].sort((a, b) => b.costUsd - a.costUsd).map((group) => ({
    key: group.key,
    label: purposeName(group.label),
    detail: group.detail,
    value: group.costUsd,
    calls: group.calls,
    color: color?.(group),
  }));
}

/** Sums the by-purpose groups ("feature|purpose") into one entry per feature. */
export function featureItems(byPurpose: UsageGroup[] | undefined, mode: "light" | "dark" = "light"): BarListItem[] {
  const totals = new Map<string, { value: number; calls: number }>();
  for (const group of byPurpose ?? []) {
    const feature = group.key.split("|")[0];
    const current = totals.get(feature) ?? { value: 0, calls: 0 };
    totals.set(feature, { value: current.value + group.costUsd, calls: current.calls + group.calls });
  }

  return Array.from(totals.entries())
    .map(([feature, value]) => ({ key: feature, label: featureName(feature), value: value.value, calls: value.calls, color: featureColor(feature, mode) }))
    .sort((a, b) => b.value - a.value);
}

/** Thin share meter with a tabular percentage. */
export function ShareBar({ share, color }: { share: number; color: string }) {
  const theme = useTheme();
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
      <Box sx={{ flexGrow: 1, height: 6, borderRadius: 3, bgcolor: theme.palette.surface.subtle, overflow: "hidden" }}>
        <Box sx={{ width: `${share * 100}%`, height: "100%", bgcolor: color, borderRadius: 3 }} />
      </Box>
      <Box component="span" sx={{ ...numeric, width: 36, textAlign: "right", fontSize: 12, color: "text.secondary" }}>
        {Math.round(share * 100)}%
      </Box>
    </Box>
  );
}

/** Full breakdown table with share bars; click a row (or Enter on it) to filter by it. */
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
  const colors = useSeriesColors();
  return (
    <DataTableFrame>
      <Table size="small" sx={{ minWidth: 820 }}>
        <TableHead>
          <TableRow>
            <TableCell align="left">{firstColumn}</TableCell>
            <TableCell align="right">Cost</TableCell>
            <TableCell align="left" sx={{ width: 200 }}>
              Share of cost
            </TableCell>
            <TableCell align="right">Requests</TableCell>
            <TableCell align="right">Tokens in / out</TableCell>
            <TableCell align="right">Avg per request</TableCell>
            <TableCell align="left">Last used</TableCell>
            <TableCell align="right" sx={{ width: 40 }} />
          </TableRow>
        </TableHead>
        <TableBody>
          {[...groups].sort((a, b) => b.costUsd - a.costUsd).map((group) => {
            const share = total > 0 ? group.costUsd / total : 0;
            return (
              <TableRow
                key={group.key}
                hover
                tabIndex={0}
                aria-label={`Filter by ${group.label}`}
                sx={{ cursor: "pointer", "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 }, "&:hover .row-go": { opacity: 1 } }}
                onClick={() => onPick(group)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onPick(group);
                  }
                }}
              >
                <PrimaryCell secondary={group.detail ?? undefined} sx={{ maxWidth: 320 }}>
                  {purposeName(group.label)}
                </PrimaryCell>
                <NumericCell sx={{ fontWeight: 650 }}>{formatUsd(group.costUsd)}</NumericCell>
                <TableCell align="left">
                  <ShareBar share={share} color={colors.slot(0)} />
                </TableCell>
                <NumericCell>{group.calls.toLocaleString()}</NumericCell>
                <NumericCell>
                  {formatTokens(group.inputTokens)} / {formatTokens(group.outputTokens)}
                </NumericCell>
                <NumericCell>{formatUsd(group.calls > 0 ? group.costUsd / group.calls : 0)}</NumericCell>
                <TableCell align="left" sx={{ whiteSpace: "nowrap", color: "text.secondary" }}>
                  {group.lastAt ? formatDateTime(group.lastAt, timeZone) : "—"}
                </TableCell>
                <TableCell align="right" sx={{ color: "text.secondary" }}>
                  <Box className="row-go" sx={{ display: "inline-flex", opacity: 0.4, transition: cssTransition("instant", "opacity") }}>
                    <ChevronRight size={16} aria-hidden />
                  </Box>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </DataTableFrame>
  );
}

/** Totals line under a KPI: requests and tokens. */
export function totalsHint(totals: UsageTotals | undefined): string {
  return totals ? `${requestsText(totals.calls)} · ${formatTokens(totals.inputTokens + totals.outputTokens)} tokens` : " ";
}
