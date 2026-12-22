import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { applicationsQueryKey, getApplications, type ApplicationRow } from "@/shared/api/applications";
import { formatFullDate } from "@/shared/time/formatTime";
import { addedToApplied, durationText } from "@/features/jobApplication/applicationTiming";

type DayStat = { key: string; label: string; applied: number; confirmed: number; timedMs: number; timed: number };

const GREEN = "#1e7a46";

function average(stat: { timedMs: number; timed: number }) {
  return stat.timed === 0 ? null : stat.timedMs / stat.timed;
}

function AverageCell({ stat }: { stat: { timedMs: number; timed: number } }) {
  const avg = average(stat);
  if (avg === null) {
    return <Typography component="span" variant="body2" color="text.disabled" sx={{ fontSize: 13 }}>—</Typography>;
  }
  return (
    <span title={`Average of ${stat.timed} row${stat.timed === 1 ? "" : "s"} with both an Added time and a tracked Applied time`}>
      {durationText(avg)}
      <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.75 }}>
        ({stat.timed})
      </Typography>
    </span>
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

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        sx={{ justifyContent: "space-between", alignItems: { sm: "flex-end" } }}
      >
        <Stack spacing={0.5}>
          <Typography variant="subtitle1">Applied rows confirmed by mail</Typography>
          <Typography variant="body2" color="text.secondary">
            Of the rows with Status Applied, how many have a matching “applied” mail, and on average how long after a row
            was added its Status became Applied. Days are when the Status became Applied.
          </Typography>
        </Stack>
        <Box sx={{ textAlign: { sm: "right" } }}>
          <Typography variant="h4" component="p" sx={{ fontWeight: 700, color: GREEN, lineHeight: 1.1 }}>
            {loading ? "…" : percent(total.confirmed, total.applied)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {loading ? "" : `${total.confirmed} of ${total.applied} Applied rows`}
          </Typography>
        </Box>
      </Stack>

      {pending > 0 ? (
        <Typography variant="body2" color="text.secondary">
          Still reading {pending} applied mail{pending === 1 ? "" : "s"}; the numbers will rise as they are matched.
        </Typography>
      ) : null}

      <Box
        component="table"
        sx={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 13,
          "& th, & td": { py: 1, px: 1.25, borderBottom: 1, borderColor: "divider", textAlign: "left" },
          "& th": { color: "text.secondary", fontWeight: 600, fontSize: 12 },
          "& .num": { textAlign: "right", fontVariantNumeric: "tabular-nums", width: 110 },
          "& tfoot td": { fontWeight: 700, borderBottom: 0 },
        }}
      >
        <thead>
          <tr>
            <th>Day</th>
            <th className="num">Applied rows</th>
            <th className="num">Confirmed</th>
            <th className="num">No mail</th>
            <th className="num" style={{ width: 170 }}>Avg. added → Applied</th>
            <th style={{ width: "34%" }}>Confirmed share</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => {
            const share = day.applied === 0 ? 0 : day.confirmed / day.applied;
            return (
              <tr key={day.key}>
                <td>{day.label}</td>
                <td className="num">{day.applied}</td>
                <td className="num">{day.confirmed}</td>
                <td className="num">{day.applied - day.confirmed}</td>
                <td className="num">
                  <AverageCell stat={day} />
                </td>
                <td>
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                    <Box sx={{ flex: 1, height: 8, borderRadius: 4, bgcolor: "action.hover", overflow: "hidden" }}>
                      <Box sx={{ width: `${share * 100}%`, height: "100%", borderRadius: 4, bgcolor: GREEN }} />
                    </Box>
                    <Box component="span" sx={{ width: 40, textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                      {percent(day.confirmed, day.applied)}
                    </Box>
                  </Stack>
                </td>
              </tr>
            );
          })}
          {!loading && days.length === 0 ? (
            <tr>
              <td colSpan={6}>
                <Typography variant="body2" color="text.secondary">
                  No Applied rows yet.
                </Typography>
              </td>
            </tr>
          ) : null}
        </tbody>
        {days.length > 0 ? (
          <tfoot>
            <tr>
              <td>Total</td>
              <td className="num">{total.applied}</td>
              <td className="num">{total.confirmed}</td>
              <td className="num">{total.applied - total.confirmed}</td>
              <td className="num">
                <AverageCell stat={total} />
              </td>
              <td>
                <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {percent(total.confirmed, total.applied)}
                </Box>
              </td>
            </tr>
          </tfoot>
        ) : null}
      </Box>
    </Stack>
  );
}
