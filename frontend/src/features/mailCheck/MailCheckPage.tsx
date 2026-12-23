import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import { alpha, useTheme } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert, ListChecks, Pin, Play, Square, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMailCheckAuto } from "@/app/providers/MailCheckProvider";
import { useMailCheckRunState } from "@/app/providers/MailCheckRunProvider";
import { MailCheckCheckTab } from "@/features/mailCheck/MailCheckCheckTab";
import { MailCheckInboxTab } from "@/features/mailCheck/MailCheckInboxTab";
import { MailCheckNeedActionTab } from "@/features/mailCheck/MailCheckNeedActionTab";
import { MailCheckTrashTab } from "@/features/mailCheck/MailCheckTrashTab";
import { MailReaderDrawer, type MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import {
  getMailCheckNeedAction,
  getMailCheckSettings,
  mailCheckNeedActionQueryKey,
  mailCheckSettingsQueryKey,
} from "@/shared/api/mailCheck";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { transition } from "@/ui/motion";
import { NoTabsAvailable, TabViewOnlyNote, useTabAccess } from "@/shared/auth/tabAccess";
import { PageContainer, PageHeader, PageStagger, PageTabs, StatusChip, type PageTab } from "@/ui/page";

type MailCheckTab = "need-action" | "inbox" | "deleted" | "check";

const mailCheckTabs: MailCheckTab[] = ["need-action", "inbox", "deleted", "check"];

const tabLabels: Record<MailCheckTab, string> = {
  "need-action": "Need action",
  inbox: "Pinned",
  deleted: "Deleted",
  check: "Check",
};

export function MailCheckPage() {
  const access = useTabAccess("MailCheck", mailCheckTabs);
  if (access.allowed.length === 0) {
    return <NoTabsAvailable area="MailCheck" />;
  }

  return <MailCheckWorkspace />;
}

function MailCheckWorkspace() {
  const theme = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const access = useTabAccess("MailCheck", mailCheckTabs);
  const [tab, setTab] = useState<MailCheckTab>(() => access.resolve("need-action") ?? "need-action");
  const [visited, setVisited] = useState({
    inbox: false,
    deleted: false,
    check: false,
  });
  // Links such as the notification bell open a tab with ?tab=…; consume it so the URL stays clean.
  const tabFromUrl = searchParams.get("tab");
  useEffect(() => {
    if (tabFromUrl === "need-action" || tabFromUrl === "inbox" || tabFromUrl === "deleted" || tabFromUrl === "check") {
      // A tab the member may not open (ADR 066) falls back to the first allowed one.
      const allowed = access.resolve(tabFromUrl) ?? tabFromUrl;
      setTab(allowed);
      if (allowed !== "need-action") {
        setVisited((current) => ({ ...current, [allowed]: true }));
      }
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("tab");
        return next;
      }, { replace: true });
    }
  }, [tabFromUrl, setSearchParams, access]);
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
  const autoCheck = useMailCheckAuto();
  // "Check all" runs a manual check: the Check tab's action, so it needs Edit there too (ADR 066).
  const canEdit = usePermissions().canEdit("MailCheck") && access.canEdit("check");
  const ready = canEdit && hasMailbox && Boolean(settings?.hasApiKey);
  const needActionQuery = useQuery({
    queryKey: mailCheckNeedActionQueryKey,
    queryFn: getMailCheckNeedAction,
    enabled: hasMailbox && access.canView("need-action"),
    refetchInterval: 30_000,
  });
  const needActionCount = needActionQuery.data?.items.length ?? 0;

  const selectTab = (value: MailCheckTab) => {
    setTab(value);
    if (value !== "need-action") {
      setVisited((current) => ({ ...current, [value]: true }));
    }
  };

  const allTabs: PageTab<MailCheckTab>[] = [
    { value: "need-action", label: "Need action", icon: <CircleAlert size={16} />, count: needActionCount > 0 ? needActionCount : undefined },
    { value: "inbox", label: "Pinned", icon: <Pin size={16} /> },
    { value: "deleted", label: "Deleted", icon: <Trash2 size={16} /> },
    {
      value: "check",
      label: "Check",
      icon: mailCheckRun.checking ? <CircularProgress size={14} thickness={5} aria-label="Manual check in progress" /> : <ListChecks size={16} />,
    },
  ];
  const tabs = allTabs.filter((item) => access.canView(item.value));
  const note = (value: MailCheckTab) => <TabViewOnlyNote area="MailCheck" tab={value} label={tabLabels[value]} />;

  const autoStatus = autoCheck.isLive ? (
    <StatusChip status={autoCheck.isRunning ? "Auto-check running" : `Auto-check every ${autoCheck.intervalSeconds}s`} tone={autoCheck.isRunning ? "sky" : "green"} />
  ) : settings ? (
    <StatusChip status="Auto-check off" tone="gray" />
  ) : null;

  return (
    <PageContainer>
      <PageStagger id="mail-check">
        <PageHeader
          overline="Inbox triage"
          title="Mail Check"
          status={autoStatus}
          description="Flexis classifies new mail, pins what matters and trashes noise. Connect Gmail or Outlook and an AI key on Settings."
          actions={
            canEdit ? (
              <Button
                variant={mailCheckRun.checking ? "outlined" : "contained"}
                disabled={!ready && !mailCheckRun.checking}
                loading={mailCheckRun.checking && mailCheckRun.cancelling}
                startIcon={mailCheckRun.checking ? <Square size={14} /> : <Play size={15} />}
                onClick={() => {
                  if (mailCheckRun.checking) {
                    mailCheckRun.cancelCheck();
                    return;
                  }
                  mailCheckRun.startCheck(null);
                }}
              >
                {mailCheckRun.checking ? "Cancel check" : "Check all"}
              </Button>
            ) : null
          }
        />

        <Box>
          <AnimatePresence initial={false}>
            {mailCheckRun.checking ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto", transition: transition.base }}
                exit={{ opacity: 0, height: 0, transition: transition.exitBase }}
                style={{ overflow: "hidden" }}
              >
                <Box
                  role="status"
                  sx={{
                    mb: 2.5,
                    borderRadius: "12px",
                    border: `1px solid ${alpha(theme.palette.primary.main, 0.35)}`,
                    bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.08 : 0.04),
                    overflow: "hidden",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.5 }}>
                    <CircularProgress size={18} thickness={5} />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Box sx={{ fontSize: 14, fontWeight: 600 }}>{mailCheckRun.session?.message ?? "Manual check running…"}</Box>
                      <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
                        {mailCheckRun.session?.stageMessage ?? "Open the Check tab for stages, elapsed time, and server timing."}
                      </Box>
                    </Box>
                    {tab !== "check" && access.canView("check") ? (
                      <Button size="small" variant="text" onClick={() => selectTab("check")}>
                        View progress
                      </Button>
                    ) : null}
                  </Box>
                  <LinearProgress sx={{ height: 2 }} />
                </Box>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <PageTabs tabs={tabs} value={tab} onChange={selectTab} aria-label="Mail Check sections" />

          {access.canView("need-action") ? (
            <Box role="tabpanel" id="tabpanel-need-action" aria-labelledby="tab-need-action" hidden={tab !== "need-action"}>
              {note("need-action")}
              <MailCheckNeedActionTab active={tab === "need-action" && !linkedMail} />
            </Box>
          ) : null}
          {access.canView("inbox") && (tab === "inbox" || visited.inbox) ? (
            <Box role="tabpanel" id="tabpanel-inbox" aria-labelledby="tab-inbox" hidden={tab !== "inbox"}>
              {note("inbox")}
              <MailCheckInboxTab active={tab === "inbox" && !linkedMail} />
            </Box>
          ) : null}
          {access.canView("deleted") && (tab === "deleted" || visited.deleted) ? (
            <Box role="tabpanel" id="tabpanel-deleted" aria-labelledby="tab-deleted" hidden={tab !== "deleted"}>
              {note("deleted")}
              <MailCheckTrashTab active={tab === "deleted" && !linkedMail} />
            </Box>
          ) : null}
          {access.canView("check") && (tab === "check" || visited.check) ? (
            <Box role="tabpanel" id="tabpanel-check" aria-labelledby="tab-check" hidden={tab !== "check"}>
              {note("check")}
              <MailCheckCheckTab settings={settings} mailCheckRun={mailCheckRun} />
            </Box>
          ) : null}
        </Box>
      </PageStagger>
      <MailReaderDrawer target={linkedMail} onClose={() => setLinkedMail(null)} />
    </PageContainer>
  );
}

