import Box from "@mui/material/Box";
import { alpha, useTheme } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CircleDollarSign, Sparkles, Timer } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { dashboardSummaryKey, getDashboardSummary, type DashboardDuration } from "@/shared/api/dashboard";
import { getInterviews, interviewsQueryKey, type Interview } from "@/shared/api/interviews";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { cssTransition } from "@/ui/motion";
import { StatTile } from "@/ui/page";
import { Bone } from "@/ui/page/LoadingState";

const money = (value: number) => value.toLocaleString(undefined, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;

/** "45m", "3h 20m", "2d 4h". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "—";
  const total = Math.round(minutes);
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  if (hours < 48) return total % 60 ? `${hours}h ${total % 60}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
}

/** Small "label … value" lines under a tile's main number. */
function Breakdown({ rows }: { rows: { label: string; value: ReactNode; title?: string }[] }) {
  return (
    <Box component="span" sx={{ display: "grid", gap: "2px", mt: "2px" }}>
      {rows.map((row) => (
        <Box key={row.label} component="span" title={row.title} sx={{ display: "flex", justifyContent: "space-between", gap: 1, minWidth: 0 }}>
          <Box component="span" sx={{ whiteSpace: "nowrap" }}>{row.label}</Box>
          <Box component="span" sx={{ color: "text.primary", fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {row.value}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** A KPI tile (big number = today) linking to its page, with the week / so-far numbers small underneath. */
function SummaryTile({
  label,
  icon,
  tone,
  to,
  value,
  format,
  caption,
  rows,
  loading,
  failed,
}: {
  label: string;
  icon: ReactNode;
  tone: "primary" | "violet" | "sky" | "amber" | "green";
  to: string;
  value: number | null;
  format: (value: number) => string;
  caption: string;
  rows: { label: string; value: ReactNode; title?: string }[];
  loading: boolean;
  failed: boolean;
}) {
  const theme = useTheme();
  const known = !failed && value !== null;
  return (
    <Box
      component={RouterLink}
      to={to}
      aria-label={`${label}: ${known ? format(value!) : "not available"}`}
      sx={{
        display: "block",
        height: "100%",
        textDecoration: "none",
        color: "inherit",
        borderRadius: "12px",
        "& > div": { height: "100%", transition: cssTransition("fast", "border-color", "box-shadow") },
        "&:hover > div": { borderColor: alpha(theme.palette.primary.main, 0.45), boxShadow: `0 4px 14px -8px ${alpha(theme.palette.primary.main, 0.35)}` },
        "&:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 2 },
      }}
    >
      <StatTile
        label={label}
        icon={icon}
        tone={tone}
        value={known ? value! : 0}
        format={known ? format : () => "—"}
        loading={loading}
        hint={
          loading ? (
            <Bone width="70%" height={10} sx={{ mt: "4px" }} />
          ) : failed ? (
            <Box component="span" sx={{ color: "error.main" }}>Couldn't load</Box>
          ) : (
            <>
              <Box component="span" sx={{ display: "block", mb: "6px" }}>{caption}</Box>
              <Breakdown rows={rows} />
            </>
          )
        }
      />
    </Box>
  );
}

function durationRow(label: string, value: DashboardDuration) {
  return {
    label,
    value: value.count > 0 ? formatMinutes(value.averageMinutes) : "—",
    title: value.count > 0 ? `Average ${formatMinutes(value.averageMinutes)}, median ${formatMinutes(value.medianMinutes)}, ${plural(value.count, "job")}` : "No applications",
  };
}

/** Money owed and paid, AI spend, and added → applied pace: today big, this week and so far small. */
export function DashboardSummaryTiles({ profileId }: { profileId: string | null }) {
  const permissions = usePermissions();
  const query = useQuery({
    queryKey: dashboardSummaryKey(profileId),
    queryFn: () => getDashboardSummary(profileId),
    refetchInterval: 120_000,
    staleTime: 60_000,
  });
  const data = query.data;
  const loading = query.isPending;
  const failed = query.isError && !data;
  const financial = data?.financial;
  const pace = data?.timeToApply;
  const ai = data?.aiSpend;
  const lastPaid = financial?.lastPaidAt ? new Date(financial.lastPaidAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;

  return (
    <>
      {permissions.canViewTab("JobApplication", "financial") && (loading || failed || financial) ? (
        <SummaryTile
          label="To pay today"
          icon={<CircleDollarSign size={15} />}
          tone="green"
          to="/job-application?tab=financial"
          value={financial?.today.amount ?? null}
          format={money}
          caption={financial ? `${plural(financial.today.applied, "applied")} · ${plural(financial.today.interviews, "interview")}` : ""}
          rows={
            financial
              ? [
                  { label: "This week", value: money(financial.week.amount), title: `${plural(financial.week.applied, "applied")} · ${plural(financial.week.interviews, "interview")}` },
                  {
                    label: profileId ? "Unpaid, whole group" : "Unpaid so far",
                    value: money(financial.owed.amount),
                    title: `${financial.owedSince ? "Since the last payment" : "Nothing paid yet"}. Invoices cover every profile.`,
                  },
                  {
                    label: profileId ? "Paid, whole group" : "Paid so far",
                    value: money(financial.paidTotal),
                    title: `${lastPaid ? `${plural(financial.paidCount, "invoice")}, last on ${lastPaid} (${money(financial.lastPaidAmount)})` : "No invoices paid yet"}. Invoices cover every profile.`,
                  },
                ]
              : []
          }
          loading={loading}
          failed={failed}
        />
      ) : null}
      {permissions.canViewTab("JobApplication", "applications") && (loading || failed || pace) ? (
        <SummaryTile
          label="Added → applied today"
          icon={<Timer size={15} />}
          tone="violet"
          to="/job-application?tab=applications"
          value={pace?.today.count ? pace.today.averageMinutes : null}
          format={formatMinutes}
          caption={pace ? (pace.today.count ? `Average of ${plural(pace.today.count, "job")} · median ${formatMinutes(pace.today.medianMinutes)}` : "Nothing applied yet today") : ""}
          rows={pace ? [durationRow("This week", pace.week), durationRow("So far", pace.all)] : []}
          loading={loading}
          failed={failed}
        />
      ) : null}
      {permissions.canView("Usage") && (loading || failed || ai) ? (
        <SummaryTile
          label="AI spend today"
          icon={<Sparkles size={15} />}
          tone="sky"
          to="/usage"
          value={ai?.today.costUsd ?? null}
          format={money}
          caption={ai ? `${plural(ai.today.calls, "call")}${profileId ? " for this profile" : ""}` : ""}
          rows={
            ai
              ? [
                  { label: "This week", value: money(ai.week.costUsd), title: plural(ai.week.calls, "call") },
                  { label: "So far", value: money(ai.all.costUsd), title: plural(ai.all.calls, "call") },
                ]
              : []
          }
          loading={loading}
          failed={failed}
        />
      ) : null}
    </>
  );
}

function relative(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `in ${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `in ${hours}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? "" : "s"}`;
}

/** The next interviews (not started, in the future), soonest first; links to the calendar. */
export function UpcomingInterviewsTile({ timeZone, now, profileId }: { timeZone: string; now: number; profileId: string | null }) {
  const theme = useTheme();
  const canView = usePermissions().canViewTab("JobApplication", "interviews");
  const query = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, enabled: canView, refetchInterval: 120_000 });
  const upcoming = useMemo(
    () =>
      (query.data?.interviews ?? [])
        .filter((item): item is Interview & { scheduledAt: string } =>
          item.status === "not-started"
          && item.scheduledAt !== null
          && (profileId === null || item.profileId === profileId)
          && new Date(item.scheduledAt).getTime() + item.durationMinutes * 60_000 > now)
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [query.data, now, profileId],
  );
  if (!canView) return null;
  const next = upcoming[0];
  const when = (iso: string) => new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  return (
    <Box
      component={RouterLink}
      to="/calendar?view=agenda"
      aria-label={`Upcoming interviews: ${upcoming.length}`}
      sx={{
        display: "block",
        height: "100%",
        textDecoration: "none",
        color: "inherit",
        borderRadius: "12px",
        "& > div": { height: "100%", transition: cssTransition("fast", "border-color", "box-shadow") },
        "&:hover > div": { borderColor: alpha(theme.palette.primary.main, 0.45), boxShadow: `0 4px 14px -8px ${alpha(theme.palette.primary.main, 0.35)}` },
        "&:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 2 },
      }}
    >
      <StatTile
        label="Upcoming interviews"
        icon={<CalendarClock size={15} />}
        tone="amber"
        value={upcoming.length}
        loading={query.isPending}
        hint={
          query.isPending ? (
            <Bone width="70%" height={10} sx={{ mt: "4px" }} />
          ) : next ? (
            <>
              <Box component="span" sx={{ display: "block", mb: "6px" }}>
                Next {relative(new Date(next.scheduledAt).getTime() - now)}
              </Box>
              <Box component="span" sx={{ display: "grid", gap: "4px" }}>
                {upcoming.slice(0, 3).map((item) => (
                  <Box key={item.id} component="span" sx={{ display: "flex", justifyContent: "space-between", gap: 1, minWidth: 0 }}>
                    <Box component="span" sx={{ color: "text.primary", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={[item.company, item.position, item.title].filter(Boolean).join(" · ")}>
                      {item.company || item.position || "Interview"}
                    </Box>
                    <Box component="span" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{when(item.scheduledAt)}</Box>
                  </Box>
                ))}
              </Box>
            </>
          ) : (
            "Nothing scheduled"
          )
        }
      />
    </Box>
  );
}
