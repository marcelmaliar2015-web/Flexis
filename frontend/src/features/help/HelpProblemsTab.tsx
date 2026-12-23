import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { ArticleIntro, HelpArticle, HelpSection } from "@/features/help/helpUi";

export function HelpProblemsTab() {
  return (
    <HelpArticle id="problems">
      <ArticleIntro title="Problems">
          Start here when Connect Gmail, sheets, pricing, Dashboard, Mail Check, or Settings does
          not match what you expect.
        </ArticleIntro>
      <HelpSection title="Connect Gmail">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">What you see</TableCell>
                  <TableCell align="left">Fix</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell align="left">gmail.modify or spreadsheets not in the list</TableCell>
                  <TableCell align="left">
                    Enable the APIs on Google setup step 2, then Manually add scopes and paste the URIs
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Connect Gmail stays disabled</TableCell>
                  <TableCell align="left">A group Admin must save the Google Cloud client on Settings → Group</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">redirect_uri_mismatch</TableCell>
                  <TableCell align="left">
                    Paste http://localhost:5080/api/google/connections/callback on the web client. Not
                    127.0.0.1 and no trailing slash
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">Access blocked</TableCell>
                  <TableCell align="left">Add that Gmail under Test users. Stay on Testing</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">403 API not enabled</TableCell>
                  <TableCell align="left">Repeat Google setup step 2 on the same project as the client</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="left">google=error after Google</TableCell>
                  <TableCell align="left">Confirm scopes on Google setup step 5 and that Health is Healthy</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </HelpSection>
      <HelpSection title="Pipeline, sheets, and price">
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="New, Update, and catalog buttons stay disabled"
                secondary="Connect Gmail on Settings (Job Application) for this signed-in user."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Update adds nothing"
                secondary="The source location may be empty, every listing may already be on the profile main tab, or companies may match a ban. Read added, skipped, and banned on the success notice."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Invited editors cannot type in Company Name"
                secondary="On the named main tab they can edit Status and Issue only. Numbered log tabs and source tabs are owner-only."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Financial totals are zero"
                secondary="Connect Gmail, confirm listings sit on the named main tab, and set Status to Applied or Interview. Invalid, Expired, Other, and blank Status do not price."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="New pipeline rows ignore the rates you just saved"
                secondary="Defaults apply only to rows created after Save defaults. Edit Apply Rate and Bonus Rate on Financial for rows that already exist."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Cannot remove an Admin or a Super Admin"
                secondary="Every group keeps at least one Admin, and Flexis keeps at least one active Super Admin. A Super Admin cannot leave the Flexis group or lose its Admin role there."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="A page is missing or says View only"
                secondary="Your access is set per group. A group Admin can change it on Settings → Members. If a page is missing everywhere, check the group switcher at the top of the left nav: you may be in another group."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Password save is rejected"
                secondary="A new password must be at least 8 characters and include a letter and a digit. Leave the field blank to keep the current password."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Dashboard numbers stay at zero"
                secondary="Connect Gmail, run Update on Pipeline, then set Status to Applied or Interview on the named profile main tab. Attention cards on Dashboard name the missing step. Header Google sync refreshes those sheet counts every 5 minutes while this tab is visible."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Sheet sync dot stays red"
                secondary="Click the Google sync control in the top bar, then Refresh now. Confirm Gmail is connected. Red means the last successful sync is older than 10 minutes or a refresh failed."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Something failed and I need it fixed"
                secondary="Open Issues (the bug icon in the top bar, or Issue log in the account menu). Copy all and keep that text. Flexis also writes .flexis/issue-log.jsonl when the API is running. Those lines include time, source, request, status, and message."
              />
            </ListItem>
          </List>
        </HelpSection>
      <HelpSection title="Mail Check">
          <List disablePadding>
            <ListItem disableGutters>
              <ListItemText
                primary="Check all stays disabled"
                secondary="Connect a mailbox on Settings (Mail Check). Add an OpenAI or Claude key on Settings → API keys and assign it to Mail Check."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="OpenAI or Claude request failed"
                secondary="Use Test key in the key's menu on Settings → API keys, and confirm the model id exists on that account. If the key reached its daily limit, Flexis stops using it until midnight; raise or turn off the limit there. Claude keys start with sk-ant-. Flexis retries token and format differences across chat and reasoning models."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="Labels are missing in Gmail"
                secondary="Assign an API key to Mail Check while a mailbox is connected, or run Check all. Flexis creates one label per Mail Check label under Flexis/ (Flexis/Schedule, Flexis/Need Action, and so on); Outlook gets categories with the same names."
              />
            </ListItem>
            <ListItem disableGutters>
              <ListItemText
                primary="A mail went to the trash that I wanted"
                secondary="By default Rejected and Less Important mail is trashed, and mail unrelated to your job search is usually Less Important. Open it on Mail Check → Deleted and use Restore from trash, change its label in the reader, and set that label to Keep or Pin on Settings → Mail Check."
              />
            </ListItem>
          </List>
        </HelpSection>
    </HelpArticle>
  );
}
