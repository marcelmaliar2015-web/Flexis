import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import Box from "@mui/material/Box";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { formatCount, formatPrice } from "@/features/jobApplication/financialUi";
import type { StatisticsPeriodRow } from "@/features/jobApplication/statisticsPeriod";
import type { JobStatisticsProfile } from "@/shared/types/jobApplication";
import { CalendarRange, Rows3 } from "lucide-react";
import { EmptyState, NumericCell, PrimaryCell, TableEmptyRow } from "@/ui/page";

/** Tables live inside a card on the Statistics page: horizontal scroll on phones, no extra frame. */
const scrollSx = { overflowX: "auto", mx: { xs: -1, sm: 0 } } as const;

export function StatisticsTodayTable({ profiles }: { profiles: JobStatisticsProfile[] }) {
  return (
    <Box sx={scrollSx}>
      <Table size="small" sx={{ minWidth: 760 }}>
        <TableHead>
          <TableRow>
            <TableCell align="left">Profile</TableCell>
            <TableCell align="right">Ready</TableCell>
            <TableCell align="right">Not ready</TableCell>
            <TableCell align="right">Applied</TableCell>
            <TableCell align="right">Interviews</TableCell>
            <TableCell align="right">Unapplied</TableCell>
            <TableCell align="right">Listings</TableCell>
            <TableCell align="right">Price</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {profiles.length === 0 ? (
            <TableEmptyRow colSpan={8}>
              <EmptyState compact animated={false} icon={Rows3} title="Nothing tracked today" description="Add pipeline rows on Job Application → Pipeline and run Update to track today." />
            </TableEmptyRow>
          ) : (
            profiles.map((profile) => (
              <TableRow key={profile.profileId} hover>
                <PrimaryCell sx={{ maxWidth: 240 }} title={profile.profileTitle}>{profile.profileTitle}</PrimaryCell>
                <NumericCell>{formatCount(profile.todayReady)}</NumericCell>
                <NumericCell>{formatCount(profile.todayNotReady)}</NumericCell>
                <NumericCell>{formatCount(profile.todayApplied)}</NumericCell>
                <NumericCell>{formatCount(profile.todayInterviews)}</NumericCell>
                <NumericCell>{formatCount(profile.todayUnapplied)}</NumericCell>
                <NumericCell>{formatCount(profile.todayTotal)}</NumericCell>
                <NumericCell sx={{ fontWeight: 600 }}>{formatPrice(profile.todayPrice)}</NumericCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Box>
  );
}

export function StatisticsPeriodTable({ rows }: { rows: StatisticsPeriodRow[] }) {
  return (
    <Box sx={scrollSx}>
      <Table size="small" sx={{ minWidth: 560 }}>
        <TableHead>
          <TableRow>
            <TableCell align="left">Period</TableCell>
            <TableCell align="right">Applied</TableCell>
            <TableCell align="right">Interviews</TableCell>
            <TableCell align="right">Unapplied</TableCell>
            <TableCell align="right">Listings</TableCell>
            <TableCell align="right">Price</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.length === 0 ? (
            <TableEmptyRow colSpan={6}>
              <EmptyState compact animated={false} icon={CalendarRange} title="No data in this range" description="No captured points in this range yet." />
            </TableEmptyRow>
          ) : (
            [...rows].reverse().map((row) => (
              <TableRow key={row.key} hover>
                <TableCell align="left" sx={{ fontWeight: 600, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{row.label}</TableCell>
                <NumericCell>{formatCount(row.applied)}</NumericCell>
                <NumericCell>{formatCount(row.interviews)}</NumericCell>
                <NumericCell>{formatCount(row.unapplied)}</NumericCell>
                <NumericCell>{formatCount(row.total)}</NumericCell>
                <NumericCell sx={{ fontWeight: 600 }}>{formatPrice(row.price)}</NumericCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Box>
  );
}
