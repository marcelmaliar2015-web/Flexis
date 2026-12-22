import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { SearchX, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { MailListSkeleton, MailSplitView, rowFromTrash } from "@/features/mailCheck/MailCheckInboxTable";
import { FilterPills, MailboxSelect, SearchField } from "@/features/mailCheck/mailCheckParts";
import { errorMessage } from "@/features/mailCheck/mailCheckUi";
import {
  getMailCheckSettings,
  getMailCheckTrash,
  mailCheckSettingsQueryKey,
  mailCheckTrashQueryKey,
} from "@/shared/api/mailCheck";
import { appPaths } from "@/shared/config/paths";
import { EmptyState, ErrorState } from "@/ui/page";

const NO_LABEL = "__none";

/** Mail Check → Deleted: a live, searchable view of the mailbox trash (Gmail Trash, Outlook Deleted Items). */
export function MailCheckTrashTab({ active = true }: { active?: boolean }) {
  const [mailboxId, setMailboxId] = useState("all");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [label, setLabel] = useState("all");

  // Search as you type, after a short pause (each search asks the mailbox).
  useEffect(() => {
    const handle = window.setTimeout(() => setSearch(draft.trim()), 500);
    return () => window.clearTimeout(handle);
  }, [draft]);

  const settingsQuery = useQuery({ queryKey: mailCheckSettingsQueryKey, queryFn: getMailCheckSettings });
  const mailboxes = settingsQuery.data?.mailboxes ?? [];
  const hasMailbox = mailboxes.length > 0;
  const trashQuery = useInfiniteQuery({
    queryKey: mailCheckTrashQueryKey(mailboxId, search),
    queryFn: ({ pageParam }) => getMailCheckTrash(mailboxId, search, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.cursor ?? undefined,
    enabled: hasMailbox,
    placeholderData: keepPreviousData,
  });
  const pages = trashQuery.data?.pages;
  const items = useMemo(() => {
    // Pages from several mailboxes interleave by date; a mail can't repeat, but guard anyway.
    const seen = new Set<string>();
    return (pages ?? [])
      .flatMap((page) => page.items)
      .filter((item) => {
        const key = `${item.mailboxId}:${item.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => Date.parse(b.receivedAt ?? "") - Date.parse(a.receivedAt ?? "") || 0);
  }, [pages]);
  const total = pages?.[0]?.total ?? null;
  const labels = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const item of items) {
      const key = item.labelSlug || NO_LABEL;
      const entry = counts.get(key) ?? { name: item.label || "No label", count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
    return [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [items]);
  const shown = useMemo(
    () => (label === "all" ? items : items.filter((item) => (item.labelSlug || NO_LABEL) === label)).map(rowFromTrash),
    [items, label],
  );
  const failed = [...new Set((pages ?? []).flatMap((page) => page.failed))];
  const error = errorMessage(trashQuery.error);

  if (settingsQuery.data && !hasMailbox) {
    return (
      <Box sx={{ bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: "12px" }}>
        <EmptyState
          icon={Trash2}
          title="Connect a mailbox"
          description="Connect Gmail or Outlook on Settings to see its deleted mail here."
          action={
            <Button component={RouterLink} to={`${appPaths.settings}?tab=mail-check`} variant="contained">
              Open Mail Check settings
            </Button>
          }
        />
      </Box>
    );
  }

  const countText = trashQuery.isSuccess
    ? `${
        search
          ? `${items.length}${trashQuery.hasNextPage ? "+" : ""} match “${search}”`
          : total !== null && total !== undefined
            ? `Showing ${items.length.toLocaleString()} of ${total.toLocaleString()}`
            : `Showing ${items.length.toLocaleString()}`
      }${trashQuery.hasNextPage && labels.length > 0 ? " · label counts cover the loaded mail" : ""}`
    : "";

  const toolbar = (
    <Box sx={{ display: "grid", gap: 1.25 }}>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <SearchField
          value={draft}
          onChange={setDraft}
          onEnter={() => setSearch(draft.trim())}
          label="Search deleted mail"
          placeholder="Company, sender, subject…"
          busy={trashQuery.isFetching && !trashQuery.isFetchingNextPage ? <CircularProgress size={14} sx={{ mr: 0.5 }} aria-label="Searching" /> : null}
        />
        {mailboxes.length > 1 ? <MailboxSelect mailboxes={mailboxes} value={mailboxId} onChange={setMailboxId} /> : null}
      </Box>
      {countText ? (
        <Box sx={{ fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }} aria-live="polite">
          {countText}
        </Box>
      ) : null}
      {labels.length > 0 ? (
        <FilterPills
          label="Filter by label"
          value={label}
          onChange={setLabel}
          items={[{ value: "all", label: "All", count: items.length }, ...labels.map(([slug, entry]) => ({ value: slug, label: entry.name, count: entry.count }))]}
        />
      ) : null}
    </Box>
  );

  const placeholder = !settingsQuery.data || trashQuery.isPending ? (
    <MailListSkeleton />
  ) : trashQuery.isError && !trashQuery.data ? (
    <ErrorState compact message={error ?? "Deleted mail could not be loaded from the mailbox."} onRetry={() => void trashQuery.refetch()} retrying={trashQuery.isFetching} />
  ) : shown.length === 0 ? (
    search ? (
      <EmptyState compact animated={false} icon={SearchX} title="No matches" description={`No deleted mail matches “${search}”.`} />
    ) : (
      <EmptyState compact icon={Trash2} title="The trash is empty" description="Mail that Mail Check or you delete shows up here until the mailbox empties it." />
    )
  ) : undefined;

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {trashQuery.isError && trashQuery.data ? <Alert severity="error">{error}</Alert> : null}
      {failed.length > 0 ? <Alert severity="warning">Could not read the trash of {failed.join(", ")}. Reconnect it on Settings.</Alert> : null}
      <MailSplitView
        rows={shown}
        active={active}
        toolbar={toolbar}
        placeholder={placeholder}
        showMailbox={mailboxes.length > 1}
        label="Deleted mail"
        footer={
          trashQuery.hasNextPage ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 1.5 }}>
              <Button variant="outlined" size="small" loading={trashQuery.isFetchingNextPage} onClick={() => void trashQuery.fetchNextPage()}>
                Load 100 more
              </Button>
            </Box>
          ) : null
        }
      />
      <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
        What is in Gmail Trash or Outlook Deleted Items right now, newest first, 100 at a time: mail Mail Check deleted (Rejected, Less important, expired pins) and mail you deleted. Search uses the mailbox's own search (subject, sender, body). The reader can restore a mail to the inbox. Gmail empties its trash after 30 days.
      </Box>
    </Box>
  );
}
