import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveRestore,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  ImageOff,
  Link2,
  Mail,
  MailOpen,
  Paperclip,
  Pin,
  PinOff,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MailInvitationCard } from "@/features/mailCheck/insights/MailInvitationCard";
import { mailLabelTone } from "@/features/mailCheck/mailCheckParts";
import { mailboxMessageUrl, providerLabel } from "@/features/mailCheck/mailCheckUi";
import { userFacingError } from "@/shared/api/errors";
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
import { transition } from "@/ui/motion";
import { Bone, EmptyState, ErrorState, StatusChip } from "@/ui/page";
import { statusTone, statusTones } from "@/ui/status";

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

/** Stable avatar tint per sender (from the status palette, never meaning-bearing). */
export function senderTint(from: string, mode: "light" | "dark"): { bg: string; fg: string } {
  const tones = ["indigo", "violet", "sky", "green", "amber"] as const;
  let hash = 0;
  for (const char of senderName(from)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const tone = statusTones[tones[hash % tones.length]][mode];
  return { bg: tone.bg, fg: tone.fg };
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
body{padding:24px 28px;font-family:"Inter Variable","Inter","Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#0f1222;overflow-wrap:anywhere}
img{max-width:100%;height:auto}
table{max-width:100%}
a{color:#4338ca}
blockquote{margin:0 0 0 8px;padding-left:12px;border-left:3px solid #e6e8f0;color:#5b6078}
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

/** Status chips + action bar for the open mail: pin, read, trash/restore and the Mail Check label. */
function MailReaderActions({ mailboxId, messageId }: { mailboxId: string; messageId: string }) {
  const theme = useTheme();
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
  const pending = mutation.isPending ? mutation.variables?.action : null;
  const act = (action: MailMessageAction, label?: MailCheckLabelSlug) => {
    setDone(null);
    mutation.mutate({ action, label });
  };

  if (stateQuery.isError) {
    return (
      <Alert severity="warning" sx={{ py: 0.25 }}>
        {userFacingError(stateQuery.error) ?? "Couldn't read this mail's status, so actions are unavailable."}
      </Alert>
    );
  }

  return (
    <Box sx={{ display: "grid", gap: 1 }}>
      <Box
        role="toolbar"
        aria-label="Mail actions"
        sx={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1,
          p: 0.75,
          borderRadius: "10px",
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: theme.palette.surface.subtle,
          "& .MuiButton-root": { whiteSpace: "nowrap" },
        }}
      >
        <Button
          size="small"
          variant="text"
          color="inherit"
          disabled={!state || busy}
          loading={pending === "pin" || pending === "unpin"}
          loadingPosition="start"
          startIcon={state?.pinned ? <PinOff size={15} /> : <Pin size={15} />}
          onClick={() => act(state?.pinned ? "unpin" : "pin")}
        >
          {state?.pinned ? "Unpin" : "Pin"}
        </Button>
        <Button
          size="small"
          variant="text"
          color="inherit"
          disabled={!state || busy}
          loading={pending === "read" || pending === "unread"}
          loadingPosition="start"
          startIcon={state?.read ? <Mail size={15} /> : <MailOpen size={15} />}
          onClick={() => act(state?.read ? "unread" : "read")}
        >
          {state?.read ? "Mark unread" : "Mark read"}
        </Button>
        {state?.inTrash ? (
          <Button size="small" variant="text" color="inherit" disabled={busy} loading={pending === "restore"} loadingPosition="start" startIcon={<ArchiveRestore size={15} />} onClick={() => act("restore")}>
            Restore from trash
          </Button>
        ) : (
          <Button size="small" variant="text" color="error" disabled={!state || busy} loading={pending === "trash"} loadingPosition="start" startIcon={<Trash2 size={15} />} onClick={() => act("trash")}>
            Delete
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Select
          size="small"
          disabled={!state || busy}
          displayEmpty
          value={state?.labelSlug ?? ""}
          inputProps={{ "aria-label": "Mail Check label" }}
          startAdornment={<Tag size={14} style={{ marginRight: 8, flexShrink: 0, opacity: 0.7 }} />}
          onChange={(event) => {
            const slug = event.target.value as MailCheckLabelSlug | "";
            if (slug && slug !== state?.labelSlug) {
              act("label", slug);
            }
          }}
          sx={{ minWidth: 180, bgcolor: "background.paper", "& .MuiSelect-select": { py: "5px" } }}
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
      </Box>
      <AnimatePresence initial={false}>
        {(done && !busy) || mutation.isError ? (
          <motion.div
            key={mutation.isError ? "error" : done}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto", transition: transition.base }}
            exit={{ opacity: 0, height: 0, transition: transition.exitFast }}
            style={{ overflow: "hidden" }}
          >
            {mutation.isError ? (
              <Box role="alert" sx={{ fontSize: 12.5, color: "error.main", px: 0.5 }}>
                {userFacingError(mutation.error) ?? "That didn't work. Try again."}
              </Box>
            ) : (
              <Box role="status" sx={{ display: "flex", alignItems: "center", gap: 0.75, fontSize: 12.5, color: "text.secondary", px: 0.5 }}>
                <Check size={14} color={theme.palette.success.main} />
                {done}
                {done === actionDone.trash ? " — it stays there until your mailbox empties it." : ""}
              </Box>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Box>
  );
}

/** Pinned / unread / trash / label chips under the subject. */
function MailStateChips({ mailboxId, messageId }: { mailboxId: string; messageId: string }) {
  const stateQuery = useQuery({
    queryKey: mailMessageStateQueryKey(mailboxId, messageId),
    queryFn: () => getMailMessageState(mailboxId, messageId),
    retry: false,
  });
  const state = stateQuery.data;
  if (stateQuery.isPending) {
    return <Bone width={160} height={20} radius={6} />;
  }
  if (!state) return null;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
      {state.labelName ? <StatusChip status={state.labelName} tone={mailLabelTone(state.labelSlug)} /> : null}
      {state.pinned ? <StatusChip status="Pinned" tone="amber" /> : null}
      {!state.read ? <StatusChip status="Unread" tone="indigo" /> : null}
      {state.inTrash ? <StatusChip status="In trash" tone="red" /> : null}
    </Box>
  );
}

const roleMatchText: Record<MailApplicationRow["roleMatch"], string> = {
  same: "same role",
  similar: "similar role",
  different: "different role",
  missing: "mail names no role",
};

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
  const theme = useTheme();
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const query = useQuery({
    queryKey: mailApplicationQueryKey(mailboxId, messageId),
    queryFn: () => getMailApplication(mailboxId, messageId),
    retry: false,
    staleTime: 60_000,
  });
  const data = query.data;
  const frame = {
    borderRadius: "10px",
    border: `1px solid ${theme.palette.divider}`,
    px: 1.75,
    py: 1.25,
  } as const;
  const heading = (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, fontSize: 11.5, fontWeight: 650, letterSpacing: "0.5px", textTransform: "uppercase", color: "text.secondary", mb: 0.5 }}>
      <Briefcase size={13} />
      Job application
      <FlexisTag />
    </Box>
  );
  if (query.isPending) {
    return (
      <Box sx={frame}>
        {heading}
        <Bone width="55%" height={10} />
      </Box>
    );
  }
  if (query.isError || !data) {
    return (
      <Box sx={frame}>
        {heading}
        <Box sx={{ fontSize: 13, color: "text.secondary" }}>{userFacingError(query.error) ?? "Couldn't look up the job application for this mail."}</Box>
      </Box>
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
      <Box sx={frame}>
        {heading}
        <Box sx={{ fontSize: 13, color: "text.secondary" }}>{text}</Box>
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
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", fontSize: 13.5 }}>
      {row.listingId ? <Box sx={{ fontWeight: 650, fontVariantNumeric: "tabular-nums", color: "text.secondary" }}>{row.listingId}</Box> : null}
      <Box sx={{ fontWeight: 650 }}>{row.company}</Box>
      <Box sx={{ color: "text.secondary" }}>{row.position || "—"}</Box>
      <StatusChip status={row.status || "No status"} tone={row.status ? statusTone(row.status) : "gray"} />
    </Box>
  );

  return (
    <Box sx={{ ...frame, borderColor: alpha(theme.palette.primary.main, 0.35), bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.07 : 0.035) }}>
      <Box sx={{ ...{ display: "flex", alignItems: "center", gap: 0.75, fontSize: 11.5, fontWeight: 650, letterSpacing: "0.5px", textTransform: "uppercase", color: "primary.main", mb: 0.75 } }}>
        <Briefcase size={13} />
        Job application
        <FlexisTag />
      </Box>
      {rowLine(best)}
      <Box sx={{ fontSize: 12, color: "text.secondary", mt: 0.5 }}>
        {best.profileTitle}
        {best.tab ? ` · archived (${best.tab})` : ""} ·{" "}
        {best.match === "sender" ? "matched by the sender's domain" : best.match === "close" ? "similar company name" : "same company"},{" "}
        {roleMatchText[best.roleMatch]}
      </Box>
      <Box sx={{ display: "flex", gap: 0.75, mt: 1.25, flexWrap: "wrap", "& .MuiButton-root": { whiteSpace: "nowrap" } }}>
        <Button size="small" variant="contained" onClick={() => open(best)}>
          Open in Applications
        </Button>
        {best.link ? (
          <Button size="small" variant="text" href={best.link} target="_blank" rel="noopener noreferrer" startIcon={<Link2 size={14} />}>
            Job post
          </Button>
        ) : null}
        {best.resumeUrl ? (
          <Button size="small" variant="text" href={best.resumeUrl} target="_blank" rel="noopener noreferrer" startIcon={<FileText size={14} />}>
            Resume
          </Button>
        ) : null}
        {others.length > 0 ? (
          <Button size="small" variant="text" color="inherit" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll}>
            {showAll ? "Hide other matches" : `${others.length} other possible match${others.length === 1 ? "" : "es"}`}
          </Button>
        ) : null}
      </Box>
      <AnimatePresence initial={false}>
        {showAll ? (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: transition.base }} exit={{ height: 0, opacity: 0, transition: transition.exitFast }} style={{ overflow: "hidden" }}>
            <Box sx={{ mt: 1, "& > * + *": { borderTop: `1px solid ${theme.palette.divider}` } }}>
              {others.map((row) => (
                <Box key={`${row.profileId}|${row.listingKey}`} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, py: 0.75 }}>
                  <Box sx={{ minWidth: 0 }}>
                    {rowLine(row)}
                    <Box sx={{ fontSize: 12, color: "text.secondary" }}>
                      {row.profileTitle}
                      {row.tab ? ` · archived (${row.tab})` : ""} · {roleMatchText[row.roleMatch]}
                    </Box>
                  </Box>
                  <Button size="small" variant="text" onClick={() => open(row)} sx={{ whiteSpace: "nowrap" }}>
                    Open
                  </Button>
                </Box>
              ))}
            </Box>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Box>
  );
}

/** Marks a block as Flexis's own finding, not part of the mail. */
function FlexisTag() {
  const theme = useTheme();
  return (
    <Box
      component="span"
      sx={{
        ml: "auto",
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        px: 0.75,
        height: 20,
        borderRadius: "999px",
        fontSize: 10.5,
        fontWeight: 650,
        letterSpacing: "0.3px",
        textTransform: "none",
        color: "primary.main",
        bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.16 : 0.08),
      }}
    >
      <Sparkles size={11} />
      Found by Flexis
    </Box>
  );
}

/** Separates Flexis's findings above from what the mail itself carries below (invitation, attachments, body). */
function InThisEmailDivider() {
  return (
    <Box role="separator" aria-label="In this email" sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5, color: "text.secondary" }}>
      <Mail size={13} />
      <Box sx={{ fontSize: 11.5, fontWeight: 650, letterSpacing: "0.5px", textTransform: "uppercase", whiteSpace: "nowrap" }}>In this email</Box>
      <Box sx={{ flex: 1, height: "1px", bgcolor: "divider" }} />
    </Box>
  );
}

type MailReaderProps = MailReaderDrawerProps & {
  /** "pane": inline reading pane (wide screens); "drawer": inside the right drawer. */
  variant: "pane" | "drawer";
  /** j/k and ↑/↓ move between mails only while this reader is the active one. */
  keyboard: boolean;
};

/** The reader itself: toolbar, header, actions, application match and the sandboxed mail body. */
export function MailReader({ target, onClose, onPrevious, onNext, variant, keyboard }: MailReaderProps) {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const [alwaysImages, setAlwaysImages] = useState(() => localStorage.getItem(imagesPreferenceKey) === "1");
  const [showImages, setShowImages] = useState(alwaysImages);
  const [detailsOpen, setDetailsOpen] = useState(false);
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
    if (!target || !keyboard) {
      return;
    }
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("[role=listbox],[role=menu]"))) {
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
  }, [target, keyboard, onNext, onPrevious]);

  const srcDoc = useMemo(
    () => (message ? buildDocument(message.html, message.text, showImages) : ""),
    [message, showImages],
  );
  const hasRemoteImages = useMemo(
    () => Boolean(message && /<img[^>]+src=["']?https?:/i.test(message.html)),
    [message],
  );

  if (!target) {
    return (
      <Box sx={{ height: "100%", display: "grid", placeItems: "center" }}>
        <EmptyState icon={MailOpen} title="Select a mail to read" description="Pick a message from the list. Use j and k, or the arrow keys, to move between mails." animated={false} />
      </Box>
    );
  }

  const subject = message?.subject ?? target.subject ?? "";
  const from = message?.from ?? target.from ?? "";
  const provider = message?.mailboxProvider ?? target.provider ?? "gmail";
  const webUrl = mailboxMessageUrl(provider, message?.threadId ?? target.threadId ?? "", message?.id ?? target.id, message?.mailboxEmail);
  const tint = senderTint(from, theme.palette.mode);

  function toggleAlways() {
    const next = !alwaysImages;
    localStorage.setItem(imagesPreferenceKey, next ? "1" : "0");
    setAlwaysImages(next);
    setShowImages(next);
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, bgcolor: "background.paper" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, px: 1.5, height: 52, flexShrink: 0, borderBottom: `1px solid ${theme.palette.divider}` }}>
        <Tooltip title="Previous (↑ or k)">
          <span>
            <IconButton size="small" onClick={onPrevious} disabled={!onPrevious} aria-label="Previous mail">
              <ChevronUp size={18} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Next (↓ or j)">
          <span>
            <IconButton size="small" onClick={onNext} disabled={!onNext} aria-label="Next mail">
              <ChevronDown size={18} />
            </IconButton>
          </span>
        </Tooltip>
        <Box sx={{ flex: 1 }} />
        <Button size="small" variant="text" href={webUrl} target="_blank" rel="noopener noreferrer" endIcon={<ExternalLink size={14} />}>
          Open in {providerLabel(provider)}
        </Button>
        <Tooltip title={variant === "pane" ? "Close reader" : "Close (Esc)"}>
          <IconButton size="small" onClick={onClose} aria-label="Close">
            <X size={18} />
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column" }}>
        <Box sx={{ px: { xs: 2, sm: 3 }, pt: 2.5, pb: 2, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.75 }}>
          <Box sx={{ display: "grid", gap: 1 }}>
            <Box component="h2" sx={{ m: 0, fontSize: 20, lineHeight: "28px", fontWeight: 700, letterSpacing: "-0.2px", wordBreak: "break-word" }}>
              {subject || "(no subject)"}
            </Box>
            <MailStateChips mailboxId={target.mailboxId} messageId={target.id} />
          </Box>
          <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
            <Avatar sx={{ width: 40, height: 40, fontSize: 14, fontWeight: 650, bgcolor: tint.bg, color: tint.fg }}>{senderInitials(from)}</Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
                <Box sx={{ fontSize: 14, fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{senderName(from)}</Box>
                <Box sx={{ fontSize: 12.5, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, maxWidth: "100%" }}>{from}</Box>
              </Box>
              {message ? (
                <Box
                  component="button"
                  type="button"
                  onClick={() => setDetailsOpen((open) => !open)}
                  aria-expanded={detailsOpen}
                  sx={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 12.5, color: "text.secondary", mt: 0.25, borderRadius: "4px", "&:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}` }, "&:hover": { color: "text.primary" } }}
                >
                  to {message.to ? message.to.split(",")[0] : "—"}
                  {message.to && message.to.includes(",") ? " and others" : ""}
                  <ChevronDown size={13} style={{ transform: detailsOpen ? "rotate(180deg)" : "none", transition: "transform 200ms" }} />
                </Box>
              ) : (
                <Bone width={140} height={9} sx={{ mt: 0.75 }} />
              )}
            </Box>
            {message?.receivedAt ? (
              <Box sx={{ fontSize: 12.5, color: "text.secondary", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", pt: 0.25 }}>{formatDateTimeMedium(message.receivedAt, timeZone)}</Box>
            ) : null}
          </Box>
          <AnimatePresence initial={false}>
            {message && detailsOpen ? (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: transition.base }} exit={{ height: 0, opacity: 0, transition: transition.exitFast }} style={{ overflow: "hidden" }}>
                <Box sx={{ display: "grid", gridTemplateColumns: "64px 1fr", rowGap: 0.5, columnGap: 1, fontSize: 12.5, p: 1.5, borderRadius: "10px", bgcolor: theme.palette.surface.subtle }}>
                  <Box sx={{ color: "text.secondary" }}>To</Box>
                  <Box sx={{ wordBreak: "break-word" }}>{message.to || "—"}</Box>
                  {message.cc ? (
                    <>
                      <Box sx={{ color: "text.secondary" }}>Cc</Box>
                      <Box sx={{ wordBreak: "break-word" }}>{message.cc}</Box>
                    </>
                  ) : null}
                  <Box sx={{ color: "text.secondary" }}>Mailbox</Box>
                  <Box>{message.mailboxEmail}</Box>
                </Box>
              </motion.div>
            ) : null}
          </AnimatePresence>
          <MailReaderActions mailboxId={target.mailboxId} messageId={target.id} />
          <MailReaderApplication mailboxId={target.mailboxId} messageId={target.id} onNavigate={onClose} />
          {message?.invitation || (message && message.attachments.length > 0) ? <InThisEmailDivider /> : null}
          {message?.invitation ? <MailInvitationCard invitation={message.invitation} timeZone={timeZone} /> : null}
          {message && message.attachments.length > 0 ? (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }} aria-label="Attachments">
              {message.attachments.map((name, index) => (
                <Box
                  key={`${name}-${index}`}
                  sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, maxWidth: 260, height: 28, px: 1.25, borderRadius: "8px", border: `1px solid ${theme.palette.divider}`, fontSize: 12.5, color: "text.secondary" }}
                >
                  <Paperclip size={13} style={{ flexShrink: 0 }} />
                  <Box component="span" sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "text.primary" }}>
                    {name}
                  </Box>
                </Box>
              ))}
            </Box>
          ) : null}
          {message && hasRemoteImages && !showImages ? (
            <Alert
              severity="info"
              icon={<ImageOff size={18} />}
              sx={{ py: 0, alignItems: "center" }}
              action={
                <Box sx={{ display: "flex", gap: 0.5 }}>
                  <Button size="small" variant="text" color="inherit" onClick={() => setShowImages(true)}>
                    Show images
                  </Button>
                  <Button size="small" variant="text" color="inherit" onClick={toggleAlways}>
                    Always show
                  </Button>
                </Box>
              }
            >
              Images are hidden so the sender can't tell you opened it.
            </Alert>
          ) : null}
          {message && alwaysImages ? (
            <Box sx={{ fontSize: 12, color: "text.secondary" }}>
              Images always shown.{" "}
              <Box component="button" type="button" onClick={toggleAlways} sx={{ all: "unset", cursor: "pointer", textDecoration: "underline", "&:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}` } }}>
                Hide by default
              </Box>
            </Box>
          ) : null}
        </Box>

        <Box
          sx={{
            flex: 1,
            minHeight: 420,
            mx: { xs: 1.5, sm: 2.5 },
            mb: { xs: 1.5, sm: 2.5 },
            position: "relative",
            bgcolor: "#fff",
            borderRadius: "12px",
            border: `1px solid ${theme.palette.divider}`,
            overflow: "hidden",
          }}
        >
          {query.isPending ? (
            <Box role="status" aria-label={`Loading from ${providerLabel(provider)}`} sx={{ p: 3, display: "grid", gap: 1.25 }}>
              {["92%", "86%", "74%", "90%", "52%", "80%", "66%"].map((width, index) => (
                <Box key={index} sx={{ height: 10, width, borderRadius: "6px", bgcolor: "rgba(15,18,34,0.06)" }} />
              ))}
              <Box sx={{ mt: 1.5, display: "flex", alignItems: "center", gap: 1, fontSize: 12.5, color: "#5b6078" }}>
                <CircularProgress size={14} sx={{ color: "#5b6078" }} />
                Loading from {providerLabel(provider)}…
              </Box>
            </Box>
          ) : null}
          {query.isError ? (
            <Box sx={{ bgcolor: "background.paper", height: "100%" }}>
              <ErrorState compact title="Could not load this mail" message={userFacingError(query.error) ?? "The mailbox did not return this message."} onRetry={() => void query.refetch()} retrying={query.isFetching} />
            </Box>
          ) : null}
          {message ? (
            <Box
              component="iframe"
              title={subject || "Mail"}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
              srcDoc={srcDoc}
              sx={{ border: 0, width: "100%", height: "100%", minHeight: 420, display: "block", position: "absolute", inset: 0 }}
            />
          ) : null}
        </Box>
      </Box>
    </Box>
  );
}

/** Reader in a right drawer (narrow screens and pages without a reading pane). */
export function MailReaderDrawer({ target, onClose, onPrevious, onNext }: MailReaderDrawerProps) {
  // Keep the last target while the drawer slides out, so the content doesn't blank mid-animation.
  const [shown, setShown] = useState<MailReaderTarget | null>(target);
  useEffect(() => {
    if (target) setShown(target);
  }, [target]);
  return (
    <Drawer
      anchor="right"
      open={target !== null}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: "100%", md: 820 }, display: "flex", flexDirection: "column" } } }}
    >
      <MailReader target={target ?? shown} onClose={onClose} onPrevious={onPrevious} onNext={onNext} variant="drawer" keyboard={target !== null} />
    </Drawer>
  );
}
