import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { Activity, Bot, Coins, ListChecks, MailWarning, RotateCw, Sheet, TrendingUp } from "lucide-react";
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
  AllClearIcon,
  EmptyNote,
  Figure,
  LinesSkeleton,
  PanelLink,
  SectionError,
  SeverityIcon,
  StateChip,
} from "@/features/dashboard/dashboardUi";
import { senderInitials, senderName } from "@/features/mailCheck/insights/MailReaderDrawer";
import { formatDateTime } from "@/shared/time/formatTime";
import type { JobFinancialBoard, JobApplicationLog } from "@/shared/types/jobApplication";
import type { MailCheckInboxItem } from "@/shared/types/mailCheck";
import type { UsageSummary } from "@/shared/types/usage";
import { SegmentBar, useChartColors } from "@/ui/charts";
import { Bone, SectionCard, StatusChip } from "@/ui/page";

const rowDivider = { "& > * + *": { borderTop: "1px solid", borderColor: "divider" } } as const;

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
  const theme = useTheme();
  if (loading && items.length === 0) {
    return (
      <SectionCard>
        <LinesSkeleton lines={2} />
      </SectionCard>
    );
  }

  if (items.length === 0) {
    return (
      <Box
        role="status"
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          px: 2.5,
          py: 1.75,
          borderRadius: "12px",
          border: `1px solid ${alpha(theme.palette.success.main, 0.28)}`,
          bgcolor: alpha(theme.palette.success.main, theme.palette.mode === "dark" ? 0.07 : 0.045),
        }}
      >
        <AllClearIcon />
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ fontWeight: 650, fontSize: 14 }}>All clear</Box>
          <Box sx={{ color: "text.secondary", fontSize: 13 }}>Nothing needs your attention. Integrations are connected and the last runs succeeded.</Box>
        </Box>
      </Box>
    );
  }

  const critical = items.some((item) => item.severity === "critical");
  return (
    <SectionCard
      flush
      title={
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
          Needs attention
          <StatusChip status={String(items.length)} tone={critical ? "red" : "amber"} plain />
        </Box>
      }
    >
      <Box sx={rowDivider}>
        {items.map((item) => (
          <Box
            key={item.id}
            sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: { xs: 1.25, md: 2 }, px: 2.5, py: 1.75, alignItems: { md: "center" } }}
          >
            <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", flex: 1, minWidth: 0 }}>
              <SeverityIcon severity={item.severity} />
              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ fontSize: 14, fontWeight: 600 }}>{item.title}</Box>
                <Box
                  sx={{ fontSize: 13, color: "text.secondary", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}
                >
                  {item.detail}
                </Box>
              </Box>
            </Box>
            {item.retry ? (
              <Button
                onClick={onRetry}
                loading={retrying}
                size="small"
                variant="outlined"
                startIcon={<RotateCw size={14} />}
                sx={{ flexShrink: 0, alignSelf: { xs: "flex-start", md: "center" }, ml: { xs: 5.5, md: 0 } }}
              >
                {item.action}
              </Button>
            ) : (
              <Button
                component={RouterLink}
                to={item.to}
                size="small"
                variant={item.severity === "info" ? "text" : "outlined"}
                sx={{ flexShrink: 0, alignSelf: { xs: "flex-start", md: "center" }, ml: { xs: 5.5, md: 0 } }}
              >
                {item.action}
              </Button>
            )}
          </Box>
        ))}
      </Box>
    </SectionCard>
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
    <SectionCard
      icon={<TrendingUp size={17} />}
      title="Last 14 days"
      description={profileTitle ? `${profileTitle} · rows added and rows first marked Applied, per day` : "Rows added to the profile sheet and rows first marked Applied, per day"}
      actions={<PanelLink to={dashboardLinks.statistics}>Statistics</PanelLink>}
    >
      {googleFailed ? (
        <SectionError message="Google connection status couldn't be loaded, so sheet data is unavailable." />
      ) : !connected ? (
        <EmptyNote icon={<Sheet size={16} />}>Connect Google to see daily activity.</EmptyNote>
      ) : error ? (
        <SectionError message={errorText(error)} />
      ) : loading || !totals ? (
        <Box role="status" aria-label="Loading chart" sx={{ display: "grid", gap: 2 }}>
          <Box sx={{ display: "flex", gap: 4 }}>
            {[0, 1, 2].map((key) => (
              <Box key={key} sx={{ display: "grid", gap: 1 }}>
                <Bone width={80} height={9} />
                <Bone width={48} height={18} />
              </Box>
            ))}
          </Box>
          <Bone height={232} radius={10} />
        </Box>
      ) : (
        <Box sx={{ display: "grid", gap: 2.5 }}>
          <Box sx={{ display: "flex", gap: { xs: 3, sm: 5 }, flexWrap: "wrap", rowGap: 1.5 }}>
            <Figure label="Added (14 d)" value={formatCount(added)} />
            <Figure label="Applied (14 d)" value={formatCount(applied)} />
            <Figure label="Applied per day" value={(applied / Math.max(days.length, 1)).toFixed(1)} />
          </Box>
          <DashboardDailyChart days={days} />
        </Box>
      )}
    </SectionCard>
  );
}

/** Main-sheet status mix as one segmented bar plus a legend table, and the mail-confirmation rate. */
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
  const colors = useChartColors();
  const theme = useTheme();
  const total = board?.allTotal ?? 0;
  const colored = slices.map((slice) => ({ ...slice, color: slice.slot === null ? colors.other : colors.slot(slice.slot) }));
  return (
    <SectionCard
      icon={<ListChecks size={17} />}
      title="Profile sheets"
      description="Status of every row on the main tabs"
      actions={<PanelLink to={dashboardLinks.applications}>Applications</PanelLink>}
    >
      {googleFailed ? (
        <SectionError message="Google connection status couldn't be loaded, so sheet data is unavailable." />
      ) : !connected ? (
        <EmptyNote icon={<Sheet size={16} />}>Connect Google to see sheet status.</EmptyNote>
      ) : error ? (
        <SectionError message={errorText(error)} />
      ) : loading || !board ? (
        <LinesSkeleton lines={5} />
      ) : total === 0 ? (
        <EmptyNote>No rows on the profile sheets yet.</EmptyNote>
      ) : (
        <Box sx={{ display: "grid", gap: 2 }}>
          <Box>
            <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", mb: 1.25 }}>
              <Box sx={{ fontSize: 24, lineHeight: "30px", fontWeight: 700, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.3px" }}>{formatCount(total)}</Box>
              <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>rows in total</Box>
            </Box>
            <SegmentBar items={colored.map((slice) => ({ key: slice.key, label: slice.label, value: slice.value, color: slice.color }))} format={formatCount} />
          </Box>
          <Box component="ul" aria-label="Status breakdown" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 0.25 }}>
            {colored.map((slice) => (
              <Box component="li" key={slice.key} sx={{ display: "flex", alignItems: "center", gap: 1.25, fontSize: 13, py: 0.5 }}>
                <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: slice.color, flexShrink: 0 }} />
                <Box sx={{ flex: 1, minWidth: 0, color: "text.primary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{slice.label}</Box>
                <Box sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{formatCount(slice.value)}</Box>
                <Box sx={{ width: 44, textAlign: "right", color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{formatShare(slice.value, total)}</Box>
              </Box>
            ))}
          </Box>
          {totals && totals.applied > 0 ? (
            <Box sx={{ pt: 2, borderTop: "1px solid", borderColor: "divider" }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1, fontSize: 13 }}>
                <Box sx={{ fontWeight: 600 }}>Confirmed by mail</Box>
                <Box sx={{ fontVariantNumeric: "tabular-nums", color: "text.secondary" }}>
                  <Box component="strong" sx={{ color: "text.primary" }}>
                    {formatCount(totals.confirmed)}
                  </Box>{" "}
                  of {formatCount(totals.applied)} · {formatShare(totals.confirmed, totals.applied)}
                </Box>
              </Box>
              <Box
                role="meter"
                aria-label="Applied rows confirmed by mail"
                aria-valuemin={0}
                aria-valuemax={totals.applied}
                aria-valuenow={totals.confirmed}
                sx={{ mt: 1, height: 6, borderRadius: 99, bgcolor: colors.chrome.track, overflow: "hidden" }}
              >
                <Box sx={{ height: "100%", borderRadius: 99, width: `${(totals.confirmed / totals.applied) * 100}%`, bgcolor: theme.palette.success.main }} />
              </Box>
              <Box sx={{ mt: 0.75, fontSize: 12, color: "text.secondary" }}>
                {totals.mailsPending > 0
                  ? `${formatCount(totals.mailsPending)} mail${totals.mailsPending === 1 ? "" : "s"} still being read — the rate may rise.`
                  : "Default profile. Rows with a confirmation mail from the company."}
              </Box>
            </Box>
          ) : null}
        </Box>
      )}
    </SectionCard>
  );
}

/** Background services in one list: state, last result, next run. */
export function ServicesPanel({ rows, loading }: { rows: ServiceRow[]; loading: boolean }) {
  return (
    <SectionCard
      icon={<Bot size={17} />}
      title="Automation status"
      description="What runs on its own, how the last run went, and when it runs next"
      actions={<PanelLink to={dashboardLinks.automation}>Automation</PanelLink>}
    >
      {loading && rows.length === 0 ? (
        <LinesSkeleton lines={4} />
      ) : rows.length === 0 ? (
        <EmptyNote>No automation data.</EmptyNote>
      ) : (
        <Box role="list" aria-label="Automation status" sx={{ ...rowDivider, mt: -1 }}>
          {rows.map((row) => (
            <Box key={row.id} role="listitem" sx={{ display: "flex", gap: 2, py: 1.5, alignItems: "center" }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap", rowGap: 0.5 }}>
                  <Link component={RouterLink} to={row.to} underline="hover" sx={{ color: "text.primary", fontWeight: 600, fontSize: 14 }}>
                    {row.name}
                  </Link>
                  <StateChip state={row.state} label={row.stateLabel} />
                </Box>
                <Tooltip title={row.detail} placement="top-start">
                  <Box sx={{ mt: 0.5, fontSize: 13, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.detail}</Box>
                </Tooltip>
              </Box>
              <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                <Box sx={{ fontSize: 11.5, color: "text.secondary", fontWeight: 550 }}>Next run</Box>
                <Box sx={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{row.next}</Box>
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </SectionCard>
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
    <SectionCard
      icon={<MailWarning size={17} />}
      title="Mail that needs you"
      description={items && items.length > 0 ? `${formatCount(items.length)} in Need action · newest first` : "Mail the classifier marked as needing your action"}
      actions={<PanelLink to={dashboardLinks.mailCheck}>Mail Check</PanelLink>}
    >
      {error ? (
        <SectionError message={errorText(error)} />
      ) : loading ? (
        <LinesSkeleton lines={4} />
      ) : shown.length === 0 ? (
        <EmptyNote>No mail needs your action.</EmptyNote>
      ) : (
        <Box sx={{ mt: -1 }}>
          <Box sx={rowDivider}>
            {shown.map((item) => (
              <Box key={`${item.mailboxId}-${item.id}`} sx={{ display: "flex", gap: 1.5, py: 1.25, alignItems: "center" }}>
                <Avatar sx={{ width: 30, height: 30, fontSize: 11.5, fontWeight: 650 }}>{senderInitials(item.from)}</Avatar>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
                    <Box sx={{ fontSize: 13, fontWeight: 600, flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{senderName(item.from)}</Box>
                    <Box sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                      {time(item.date) > 0 ? formatDateTime(item.date, timeZone) : ""}
                    </Box>
                  </Box>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Box title={item.subject} sx={{ fontSize: 13, color: "text.secondary", flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.subject || "(no subject)"}
                    </Box>
                    {item.labelSlug !== "need_action" && item.label ? <StatusChip status={item.label} tone="gray" plain /> : null}
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
          {sorted.length > shown.length ? (
            <Box sx={{ pt: 1.25, borderTop: "1px solid", borderColor: "divider" }}>
              <PanelLink to={dashboardLinks.mailCheck}>{`${formatCount(sorted.length - shown.length)} more`}</PanelLink>
            </Box>
          ) : null}
        </Box>
      )}
    </SectionCard>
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
    <SectionCard icon={<Coins size={17} />} title="Earnings and AI spend" description="Earned from Applied rows and finished interviews, and what AI calls cost">
      <Box sx={{ display: "grid", gap: 2 }}>
        <Box>
          <GroupHeader label="Earnings" to={dashboardLinks.financial} link="Financial" />
          {googleFailed ? (
            <SectionError message="Unavailable: Google connection status couldn't be loaded." />
          ) : !connected ? (
            <EmptyNote icon={<Sheet size={16} />}>Connect Google to see earnings.</EmptyNote>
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
        <Box sx={{ pt: 2, borderTop: "1px solid", borderColor: "divider" }}>
          <GroupHeader label="AI spend" to={dashboardLinks.usage} link="Usage" />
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
      </Box>
    </SectionCard>
  );
}

function GroupHeader({ label, to, link }: { label: string; to: string; link: string }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
      <Box sx={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary" }}>{label}</Box>
      <PanelLink to={to}>{link}</PanelLink>
    </Box>
  );
}

function MoneyRows({ rows, loading }: { rows: { label: string; value: string; hint?: string }[]; loading: boolean }) {
  return (
    <Box sx={{ display: "grid", gap: 1 }}>
      {rows.map((row) => (
        <Box key={row.label} sx={{ display: "flex", gap: 2, justifyContent: "space-between", alignItems: "baseline", fontSize: 13 }}>
          <Box sx={{ color: "text.secondary" }}>{row.label}</Box>
          {loading ? (
            <Bone width={80} height={12} />
          ) : (
            <Box sx={{ display: "flex", gap: 1.25, alignItems: "baseline" }}>
              {row.hint ? <Box sx={{ fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{row.hint}</Box> : null}
              <Box sx={{ fontSize: 14, fontWeight: 650, fontVariantNumeric: "tabular-nums", minWidth: 76, textAlign: "right" }}>{row.value}</Box>
            </Box>
          )}
        </Box>
      ))}
    </Box>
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
    <SectionCard
      icon={<Activity size={17} />}
      title="Recent activity"
      description="Latest actions across Flexis"
      actions={<PanelLink to={dashboardLinks.logs}>All logs</PanelLink>}
    >
      {error ? (
        <SectionError message={errorText(error)} />
      ) : loading ? (
        <LinesSkeleton lines={6} />
      ) : !logs || logs.length === 0 ? (
        <EmptyNote>No activity yet.</EmptyNote>
      ) : (
        <Box sx={{ ...rowDivider, mt: -1 }}>
          {logs.map((log) => (
            <Box key={log.id} sx={{ display: "flex", gap: 1.5, py: 1.1, alignItems: "center" }}>
              <Box sx={{ width: 92, flexShrink: 0, display: "flex" }}>
                <StatusChip status={categoryLabels[log.category] ?? log.category} tone="gray" plain />
              </Box>
              <Tooltip title={log.detail || log.summary} placement="top-start">
                <Box sx={{ flex: 1, minWidth: 0, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{log.summary}</Box>
              </Tooltip>
              <Tooltip title={formatDateTime(log.occurredAt, timeZone)}>
                <Box sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{relativeTime(log.occurredAt, now)}</Box>
              </Tooltip>
            </Box>
          ))}
        </Box>
      )}
    </SectionCard>
  );
}
