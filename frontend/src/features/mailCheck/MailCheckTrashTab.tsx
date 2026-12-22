import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { MailReaderDrawer, type MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import { EmptyState, Panel } from "@/features/mailCheck/mailCheckLayout";
import { errorMessage, mailboxMessageUrl, providerLabel } from "@/features/mailCheck/mailCheckUi";
import {
  getMailCheckSettings,
  getMailCheckTrash,
  mailCheckSettingsQueryKey,
  mailCheckTrashQueryKey,
} from "@/shared/api/mailCheck";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { MailCheckTrashItem } from "@/shared/types/mailCheck";

const NO_LABEL = "__none";

/** Mail Check → Deleted: a live, searchable view of the mailbox trash (Gmail Trash, Outlook Deleted Items). */
export function MailCheckTrashTab() {
  const timeZone = useTimeZone();
  const [mailboxId, setMailboxId] = useState("all");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [label, setLabel] = useState("all");
  const [reader, setReader] = useState<MailReaderTarget | null>(null);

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
  const shown = label === "all" ? items : items.filter((item) => (item.labelSlug || NO_LABEL) === label);
  const failed = [...new Set((pages ?? []).flatMap((page) => page.failed))];
  const error = errorMessage(trashQuery.error);

  const open = (item: MailCheckTrashItem) =>
    setReader({
      mailboxId: item.mailboxId,
      id: item.id,
      subject: item.subject,
      from: item.from,
      provider: item.mailboxProvider,
      threadId: item.threadId,
    });

  return (
    <Stack spacing={2}>
      {settingsQuery.data && !hasMailbox ? (
        <Alert severity="info">Connect a mailbox on Settings to see its deleted mail here.</Alert>
      ) : null}
      <Panel>
        <Stack spacing={1.5}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              Deleted mail
            </Typography>
            <Typography variant="body2" color="text.secondary">
              What is in Gmail Trash or Outlook Deleted Items right now, newest first, 100 at a time (Load more at the bottom): mail Mail Check deleted
              (Rejected, Less important, expired pins) and mail you deleted. Search uses the mailbox's own search
              (subject, sender, body). Click a row to read it; the reader can restore it to the inbox. Gmail empties
              its trash after 30 days.
            </Typography>
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              size="small"
              label="Search deleted mail"
              placeholder="Company, sender, subject…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  setSearch(draft.trim());
                }
              }}
              sx={{ minWidth: { sm: 320 } }}
            />
            {mailboxes.length > 1 ? (
              <TextField
                select
                size="small"
                label="Mailbox"
                value={mailboxId}
                onChange={(event) => setMailboxId(event.target.value)}
                sx={{ minWidth: 220 }}
              >
                <MenuItem value="all">All mailboxes</MenuItem>
                {mailboxes.map((mailbox) => (
                  <MenuItem key={mailbox.id} value={mailbox.id}>
                    {mailbox.email}
                  </MenuItem>
                ))}
              </TextField>
            ) : null}
            {draft ? (
              <Button variant="text" onClick={() => setDraft("")} sx={{ alignSelf: { sm: "center" } }}>
                Clear
              </Button>
            ) : null}
            {trashQuery.isFetching ? <CircularProgress size={20} sx={{ alignSelf: "center" }} /> : null}
          </Stack>
          {trashQuery.isSuccess ? (
            <Typography variant="caption" color="text.secondary">
              {search
                ? `${items.length}${trashQuery.hasNextPage ? "+" : ""} deleted mail${items.length === 1 ? "" : "s"} match “${search}”`
                : total !== null && total !== undefined
                  ? `Showing ${items.length.toLocaleString()} of ${total.toLocaleString()} deleted mails`
                  : `Showing ${items.length.toLocaleString()} deleted mails`}
              {trashQuery.hasNextPage ? ". Label counts cover the loaded mail; load more for the rest." : "."}
            </Typography>
          ) : null}
          {labels.length > 0 ? (
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
              <Chip
                label={`All ${items.length}`}
                color={label === "all" ? "primary" : "default"}
                onClick={() => setLabel("all")}
              />
              {labels.map(([slug, entry]) => (
                <Chip
                  key={slug}
                  label={`${entry.name} ${entry.count}`}
                  color={label === slug ? "primary" : "default"}
                  onClick={() => setLabel(slug)}
                />
              ))}
            </Stack>
          ) : null}
        </Stack>
      </Panel>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {failed.length > 0 ? (
        <Alert severity="warning">Could not read the trash of {failed.join(", ")}. Reconnect it on Settings.</Alert>
      ) : null}
      {trashQuery.isPending && hasMailbox ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress />
        </Box>
      ) : null}
      {hasMailbox && trashQuery.isSuccess && shown.length === 0 ? (
        <EmptyState>
          <Typography variant="body2" color="text.secondary">
            {search ? `No deleted mail matches “${search}”.` : "The trash is empty."}
          </Typography>
        </EmptyState>
      ) : null}
      {shown.length > 0 ? (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {mailboxes.length > 1 ? <TableCell align="left">Mailbox</TableCell> : null}
                <TableCell align="left">From</TableCell>
                <TableCell align="left">Subject</TableCell>
                <TableCell align="left">Label</TableCell>
                <TableCell align="left">Received</TableCell>
                <TableCell align="left">Open</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map((item) => (
                <TableRow
                  key={`${item.mailboxId}-${item.id}`}
                  hover
                  onClick={() => open(item)}
                  sx={{ cursor: "pointer" }}
                >
                  {mailboxes.length > 1 ? (
                    <TableCell align="left">
                      <Stack spacing={0.25}>
                        <Typography variant="body2">{providerLabel(item.mailboxProvider)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {item.mailboxEmail}
                        </Typography>
                      </Stack>
                    </TableCell>
                  ) : null}
                  <TableCell align="left" sx={{ maxWidth: 240, overflowWrap: "anywhere" }}>
                    {item.from}
                  </TableCell>
                  <TableCell align="left">
                    <Stack spacing={0.5}>
                      <Typography variant="body2" sx={{ fontWeight: item.read ? 400 : 600 }}>
                        {item.subject || "(no subject)"}
                      </Typography>
                      {item.snippet ? (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {item.snippet}
                        </Typography>
                      ) : null}
                    </Stack>
                  </TableCell>
                  <TableCell align="left">
                    {item.label ? (
                      <Chip
                        size="small"
                        label={item.label}
                        color={item.labelSlug === "rejected" ? "error" : "default"}
                        variant="outlined"
                        title={item.checked ? "Labeled by Mail Check" : "Has the Mail Check label in the mailbox"}
                      />
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        —
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                    {item.receivedAt ? formatDateTime(item.receivedAt, timeZone) : "—"}
                  </TableCell>
                  <TableCell align="left">
                    <Link
                      href={mailboxMessageUrl(item.mailboxProvider, item.threadId, item.id, item.mailboxEmail)}
                      title={`Open in ${item.mailboxProvider === "outlook" ? "Outlook" : "Gmail"} as ${item.mailboxEmail}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                    >
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : null}
      {trashQuery.hasNextPage ? (
        <Box sx={{ display: "flex", justifyContent: "center" }}>
          <Button
            variant="outlined"
            disabled={trashQuery.isFetchingNextPage}
            onClick={() => void trashQuery.fetchNextPage()}
          >
            {trashQuery.isFetchingNextPage ? "Loading…" : "Load 100 more"}
          </Button>
        </Box>
      ) : null}
      <MailReaderDrawer target={reader} onClose={() => setReader(null)} />
    </Stack>
  );
}
