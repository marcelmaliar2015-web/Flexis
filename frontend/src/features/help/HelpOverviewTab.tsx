import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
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
import { ArticleIntro, GuideCards, HelpArticle, HelpSection } from "@/features/help/helpUi";
import type { HelpTabValue } from "@/features/help/helpTabs";
import { appPaths } from "@/shared/config/paths";

type HelpOverviewTabProps = {
  onOpenTab: (tab: HelpTabValue) => void;
};

export function HelpOverviewTab({ onOpenTab }: HelpOverviewTabProps) {
  return (
    <HelpArticle id="overview">
      <ArticleIntro title="How Flexis is organized">
          After sign-in the shell is a top bar, a left nav, and a scrolling content pane. Dashboard
          shows what needs you today. Job Application is where listings, sheets, interviews, resumes, and
          pricing live. Mail Check triages Gmail or Outlook for interview mail. Statistics, Automation,
          Usage, and Logs cover trends, schedules, AI cost, and history. Settings holds your account and
          the group&apos;s setup. This Help set is the product map and the how-to guides; Using Flexis walks
          through every screen. The landing page and Sign in are for
          visitors who are not signed in. Opening them while signed in returns you to Dashboard, or to
          the screen you were sent from.
        </ArticleIntro>
      <HelpSection title="These guides">
          <Typography variant="body2" color="textSecondary">
            Overview is this map. The other tabs are topic guides. Open one from the tab bar or from
            a row below.
          </Typography>
          <GuideCards onOpenTab={onOpenTab} />
        </HelpSection>
      <HelpSection title="Left nav">
          <Typography variant="body2" color="textSecondary">
            The left nav stays in view while content scrolls. It groups the screens under Workspace,
            Automate, and Insights, with Settings and Help at the bottom; pages you cannot access are
            hidden. Collapse it to icons with the control next to the logo. Open a row to go there.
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
                    Daily overview for the active group: Needs attention, today&apos;s KPIs (rows added,
                    Applied, waiting to apply, interviews, mail needing action, AI spend), the last 14
                    days, profile sheet status mix, automation status, earnings and AI spend, recent
                    activity, and connections.
                  </TableCell>
                  <TableCell align="left">
                    See what is blocked, what happened today, and what to do next. Listing counts stay
                    zero until Gmail can read profile workbooks.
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
                    Pipeline, Applications, Interviews, Profiles, Resume, Sources, Search, and
                    Financial. Gmail and default rates live on Settings (Job Application). Activity is
                    on Logs.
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
                    Need action, Pinned, Deleted, and Check (AI usage is on the Usage page, mail
                    statistics on Statistics → Mail Check). Mailboxes, model, label actions, and the
                    prompt live on Settings (Mail Check). Activity is on Logs.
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
                  <TableCell align="left">Statistics</TableCell>
                  <TableCell align="left">
                    Overview, Trends, Applications, Job fetch, and Mail Check tabs, with one profile
                    filter for the page.
                  </TableCell>
                  <TableCell align="left">
                    Follow applied, interviews, and price over time, mail confirmations, and job
                    fetch runs.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.statistics}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Automation</TableCell>
                  <TableCell align="left">
                    Sources (job fetch feeds, presets and engines), Pipelines (automatic Update and resumes), Mail
                    Check (auto check), and Status unlock. Everything runs on the server.
                  </TableCell>
                  <TableCell align="left">
                    Decide what Flexis does on its own and when, or run one now.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.automation}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Usage</TableCell>
                  <TableCell align="left">
                    AI requests and estimated cost per feature, purpose, model, key, and profile, with
                    daily limits and a request log.
                  </TableCell>
                  <TableCell align="left">
                    See what Mail Check, resumes, and the AI assistant cost, and how close each key is
                    to its daily limit.
                  </TableCell>
                  <TableCell align="left">
                    <Link component={RouterLink} to={appPaths.usage}>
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
                    Account is your name, display time zone, and password; Devices lists your Flexis Desktop
                    computers. API keys, AI assistant, Job Application (Gmail, default rates) and Mail Check
                    (mailboxes, auto check, model, label actions) belong to the active group.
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
        </HelpSection>
      <HelpSection title="Header">
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="Flexis brand and group switcher"
                secondary="Top of the left nav. The logo goes to Dashboard. When you are in more than one group, the group switcher sits under it."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Workspace clock"
                secondary="Right side of the top bar, before the bell. Live time and zone abbreviation. Click to open a popover with a large clock, searchable IANA zones, and quick chips (This device, UTC, common cities). Choosing a zone saves immediately and applies to every timestamp in Flexis. The same field is on Settings → Account."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Notifications (bell)"
                secondary="Far right of the top bar, after the clock. The badge counts unread items and turns red when something stops Flexis from working. It lists: interviews suggested from Scheduled mail, interviews whose time passed without an outcome, interviews starting within 24 hours, mail on Mail Check → Need action (same live list as the tab: once you relabel or delete what you handled, it drops out), Mail Check problems or a missing Mail Check AI key, AI keys at 80% or 100% of their daily limit, an expired jobright session or a failed feed run, a failed pipeline run, resume runs finished in the last 24 hours, Google not set up / not connected / rate limited, and Status columns that are unlocked. Each item opens the page that fixes it. Mark read or dismiss (x); an item comes back as unread only when it changes, for example a new day at the AI limit. The panel's settings mute whole kinds (red problems still show) and can turn on desktop alerts in this browser. Checked every minute."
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
                secondary="A bug icon at the start of the top bar actions, shown only while issues are recorded (also Issue log in the account menu). Badge is the count. A snackbar appears on each new error or warning. Open Issues for time, source, HTTP method, path, status, and full message. Copy all produces a pasteable log. The API also appends the same facts to .flexis/issue-log.jsonl."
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
                secondary="Top bar, after the Mail Check auto-check chip (shown while auto-check is on). A colored dot and how long ago sheets were refreshed. Green is under 3 minutes, amber under 10, red after that or on failure; it spins while a sync runs. Click for details and Refresh now. Auto refresh is every 5 minutes while this browser tab is visible."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Search"
                secondary="The search box in the top bar (Ctrl+K, or ⌘K on Mac) opens the Flexis Assistant on Search; Ctrl+J opens Ask AI. Using Flexis explains both."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Account menu"
                secondary="Initials avatar at the bottom of the left nav (in the top bar on narrow screens). Name, email, your role (Super Admin or your role in the active group), theme (Light, Dark, System), then Settings, Help, Issue log, and Sign out. Edit name, display time zone, and password on Settings → Account. The top bar clock also edits time zone."
              />
            </ListItem>
          </List>
        </HelpSection>
      <HelpSection title="Job Application tabs">
          <Typography variant="body2" color="textSecondary">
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
                  <TableCell align="left">Pipeline</TableCell>
                  <TableCell align="left">
                    Pipeline table. Each row pairs a profile with a source location. Update copies
                    listings, Update + generate also queues resumes, Forward archives the profile main
                    tab. Expand a row to generate resumes; a row click opens the pipeline entry.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("operations")}>
                      Pipeline
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Applications</TableCell>
                  <TableCell align="left">
                    Every profile sheet row with its ID, Status, when it was marked Applied, and whether
                    an applied or rejection mail matches it.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("operations")}>
                      Pipeline
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Interviews</TableCell>
                  <TableCell align="left">
                    Interviews with Not started, Finished, Not billed or Cancelled, suggestions from scheduled mail,
                    and interviews that need an outcome.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("operations")}>
                      Pipeline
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
                  <TableCell align="left">Sources</TableCell>
                  <TableCell align="left">
                    Source workbooks and their location tabs. Job fetching is set up on Automation → Sources.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("operations")}>
                      Pipeline
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Search</TableCell>
                  <TableCell align="left">
                    Ranked search across every profile sheet and the Drive search-base workbook. Job ID,
                    Profile, and Status are exact filters. Company Name, Position, Link, and JD use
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
                    Prices each pipeline row. Today is what was applied and interviewed since midnight. Main is the full profile
                    sheet. Edit rates on the row. Archived and Lifetime include Forward sheets.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("financial")}>
                      Financial
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Resume</TableCell>
                  <TableCell align="left">
                    Pick a generation method per profile: Generic (one prompt) or Two step generation
                    (step 1 prompt with {"{${JD}$}"} writes the career list, step 2 prompt gets{" "}
                    {"{${JD}$}"} and {"{${Career}$}"} and writes the resume). Also per profile: model
                    (cost-effective default), resume style with a live preview, and owner.
                    Generate from Pipeline: expand a pipeline row, tick listings, press Generate.
                    PDFs go to Flexis/Resumes in Drive, shared by link, and the link is written to
                    the Download column.
                  </TableCell>
                  <TableCell align="left">
                    <Button variant="text" onClick={() => onOpenTab("operations")}>
                      Pipeline
                    </Button>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </HelpSection>
      <HelpSection title="Roles">
          <Typography variant="body2">
            Everything in Flexis belongs to a group: profiles and sheets, AI keys, Google and Microsoft clients,
            mailboxes, automations, usage, and logs. You can be in several groups; when you are, a group switcher
            appears at the top of the left nav, and each browser tab can work in its own group. Your account, notifications, and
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
        </HelpSection>
      <HelpSection title="First run">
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
                secondary="On Job Application → Profiles and Job Application → Sources. Flexis makes a Google Sheet for each under Flexis / Job Application / Profiles or Sources, then shows that URL."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="4. Pair them on Pipeline"
                secondary="Add a pipeline row that pairs a profile with a source location, then Update to copy listings onto the profile main tab."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="5. Set Status and read price"
                secondary="On the named profile main tab, set Status to Applied. Today prices what was applied since midnight; Main prices the full sheet. Dashboard shows both. Logs records the actions."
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
            Catalog and Pipeline stay disabled until this signed-in user has connected Gmail.
            Financial, Logs, and Dashboard still open. Sheet counts stay zero until Gmail can read
            the profile workbook. Dashboard attention cards point at the next missing step.
          </Alert>
        </HelpSection>
    </HelpArticle>
  );
}
