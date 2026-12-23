import Alert from "@mui/material/Alert";
import Link from "@mui/material/Link";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router-dom";
import { ArticleIntro, HelpArticle, HelpSection } from "@/features/help/helpUi";
import { appPaths } from "@/shared/config/paths";

export function HelpOperationsTab() {
  return (
    <HelpArticle id="operations">
      <ArticleIntro title="Pipeline">
          The Pipeline tab lists your pipelines. Each row pairs one profile workbook with one source location
          tab. Update copies listings onto the profile main tab after the last filled row. Forward archives that tab as a
          numbered log and opens a new empty main tab.
        </ArticleIntro>
      <HelpSection title="Pipeline table">
          <Typography variant="body2">
            Open{" "}
            <Link component={RouterLink} to={appPaths.jobApplication}>
              Job Application
            </Link>
            , Pipeline. Columns are Profile, Source (source title · location), Total rows, Generated, and
            To generate. The same profile and source location cannot be added twice.
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText primary="New pipeline" secondary="Choose a profile and a source location. Gmail must be connected. At least one profile and one source location must exist." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Update all" secondary="Runs Update on every pipeline row. Copies new listings from each paired source location onto that profile main tab." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Update + generate" secondary="Update, then queue resumes for rows without one, the same as an automatic pipeline run. Also in each row's menu for a single pipeline." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Forward all" secondary="Runs Forward once per distinct profile, even if several rows share that profile." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Delete all" secondary="Removes every pipeline pairing for this group. Listings already on profile sheets stay." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Expand a row" secondary="Lists the row's listings. Tick listings and press Generate to create resumes; the PDF link is written to the Download column." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Row click" secondary="Opens the pipeline entry page for that pairing." />
            </ListItem>
          </List>
        </HelpSection>
      <HelpSection title="Pipeline entry">
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText primary="Update" secondary="Copies Company Name, Position, Link, and JD from the source location onto the named profile main tab, written right after the last filled listing row. Removes blank rows between filled listings first. Skips rows already on that tab (same company, position, and link). Skips banned companies. Result counts added, skipped, and banned. Appended listing keys are stored so Financial and Statistics show how many rows today's Update added. Then locks rows that are no longer in the source so invited editors cannot edit them; Status and Issue stay editable only on rows still present in the source." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Forward" secondary="Renames the current main tab to the next unused positive integer (1, 2, 3, …) and creates a new empty main tab with the original profile name. Numbered tabs are locked logs. On the main tab, Update copies each job's Added time from the source into the Added column; shared editors can change Status for 24 hours after Added, then it locks (checked every 10 minutes). Issue stays editable. Everything else is editable only by the owner account. Update always writes to the named main tab, never a numbered tab." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Delete" secondary="Removes this pairing only. The Google Sheets stay." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Profile info" secondary="Edit the paired profile's Profile tab fields on the pipeline entry page." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Banned companies" secondary="Per profile. Update will not copy a listing whose company matches a ban. The page lists live matches on the profile main tab and sets Status to Banned on those rows, refreshed on the Google workspace sync interval (5 minutes)." />
            </ListItem>
          </List>
          <Alert severity="info">
            Company matching folds case and punctuation, strips legal suffixes and generic words like Solutions or
            Group, and matches when any normalized key overlaps. Duplicate bans that match an existing
            name are rejected.
          </Alert>
        </HelpSection>
      <HelpSection title="Profiles, sources, locations">
          <Typography variant="body2">
            Job Application → Profiles holds profiles and profile info. Job Application → Sources holds sources and their location tabs.
            Settings (Job Application) keeps Gmail and default rates. Creating a profile or source
            creates a Google Sheet and then shows that URL.
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText primary="Profile" secondary="Main tab name is the profile title. Columns: Company Name, Position, Link, JD, Salary range, Download, Status, Issue, Added, Since added, ID. Since added shows, for applied rows, how long after Added the Status became Applied (for example Applied after 3 h 10 min); for other rows, the time passed since the link was added. Updated every 5 minutes. ID is the permanent job ID (for example FX-00123) Flexis gives a row once it has both a Link and a resume in Download; search for it on Job Application → Search. Status is Applied, Interview, Banned, Invalid, Expired, or Other, each with its own color." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Interviews" secondary="Job Application → Interviews lists every interview with its status: Not started, Finished, Finished, not billed (it took place but Financial doesn't count it) or Cancelled. When Mail Check labels a mail Scheduled, it appears there as a suggestion with the company, role and time read from the mail and the application it most likely belongs to; Review & add turns it into an interview, Dismiss hides it. Once an interview's time (plus its length) has passed and it is still Not started, Flexis asks whether it finished (billed or not) or was cancelled. Only Finished interviews count on Financial and invoices, at the profile's Bonus rate. Duplicates are removed: the same application (same row, or the same company with a similar or unknown job title) at the same time is kept once, extra mails about it are marked handled, and only the newest mail per application stays as a suggestion. When a mail gives a new time for an upcoming interview you already have, it offers Update that interview or Add as another round. When a Rejected mail matches an interview's application (same company, similar or unknown role, received after the interview was added), the interview shows Rejected with the mail's date; if it is still Not started it appears under Needs your attention with Cancel interview or Keep interview." />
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
              <ListItemText primary="Job fetch (Automation → Sources)" secondary="Everything about fetching new jobs is on Automation → Sources. A feed fills one source tab: it has a search preset, an ordered list of engines, new jobs per run (with optional catch-up), a schedule and an on/off switch; one feed per tab. Engines run top to bottom, each adds up to its own limit, and the feed stops at its total. A job found by several engines is added once, and jobs already in the tab or added before by the feed (fetch history) are skipped. Run now writes to the sheet; Preview runs the same checks and only lists sample jobs, writing nothing. New rows go at the bottom with Company Name, Position, the apply link, a JD with the job facts, and Added; existing rows are never replaced." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Search presets" secondary="Named filter packages a feed uses: posted within, remote only, locations (with accept worldwide and accept no location), English only, title and JD words, visa, citizenship and clearance rules, one job per company, and fetch history. Two built-in presets, United States · Remote and Latin America · Remote (English), are fully editable and deletable; you can duplicate any preset or create your own. A preset used by a feed cannot be deleted until the feed picks another. Locations apply to Himalayas, Greenhouse, Lever and Ashby; the jobright engine follows your jobright filter, and Sort only affects jobright." />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText primary="Engines and company directory" secondary="jobright.ai reads your Recommended feed with your browser session (paste it once under Engines and connections; it is stored encrypted and never shown; only one feed can use jobright). Himalayas is a public remote-job API with optional search terms. Greenhouse, Lever and Ashby read company career boards from the company directory: Discover from my sheets finds boards in the job links you already have, Add company board takes a board URL, and each board can be turned off or removed. Boards that are not found three runs in a row turn themselves off." />
            </ListItem>
              <ListItem disableGutters>
              <ListItemText primary="Automation" secondary="Automation in the left bar holds every schedule, in four tabs. Sources: job fetch feeds, search presets, engines and connections, the company directory, live progress and run history. Pipelines: per pipeline row, turn on Automatic, pick how often, and choose Update + generate resumes or Update only; each run copies new source rows onto the profile main tab and queues resumes for rows without one (locked rows and earlier failures are skipped, at most 200 per profile per run). Run now runs one row immediately. Mail Check: the auto check switch. Status unlock: open Status again on chosen rows for a set time (one profile's row numbers, rows Added between two times, or all rows, for 30 minutes up to 7 days); Flexis locks them again on its own. Everything runs on the server. On Pipeline, Update + generate does the same as a pipeline run, on demand." />
            </ListItem>
          </List>
        </HelpSection>
      <HelpSection title="Sheet lock">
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
          <Typography variant="body2" color="textSecondary">
            Tabs use a fixed 21 pixel row height, black body text, and wrap. The header stays navy
            with light text. Update and Forward reapply this lock.
          </Typography>
        </HelpSection>
    </HelpArticle>
  );
}
