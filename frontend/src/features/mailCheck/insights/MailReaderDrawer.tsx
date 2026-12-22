import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { mailboxMessageUrl, providerLabel } from "@/features/mailCheck/mailCheckUi";
import { userFacingError } from "@/shared/api/errors";
import { useNavigate } from "react-router-dom";
import {
  actOnMailMessage,
  getMailApplication,
  mailApplicationQueryKey,
  type MailApplicationRow,
  getMailMessageState,
  getMailMessageView,
  mailMessageStateQueryKey,
  mailMessageViewQueryKey,
  type MailMessageAction,
  type MailMessageState,
} from "@/shared/api/mailCheck";
import { mailCheckLabels, type MailCheckLabelSlug } from "@/shared/types/mailCheck";
import { formatDateTimeMedium } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";

const imagesPreferenceKey = "flexis.mail.showImages";

export type MailReaderTarget = {
  mailboxId: string;
  id: string;
  /** Shown while the message loads. */
  subject?: string;
  from?: string;
  provider?: string;
  threadId?: string;
};

type MailReaderDrawerProps = {
  target: MailReaderTarget | null;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
};

export function senderName(from: string): string {
  const match = /^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/.exec(from);
  if (match) {
    return match[1].trim();
  }
  return from.replace(/[<>]/g, "").trim() || "Unknown sender";
}

export function senderInitials(from: string): string {
  const name = senderName(from).replace(/@.*/, "");
  const parts = name.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return letters.toUpperCase() || "?";
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * The mail as an isolated document. The iframe has no allow-scripts and no allow-same-origin, so nothing in the
 * mail can run code or reach Flexis. The CSP blocks remote images, fonts and styles until "Show images".
 */
function buildDocument(html: string, text: string, showImages: boolean): string {
  const remote = showImages ? " https: http:" : "";
  const csp = `default-src 'none'; img-src data: cid:${remote}; style-src 'unsafe-inline'${remote}; font-src data:${remote}; media-src data:${remote}`;
  const body = html.trim().length > 0
    ? html
    : `<pre style="white-space:pre-wrap;font:inherit;margin:0">${escapeHtml(text).replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1">$1</a>',
      )}</pre>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>
html,body{margin:0;background:#fff}
body{padding:20px 24px;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.55;color:#14202E;overflow-wrap:anywhere}
img{max-width:100%;height:auto}
table{max-width:100%}
a{color:#1757ac}
blockquote{margin:0 0 0 8px;padding-left:12px;border-left:3px solid #d9dee5;color:#5C6672}
</style></head><body>${body}</body></html>`;
}

const actionDone: Record<MailMessageAction, string> = {
  pin: "Pinned",
  unpin: "Unpinned",
  read: "Marked read",
  unread: "Marked unread",
  trash: "Moved to trash",
  restore: "Restored to the inbox",
  label: "Label changed",
};

/** Status and actions for the open mail: pinned, read, in trash, Mail Check label. */
function MailReaderActions({ mailboxId, messageId }: { mailboxId: string; messageId: string }) {
  const queryClient = useQueryClient();
  // Outlook gives a mail a new id when it moves (trash / restore); keep acting on the current one.
  const [currentId, setCurrentId] = useState(messageId);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    setCurrentId(messageId);
    setDone(null);
  }, [messageId]);
  const stateQuery = useQuery({
    queryKey: mailMessageStateQueryKey(mailboxId, messageId),
    queryFn: () => getMailMessageState(mailboxId, messageId),
    retry: false,
  });
  const state = stateQuery.data;
  // The server finds a mail again when its stored id went stale; keep acting on the id it found.
  const resolvedId = state?.id;
  useEffect(() => {
    if (resolvedId) {
      setCurrentId(resolvedId);
    }
  }, [resolvedId]);
  const mutation = useMutation({
    mutationFn: ({ action, label }: { action: MailMessageAction; label?: MailCheckLabelSlug }) =>
      actOnMailMessage(mailboxId, currentId, action, label),
    onSuccess: (next: MailMessageState, variables) => {
      setCurrentId(next.id);
      queryClient.setQueryData(mailMessageStateQueryKey(mailboxId, messageId), next);
      setDone(variables.action === "label" && next.labelName ? `Label changed to ${next.labelName}` : actionDone[variables.action]);
      // Lists, counts and the log reflect the change.
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const head = String(query.queryKey[0] ?? "");
          const sub = String(query.queryKey[1] ?? "");
          return head.startsWith("mail-check") && sub !== "message-view" && sub !== "message-state";
        },
      });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  const busy = mutation.isPending;
  const act = (action: MailMessageAction, label?: MailCheckLabelSlug) => {
    setDone(null);
    mutation.mutate({ action, label });
  };

  if (stateQuery.isError) {
    return (
      <Alert severity="warning" sx={{ py: 0 }}>
        {userFacingError(stateQuery.error) ?? "Couldn't read this mail's status, so actions are unavailable."}
      </Alert>
    );
  }

  return (
    <Stack spacing={1}>
      <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        {state ? (
          <>
            <Chip
              size="small"
              color={state.pinned ? "warning" : "default"}
              variant={state.pinned ? "filled" : "outlined"}
              label={state.pinned ? "📌 Pinned" : "Not pinned"}
            />
            <Chip size="small" variant="outlined" label={state.read ? "Read" : "Unread"} />
            {state.inTrash ? <Chip size="small" color="error" label="In trash" /> : null}
          </>
        ) : (
          <Typography variant="caption" color="text.secondary">
            Checking status…
          </Typography>
        )}
        <Box sx={{ flex: 1 }} />
        <FormControl size="small" sx={{ minWidth: 180 }} disabled={!state || busy}>
          <InputLabel id="mail-reader-label" shrink>
            Mail Check label
          </InputLabel>
          <Select
            labelId="mail-reader-label"
            label="Mail Check label"
            notched
            displayEmpty
            value={state?.labelSlug ?? ""}
            onChange={(event) => {
              const slug = event.target.value as MailCheckLabelSlug | "";
              if (slug && slug !== state?.labelSlug) {
                act("label", slug);
              }
            }}
          >
            <MenuItem value="" disabled>
              No label
            </MenuItem>
            {mailCheckLabels.map((item) => (
              <MenuItem key={item.slug} value={item.slug}>
                {item.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>
      <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1, "& .MuiButton-root": { whiteSpace: "nowrap" } }}>
        <Button size="small" variant="outlined" disabled={!state || busy} onClick={() => act(state?.pinned ? "unpin" : "pin")}>
          {state?.pinned ? "Unpin" : "Pin"}
        </Button>
        <Button size="small" variant="outlined" disabled={!state || busy} onClick={() => act(state?.read ? "unread" : "read")}>
          {state?.read ? "Mark unread" : "Mark read"}
        </Button>
        {state?.inTrash ? (
          <Button size="small" variant="outlined" disabled={busy} onClick={() => act("restore")}>
            Restore from trash
          </Button>
        ) : (
          <Button size="small" variant="outlined" color="error" disabled={!state || busy} onClick={() => act("trash")}>
            Delete
          </Button>
        )}
        {busy ? <CircularProgress size={16} /> : null}
        {done && !busy ? (
          <Typography variant="caption" color="text.secondary">
            {done}
            {done === actionDone.trash ? " — it stays there until your mailbox empties it." : ""}
          </Typography>
        ) : null}
        {mutation.isError ? (
          <Typography variant="caption" color="error">
            {userFacingError(mutation.error) ?? "That didn't work. Try again."}
          </Typography>
        ) : null}
      </Stack>
    </Stack>
  );
}

const roleMatchText: Record<MailApplicationRow["roleMatch"], string> = {
  same: "same role",
  similar: "similar role",
  different: "different role",
  missing: "mail names no role",
};

function statusColor(status: string): "success" | "error" | "warning" | "info" | "default" {
  const value = status.trim().toLowerCase();
  if (value.includes("reject") || value.includes("declin")) {
    return "error";
  }
  if (value.includes("interview") || value.includes("offer")) {
    return "success";
  }
  if (value.includes("applied")) {
    return "info";
  }
  return value ? "warning" : "default";
}

/** The job application this mail is about (assessments, coding challenges, applied mail…), with its status. */
function MailReaderApplication({
  mailboxId,
  messageId,
  onNavigate,
}: {
  mailboxId: string;
  messageId: string;
  onNavigate: () => void;
}) {
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const query = useQuery({
    queryKey: mailApplicationQueryKey(mailboxId, messageId),
    queryFn: () => getMailApplication(mailboxId, messageId),
    retry: false,
    staleTime: 60_000,
  });
  const data = query.data;
  if (query.isPending) {
    return (
      <Typography variant="caption" color="text.secondary">
        Looking for the job application…
      </Typography>
    );
  }
  if (query.isError || !data) {
    return (
      <Typography variant="caption" color="text.secondary">
        {userFacingError(query.error) ?? "Couldn't look up the job application for this mail."}
      </Typography>
    );
  }
  if (data.state !== "matched") {
    const named = [data.company, data.position].filter(Boolean).join(" — ");
    const text =
      data.state === "pending"
        ? "Flexis is reading the company and role from this mail; the application shows here within a few minutes."
        : data.state === "no-company"
          ? "This mail doesn't name the hiring company, so no application could be matched."
          : data.state === "no-row"
            ? `No application on your profile sheets matches ${named || "this mail"}.`
            : "Flexis only matches applied, assessment, coding challenge and AI interview mails to applications.";
    return (
      <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, px: 1.5, py: 1 }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.4 }}>
          Job application
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {text}
        </Typography>
      </Box>
    );
  }

  const [best, ...others] = data.rows;
  const open = (row: MailApplicationRow) => {
    onNavigate();
    const q = row.listingId || `${row.company} ${row.position}`.trim();
    navigate(`/job-application?tab=applications&q=${encodeURIComponent(q)}&profile=${encodeURIComponent(row.profileId)}`);
  };
  const rowLine = (row: MailApplicationRow) => (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
      {row.listingId ? (
        <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
          {row.listingId}
        </Typography>
      ) : null}
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {row.company}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {row.position || "—"}
      </Typography>
      <Chip size="small" color={statusColor(row.status)} variant={row.status ? "filled" : "outlined"} label={row.status || "No status"} />
    </Stack>
  );

  return (
    <Box sx={{ border: 1, borderColor: "divider", borderLeft: "3px solid", borderLeftColor: "primary.main", borderRadius: 1, px: 1.5, py: 1 }}>
      <Typography variant="caption" color="primary" sx={{ fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.4 }}>
        Job application
      </Typography>
      {rowLine(best)}
      <Typography variant="caption" color="text.secondary" component="div">
        {best.profileTitle}
        {best.tab ? ` · archived (${best.tab})` : ""} ·{" "}
        {best.match === "sender" ? "matched by the sender's domain" : best.match === "close" ? "similar company name" : "same company"},{" "}
        {roleMatchText[best.roleMatch]}
      </Typography>
      <Stack direction="row" sx={{ gap: 1, mt: 0.75, flexWrap: "wrap", "& .MuiButton-root": { whiteSpace: "nowrap" } }}>
        <Button size="small" variant="contained" onClick={() => open(best)}>
          Open in Applications
        </Button>
        {best.link ? (
          <Button size="small" variant="text" href={best.link} target="_blank" rel="noopener noreferrer">
            Job post
          </Button>
        ) : null}
        {best.resumeUrl ? (
          <Button size="small" variant="text" href={best.resumeUrl} target="_blank" rel="noopener noreferrer">
            Resume
          </Button>
        ) : null}
        {others.length > 0 ? (
          <Button size="small" variant="text" color="inherit" onClick={() => setShowAll((value) => !value)}>
            {showAll ? "Hide other matches" : `${others.length} other possible match${others.length === 1 ? "" : "es"}`}
          </Button>
        ) : null}
      </Stack>
      {showAll ? (
        <Stack divider={<Divider />} sx={{ mt: 1 }}>
          {others.map((row) => (
            <Stack
              key={`${row.profileId}|${row.listingKey}`}
              direction="row"
              sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, py: 0.75 }}
            >
              <Box sx={{ minWidth: 0 }}>
                {rowLine(row)}
                <Typography variant="caption" color="text.secondary">
                  {row.profileTitle}
                  {row.tab ? ` · archived (${row.tab})` : ""} · {roleMatchText[row.roleMatch]}
                </Typography>
              </Box>
              <Button size="small" variant="text" onClick={() => open(row)} sx={{ whiteSpace: "nowrap" }}>
                Open
              </Button>
            </Stack>
          ))}
        </Stack>
      ) : null}
    </Box>
  );
}

export function MailReaderDrawer({ target, onClose, onPrevious, onNext }: MailReaderDrawerProps) {
  const timeZone = useTimeZone();
  const [alwaysImages, setAlwaysImages] = useState(() => localStorage.getItem(imagesPreferenceKey) === "1");
  const [showImages, setShowImages] = useState(alwaysImages);
  const query = useQuery({
    queryKey: target ? mailMessageViewQueryKey(target.mailboxId, target.id) : ["mail-check", "message-view", "none"],
    queryFn: () => getMailMessageView(target!.mailboxId, target!.id),
    enabled: target !== null,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const message = query.data;

  useEffect(() => {
    setShowImages(alwaysImages);
  }, [target?.id, alwaysImages]);

  useEffect(() => {
    if (!target) {
      return;
    }
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if ((event.key === "ArrowDown" || event.key === "j") && onNext) {
        event.preventDefault();
        onNext();
      } else if ((event.key === "ArrowUp" || event.key === "k") && onPrevious) {
        event.preventDefault();
        onPrevious();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target, onNext, onPrevious]);

  const srcDoc = useMemo(
    () => (message ? buildDocument(message.html, message.text, showImages) : ""),
    [message, showImages],
  );
  const hasRemoteImages = useMemo(
    () => Boolean(message && /<img[^>]+src=["']?https?:/i.test(message.html)),
    [message],
  );

  const subject = message?.subject ?? target?.subject ?? "";
  const from = message?.from ?? target?.from ?? "";
  const provider = message?.mailboxProvider ?? target?.provider ?? "gmail";
  const webUrl = target
    ? mailboxMessageUrl(provider, message?.threadId ?? target.threadId ?? "", message?.id ?? target.id, message?.mailboxEmail)
    : "#";

  function toggleAlways() {
    const next = !alwaysImages;
    localStorage.setItem(imagesPreferenceKey, next ? "1" : "0");
    setAlwaysImages(next);
    setShowImages(next);
  }

  return (
    <Drawer
      anchor="right"
      open={target !== null}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: "100%", md: 820 }, display: "flex", flexDirection: "column" } } }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", px: 2, py: 1, borderBottom: 1, borderColor: "divider" }}>
        <Tooltip title="Previous (↑ or k)">
          <span>
            <IconButton size="small" onClick={onPrevious} disabled={!onPrevious} aria-label="Previous mail">
              <Box component="span" sx={{ fontSize: 18, lineHeight: 1 }}>↑</Box>
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Next (↓ or j)">
          <span>
            <IconButton size="small" onClick={onNext} disabled={!onNext} aria-label="Next mail">
              <Box component="span" sx={{ fontSize: 18, lineHeight: 1 }}>↓</Box>
            </IconButton>
          </span>
        </Tooltip>
        <Box sx={{ flex: 1 }} />
        <Button size="small" href={webUrl} target="_blank" rel="noopener noreferrer">
          Open in {providerLabel(provider)}
        </Button>
        <IconButton size="small" onClick={onClose} aria-label="Close">
          <Box component="span" sx={{ fontSize: 20, lineHeight: 1 }}>×</Box>
        </IconButton>
      </Stack>

      <Box sx={{ px: 3, pt: 2.5, pb: 2 }}>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
            <Typography variant="h6" component="h2" sx={{ flex: 1, lineHeight: 1.3, wordBreak: "break-word" }}>
              {subject || "(no subject)"}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
            <Avatar sx={{ width: 40, height: 40, bgcolor: "primary.main", fontSize: 15 }}>{senderInitials(from)}</Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                {senderName(from)}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div" noWrap>
                {from}
              </Typography>
            </Box>
            {message?.receivedAt ? (
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                {formatDateTimeMedium(message.receivedAt, timeZone)}
              </Typography>
            ) : null}
          </Stack>
          {message ? (
            <Box sx={{ display: "grid", gridTemplateColumns: "48px 1fr", rowGap: 0.25, columnGap: 1 }}>
              <Typography variant="caption" color="text.secondary">To</Typography>
              <Typography variant="caption" sx={{ wordBreak: "break-word" }}>{message.to || "—"}</Typography>
              {message.cc ? (
                <>
                  <Typography variant="caption" color="text.secondary">Cc</Typography>
                  <Typography variant="caption" sx={{ wordBreak: "break-word" }}>{message.cc}</Typography>
                </>
              ) : null}
              <Typography variant="caption" color="text.secondary">Mailbox</Typography>
              <Typography variant="caption">{message.mailboxEmail}</Typography>
            </Box>
          ) : null}
          {target ? <MailReaderActions mailboxId={target.mailboxId} messageId={target.id} /> : null}
          {target ? <MailReaderApplication mailboxId={target.mailboxId} messageId={target.id} onNavigate={onClose} /> : null}
          {message && message.attachments.length > 0 ? (
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
              {message.attachments.map((name, index) => (
                <Chip key={`${name}-${index}`} size="small" label={`📎 ${name}`} />
              ))}
            </Stack>
          ) : null}
        </Stack>
      </Box>

      {message && hasRemoteImages && !showImages ? (
        <Alert
          severity="info"
          sx={{ mx: 3, mb: 1.5, py: 0 }}
          action={
            <Stack direction="row" spacing={0.5}>
              <Button size="small" color="inherit" onClick={() => setShowImages(true)}>
                Show images
              </Button>
              <Button size="small" color="inherit" onClick={toggleAlways}>
                Always show
              </Button>
            </Stack>
          }
        >
          Images are hidden so the sender can't tell you opened it.
        </Alert>
      ) : null}
      {message && alwaysImages ? (
        <Typography variant="caption" color="text.secondary" sx={{ mx: 3, mb: 1 }}>
          Images always shown.{" "}
          <Box component="span" onClick={toggleAlways} sx={{ textDecoration: "underline", cursor: "pointer" }}>
            Hide by default
          </Box>
        </Typography>
      ) : null}

      <Divider />
      <Box sx={{ flex: 1, minHeight: 0, position: "relative", bgcolor: "#fff" }}>
        {query.isPending && target ? (
          <Stack spacing={1.5} sx={{ alignItems: "center", pt: 8 }}>
            <CircularProgress size={28} />
            <Typography variant="body2" color="text.secondary">
              Loading from {providerLabel(provider)}…
            </Typography>
          </Stack>
        ) : null}
        {query.isError ? (
          <Box sx={{ p: 3 }}>
            <Alert severity="warning">{userFacingError(query.error) ?? "Could not load this mail."}</Alert>
          </Box>
        ) : null}
        {message ? (
          <Box
            component="iframe"
            title={subject || "Mail"}
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
            srcDoc={srcDoc}
            sx={{ border: 0, width: "100%", height: "100%", display: "block" }}
          />
        ) : null}
      </Box>
    </Drawer>
  );
}
