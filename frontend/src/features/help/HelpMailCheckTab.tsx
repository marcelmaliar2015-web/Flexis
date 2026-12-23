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

import { ArticleIntro, HelpArticle, HelpSection } from "@/features/help/helpUi";

import type { HelpTabValue } from "@/features/help/helpTabs";

import { appPaths } from "@/shared/config/paths";



type HelpMailCheckTabProps = {

  onOpenTab?: (tab: HelpTabValue) => void;

};



export function HelpMailCheckTab({ onOpenTab }: HelpMailCheckTabProps) {

  return (
    <HelpArticle id="mailCheck">

      <ArticleIntro title="Mail Check">

          Auto-triage Gmail or Outlook for interview work. Connect any number of mailboxes on Settings (Mail Check).

          Outlook uses free Microsoft Graph app registration and OAuth, not a paid Graph mail plan.

          Classification uses the OpenAI or Claude API key assigned to Mail Check on Settings → API keys.

        </ArticleIntro>

      <HelpSection title="Before you start">

          <List disablePadding>

            <ListItem disableGutters>

              <ListItemText

                primary="Gmail"

                secondary="Uses the group's Google Cloud client (or the Flexis group's when the group has none). A group Admin saves it on Settings (Group). Each user connects Gmail on Settings (Mail Check)."

              />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText

                primary="Outlook"

                secondary="Uses a free Azure app registration and Microsoft Graph OAuth. There is no paid Graph mail plan. A group Admin saves Application ID and client secret on Settings (Group); groups without one use the Flexis group's. Each user connects Outlook on Settings (Mail Check)."

              />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText

                primary="OpenAI or Claude key"

                secondary="Required before auto-check classifies mail. Add it on Settings → API keys and assign it to Mail Check. Saved encrypted and never shown again."

              />

            </ListItem>

          </List>

          {onOpenTab ? (

            <Stack direction="row" spacing={1}>

              <Button variant="text" onClick={() => onOpenTab("google")}>

                Google setup

              </Button>

              <Button variant="text" onClick={() => onOpenTab("microsoft")}>

                Microsoft setup

              </Button>

            </Stack>

          ) : null}

        </HelpSection>

      <HelpSection title="Tabs">

          <TableContainer>

            <Table size="small">

              <TableHead>

                <TableRow>

                  <TableCell align="left">Tab</TableCell>

                  <TableCell align="left">What it does</TableCell>

                </TableRow>

              </TableHead>

              <TableBody>

                <TableRow>

                  <TableCell align="left">Need action</TableCell>

                  <TableCell align="left">
                    Mail whose classifier label is on your Need action list in Settings. Default list
                    includes Schedule, Assessment, Availability, AI Interview, Code, and Need Action.
                    Need Action is for ambiguous mail, important decisions that do not fit a specific
                    label, and requests to fill out, sign, upload, or send a form or document; default
                    mailbox action is Keep.
                  </TableCell>

                </TableRow>

                <TableRow>

                  <TableCell align="left">Pinned</TableCell>

                  <TableCell align="left">
                    Mail Flexis labeled or categorized and pinned. Filter by pin-configured labels
                    (Rejected, Applied, Schedule, Scheduled, Assessment, Availability, AI Interview,
                    Code, Success, Need Action, Other, or Less Important when set to Pin). Click a row to read it in Flexis. Mail statistics (labels over time, by mailbox) are on Statistics → Mail Check.
                  </TableCell>

                </TableRow>

                <TableRow>

                  <TableCell align="left">Deleted</TableCell>

                  <TableCell align="left">
                    What is in Gmail Trash or Outlook Deleted Items right now, newest first, 100 at a time with Load more and the total in the trash: mail Mail
                    Check deleted (Rejected, Less important, expired pins) and mail you deleted. Search uses the
                    mailbox&apos;s own search (subject, sender, body); chips filter by Mail Check label. Click a row to
                    read it; Restore from trash in the reader moves it back to the inbox.
                  </TableCell>

                </TableRow>

                <TableRow>

                  <TableCell align="left">Check</TableCell>

                  <TableCell align="left">

                    Check all processes every inbox and junk candidate one message at a time with
                    live progress. Background auto-check runs on the API about every 20 seconds while
                    enabled, even if this browser tab is closed.

                  </TableCell>

                </TableRow>

              </TableBody>

            </Table>

          </TableContainer>

          <Typography variant="body2" color="textSecondary">
            Settings live on Settings → Mail Check: mailboxes (Add Gmail, Add Outlook), Auto check, AI model,
            Label actions (Pin, Trash, or Keep per label), Need action labels, and the classifier prompt. Pick
            any chat or reasoning model; Flexis adapts the request. AI cost is on the Usage page.
          </Typography>

        </HelpSection>

      <HelpSection title="What Flexis does">

          <List disablePadding>

            <ListItem disableGutters>

              <ListItemText

                primary="Creates Flexis labels"

                secondary="One Gmail label or Outlook category per Mail Check label, named Flexis/Schedule, Flexis/Need Action, and so on. Created when you save settings with a mailbox connected, and on each check. Every classified mail gets its label, whatever the action."

              />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText

                primary="Reads inbox and junk or spam"

                secondary="Gmail also reads promotions, updates, forums, and social. Real recruiter mail often lands there."

              />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText

                primary="Pins keepers"

                secondary="Gmail stars pinned mail. Outlook pins mail to the top of the inbox and adds a category. Junk or spam keepers move back to the inbox."

              />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText

                primary="Classifies then acts"

                secondary="The AI model returns one label per message. Prefer a specific label when confident. Use Need Action when the mail is ambiguous or needs important human attention that does not fit Schedule, Assessment, Code, and the other specific labels. A mail asking you to fill out, sign, upload, or send something (a form, document, or reference) is Need Action even inside a status update or HR paperwork; it overrides Applied and Other, not the specific action labels. Settings choose pin, trash, or keep for each label (defaults: Rejected and Less Important trash; Applied, Need Action, and Other keep; the rest pin)."

              />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText

                primary="Trashes on request"

                secondary="Labels configured as Trash move mail to trash. Keep leaves messages untouched."

              />

            </ListItem>

            <ListItem disableGutters>
              <ListItemText
                primary="Mail reader actions"
                secondary="Opening a mail in Flexis (Need action, Pinned, Deleted, Applications, Interviews) shows its status under the sender: Pinned or not, Read or Unread, In trash, and its Mail Check label. Pin / Unpin (Gmail star, Outlook pin), Mark read / unread, Delete (moves it to the mailbox trash; Restore from trash brings it back), and the label picker changes its Mail Check label in the mailbox and in Flexis' lists and statistics. Each change is written to the Mail Check log as “By you”. Below that, Job application shows the application the mail is about (applied, assessment, coding challenge and AI interview mails): job ID, company, role, its sheet Status and profile, with Open in Applications, Job post and Resume, plus other possible matches when the company has several rows. Flexis reads the company and role from those mails with the Mail Check AI key."
              />
            </ListItem>

          </List>

        </HelpSection>

      <HelpSection title="Connect flow">

          <List disablePadding>

            <ListItem disableGutters>

              <ListItemText primary="Open Settings, Mail Check tab." />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText primary="Add Gmail or Add Outlook. Connect as many accounts as you need." />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText primary="Sign in and accept permissions. Flexis returns to Mail Check with the mailbox in the list." />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText primary="On Settings → API keys, add a key and assign it to Mail Check. Then pick a model on Settings → Mail Check and Save." />

            </ListItem>

            <ListItem disableGutters>

              <ListItemText

                primary={

                  <Link component={RouterLink} to={appPaths.mailCheck}>

                    Open Mail Check

                  </Link>

                }

              />

            </ListItem>

          </List>

          <Alert severity="info">

            Mail Check mailbox is separate from Job Application Gmail used for Sheets and pipeline.

          </Alert>

        </HelpSection>

    </HelpArticle>

  );

}

