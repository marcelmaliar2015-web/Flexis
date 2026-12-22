import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { useQueries } from "@tanstack/react-query";
import { MailCheck, MailSearch } from "lucide-react";
import { useMemo } from "react";
import { applicationsQueryKey, getApplications, type ApplicationRow } from "@/shared/api/applications";
import { formatFullDate } from "@/shared/time/formatTime";
import { addedToApplied, durationText } from "@/features/jobApplication/applicationTiming";
import { Bone, EmptyState, NumericCell, TableEmptyRow, TableSkeleton } from "@/ui/page";
import { statusColors } from "@/ui/status";

type DayStat = { key: string; label: string; applied: number; confirmed: number; timedMs: number; timed: number };

function average(stat: { timedMs: number; timed: number }) {
  return stat.timed === 0 ? null : stat.timedMs / stat.timed;
}

function AverageCell({ stat }: { stat: { timedMs: number; timed: number } }) {
  const avg = average(stat);
  if (avg === null) {
    return <Box component="span" sx={{ color: "text.disabled" }}>—</Box>;
  }
  return (
    <Tooltip title={`Average of ${stat.timed} row${stat.timed === 1 ? "" : "s"} with both an Added time and a tracked Applied time`}>
      <span>
        {durationText(avg)}
        <Box component="span" sx={{ ml: 0.75, fontSize: 12, color: "text.secondary" }}>
          ({stat.timed})
        </Box>
      </span>
    </Tooltip>
  );
}

function ShareBar({ share, color }: { share: number; color: string }) {
  return (
    <Box sx={{ flex: 1, height: 6, borderRadius: 99, bgcolor: alpha(color, 0.16), overflow: "hidden", minWidth: 60 }}>
      <Box sx={{ width: `${share * 100}%`, height: "100%", borderRadius: 99, bgcolor: color, transition: "width 420ms cubic-bezier(.16,1,.3,1)" }} />
    </Box>
  );
}

function percent(confirmed: number, applied: number): string {
  return applied === 0 ? "—" : `${Math.round((confirmed / applied) * 100)}%`;
}

function dayKey(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(value),
  );
}

/**
 * Of the rows whose Status is Applied (or a later stage), how many an applied mail confirms: per day the Status
 * became Applied, and in total. Data comes from the Applications tab (main and archived tabs).
 */
export function MailConfirmationStats({
  profileIds,
  timeZone,
}: {
  /** Profiles to include; empty = all. */
  profileIds: string[];
  timeZone: string;
}) {
  // The first request (no profile) tells us every profile; then one request per profile.
  const [first] = useQueries({
    queries: [{ queryKey: applicationsQueryKey(null), queryFn: () => getApplications(null) }],
  });
  const allIds = first.data?.profiles.map((profile) => profile.id) ?? [];
  const ids = profileIds.length > 0 ? allIds.filter((id) => profileIds.includes(id)) : allIds;
  const boards = useQueries({
    queries: ids.map((id) => ({ queryKey: applicationsQueryKey(id), queryFn: () => getApplications(id) })),
  });
  const loading = first.isPending || boards.some((board) => board.isPending);
  const pending = first.data?.summary.mailsPending ?? 0;

  const { days, total } = useMemo(() => {
    const rows: ApplicationRow[] = boards.flatMap((board) => board.data?.rows ?? []);
    const applied = rows.filter((row) => row.check === "confirmed" || row.check === "no-mail");
    const byDay = new Map<string, DayStat>();
    for (const row of applied) {
      const key = row.markedAppliedAt ? dayKey(row.markedAppliedAt, timeZone) : "before";
      const stat =
        byDay.get(key) ??
        ({
          key,
          label: row.markedAppliedAt ? formatFullDate(row.markedAppliedAt, timeZone) : "Before tracking",
          applied: 0,
          confirmed: 0,
          timedMs: 0,
          timed: 0,
        } satisfies DayStat);
      stat.applied += 1;
      stat.confirmed += row.check === "confirmed" ? 1 : 0;
      const gap = addedToApplied(row);
      if (gap !== null) {
        stat.timedMs += gap;
        stat.timed += 1;
      }
      byDay.set(key, stat);
    }

    const list = [...byDay.values()].sort((a, b) =>
      a.key === "before" ? 1 : b.key === "before" ? -1 : b.key.localeCompare(a.key),
    );
    return {
      days: list,
      total: {
        applied: applied.length,
        confirmed: applied.filter((row) => row.check === "confirmed").length,
        timedMs: list.reduce((sum, day) => sum + day.timedMs, 0),
        timed: list.reduce((sum, day) => sum + day.timed, 0),
      },
    };
  }, [boards, timeZone]);

  const theme = useTheme();
  const green = statusColors("green", theme.palette.mode);
  const totalShare = total.applied === 0 ? 0 : total.confirmed / total.applied;

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 2, justifyContent: "space-between", alignItems: { sm: "flex-start" } }}>
        <Box sx={{ display: "flex", gap: 1.5, minWidth: 0 }}>
          <Box sx={{ width: 32, height: 32, borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: theme.palette.surface.subtle, color: "primary.main", flexShrink: 0 }}>
            <MailCheck size={17} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="sectionTitle" component="h3" sx={{ m: 0 }}>
              Applied rows confirmed by mail
            </Typography>
            <Typography variant="body2" color="textSecondary" sx={{ mt: "2px", maxWidth: 680 }}>
              Of the rows with Status Applied, how many have a matching “applied” mail, and on average how long after a row
              was added its Status became Applied. Days are when the Status became Applied.
            </Typography>
          </Box>
        </Box>
        <Box sx={{ textAlign: { sm: "right" }, flexShrink: 0, minWidth: 160 }}>
          {loading ? (
            <Box sx={{ display: "grid", gap: 1, justifyItems: { sm: "end" } }}>
              <Bone width={84} height={30} radius={8} />
              <Bone width={130} height={10} />
            </Box>
          ) : (
            <>
              <Box component="p" sx={{ m: 0, fontSize: 30, lineHeight: "34px", fontWeight: 700, fontVariantNumeric: "tabular-nums", color: green.fg }}>
                {percent(total.confirmed, total.applied)}
              </Box>
              <Typography variant="body2" color="textSecondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                {`${total.confirmed.toLocaleString()} of ${total.applied.toLocaleString()} Applied rows`}
              </Typography>
              <Box sx={{ display: "flex", mt: 1, width: { xs: 200, sm: "100%" } }}>
                <ShareBar share={totalShare} color={green.solid} />
              </Box>
            </>
          )}
        </Box>
      </Box>

      {pending > 0 ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 13, color: "text.secondary" }}>
          <MailSearch size={15} />
          Still reading {pending} applied mail{pending === 1 ? "" : "s"}; the numbers will rise as they are matched.
        </Box>
      ) : null}

      <Box sx={{ overflowX: "auto", border: `1px solid ${theme.palette.divider}`, borderRadius: "12px" }}>
        <Table size="small" sx={{ minWidth: 720 }}>
          <TableHead>
            <TableRow>
              <TableCell align="left">Day</TableCell>
              <TableCell align="right">Applied rows</TableCell>
              <TableCell align="right">Confirmed</TableCell>
              <TableCell align="right">No mail</TableCell>
              <TableCell align="right" sx={{ width: 170 }}>Avg. added → Applied</TableCell>
              <TableCell align="left" sx={{ width: "30%" }}>Confirmed share</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableEmptyRow colSpan={6}>
                <Box sx={{ mx: -2, my: -1 }}>
                  <TableSkeleton rows={4} columns={6} />
                </Box>
              </TableEmptyRow>
            ) : null}
            {!loading
              ? days.map((day) => {
                  const share = day.applied === 0 ? 0 : day.confirmed / day.applied;
                  return (
                    <TableRow key={day.key} hover>
                      <TableCell align="left" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>{day.label}</TableCell>
                      <NumericCell>{day.applied}</NumericCell>
                      <NumericCell>{day.confirmed}</NumericCell>
                      <NumericCell>{day.applied - day.confirmed}</NumericCell>
                      <NumericCell>
                        <AverageCell stat={day} />
                      </NumericCell>
                      <TableCell align="left">
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
                          <ShareBar share={share} color={green.solid} />
                          <Box component="span" sx={{ width: 40, textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                            {percent(day.confirmed, day.applied)}
                          </Box>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })
              : null}
            {!loading && days.length === 0 ? (
              <TableEmptyRow colSpan={6}>
                <EmptyState compact animated={false} icon={MailCheck} title="No Applied rows yet" description="Rows appear here once their Status becomes Applied." />
              </TableEmptyRow>
            ) : null}
            {!loading && days.length > 0 ? (
              <TableRow sx={{ bgcolor: theme.palette.surface.subtle, "& td": { fontWeight: 700, borderBottom: 0 } }}>
                <TableCell align="left">Total</TableCell>
                <NumericCell>{total.applied}</NumericCell>
                <NumericCell>{total.confirmed}</NumericCell>
                <NumericCell>{total.applied - total.confirmed}</NumericCell>
                <NumericCell>
                  <AverageCell stat={total} />
                </NumericCell>
                <TableCell align="left" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {percent(total.confirmed, total.applied)}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </Box>
    </Box>
  );
}
