import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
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
import { helpTabItems, type HelpTabValue } from "@/features/help/helpTabs";
import { appPaths } from "@/shared/config/paths";

type HelpOverviewTabProps = {
  onOpenTab: (tab: HelpTabValue) => void;
};

export function HelpOverviewTab({ onOpenTab }: HelpOverviewTabProps) {
  return (
    <Stack spacing={2}>
      <Stack spacing={0.5}>
        <Typography variant="h6" component="h2">
          How Flexis is organized
        </Typography>
        <Typography variant="body2" color="text.secondary">
          After sign-in the shell is a header, a left nav, and a scrolling content pane. Job
          Application is where listings, sheets, pricing, and Gmail live. Mail Check triages Gmail or
          Outlook for interview mail. Logs holds Job Application and Mail Check activity. Dashboard
          shows whether that workspace is healthy and producing counts. Settings holds your account.
          This Help set is the product map and the how-to guides. The landing page and Sign in are for
          visitors who are not signed in. Opening them while signed in returns you to Dashboard, or to
          the screen you were sent from.
        </Typography>
      </Stack>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            These guides
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Overview is this map. The other tabs are topic guides. Open one from the tab bar or from
            a row below.
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">Tab</TableCell>
                  <TableCell align="left">What it covers</TableCell>
                  <TableCell align="left">Open</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {helpTabItems
                  .filter((item) => item.value !== "overview")
                  .map((item) => (
                    <TableRow key={item.value}>
                      <TableCell align="left">{item.label}</TableCell>
                      <TableCell align="left">{item.summary}</TableCell>
                      <TableCell align="left">
                        <Button variant="text" onClick={() => onOpenTab(item.value)}>
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Left nav
          </Typography>
          <Typography variant="body2" color="text.secondary">
            The five product screens stay in view while content scrolls. Open a row to go there.
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">Screen</TableCell>
                  <TableCell align="left">What you get</TableCell>
                  <TableCell align="left">When to use it</TableCell>
                  <TableCell align="left">Open</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell align="left">Dashboard</TableCell>
                  <TableCell align="left">
                    Live status for the active group: platform health, Google Cloud client, Gmail,
                    catalog size, Today and Main price KPIs, main-sheet status mix, price by pipeline
                    (Today ranked), setup attention, and seven-day activity.
                  </TableCell>
                  <TableCell align="left">
                    See what is blocked, what the sheets currently count, and what to do next.
                    Listing counts stay zero until Gmail can read profile workbooks.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.dashboard}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Job Application</TableCell>
                  <TableCell align="left">
                    Operations pipeline, Profiles, Applications, Financial pricing, and Resume
                    generation. Gmail, rates defaults, profiles catalog, and sources live on
                    Settings. Activity is on Logs.
                  </TableCell>
                  <TableCell align="left">
                    Create sheets, pair a profile with a source location, copy listings, set Status,
                    and price Applied and Interview rows.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.jobApplication}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Mail Check</TableCell>
                  <TableCell align="left">
                    Need action, Inbox, and Check (AI usage is on the Usage page, mail statistics on Statistics → Mail Check). Mailbox connect, AI provider key, and model live
                    on Settings. Activity is on Logs.
                  </TableCell>
                  <TableCell align="left">
                    Connect Gmail or Outlook on Settings (Mail Check), then add an OpenAI or Claude key on Settings → API keys and assign it to Mail Check so Flexis
                    can label, pin, and trash job mail.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.mailCheck}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Logs</TableCell>
                  <TableCell align="left">
                    Tabs for Job Application and Mail Check activity. Both feeds are paged.
                  </TableCell>
                  <TableCell align="left">
                    Review pipeline, catalog, financial, Gmail, and mail triage history in one place.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.logs}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Settings</TableCell>
                  <TableCell align="left">
                    Account is your name, display time zone, and password. API keys, Job Application (Gmail,
                    rates, profiles, sources) and Mail Check (mailboxes, AI provider) belong to the active group.
                    Group is the group&apos;s name, time zone, and its Google Cloud and Microsoft clients. Members (group
                    Admins) sets roles and per-area access. Administration (Super Admin) manages every group, user,
                    and View as.
                  </TableCell>
                  <TableCell align="left">
                    Change your name, time zone, or password. Connect Gmail or mailboxes. Group Admins save OAuth
                    clients and manage members.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.settings}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Help</TableCell>
                  <TableCell align="left">This guide set.</TableCell>
                  <TableCell align="left">Learn the product, set up Google or Microsoft, or fix a problem.</TableCell>
                  <TableCell align="left">This page</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Header
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="Flexis brand"
                secondary="Left side of the app bar. Goes to Dashboard when you are signed in."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Workspace clock"
                secondary="Right side, before the account avatar. Live time and zone abbreviation. Click to open a popover with a large clock, searchable IANA zones, and quick chips (This device, UTC, common cities). Choosing a zone saves immediately and applies to every timestamp in Flexis. The same field is on Settings → Account."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Notifications (bell)"
                secondary="Right side of the header, first of the bell, Issues and the clock. The badge counts unread items and turns red when something stops Flexis from working. It lists: interviews suggested from Scheduled mail, interviews whose time passed without an outcome, interviews starting within 24 hours, mail on Mail Check → Need action (same live list as the tab: once you relabel or delete what you handled, it drops out), Mail Check problems or a missing Mail Check AI key, AI keys at 80% or 100% of their daily limit, an expired jobright session or failed fetch, a failed pipeline run, resume runs finished in the last 24 hours, Google not set up / not connected / rate limited, and Status columns that are unlocked. Each item opens the page that fixes it. Mark read or dismiss (x); an item comes back as unread only when it changes, for example a new day at the AI limit. Settings mutes whole kinds (red problems still show) and can turn on desktop alerts in this browser. Checked every minute."
              />
            </ListItem>

            <ListItem disableGutters>
              <ListItemText
                primary="Flexis Desktop (Windows app)"
                secondary="Download it from the card at the bottom of the left menu (or Settings → Devices); once a computer is signed in, the card shrinks to a Connected status. It shows a Windows notification when Mail Check labels a new mail Schedule or Availability (pick other labels in the app's Settings), keeps a list of them, and opens a mail in Flexis with one click. To sign in, enter this server's https address in the app; it shows a code, and you approve that code on the device sign-in page here (it never asks for your password). A device can only receive notifications; sign it out in Settings → Devices at any time. The app updates itself from this server when a new version is published: About shows whether it is a bug-fix, feature or major update, and critical (security) updates install right away."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Issues"
                secondary="Between the bell and the clock when signed in, and next to Sign in for visitors. Badge is the count. A snackbar appears on each new error or warning. Open Issues for time, source, HTTP method, path, status, and full message. Copy all produces a pasteable log. The API also appends the same facts to .flexis/issue-log.jsonl."
              />
            </ListItem>
           
            <ListItem disableGutters>
              <ListItemText
                primary="Connections"
                secondary="On the Dashboard (bottom, Connections), not in the header: your Google account (Sheets, Drive, Gmail), the Google Cloud and Microsoft clients, and every mailbox Mail Check reads, each with its state and a link to fix it."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Sheet refresh (Google sync)"
                secondary="Left side, beside the Flexis logo, after Mail Check auto status. Updated x mins ago plus a red, amber, or green lamp bar. Green is under 2 minutes, amber under 8, red after that or on failure. Lamps chase while a sync runs. Click to refresh sheets and Job Application configuration now. Auto refresh is every 3 minutes while this browser tab is visible."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Account menu"
                secondary="Initials avatar. Compact header with avatar, name, email, your role (Super Admin or your role in the active group) and the group name, then Settings, Help, and Sign out. Edit name, display time zone, and password on Settings → Account. The app bar clock also edits time zone."
              />
            </ListItem>
          </List>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Job Application tabs
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Open{" "}
            <Link component={RouterLink} to={appPaths.jobApplication}>
              Job Application
            </Link>
            . After a tab is opened it stays mounted so returning does not flash empty.
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">Tab</TableCell>
                  <TableCell align="left">What it does</TableCell>
                  <TableCell align="left">Guide</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell align="left">Operations</TableCell>
                  <TableCell align="left">
                    Pipeline table. Each row pairs a profile with a source location. Update copies
                    listings. Forward archives the profile main tab. A row click opens banned
                    companies and live matches.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("operations")}>
                      Operations
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Profiles</TableCell>
                  <TableCell align="left">
                    Profile name, source, sheet link, apply rate, and bonus rate. Row opens the
                    profile page with apply status, profile info, and banned companies.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("financial")}>
                      Financial
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Search</TableCell>
                  <TableCell align="left">
                    Ranked search across every profile main sheet and the Drive search-base workbook.
                    Profile and Status are dropdowns. Company Name, Position, Link, and JD use
                    similarity ranking with an ordered score.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.jobApplication}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Financial</TableCell>
                  <TableCell align="left">
                    Prices each pipeline row. Today is the last Update batch. Main is the full profile
                    sheet. Edit rates on the row. Archived and Lifetime include Forward sheets.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("financial")}>
                      Financial
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Statistics</TableCell>
                  <TableCell align="left">
                    Its own page in the left menu. Overview is today's Update batch and all-time
                    totals; Trends sums Applied, Interview and Price hourly through monthly;
                    Applications shows mail confirmation and timing; jobright shows fetch runs, jobs
                    added, why jobs were skipped, and how jobright listings were applied.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("financial")}>
                      Financial
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Resume generation</TableCell>
                  <TableCell align="left">
                    Pick a generation method per profile: Generic (one prompt) or Two step generation
                    (step 1 prompt with {"{${JD}$}"} writes the career list, step 2 prompt gets{" "}
                    {"{${JD}$}"} and {"{${Career}$}"} and writes the resume). Also per profile: model
                    (cost-effective default), resume style with a live preview, and owner.
                    Generate from Operations: expand a pipeline row, tick listings, press Generate.
                    PDFs go to Flexis/Resumes in Drive, shared by link, and the link is written to
                    the Download column.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("operations")}>
                      Operations
                    </Button>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            Roles
          </Typography>
          <Typography variant="body2">
            Everything in Flexis belongs to a group: profiles and sheets, AI keys, Google and Microsoft clients,
            mailboxes, automations, usage, and logs. You can be in several groups; when you are, a group switcher
            appears in the top bar, and each browser tab can work in its own group. Your account, notifications, and
            Flexis Desktop devices stay yours across groups.
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="Super Admin"
                secondary="Manages every group and user on Settings → Administration: create, rename, and delete empty groups; create accounts, reset passwords, deactivate, and put people in groups. View as opens the app as another (non Super Admin) person for up to one hour, with a banner to exit; every change made meanwhile is logged. A Super Admin is always an Admin of the Flexis group."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Admin (of a group)"
                secondary="Edit access to every area of the group, plus Settings → Members: add or remove members, change their role, set per-area access, and sign out their desktop devices. Saves the group's Google Cloud and Microsoft clients on Settings → Group. A group always keeps at least one Admin. Group Admins cannot use View as."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="User"
                secondary="Works with everything in the group: Job Application, Mail Check, Statistics, Automation, Usage, and Logs. Integrations (clients, AI keys, jobright session, group settings) is view only."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Viewer"
                secondary="Can look at every area except Integrations, but cannot change anything."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Per-area access"
                secondary="A group Admin can change single areas for a User or Viewer: Hidden removes the page from the menu, View shows a View only strip and refuses changes, Edit allows changes. Areas: Job Application, Mail Check, Statistics, Automation, Usage, Logs, Integrations."
              />
            </ListItem>
          </List>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            First run
          </Typography>
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="1. Admin saves the Google Cloud client"
                secondary="On Settings → Group, paste Client ID and Client secret. New groups use the Flexis group's clients until they save their own. Google setup has those Google Cloud steps."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="2. Each person connects Gmail"
                secondary="Settings, Job Application tab. Connect Gmail with a Google test user. Copy URL copies the consent URL for another browser."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="3. Create a profile and a source"
                secondary="On Job Application → Profiles. Flexis makes a Google Sheet for each under Flexis / Job Application / Profiles or Sources, then shows that URL."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="4. Pair them on Operations"
                secondary="Add a pipeline row that pairs a profile with a source location, then Update to copy listings onto the profile main tab."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="5. Set Status and read price"
                secondary="On the named profile main tab, set Status to Applied or Interview. Today prices the last Update batch; Main prices the full sheet. Dashboard shows both. Logs records the actions."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="6. Turn on Mail Check"
                secondary="Optional: a group Admin saves the Microsoft client on Settings (Group) for Outlook. Settings, Mail Check tab. Connect Gmail or Outlook. On Settings, API keys tab, add an OpenAI or Claude key and assign it to Mail Check, then pick a model on the Mail Check tab."
              />
            </ListItem>
          </List>
          <Alert severity="info">
            Catalog and Operations stay disabled until this signed-in user has connected Gmail.
            Financial, Logs, and Dashboard still open. Sheet counts stay zero until Gmail can read
            the profile workbook. Dashboard attention cards point at the next missing step.
          </Alert>
        </Stack>
      </Panel>
    </Stack>
  );
}
