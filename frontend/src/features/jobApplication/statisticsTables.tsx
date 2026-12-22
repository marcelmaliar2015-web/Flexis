import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { formatCount, formatPrice } from "@/features/jobApplication/financialUi";
import type { StatisticsPeriodRow } from "@/features/jobApplication/statisticsPeriod";
import type { JobStatisticsProfile } from "@/shared/types/jobApplication";

export function StatisticsTodayTable({ profiles }: { profiles: JobStatisticsProfile[] }) {
  return (
    <TableContainer>
      <Table size="small">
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
            <TableRow>
              <TableCell colSpan={8} align="left">
                <Typography variant="body2" color="text.secondary">
                  Add pipeline rows on Operations and run Update to track today.
                </Typography>
              </TableCell>
            </TableRow>
          ) : (
            profiles.map((profile) => (
              <TableRow key={profile.profileId} hover sx={{ "& td": { fontVariantNumeric: "tabular-nums" } }}>
                <TableCell align="left">{profile.profileTitle}</TableCell>
                <TableCell align="right">{formatCount(profile.todayReady)}</TableCell>
                <TableCell align="right">{formatCount(profile.todayNotReady)}</TableCell>
                <TableCell align="right">{formatCount(profile.todayApplied)}</TableCell>
                <TableCell align="right">{formatCount(profile.todayInterviews)}</TableCell>
                <TableCell align="right">{formatCount(profile.todayUnapplied)}</TableCell>
                <TableCell align="right">{formatCount(profile.todayTotal)}</TableCell>
                <TableCell align="right">{formatPrice(profile.todayPrice)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export function StatisticsPeriodTable({ rows }: { rows: StatisticsPeriodRow[] }) {
  return (
    <TableContainer>
      <Table size="small">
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
            <TableRow>
              <TableCell colSpan={6} align="left">
                <Typography variant="body2" color="text.secondary">
                  No captured points in this range yet.
                </Typography>
              </TableCell>
            </TableRow>
          ) : (
            [...rows].reverse().map((row) => (
              <TableRow key={row.key} hover sx={{ "& td": { fontVariantNumeric: "tabular-nums" } }}>
                <TableCell align="left">{row.label}</TableCell>
                <TableCell align="right">{formatCount(row.applied)}</TableCell>
                <TableCell align="right">{formatCount(row.interviews)}</TableCell>
                <TableCell align="right">{formatCount(row.unapplied)}</TableCell>
                <TableCell align="right">{formatCount(row.total)}</TableCell>
                <TableCell align="right">{formatPrice(row.price)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
