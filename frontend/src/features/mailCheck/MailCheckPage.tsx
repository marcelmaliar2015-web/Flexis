import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MailCheckCheckTab } from "@/features/mailCheck/MailCheckCheckTab";
import { MailCheckTrashTab } from "@/features/mailCheck/MailCheckTrashTab";
import { MailReaderDrawer, type MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import { MailCheckInboxTab } from "@/features/mailCheck/MailCheckInboxTab";
import { MailCheckNeedActionTab } from "@/features/mailCheck/MailCheckNeedActionTab";
import { useMailCheckRunState } from "@/app/providers/MailCheckRunProvider";
import { BusyLabel } from "@/shared/ui/BusyLabel";
import {
  getMailCheckNeedAction,
  getMailCheckSettings,
  mailCheckNeedActionQueryKey,
  mailCheckSettingsQueryKey,
} from "@/shared/api/mailCheck";

const AccentRule = styled("span")(({ theme }) => ({
  display: "block",
  width: 40,
  height: 2,
  marginTop: theme.spacing(1.5),
  backgroundColor: theme.palette.secondary.main,
}));

const MailCheckTabs = styled(Tabs)(({ theme }) => ({
  overflow: "visible",
  marginBottom: theme.spacing(0.5),
  "& .MuiTabs-scroller": {
    overflow: "visible !important",
  },
  "& .MuiTabs-flexContainer": {
    overflow: "visible",
  },
}));

const MailCheckTabItem = styled(Tab)(({ theme }) => ({
  overflow: "visible",
  minHeight: 48,
  paddingRight: theme.spacing(3),
  paddingLeft: theme.spacing(2),
}));

const TabLabelRoot = styled("span")(({ theme }) => ({
  display: "inline-flex",
  alignItems: "center",
  position: "relative",
  paddingRight: theme.spacing(2.5),
}));

type MailCheckTab = "need-action" | "inbox" | "deleted" | "check";

function TabLabel({ label, count }: { label: string; count: number }) {
  if (count <= 0) {
    return <>{label}</>;
  }

  return (
    <TabLabelRoot>
      {label}
      <Badge
        color="error"
        badgeContent={count}
        sx={{
          position: "absolute",
          top: -6,
          right: 0,
          "& .MuiBadge-badge": {
            position: "static",
            transform: "none",
          },
        }}
      />
    </TabLabelRoot>
  );
}

export function MailCheckPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<MailCheckTab>("need-action");
  const [visited, setVisited] = useState({
    inbox: false,
    deleted: false,
    check: false,
  });
  // Links such as the notification bell open a tab with ?tab=…; consume it so the URL stays clean.
  const tabFromUrl = searchParams.get("tab");
  useEffect(() => {
    if (tabFromUrl === "need-action" || tabFromUrl === "inbox" || tabFromUrl === "deleted" || tabFromUrl === "check") {
      setTab(tabFromUrl);
      if (tabFromUrl !== "need-action") {
        setVisited((current) => ({ ...current, [tabFromUrl]: true }));
      }
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("tab");
        return next;
      }, { replace: true });
    }
  }, [tabFromUrl, setSearchParams]);
  // Flexis Desktop notifications link to /mail-check?mailbox=…&message=…: open that mail in the reader.
  const [linkedMail, setLinkedMail] = useState<MailReaderTarget | null>(null);
  const linkedMailbox = searchParams.get("mailbox");
  const linkedMessage = searchParams.get("message");
  useEffect(() => {
    if (linkedMailbox && linkedMessage) {
      setLinkedMail({ mailboxId: linkedMailbox, id: linkedMessage });
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("mailbox");
        next.delete("message");
        return next;
      }, { replace: true });
    }
  }, [linkedMailbox, linkedMessage, setSearchParams]);
  const settingsQuery = useQuery({
    queryKey: mailCheckSettingsQueryKey,
    queryFn: getMailCheckSettings,
  });
  const settings = settingsQuery.data;
  const mailboxes = settings?.mailboxes ?? [];
  const hasMailbox = mailboxes.length > 0;
  const mailCheckRun = useMailCheckRunState();
  const needActionQuery = useQuery({
    queryKey: mailCheckNeedActionQueryKey,
    queryFn: getMailCheckNeedAction,
    enabled: hasMailbox,
    refetchInterval: 30_000,
  });
  const needActionCount = needActionQuery.data?.items.length ?? 0;

  return (
    <Box sx={{ py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        <Stack spacing={3}>
          <Stack spacing={1}>
            <Typography variant="overline" color="secondary">
              Mail Check
            </Typography>
            <Typography variant="h4" component="h1">
              Inbox triage
            </Typography>
            <AccentRule />
            <Typography variant="body2" color="text.secondary">
              Connect Gmail or Outlook and add your OpenAI or Claude key on Settings, then Flexis classifies
              mail, pins what matters, and trashes noise.
            </Typography>
          </Stack>

          {mailCheckRun.checking ? (
            <Box
              sx={{
                border: 1,
                borderColor: "primary.main",
                borderRadius: 1,
                px: 2,
                py: 1.5,
                bgcolor: "action.hover",
              }}
            >
              <Stack spacing={1}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                  <CircularProgress size={18} />
                  <Stack spacing={0.25}>
                    <Typography variant="body2">
                      {mailCheckRun.session?.message ?? "Manual check running…"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {mailCheckRun.session?.stageMessage ??
                        "Open the Check tab for stages, elapsed time, and server timing."}
                    </Typography>
                  </Stack>
                </Stack>
                <LinearProgress />
              </Stack>
            </Box>
          ) : null}

          <MailCheckTabs
            value={tab}
            onChange={(_event, value: MailCheckTab) => {
              setTab(value);
              if (value !== "need-action") {
                setVisited((current) => ({ ...current, [value]: true }));
              }
            }}
          >
            <MailCheckTabItem
              label={<TabLabel label="Need action" count={needActionCount} />}
              value="need-action"
            />
            <MailCheckTabItem label="Inbox" value="inbox" />
            <MailCheckTabItem label="Deleted" value="deleted" />
            <MailCheckTabItem
              label={<BusyLabel label="Check" busy={mailCheckRun.checking} busyTitle="Manual check in progress" />}
              value="check"
            />
          </MailCheckTabs>
          <Box role="tabpanel" hidden={tab !== "need-action"}>
            <MailCheckNeedActionTab />
          </Box>
          {tab === "inbox" || visited.inbox ? (
            <Box role="tabpanel" hidden={tab !== "inbox"}>
              <MailCheckInboxTab />
            </Box>
          ) : null}
          {tab === "deleted" || visited.deleted ? (
            <Box role="tabpanel" hidden={tab !== "deleted"}>
              <MailCheckTrashTab />
            </Box>
          ) : null}
          {tab === "check" || visited.check ? (
            <Box role="tabpanel" hidden={tab !== "check"}>
              <MailCheckCheckTab settings={settings} mailCheckRun={mailCheckRun} />
            </Box>
          ) : null}
        </Stack>
      </Container>
      <MailReaderDrawer target={linkedMail} onClose={() => setLinkedMail(null)} />
    </Box>
  );
}
