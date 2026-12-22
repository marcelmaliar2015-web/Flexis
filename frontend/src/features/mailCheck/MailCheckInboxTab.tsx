import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useQuery } from "@tanstack/react-query";
import { MailCheck as MailCheckIcon, Pin } from "lucide-react";
import { useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { MailListSkeleton, MailSplitView, rowFromInbox } from "@/features/mailCheck/MailCheckInboxTable";
import { FilterPills } from "@/features/mailCheck/mailCheckParts";
import { errorMessage } from "@/features/mailCheck/mailCheckUi";
import {
  getMailCheckInbox,
  getMailCheckSettings,
  mailCheckInboxQueryKey,
  mailCheckSettingsQueryKey,
} from "@/shared/api/mailCheck";
import { appPaths } from "@/shared/config/paths";
import { mailCheckPinLabelFilters, type MailCheckLabelSlug } from "@/shared/types/mailCheck";
import { EmptyState, ErrorState } from "@/ui/page";

type InboxFilter = MailCheckLabelSlug | "all";

/** Pinned mail (live view of the mailboxes), as a list + reading pane with label filters. */
export function MailCheckInboxTab({ active = true }: { active?: boolean }) {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const settingsQuery = useQuery({
    queryKey: mailCheckSettingsQueryKey,
    queryFn: getMailCheckSettings,
  });
  const hasMailbox = (settingsQuery.data?.mailboxes.length ?? 0) > 0;
  const inboxQuery = useQuery({
    queryKey: mailCheckInboxQueryKey(filter),
    queryFn: () => getMailCheckInbox(filter),
    enabled: hasMailbox,
    refetchInterval: 30_000,
  });
  const settings = settingsQuery.data;
  const rows = useMemo(() => (inboxQuery.data?.items ?? []).map(rowFromInbox), [inboxQuery.data]);
  const pinFilters = mailCheckPinLabelFilters(settings?.labelActions);

  if (settings && !hasMailbox) {
    return (
      <Box sx={{ bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: "12px" }}>
        <EmptyState
          icon={Pin}
          title="Connect a mailbox"
          description="Connect Gmail or Outlook on Settings to see labeled and pinned mail here."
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
          {inboxQuery.isPending ? "Loading…" : inboxQuery.isError && !inboxQuery.data ? "Pinned" : `${rows.length.toLocaleString()} pinned`}
        </Box>
        <Box sx={{ fontSize: 12, color: "text.secondary" }}>Live from your mailboxes</Box>
      </Box>
      {pinFilters.length > 0 && inboxQuery.data ? (
        <FilterPills
          label="Filter by label"
          value={filter}
          onChange={setFilter}
          items={[{ value: "all" as InboxFilter, label: "All" }, ...pinFilters.map((item) => ({ value: item.slug as InboxFilter, label: item.name }))]}
        />
      ) : null}
    </Box>
  );

  const error = errorMessage(inboxQuery.error);
  const placeholder = !settings || inboxQuery.isPending ? (
    <MailListSkeleton />
  ) : inboxQuery.isError && !inboxQuery.data ? (
    <ErrorState compact message={error ?? "Pinned mail could not be loaded from the mailbox."} onRetry={() => void inboxQuery.refetch()} retrying={inboxQuery.isFetching} />
  ) : rows.length === 0 ? (
    <EmptyState
      compact
      icon={MailCheckIcon}
      title="No pinned mail yet"
      description="Open Check and run a check, or wait for server auto-check when it is enabled."
    />
  ) : undefined;

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {hasMailbox && settings && !settings.hasApiKey ? (
        <Alert severity="info">Save an OpenAI or Claude API key on Settings so Flexis can label new mail.</Alert>
      ) : null}
      {inboxQuery.isError && inboxQuery.data ? <Alert severity="warning">{error ?? "Couldn't refresh the list. Showing the last loaded mail."}</Alert> : null}
      <MailSplitView rows={rows} active={active} toolbar={toolbar} placeholder={placeholder} showMailbox={(settings?.mailboxes.length ?? 0) > 1} label="Pinned mail" />
      <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
        All pinned messages in your connected mailboxes, live from Gmail or Outlook and not limited to a date range. Mail statistics are on Statistics → Mail Check.
      </Box>
    </Box>
  );
}
