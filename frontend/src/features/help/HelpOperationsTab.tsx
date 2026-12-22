import Alert from "@mui/material/Alert";
import Link from "@mui/material/Link";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router-dom";
import { Panel } from "@/features/help/helpUi";
import { appPaths } from "@/shared/config/paths";

export function HelpOperationsTab() {
  return (
    <Stack spacing={2}>
      <Stack spacing={0.5}>
        <Typography variant="h6" component="h2">
          Operations
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Operations is the pipeline. Each row pairs one profile workbook with one source location
          tab. Update copies listings onto the profile main tab after the last filled row. Forward archives that tab as a
          numbered log and opens a new empty main tab.
        </Typography>
      </Stack>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Pipeline table
          </Typography>
          <Typography variant="body2">
            Open{" "}
            <Link component={RouterLink} to={appPaths.jobApplication}>
              Job Application
            </Link>
            , Operations. Columns are Profile and Source (source title · location). The same profile
            and source location cannot be added twice.
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText primary="New" secondary="Choose a profile and a source location. Gmail must be connected. At least one profile and one source location must exist." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Update All" secondary="Runs Update on every pipeline row. Copies new listings from each paired source location onto that profile main tab." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Forward All" secondary="Runs Forward once per distinct profile, even if several rows share that profile." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Delete All" secondary="Removes every pipeline pairing for this account. Listings already on profile sheets stay." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Row click" secondary="Opens the pipeline entry page for that pairing." />
            </ListItem>
          </List>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Pipeline entry
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText primary="Update" secondary="Copies Company Name, Position, Link, and JD from the source location onto the named profile main tab, written right after the last filled listing row. Removes blank rows between filled listings first. Skips rows already on that tab (same company, position, and link). Skips banned companies. Result counts added, skipped, and banned. Appended listing keys are stored so Financial and Statistics Today use that last Update batch. Then locks rows that are no longer in the source so invited editors cannot edit them; Status and Issue stay editable only on rows still present in the source." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Forward" secondary="Renames the current main tab to the next unused positive integer (1, 2, 3, …) and creates a new empty main tab with the original profile name. Numbered tabs are locked logs. On the main tab, Update copies each job's Added time from the source into column H; shared editors can change Status for 24 hours after Added, then it locks (checked every 10 minutes). Issue stays editable. Everything else is editable only by the owner account. Update always writes to the named main tab, never a numbered tab." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Delete" secondary="Removes this pairing only. The Google Sheets stay." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Profile info" secondary="Edit the paired profile's Profile tab fields on the pipeline entry page." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Banned companies" secondary="Per profile. Update will not copy a listing whose company matches a ban. The page lists live matches on the profile main tab and sets Status to Banned on those rows, refreshed on the Google workspace sync interval (3 minutes)." />
            </ListItem>
          </List>
          <Alert severity="info">
            folds case and punctuation, strips legal suffixes and generic words like Solutions or
            Group, and matches when any normalized key overlaps. Duplicate bans that match an existing
            name are rejected.
          </Alert>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Profiles, sources, locations
          </Typography>
          <Typography variant="body2">
            Job Application → Profiles holds profiles and profile info. Job Application → Sources holds sources and their location tabs.
            Settings (Job Application) keeps Gmail and default rates. Creating a profile or source
            creates a Google Sheet and then shows that URL.
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText primary="Profile" secondary="Main tab name is the profile title. Columns: Company Name, Position, Link, JD, Salary range, Download, Status, Issue, Added, Applied after posting, ID. ID is the permanent job ID (for example FX-00123) Flexis gives a row once it has both a Link and a resume in Download; search for it on Job Application → Search. Status is Applied, Interview, Banned, Invalid, Expired, or Other, each with its own color." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Interviews" secondary="Job Application → Interviews lists every interview with its status: Not started, Finished or Cancelled. When Mail Check labels a mail Scheduled, it appears there as a suggestion with the company, role and time read from the mail and the application it most likely belongs to; Review & add turns it into an interview, Dismiss hides it. Once an interview's time (plus its length) has passed and it is still Not started, Flexis asks whether it finished or was cancelled. Only Finished interviews count on Financial and invoices, at the profile's Bonus rate. Duplicates are removed: the same application (same row, or the same company with a similar or unknown job title) at the same time is kept once, extra mails about it are marked handled, and only the newest mail per application stays as a suggestion. When a mail gives a new time for an upcoming interview you already have, it offers Update that interview or Add as another round. When a Rejected mail matches an interview's application (same company, similar or unknown role, received after the interview was added), the interview shows Rejected with the mail's date; if it is still Not started it appears under Needs your attention with Cancel interview or Keep interview." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Rejections"
                secondary="Mail Check reads the company and role from mails it labels Rejected and ties each to its application the same way as applied mails (company, then role, Applied rows first). Mail that Mail Check already moved to the trash counts too. Job Application → Applications then shows Rejected in the Status column, in red (hover for the mail's date and what your sheet says; click to read the mail). Only the table shows it; your Google sheet is not changed. The Rejected view lists only those rows."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Source" secondary="First location tab is US. Further tabs are locations. Source tabs have Company Name, Position, Link, JD, and Added. Added is when the row arrived: rows written by Flexis get the exact time, rows pasted by hand get the time Flexis first saw them (opening the Sources tab or running Update). No Status column." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Locations" secondary="Rename or add tabs on the source workbook. A source must keep at least one location. Duplicate location names are rejected." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="jobright.ai fetch engine" secondary="Two places. Job Application → Sources: paste your jobright browser session once and set the filters (which jobs count). Automation → Sources: the schedule, Fetch now, target source and location tab, new jobs per fetch, feed order, fetch history, live progress and the list of recent fetches. Each run reads your jobright Recommended jobs (they follow the filter active on jobright), skips jobs already in the tab, and adds the rest at the bottom with Company Name, Position, the company apply link, a JD built from jobright's job details, and Added. Existing rows are never replaced. When the session expires the card says so and nothing is written." />
            </ListItem>
              <ListItem disableGutters>
              <ListItemText primary="Automation" secondary="Automation in the left bar holds every schedule, in three tabs. Sources: when, where and how jobright fetches new jobs, with progress and recent fetches. Pipelines: per pipeline row, turn on Automatic, pick how often, and choose Update + generate resumes or Update only; each run copies new source rows onto the profile main tab and queues resumes for rows without one (locked rows and earlier failures are skipped, at most 200 per profile per run). Run now runs one row immediately. Mail Check: the auto check switch. Everything runs on the server. On Operations, Update + Generate does the same as a pipeline run, on demand." />
            </ListItem>
          </List>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Sheet lock
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">Who</TableCell>
                  <TableCell align="left">Named profile main tab</TableCell>
                  <TableCell align="left">Numbered log tabs and source tabs</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell align="left">Connected Google owner</TableCell>
                  <TableCell align="left">Every cell</TableCell>
                  <TableCell align="left">Every cell</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Invited editors</TableCell>
                  <TableCell align="left">Status and Issue only</TableCell>
                  <TableCell align="left">Owner only</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="body2" color="text.secondary">
            Tabs use a fixed 21 pixel row height, black body text, and wrap. The header stays navy
            with light text. Update and Forward reapply this lock.
          </Typography>
        </Stack>
      </Panel>
    </Stack>
  );
}
