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
import { ArticleIntro, HelpArticle, HelpSection, HelpSubheading } from "@/features/help/helpUi";
import type { HelpTabValue } from "@/features/help/helpTabs";
import { appPaths } from "@/shared/config/paths";

type HelpUsingTabProps = {
  onOpenTab: (tab: HelpTabValue) => void;
};

export function HelpUsingTab({ onOpenTab }: HelpUsingTabProps) {
  return (
    <HelpArticle id="using">
      <ArticleIntro title="Using Flexis">
        A practical tour of every screen for day-to-day work: what each one is for, what to look at, and
        which button to press. Setup steps live in the Google and Microsoft guides; sheet rules live in
        Pipeline and Financial.
      </ArticleIntro>
      <HelpSection title="A typical day">
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="1. Start on Dashboard"
              secondary="Needs attention lists what is blocked, most severe first, each with one button that fixes it. When nothing is wrong it shows All clear."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="2. Answer the mail that needs you"
              secondary="Mail Check → Need action holds interview requests, assessments, codes, and forms to fill out or sign. Open a mail, act on it, then relabel or delete it so it leaves the list."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="3. Get new listings and resumes"
              secondary="Automation does this on a schedule. To run it now, use Update + generate on Job Application → Pipeline."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="4. Apply and set Status"
              secondary="Apply from the profile sheet and set Status to Applied while the row is still unlocked (24 hours after Added)."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="5. Keep interviews current"
              secondary="Job Application → Interviews: add suggested interviews from scheduled mail, and mark past ones Finished, Finished not billed, or Cancelled."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="6. Check progress"
              secondary="Statistics for trends, Financial for the open invoice, Usage for what AI cost."
            />
          </ListItem>
        </List>
      </HelpSection>
      <HelpSection title="Dashboard">
        <Typography variant="body2">
          Open{" "}
          <Link component={RouterLink} to={appPaths.dashboard}>
            Dashboard
          </Link>
          . It reads top to bottom in order of urgency, and every block links to the page with the full detail.
          Numbers update on their own; Refresh reloads them now.
        </Typography>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="Needs attention"
              secondary="Only things you must act on: setup gaps, Google not connected, mail waiting, an expired jobright session, failed runs or resumes, and confirmation mails for rows not marked Applied."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="At a glance"
              secondary="Rows added and Applied today (compared with yesterday), Waiting to apply (rows with a resume and a blank Status), Interviews, Mail needing action, and AI spend today. Click a tile to open its page."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Progress"
              secondary="Last 14 days of rows added and applied, and Profile sheets: the Status mix on the main sheets and how many Applied rows a mail confirmed."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Operations"
              secondary="Automation status, Mail that needs you, Earnings and AI spend, Recent activity, and Connections (Google account, OAuth clients, and every mailbox, each with its state and a link to fix it)."
            />
          </ListItem>
        </List>
      </HelpSection>
      <HelpSection title="Job Application">
        <Typography variant="body2">
          Open{" "}
          <Link component={RouterLink} to={appPaths.jobApplication}>
            Job Application
          </Link>
          . Each tab keeps its place in the address, so a link or a reload returns to the same tab.
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">Tab</TableCell>
                <TableCell align="left">Use it to</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell align="left">Pipeline</TableCell>
                <TableCell align="left">
                  Copy listings from a source tab onto a profile sheet. Update all, Update + generate, Forward all,
                  and New pipeline sit above the table. Expand a row to tick listings and Generate resumes; click a
                  row to open its pipeline entry (profile info and banned companies).
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Applications</TableCell>
                <TableCell align="left">
                  Every row on your profile sheets with its job ID, Status, when it was marked Applied, and whether
                  an applied mail confirmed it. Views: All rows, Applied, Confirmed, Applied no mail, Mail not
                  marked Applied, Rejected, and Mails with no row.
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Interviews</TableCell>
                <TableCell align="left">
                  Add interviews suggested from scheduled mail or by hand, and say how past ones went. Only
                  Finished interviews are paid on Financial; Finished, not billed ones are not.
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Profiles</TableCell>
                <TableCell align="left">
                  Create profiles (each is a Google Sheet). Open one for rates, apply status, profile info, and
                  banned companies.
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Resume</TableCell>
                <TableCell align="left">
                  Per profile: generation method (Generic or Two step), model, resume style with a live preview,
                  and owner.
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Sources</TableCell>
                <TableCell align="left">
                  Source sheets and their location tabs. Job fetching is set up on Automation → Sources.
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Search</TableCell>
                <TableCell align="left">
                  Full listing search: Job ID, Profile, and Status are exact; Company, Position, Link, and JD are
                  ranked by similarity. For a quick lookup, use the floating Search instead.
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Financial</TableCell>
                <TableCell align="left">
                  The open invoice and Pay, rates per pipeline row, Today, Main, Archived, and Lifetime totals, and
                  the Performance chart.
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
        <Stack direction="row" spacing={1}>
          <Button variant="text" onClick={() => onOpenTab("operations")}>
            Pipeline guide
          </Button>
          <Button variant="text" onClick={() => onOpenTab("financial")}>
            Financial guide
          </Button>
        </Stack>
      </HelpSection>
      <HelpSection title="Mail Check">
        <Typography variant="body2">
          Open{" "}
          <Link component={RouterLink} to={appPaths.mailCheck}>
            Mail Check
          </Link>
          . The chip in the page header says whether auto-check is on. Mailboxes, the AI model, label actions,
          and the classifier prompt are on Settings → Mail Check.
        </Typography>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="Need action"
              secondary="Mail you should answer, with a count on the tab. Requests to fill out, sign, upload, or send a form or document land here too, even inside a status update or HR message."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Pinned" secondary="Mail Flexis pinned, filterable by label." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Deleted" secondary="What is in the mailbox trash now. Open a mail and use Restore from trash to bring it back." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Check" secondary="Check all catches up every unprocessed mail now, with live progress. You do not need it while auto-check is on." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Mail reader"
              secondary="Click any mail to read it in Flexis. Pin or unpin, mark read or unread, delete, and change its label. Application, assessment, coding and AI interview mails also show the job they are about."
            />
          </ListItem>
        </List>
        <Button variant="text" onClick={() => onOpenTab("mailCheck")} sx={{ justifySelf: "start" }}>
          Mail Check guide
        </Button>
      </HelpSection>
      <HelpSection title="Statistics">
        <Typography variant="body2">
          Open{" "}
          <Link component={RouterLink} to={appPaths.statistics}>
            Statistics
          </Link>
          . One Profile filter and one Refresh button apply to every tab.
        </Typography>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText primary="Overview" secondary="Today since midnight (rows added by today's Update, ready, applied, interviews, price) and all-time totals." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Trends" secondary="Applied, interviews, and price hourly, daily, weekly, or monthly, with a period table." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Applications" secondary="Which Applied rows a mail confirmed, and how long rows took from Added to Applied." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Job fetch" secondary="Feed runs (with the feed name), jobs added over time, what happened to the jobs read, and run outcomes. Previews are not counted." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Mail Check" secondary="Mail labels over time and by mailbox." />
          </ListItem>
        </List>
      </HelpSection>
      <HelpSection title="Automation">
        <Typography variant="body2">
          Open{" "}
          <Link component={RouterLink} to={appPaths.automation}>
            Automation
          </Link>
          . Everything here runs on the server, so it keeps going when your browser is closed.
        </Typography>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText primary="Sources" secondary="Job fetch feeds (target tab, search preset, ordered engines, new jobs per run, schedule), Run now and Preview, live progress per engine, search presets, engines and connections (jobright session, company directory), and run history." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Pipelines"
              secondary="Per pipeline row: turn on Automatic, pick how often, and choose Update + generate resumes or Update only. Run now runs one row immediately."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Mail Check" secondary="The auto-check switch and the last background check." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Status unlock"
              secondary="Status normally locks 24 hours after a row's Added time. Unlock chosen rows for a while, for example to fix older statuses; Flexis locks them again on its own when the time is up."
            />
          </ListItem>
        </List>
      </HelpSection>
      <HelpSection title="Search and Ask AI">
        <Typography variant="body2">
          The Flexis Assistant is the round button at the bottom right of every page (shown when you can view
          Job Application). The search box in the top bar opens it too.
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">Keys</TableCell>
                <TableCell align="left">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell align="left">Ctrl+K (⌘K on Mac)</TableCell>
                <TableCell align="left">Open Search</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Ctrl+J (⌘J on Mac)</TableCell>
                <TableCell align="left">Open Ask AI</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">↑ ↓ and Enter</TableCell>
                <TableCell align="left">Move through search results and open the job posting</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Esc</TableCell>
                <TableCell align="left">Close the panel</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
        <HelpSubheading>Search</HelpSubheading>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="Find a job fast"
              secondary="Type a company, position, job ID (FX-00123), or link. Filter by Profile, Status (including Not applied), or Source (Profiles, Archives, Search base). No AI is used."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Job cards"
              secondary="Open posting, Resume, Open in sheet, and Copy ID. Recent searches and recently viewed jobs are kept in this browser."
            />
          </ListItem>
        </List>
        <HelpSubheading>Ask AI</HelpSubheading>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="Ask in plain words"
              secondary="For example: Did I already apply to Acme? How many jobs did I apply to this week? Show the resume I used for FX-00412."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Reading an answer"
              secondary="Your question moves to the top and the answer appears right under it. The panel never scrolls by itself while the answer is written, so you read the explanation first. Jump to latest takes you to the end."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Job cards in answers"
              secondary="The first 3 matching jobs show; Show all opens the rest and Show fewer folds them again. Open in Search shows the same list in Search. Copy answer and Retry sit under each answer; Stop ends one early."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="No saved history"
              secondary="The chat lives in this browser tab only. Closing the panel keeps it; reloading the page or New chat clears it."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Privacy and limits"
              secondary="Only job fields (company, role, status, profile, dates, a short description) are sent to the AI, never mail content or contacts. Answers can be wrong, so check the job cards. A group may set a daily question limit per member."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Turning it on"
              secondary="Settings → AI assistant: turn on Ask AI, pick the AI key and model, answer style, max results per answer, and daily questions per member. Test assistant runs a sample question and shows latency and cost."
            />
          </ListItem>
        </List>
      </HelpSection>
      <HelpSection title="Notifications">
        <Typography variant="body2">
          The bell in the top bar collects everything worth acting on: interview suggestions and reminders,
          Need action mail, Mail Check or AI key problems, the jobright session and failed feed runs, pipeline and resume runs, Google
          connection, and unlocked Status columns. The badge turns red when something stops Flexis from working.
        </Typography>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText primary="Act" secondary="Click an item to open the page that fixes it. Mark it read or dismiss it; it comes back only when it changes." />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Tune"
              secondary="The panel's settings mute whole kinds (red problems still show) and can turn on desktop alerts in this browser. For alerts when Flexis is closed, use Flexis Desktop."
            />
          </ListItem>
        </List>
      </HelpSection>
      <HelpSection title="Usage (AI usage and cost)">
        <Typography variant="body2">
          Open{" "}
          <Link component={RouterLink} to={appPaths.usage}>
            Usage
          </Link>{" "}
          under Insights. It counts every AI request Flexis sends with the group&apos;s API keys (Mail Check,
          Resume generation, and the AI assistant): tokens, requests, and the estimated cost at list prices.
          Your provider&apos;s invoice is the final word. Google, Microsoft, and job fetch engine calls are not metered.
        </Typography>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="Filters"
              secondary="Period (Today through All time), API key, Used for, Model, and Profile. They apply to every tab."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Overview"
              secondary="Today, This month, the selected period, and All time; cost over time stacked by feature (Auto, Hourly, Daily, Monthly); By feature, Top purposes, and API keys today."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Mail Check and Resume generation"
              secondary="The same figures for one feature, By purpose, By model or By profile, and Efficiency (average cost and tokens per request, per active day)."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Breakdown"
              secondary="A full table by purpose, model, API key, or profile with each one's share of cost. Click a row to filter the page by it."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="API keys & limits"
              secondary="Each key, what uses it, today's spend against its daily limit, period cost, requests, and last use. Deleted keys are listed separately."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText primary="Request log" secondary="One line per request. Export CSV downloads the filtered list." />
          </ListItem>
        </List>
        <Alert severity="info">
          Set a daily limit per key on Settings → API keys. A key at its limit is not used again until midnight in
          its time zone; the bell warns at 80% and at 100%.
        </Alert>
      </HelpSection>
      <HelpSection title="Logs">
        <Typography variant="body2">
          Open{" "}
          <Link component={RouterLink} to={appPaths.logs}>
            Logs
          </Link>{" "}
          for the Job Application and Mail Check history, one tab each, paged and searchable. Use Refresh on the
          Job Application tab after you work elsewhere.
        </Typography>
        <Button variant="text" onClick={() => onOpenTab("logs")} sx={{ justifySelf: "start" }}>
          Logs guide
        </Button>
      </HelpSection>
      <HelpSection title="Settings">
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">Section</TableCell>
                <TableCell align="left">What you change</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell align="left">Account</TableCell>
                <TableCell align="left">Display name, time zone, and password</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Devices</TableCell>
                <TableCell align="left">Download Flexis Desktop and sign devices out</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Group</TableCell>
                <TableCell align="left">Group name and time zone, Google Cloud clients, and the Microsoft client</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Members</TableCell>
                <TableCell align="left">Group Admins: people, roles, and per-area access</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">API keys</TableCell>
                <TableCell align="left">OpenAI and Claude keys, daily limits, Test key, and which key each feature uses</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">AI assistant</TableCell>
                <TableCell align="left">Ask AI on or off, key, model, answer style, and limits</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Job Application</TableCell>
                <TableCell align="left">Connect Gmail (Sheets and Drive) and default rates</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Mail Check</TableCell>
                <TableCell align="left">Mailboxes, auto check, AI model, label actions, Need action labels, and the classifier prompt</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="left">Administration</TableCell>
                <TableCell align="left">Super Admins only: every group and user, and View as</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
        <Typography variant="body2" color="textSecondary">
          Theme (Light, Dark, System) is in the account menu.
        </Typography>
      </HelpSection>
      <HelpSection title="Time zone and Today">
        <Typography variant="body2">
          Every timestamp, and Today on Dashboard, Statistics, and Financial (activity since midnight), uses one
          time zone: yours if you picked one (top bar clock or Settings → Account, the same setting), else the
          group&apos;s (Settings → Group), else this device&apos;s.
        </Typography>
      </HelpSection>
      <HelpSection title="Flexis Desktop app">
        <Typography variant="body2">
          A small Windows 10 and 11 app that shows a notification as soon as Mail Check labels a new mail
          Schedule or Availability, so you never miss an interview request. It updates itself.
        </Typography>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="1. Download"
              secondary="Use the Flexis Desktop card at the bottom of the left menu, or Settings → Devices. Run the installer."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="2. Connect to your server"
              secondary="The first-run setup asks for this server's https address and a device name. It shows the host it will connect to."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="3. Approve the code"
              secondary="The app shows a code. Open the device sign-in page in Flexis (linked from Settings → Devices), check that the code matches, and approve. The app never asks for your password."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="4. Pick what notifies you"
              secondary="Choose the labels, then the notification style: Flexis popups (default) or standard Windows notifications."
            />
          </ListItem>
        </List>
        <HelpSubheading>Everyday use</HelpSubheading>
        <List disablePadding>
          <ListItem disableGutters>
            <ListItemText
              primary="Activity"
              secondary="Every notified mail, grouped by day, with an unread count, an Unread filter, Mark all as read, and search. Click a mail to open it in Flexis."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Settings in the app"
              secondary="Labels, notification style and how long popups stay, sound, quiet hours, theme, start with Windows, keep running when closed (tray), and install updates automatically."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Updates"
              secondary="About shows the version and whether an update is a bug fix, a feature, or a major update. Critical (security) updates install right away. About → Troubleshooting can reconnect, send a test notification, and open the logs."
            />
          </ListItem>
          <ListItem disableGutters>
            <ListItemText
              primary="Devices and sign out"
              secondary="Settings → Devices lists your signed-in computers with Online, signed in, and last seen. Sign one out at any time; group Admins can also sign out members' devices. Once a computer is signed in, the left-menu card shrinks to a status row."
            />
          </ListItem>
        </List>
        <Alert severity="info">
          A device can only receive your Mail Check notifications. Notifications come from Mail Check labeling
          new mail, not from relabeling a mail yourself in the reader.
        </Alert>
      </HelpSection>
    </HelpArticle>
  );
}
