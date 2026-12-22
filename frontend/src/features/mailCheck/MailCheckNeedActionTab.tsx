import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useQuery } from "@tanstack/react-query";
import { MailCheck as MailCheckIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { MailListSkeleton, MailSplitView, rowFromInbox } from "@/features/mailCheck/MailCheckInboxTable";
import { FilterPills } from "@/features/mailCheck/mailCheckParts";
import { errorMessage } from "@/features/mailCheck/mailCheckUi";
import {
  getMailCheckNeedAction,
  getMailCheckSettings,
  mailCheckNeedActionQueryKey,
  mailCheckSettingsQueryKey,
} from "@/shared/api/mailCheck";
import { appPaths } from "@/shared/config/paths";
import { mailCheckLabels, type MailCheckLabelSlug } from "@/shared/types/mailCheck";
import { EmptyState, ErrorState } from "@/ui/page";

function labelName(slug: MailCheckLabelSlug): string {
  return mailCheckLabels.find((item) => item.slug === slug)?.name ?? slug;
}

/** Mail matching the Need action labels, as a list + reading pane, with a "N to handle" progress header. */
export function MailCheckNeedActionTab({ active = true }: { active?: boolean }) {
  const [filter, setFilter] = useState<MailCheckLabelSlug | "all">("all");
  const settingsQuery = useQuery({
    queryKey: mailCheckSettingsQueryKey,
    queryFn: getMailCheckSettings,
  });
  const hasMailbox = (settingsQuery.data?.mailboxes.length ?? 0) > 0;
  const needActionQuery = useQuery({
    queryKey: mailCheckNeedActionQueryKey,
    queryFn: getMailCheckNeedAction,
    enabled: hasMailbox,
    refetchInterval: 30_000,
  });
  const settings = settingsQuery.data;
  const configured = settings?.needActionLabels ?? [];
  const allItems = useMemo(() => needActionQuery.data?.items ?? [], [needActionQuery.data]);
  const rows = useMemo(
    () => (filter === "all" ? allItems : allItems.filter((item) => item.labelSlug === filter)).map(rowFromInbox),
    [allItems, filter],
  );
  const mailboxCount = settings?.mailboxes.length ?? 0;

  if (settings && !hasMailbox) {
    return (
      <Box sx={{ bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: "12px" }}>
        <EmptyState
          icon={MailCheckIcon}
          title="Connect a mailbox"
          description="Connect Gmail or Outlook on Settings to see mail that needs your action here."
          action={
            <Button component={RouterLink} to={`${appPaths.settings}?tab=mail-check`} variant="contained">
              Open Mail Check settings
            </Button>
          }
        />
      </Box>
    );
  }

  const toolbar = (
    <Box sx={{ display: "grid", gap: 1.25 }}>
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
        <Box sx={{ fontSize: 15, fontWeight: 700 }} aria-live="polite">
          {needActionQuery.isPending ? "Loading…" : needActionQuery.isError && !needActionQuery.data ? "Need action" : allItems.length === 0 ? "Nothing to handle" : `${allItems.length.toLocaleString()} to handle`}
        </Box>
        {configured.length > 0 ? (
          <Box sx={{ fontSize: 12, color: "text.secondary", textAlign: "right", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={configured.map((slug) => labelName(slug as MailCheckLabelSlug)).join(", ")}>
            Watching {configured.length} label{configured.length === 1 ? "" : "s"}
          </Box>
        ) : null}
      </Box>
      {configured.length > 1 && allItems.length > 0 ? (
        <FilterPills
          label="Filter by label"
          value={filter}
          onChange={setFilter}
          items={[
            { value: "all" as const, label: "All", count: allItems.length },
            ...configured.map((slug) => ({
              value: slug as MailCheckLabelSlug,
              label: labelName(slug as MailCheckLabelSlug),
              count: allItems.filter((item) => item.labelSlug === slug).length,
            })),
          ]}
        />
      ) : null}
    </Box>
  );

  const error = errorMessage(needActionQuery.error);
  const placeholder = needActionQuery.isPending ? (
    <MailListSkeleton />
  ) : needActionQuery.isError && !needActionQuery.data ? (
    <ErrorState compact message={error ?? "Need action mail could not be loaded from the mailbox."} onRetry={() => void needActionQuery.refetch()} retrying={needActionQuery.isFetching} />
  ) : rows.length === 0 ? (
    <EmptyState
      compact
      icon={MailCheckIcon}
      title={filter === "all" ? "You're all caught up" : `No ${labelName(filter)} mail`}
      description="No mail needs action for the selected labels. Run Check to classify new messages, or adjust Need action labels on Settings."
    />
  ) : undefined;

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {hasMailbox && settings && !settings.hasApiKey ? (
        <Alert severity="info">Save an OpenAI or Claude API key on Settings so Flexis can classify new mail.</Alert>
      ) : null}
      {needActionQuery.isError && needActionQuery.data ? <Alert severity="warning">{error ?? "Couldn't refresh the list. Showing the last loaded mail."}</Alert> : null}
      <MailSplitView rows={rows} active={active} toolbar={toolbar} placeholder={settings ? placeholder : <MailListSkeleton />} showMailbox={mailboxCount > 1} label="Mail needing action" />
      <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
        Mail in your mailboxes that matches the Need action labels on Settings, including Keep labels such as Need Action and pinned labels. This reflects what is in Gmail or Outlook right now, not a time range.
      </Box>
    </Box>
  );
}
