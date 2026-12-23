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

export function HelpLogsTab() {
  return (
    <HelpArticle id="logs">
      <ArticleIntro title="Activity logs">
          Open{" "}
          <Link component={RouterLink} to={appPaths.logs}>
            Logs
          </Link>{" "}
          in the left nav. Job Application and Mail Check activity share one page with separate tabs.
          Both feeds are paged. Dashboard also shows the last 14 days and Recent activity.
        </ArticleIntro>
      <HelpSection title="Job Application tab">
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="Day groups"
                secondary="Events on the current page are grouped by calendar day in your time zone (top bar clock or Settings → Account; else the group's, else this device's). Each card has the time, an action chip, a category chip, a short summary, and a detailed line."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Filters and pages"
                secondary="All, Pipeline, Catalog, Financial, or Account (Resume, Automation, and Sources events show under All). Search matches summary, detail, action, and category on the server. Choose how many rows per page, then move through the full history."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Refresh"
                secondary="This feed does not poll. Use Refresh after you work in Job Application, or come back after the tab has already been opened."
              />
            </ListItem>
          </List>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">Category</TableCell>
                  <TableCell align="left">When Flexis writes a log</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell align="left">Pipeline</TableCell>
                  <TableCell align="left">
                    Create, edit, or delete a pipeline row; Delete All; Update and Update All; Forward
                    and Forward All; add, rename, or remove a banned company
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Catalog</TableCell>
                  <TableCell align="left">
                    Create, rename, or delete a profile or source; add, rename, or delete a source
                    location
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Financial</TableCell>
                  <TableCell align="left">
                    Save default rates or change apply and bonus rates on a pipeline row
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Account</TableCell>
                  <TableCell align="left">Connect Gmail or disconnect Gmail</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Resume</TableCell>
                  <TableCell align="left">
                    Generate resumes, save a profile&apos;s resume settings, or change owner options
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Automation</TableCell>
                  <TableCell align="left">A scheduled or on-demand pipeline run (Run now, Update + generate): rows added and resumes queued</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Sources</TableCell>
                  <TableCell align="left">A job fetch feed run, scheduled or manual: jobs added per feed, some engines stopped early, jobright session expired, or failed (older entries say jobright fetch)</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="body2" color="textSecondary">
            Failed actions are not written. Opening a list or scanning banned matches does not create
            a log.
          </Typography>
        </HelpSection>
      <HelpSection title="Mail Check tab">
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="Table"
                secondary="Sticky columns for when, source, mailbox, from, subject, label, action, duration, and detail. Run summaries appear as highlighted rows."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Filters and pages"
                secondary="Filter by source (Auto-check, Manual check, or Mail reader for changes you made), action (pinned, trashed, label changed, restored, errors, run summaries, and more), and mailbox. Search subject, sender, mailbox, label, detail, or message id. Rows per page and page controls hit the server."
              />
            </ListItem>
          </List>
        </HelpSection>
    </HelpArticle>
  );
}
