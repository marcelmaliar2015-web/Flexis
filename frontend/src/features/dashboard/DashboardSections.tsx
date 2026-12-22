import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router-dom";
import { DashboardDailyChart } from "@/features/dashboard/DashboardDailyChart";
import {
  categoryLabels,
  dashboardLinks,
  errorText,
  formatCount,
  formatMoney,
  formatShare,
  formatUsdAmount,
  relativeTime,
  type ApplicationTotals,
  type AttentionItem,
  type ServiceRow,
  type StatusSlice,
} from "@/features/dashboard/dashboardStats";
import {
  CheckIcon,
  EmptyNote,
  LinesSkeleton,
  Panel,
  PanelHeader,
  SectionError,
  SeverityIcon,
  StatusBadge,
} from "@/features/dashboard/dashboardUi";
import { formatDateTime } from "@/shared/time/formatTime";
import type { JobFinancialBoard, JobApplicationLog } from "@/shared/types/jobApplication";
import type { MailCheckInboxItem } from "@/shared/types/mailCheck";
import type { UsageSummary } from "@/shared/types/usage";

const severityLabel = { critical: "Action required", warning: "Needs attention", info: "Suggestion" } as const;

/** Top of the page: only what the user should act on, most severe first. */
export function AttentionPanel({
  items,
  loading,
  onRetry,
  retrying,
}: {
  items: AttentionItem[];
  /** True while any source this panel checks has not answered yet. */
  loading: boolean;
  onRetry: () => void;
  retrying: boolean;
}) {
  if (loading && items.length === 0) {
    return (
      <Panel>
        <LinesSkeleton lines={2} />
      </Panel>
    );
  }

  if (items.length === 0) {
    return (
      <Panel sx={{ py: 1.75 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <CheckIcon />
          <Box>
            <Typography variant="subtitle2">All clear</Typography>
            <Typography variant="body2" color="text.secondary">
              Nothing needs your attention. Integrations are connected and the last runs succeeded.
            </Typography>
          </Box>
        </Stack>
      </Panel>
    );
  }

  return (
    <Panel sx={{ p: 0 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", px: 2.5, pt: 2, pb: 1.25 }}>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
          Needs attention
        </Typography>
        <Chip size="small" label={items.length} color={items.some((item) => item.severity === "critical") ? "error" : "warning"} />
      </Stack>
      <Divider />
      <Stack divider={<Divider />}>
        {items.map((item) => (
          <Stack
            key={item.id}
            direction={{ xs: "column", md: "row" }}
            spacing={{ xs: 1, md: 2 }}
            sx={{ px: 2.5, py: 1.5, alignItems: { md: "center" } }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start", flex: 1, minWidth: 0 }}>
              <Box sx={{ pt: 0.25, flexShrink: 0 }} title={severityLabel[item.severity]}>
                <SeverityIcon severity={item.severity} />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {item.title}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}
                >
                  {item.detail}
                </Typography>
              </Box>
            </Stack>
{item.retry ? (
              <Button
                onClick={onRetry}
                disabled={retrying}
                size="small"
                variant="outlined"
                sx={{ flexShrink: 0, alignSelf: { xs: "flex-start", md: "center" }, ml: { xs: 4.5, md: 0 } }}
              >
                {retrying ? "Retrying…" : item.action}
              </Button>
            ) : (
              <Button
                component={RouterLink}
                to={item.to}
                size="small"
                variant={item.severity === "info" ? "text" : "outlined"}
                sx={{ flexShrink: 0, alignSelf: { xs: "flex-start", md: "center" }, ml: { xs: 4.5, md: 0 } }}
              >
                {item.action}
              </Button>
            )}
          </Stack>
        ))}
      </Stack>
    </Panel>
  );
}

export function ActivityChartPanel({
  totals,
  loading,
  error,
  profileTitle,
  connected,
  googleFailed,
}: {
  totals: ApplicationTotals | null;
  loading: boolean;
  error: unknown;
  profileTitle: string | null;
  connected: boolean;
  googleFailed: boolean;
}) {
  const days = totals?.days ?? [];
  const added = days.reduce((sum, day) => sum + day.added, 0);
  const applied = days.reduce((sum, day) => sum + day.applied, 0);
  return (
    <Panel>
      <PanelHeader
        title="Last 14 days"
        caption={
          profileTitle
            ? `${profileTitle} · rows added to the profile sheet and rows first marked Applied, per day`
            : "Rows added to the profile sheet and rows first marked Applied, per day"
        }
        to={dashboardLinks.statistics}
        linkLabel="Statistics"
      />
      {googleFailed ? (
        <SectionError message="Google connection status couldn't be loaded, so sheet data is unavailable." />
      ) : !connected ? (
        <EmptyNote>Connect Google to see daily activity.</EmptyNote>
      ) : error ? (
        <SectionError message={errorText(error)} />
      ) : loading || !totals ? (
        <Skeleton variant="rounded" height={240} />
      ) : (
        <Stack spacing={2}>
          <Stack direction="row" spacing={4} sx={{ flexWrap: "wrap", rowGap: 1 }}>
            <Figure label="Added (14 d)" value={formatCount(added)} />
            <Figure label="Applied (14 d)" value={formatCount(applied)} />
            <Figure label="Applied per day" value={(applied / Math.max(days.length, 1)).toFixed(1)} />
          </Stack>
          <DashboardDailyChart days={days} />
        </Stack>
      )}
    </Panel>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h6" component="p" sx={{ fontVariantNumeric: "tabular-nums", lineHeight: 1.3 }}>
        {value}
      </Typography>
    </Box>
  );
}

/** Main-sheet status mix as one stacked bar plus a legend table, and the mail-confirmation rate. */
export function PipelineStatusPanel({
  board,
  slices,
  totals,
  loading,
  error,
  connected,
  googleFailed,
}: {
  board: JobFinancialBoard | undefined;
  slices: StatusSlice[];
  totals: ApplicationTotals | null;
  loading: boolean;
  error: unknown;
  connected: boolean;
  googleFailed: boolean;
}) {
  const total = board?.allTotal ?? 0;
  return (
    <Panel>
      <PanelHeader title="Profile sheets" caption="Status of every row on the main tabs" to={dashboardLinks.applications} linkLabel="Applications" />
      {googleFailed ? (
        <SectionError message="Google connection status couldn't be loaded, so sheet data is unavailable." />
      ) : !connected ? (
        <EmptyNote>Connect Google to see sheet status.</EmptyNote>
      ) : error ? (
        <SectionError message={errorText(error)} />
      ) : loading || !board ? (
        <LinesSkeleton lines={6} />
      ) : total === 0 ? (
        <EmptyNote>No rows on the profile sheets yet.</EmptyNote>
      ) : (
        <Stack spacing={2}>
          <Box>
            <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", mb: 1 }}>
              <Typography variant="h5" component="p" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                {formatCount(total)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                rows in total
              </Typography>
            </Stack>
            <Box
              sx={{ display: "flex", height: 12, borderRadius: 1, overflow: "hidden", gap: "2px", backgroundColor: "action.hover" }}
              role="img"
              aria-label={slices.map((slice) => `${slice.label} ${slice.value}`).join(", ")}
            >
              {slices
                .filter((slice) => slice.value > 0)
                .map((slice) => (
                  <Tooltip key={slice.key} title={`${slice.label}: ${formatCount(slice.value)} (${formatShare(slice.value, total)})`}>
                    <Box sx={{ flexGrow: slice.value, flexBasis: 0, minWidth: 3, backgroundColor: slice.color }} />
                  </Tooltip>
                ))}
            </Box>
          </Box>
          <Table size="small" aria-label="Status breakdown">
            <TableBody>
              {slices.map((slice) => (
                <TableRow key={slice.key} sx={{ "& td": { borderBottom: 0, py: 0.5, px: 0 } }}>
                  <TableCell align="left">
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Box sx={{ width: 10, height: 10, borderRadius: "2px", backgroundColor: slice.color, flexShrink: 0 }} />
                      <Typography variant="body2">{slice.label}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>
                    {formatCount(slice.value)}
                  </TableCell>
                  <TableCell align="right" sx={{ width: 56, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                    {formatShare(slice.value, total)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {totals && totals.applied > 0 ? (
            <>
              <Divider />
              <Box>
                <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "baseline" }}>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    Confirmed by mail
                  </Typography>
                  <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    <strong>{formatCount(totals.confirmed)}</strong> of {formatCount(totals.applied)} applied ·{" "}
                    {formatShare(totals.confirmed, totals.applied)}
                  </Typography>
                </Stack>
                <Box sx={{ mt: 0.75, height: 6, borderRadius: 1, backgroundColor: "action.hover", overflow: "hidden" }}>
                  <Box sx={{ height: "100%", width: `${(totals.confirmed / totals.applied) * 100}%`, backgroundColor: "#008a17" }} />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                  {totals.mailsPending > 0
                    ? `${formatCount(totals.mailsPending)} mails still being read — the rate may rise.`
                    : "Default profile. Rows with a confirmation mail from the company."}
                </Typography>
              </Box>
            </>
          ) : null}
        </Stack>
      )}
    </Panel>
  );
}

/** Background services in one table: state, last result, next run. */
export function ServicesPanel({ rows, loading }: { rows: ServiceRow[]; loading: boolean }) {
  return (
    <Panel>
      <PanelHeader title="Automation status" caption="What runs on its own, how the last run went, and when it runs next" to={dashboardLinks.automation} linkLabel="Automation" />
      {loading && rows.length === 0 ? (
        <LinesSkeleton lines={4} />
      ) : rows.length === 0 ? (
        <EmptyNote>No automation data.</EmptyNote>
      ) : (
        <Stack divider={<Divider />} role="list" aria-label="Automation status">
          {rows.map((row) => (
            <Stack key={row.id} role="listitem" direction="row" spacing={2} sx={{ py: 1.25, alignItems: "center" }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.25 }}>
                  <Link component={RouterLink} to={row.to} underline="hover" color="text.primary" variant="body2" sx={{ fontWeight: 600 }}>
                    {row.name}
                  </Link>
                  <StatusBadge state={row.state} label={row.stateLabel} />
                </Stack>
                <Tooltip title={row.detail} placement="top-start">
                  <Typography variant="body2" color="text.secondary" noWrap sx={{ mt: 0.25 }}>
                    {row.detail}
                  </Typography>
                </Tooltip>
              </Box>
              <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                <Typography variant="caption" color="text.secondary" component="div">
                  Next run
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {row.next}
                </Typography>
              </Box>
            </Stack>
          ))}
        </Stack>
      )}
    </Panel>
  );
}

export function NeedActionPanel({
  items,
  loading,
  error,
  timeZone,
}: {
  items: MailCheckInboxItem[] | undefined;
  loading: boolean;
  error: unknown;
  timeZone: string;
}) {
  const time = (value: string) => {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  };
  const sorted = [...(items ?? [])].sort((a, b) => time(b.date) - time(a.date));
  const shown = sorted.slice(0, 5);
  return (
    <Panel>
      <PanelHeader
        title="Mail that needs you"
        caption={items && items.length > 0 ? `${formatCount(items.length)} in Need action · newest first` : "Mail the classifier marked as needing your action"}
        to={dashboardLinks.mailCheck}
        linkLabel="Mail Check"
      />
      {error ? (
        <SectionError message={errorText(error)} />
      ) : loading ? (
        <LinesSkeleton lines={4} />
      ) : shown.length === 0 ? (
        <EmptyNote>No mail needs your action.</EmptyNote>
      ) : (
        <Stack divider={<Divider />}>
          {shown.map((item) => (
            <Stack key={`${item.mailboxId}-${item.id}`} direction="row" spacing={2} sx={{ py: 1.1, alignItems: "flex-start" }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap title={item.subject}>
                  {item.subject || "(no subject)"}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap component="div">
                  {item.from}
                  {item.labelSlug !== "need_action" && item.label ? ` · ${item.label}` : ""}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap", pt: 0.25 }}>
                {time(item.date) > 0 ? formatDateTime(item.date, timeZone) : ""}
              </Typography>
            </Stack>
          ))}
          {sorted.length > shown.length ? (
            <Link component={RouterLink} to={dashboardLinks.mailCheck} underline="hover" variant="body2" sx={{ pt: 1 }}>
              {formatCount(sorted.length - shown.length)} more →
            </Link>
          ) : null}
        </Stack>
      )}
    </Panel>
  );
}

/** Money in (sheet price) and money out (AI spend), side by side. */
export function MoneyPanel({
  financial,
  financialLoading,
  financialError,
  usage,
  usageLoading,
  usageError,
  connected,
  googleFailed,
}: {
  financial: JobFinancialBoard | undefined;
  financialLoading: boolean;
  financialError: unknown;
  usage: UsageSummary | undefined;
  usageLoading: boolean;
  usageError: unknown;
  connected: boolean;
  googleFailed: boolean;
}) {
  return (
    <Panel>
      <PanelHeader title="Earnings and AI spend" caption="Price of Applied and Interview rows, and what AI calls cost" />
      <Stack spacing={2}>
        <Box>
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "baseline", mb: 0.5 }}>
            <Typography variant="overline" color="text.secondary">
              Earnings
            </Typography>
            <Link component={RouterLink} to={dashboardLinks.financial} underline="hover" variant="caption">
              Financial →
            </Link>
          </Stack>
          {googleFailed ? (
            <SectionError message="Unavailable: Google connection status couldn't be loaded." />
          ) : !connected ? (
            <EmptyNote>Connect Google to see earnings.</EmptyNote>
          ) : financialError ? (
            <SectionError message={errorText(financialError)} />
          ) : (
            <MoneyRows
              loading={financialLoading || !financial}
              rows={[
                { label: "Latest update batch", value: formatMoney(financial?.todayAllPrice) },
                { label: "Main sheets now", value: formatMoney(financial?.allPrice) },
                { label: "Lifetime (incl. archive)", value: formatMoney(financial?.lifetimeAllPrice) },
              ]}
            />
          )}
        </Box>
        <Divider />
        <Box>
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "baseline", mb: 0.5 }}>
            <Typography variant="overline" color="text.secondary">
              AI spend
            </Typography>
            <Link component={RouterLink} to={dashboardLinks.usage} underline="hover" variant="caption">
              Usage →
            </Link>
          </Stack>
          {usageError ? (
            <SectionError message={errorText(usageError)} />
          ) : (
            <MoneyRows
              loading={usageLoading || !usage}
              rows={[
                { label: "Today", value: formatUsdAmount(usage?.today.costUsd), hint: usage ? `${formatCount(usage.today.calls)} calls` : "" },
                { label: "This month", value: formatUsdAmount(usage?.thisMonth.costUsd), hint: usage ? `${formatCount(usage.thisMonth.calls)} calls` : "" },
                { label: "All time", value: formatUsdAmount(usage?.allTime.costUsd), hint: usage ? `${formatCount(usage.allTime.calls)} calls` : "" },
              ]}
            />
          )}
        </Box>
      </Stack>
    </Panel>
  );
}

function MoneyRows({ rows, loading }: { rows: { label: string; value: string; hint?: string }[]; loading: boolean }) {
  return (
    <Stack spacing={0.75}>
      {rows.map((row) => (
        <Stack key={row.label} direction="row" spacing={2} sx={{ justifyContent: "space-between", alignItems: "baseline" }}>
          <Typography variant="body2" color="text.secondary">
            {row.label}
          </Typography>
          {loading ? (
            <Skeleton variant="text" width={80} />
          ) : (
            <Stack direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
              {row.hint ? (
                <Typography variant="caption" color="text.secondary">
                  {row.hint}
                </Typography>
              ) : null}
              <Typography variant="body1" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", minWidth: 72, textAlign: "right" }}>
                {row.value}
              </Typography>
            </Stack>
          )}
        </Stack>
      ))}
    </Stack>
  );
}

export function RecentActivityPanel({
  logs,
  loading,
  error,
  timeZone,
  now,
}: {
  logs: JobApplicationLog[] | undefined;
  loading: boolean;
  error: unknown;
  timeZone: string;
  now: number;
}) {
  return (
    <Panel>
      <PanelHeader title="Recent activity" caption="Latest actions across Flexis" to={dashboardLinks.logs} linkLabel="All logs" />
      {error ? (
        <SectionError message={errorText(error)} />
      ) : loading ? (
        <LinesSkeleton lines={6} />
      ) : !logs || logs.length === 0 ? (
        <EmptyNote>No activity yet.</EmptyNote>
      ) : (
        <Stack divider={<Divider />}>
          {logs.map((log) => (
            <Stack key={log.id} direction="row" spacing={1.5} sx={{ py: 1, alignItems: "center" }}>
              <Chip
                size="small"
                variant="outlined"
                label={categoryLabels[log.category] ?? log.category}
                sx={{ width: 92, flexShrink: 0, justifyContent: "center" }}
              />
              <Tooltip title={log.detail || log.summary} placement="top-start">
                <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }}>
                  {log.summary}
                </Typography>
              </Tooltip>
              <Tooltip title={formatDateTime(log.occurredAt, timeZone)}>
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                  {relativeTime(log.occurredAt, now)}
                </Typography>
              </Tooltip>
            </Stack>
          ))}
        </Stack>
      )}
    </Panel>
  );
}
