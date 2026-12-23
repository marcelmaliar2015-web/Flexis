import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { ExternalLink, Pin } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { MailReader, MailReaderDrawer, senderInitials, senderName, senderTint, type MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import { mailLabelTone } from "@/features/mailCheck/mailCheckParts";
import { InterviewMailChip, findInterviewMailLink, useInterviewMailLinks, type InterviewMailLink } from "@/features/mailCheck/interviewMailStatus";
import { mailboxMessageUrl, providerLabel } from "@/features/mailCheck/mailCheckUi";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { MailCheckInboxItem, MailCheckTrashItem } from "@/shared/types/mailCheck";
import { Bone, StatusChip } from "@/ui/page";
import { cssTransition } from "@/ui/motion";

/** One mail in a list, normalized from inbox / need-action / trash items. */
export type MailRow = {
  key: string;
  mailboxId: string;
  id: string;
  threadId: string;
  subject: string;
  from: string;
  /** ISO or RFC date text; unparseable values are shown as they are. */
  date: string | null;
  snippet: string;
  label: string;
  labelSlug: string;
  pinned?: boolean;
  /** Undefined when the source doesn't say. */
  unread?: boolean;
  labelTitle?: string;
  mailboxEmail: string;
  mailboxProvider: string;
};

export function rowFromInbox(item: MailCheckInboxItem): MailRow {
  return {
    key: `${item.mailboxId}-${item.id}`,
    mailboxId: item.mailboxId,
    id: item.id,
    threadId: item.threadId,
    subject: item.subject,
    from: item.from,
    date: item.date || null,
    snippet: item.snippet,
    label: item.label,
    labelSlug: item.labelSlug,
    pinned: item.starred,
    mailboxEmail: item.mailboxEmail,
    mailboxProvider: item.mailboxProvider,
  };
}

export function rowFromTrash(item: MailCheckTrashItem): MailRow {
  return {
    key: `${item.mailboxId}-${item.id}`,
    mailboxId: item.mailboxId,
    id: item.id,
    threadId: item.threadId,
    subject: item.subject,
    from: item.from,
    date: item.receivedAt,
    snippet: item.snippet,
    label: item.label,
    labelSlug: item.labelSlug,
    unread: !item.read,
    labelTitle: item.checked ? "Labeled by Mail Check" : "Has the Mail Check label in the mailbox",
    mailboxEmail: item.mailboxEmail,
    mailboxProvider: item.mailboxProvider,
  };
}

function targetOf(row: MailRow): MailReaderTarget {
  return { mailboxId: row.mailboxId, id: row.id, subject: row.subject, from: row.from, provider: row.mailboxProvider, threadId: row.threadId };
}

/** Mail-client time: time today, "Dec 3" this year, else a short date. Full date in the title. */
function useMailTime() {
  const timeZone = useTimeZone();
  return useMemo(() => {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    const year = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric" });
    const time = new Intl.DateTimeFormat(undefined, { timeZone, hour: "numeric", minute: "2-digit" });
    const monthDay = new Intl.DateTimeFormat(undefined, { timeZone, month: "short", day: "numeric" });
    const full = new Intl.DateTimeFormat(undefined, { timeZone, dateStyle: "medium", timeStyle: "short" });
    const short = new Intl.DateTimeFormat(undefined, { timeZone, year: "numeric", month: "short", day: "numeric" });
    return (value: string | null): { text: string; title: string } => {
      if (!value) return { text: "", title: "" };
      const ms = Date.parse(value);
      if (Number.isNaN(ms)) return { text: value, title: value };
      const now = Date.now();
      const text = day.format(ms) === day.format(now) ? time.format(ms) : year.format(ms) === year.format(now) ? monthDay.format(ms) : short.format(ms);
      return { text, title: full.format(ms) };
    };
  }, [timeZone]);
}

function MailListRow({ row, selected, onSelect, showMailbox, compact, interview }: { row: MailRow; selected: boolean; onSelect: () => void; showMailbox: boolean; compact: boolean; interview: InterviewMailLink | null }) {
  const theme = useTheme();
  const formatTime = useMailTime();
  const when = formatTime(row.date);
  const unread = row.unread === true;
  const tint = senderTint(row.from, theme.palette.mode);
  const providerName = row.mailboxProvider === "outlook" ? "Outlook" : "Gmail";
  return (
    <Box
      component="li"
      sx={{
        position: "relative",
        listStyle: "none",
        "&:hover .mail-row-open, &:focus-within .mail-row-open": { opacity: 1 },
        "& + li": { borderTop: `1px solid ${theme.palette.divider}` },
      }}
    >
      <ButtonBase
        data-mail-row
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        aria-label={`${senderName(row.from)}: ${row.subject || "(no subject)"}${unread ? ", unread" : ""}`}
        sx={{
          width: "100%",
          textAlign: "left",
          display: "flex",
          alignItems: "flex-start",
          gap: 1.5,
          px: 2,
          py: compact ? 1.25 : 1.5,
          position: "relative",
          bgcolor: selected ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.14 : 0.07) : "transparent",
          transition: cssTransition("instant", "background-color"),
          "&:hover": { bgcolor: selected ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.18 : 0.09) : theme.palette.surface.subtle },
          "&::before": {
            content: '""',
            position: "absolute",
            left: 0,
            top: 8,
            bottom: 8,
            width: 3,
            borderRadius: "0 3px 3px 0",
            bgcolor: "primary.main",
            opacity: selected ? 1 : 0,
            transform: selected ? "scaleY(1)" : "scaleY(0.4)",
            transition: cssTransition("base", "opacity", "transform"),
          },
          "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: -2 },
        }}
      >
        <Avatar sx={{ width: 34, height: 34, fontSize: 12.5, fontWeight: 650, bgcolor: tint.bg, color: tint.fg, mt: 0.25, flexShrink: 0 }}>{senderInitials(row.from)}</Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
            {unread ? <Box component="span" aria-hidden sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: "primary.main", flexShrink: 0, alignSelf: "center" }} /> : null}
            <Box sx={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: unread ? 700 : 600, color: "text.primary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{senderName(row.from)}</Box>
            {row.pinned ? (
              <Box component="span" title="Pinned" sx={{ color: "warning.main", display: "inline-flex", alignSelf: "center" }}>
                <Pin size={13} aria-label="Pinned" />
              </Box>
            ) : null}
            <Box component="span" title={when.title} sx={{ fontSize: 12, color: unread ? "text.primary" : "text.secondary", fontWeight: unread ? 650 : 500, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
              {when.text}
            </Box>
          </Box>
          <Box sx={{ fontSize: 13, fontWeight: unread ? 650 : 500, color: "text.primary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", mt: "1px" }}>{row.subject || "(no subject)"}</Box>
          {row.snippet ? (
            <Box sx={{ fontSize: 12.5, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", mt: "1px" }}>{row.snippet}</Box>
          ) : null}
          {row.label || showMailbox || interview ? (
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mt: 0.75, minWidth: 0, pr: 4 }}>
              {row.label ? (
                <Box component="span" title={row.labelTitle} sx={{ display: "inline-flex" }}>
                  <StatusChip status={row.label} tone={mailLabelTone(row.labelSlug)} />
                </Box>
              ) : null}
              <InterviewMailChip link={interview} />
              {showMailbox ? (
                <Box component="span" sx={{ fontSize: 11.5, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {providerLabel(row.mailboxProvider)} · {row.mailboxEmail}
                </Box>
              ) : null}
            </Box>
          ) : null}
        </Box>
      </ButtonBase>
      <Tooltip title={`Open in ${providerName} as ${row.mailboxEmail}`}>
        <IconButton
          className="mail-row-open"
          size="small"
          component="a"
          href={mailboxMessageUrl(row.mailboxProvider, row.threadId, row.id, row.mailboxEmail)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open in ${providerName}`}
          sx={{ position: "absolute", right: 10, bottom: 10, opacity: { xs: 1, md: 0 }, transition: cssTransition("fast", "opacity"), bgcolor: "background.paper", border: `1px solid ${theme.palette.divider}`, width: 26, height: 26 }}
        >
          <ExternalLink size={13} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

/** Skeleton rows matching the mail list. */
export function MailListSkeleton({ rows = 6 }: { rows?: number }) {
  const theme = useTheme();
  return (
    <Box role="status" aria-label="Loading mail">
      {Array.from({ length: rows }, (_, index) => (
        <Box key={index} sx={{ display: "flex", gap: 1.5, px: 2, py: 1.75, borderTop: index ? `1px solid ${theme.palette.divider}` : 0 }}>
          <Bone width={34} height={34} radius={17} />
          <Box sx={{ flex: 1, display: "grid", gap: 0.9 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between" }}>
              <Bone width={["38%", "46%", "32%"][index % 3]} height={10} />
              <Bone width={36} height={9} />
            </Box>
            <Bone width={["72%", "64%", "80%"][index % 3]} height={9} />
            <Bone width={["88%", "76%", "58%"][index % 3]} height={8} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

type MailSplitViewProps = {
  rows: MailRow[];
  /** This view is the visible tab (keyboard shortcuts only act on it). */
  active: boolean;
  /** Toolbar above the list (filters, search, counts). */
  toolbar?: ReactNode;
  /** Shown instead of the list (loading, empty, error). */
  placeholder?: ReactNode;
  /** Under the list (e.g. Load more). */
  footer?: ReactNode;
  showMailbox: boolean;
  label: string;
};

/**
 * Mail client layout: message list + reading pane on wide screens (≥ 1200 px); on narrower screens the list
 * fills the card and the reader opens as a drawer. j/k or ↑/↓ move between mails while a mail is open.
 */
export function MailSplitView({ rows, active, toolbar, placeholder, footer, showMailbox, label }: MailSplitViewProps) {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("lg"));
  const [selected, setSelected] = useState<{ key: string; target: MailReaderTarget } | null>(null);
  const interviewLinks = useInterviewMailLinks();
  const index = selected ? rows.findIndex((row) => row.key === selected.key) : -1;
  const select = useCallback((row: MailRow) => setSelected({ key: row.key, target: targetOf(row) }), []);
  const onPrevious = index > 0 ? () => select(rows[index - 1]) : undefined;
  const onNext = index >= 0 && index < rows.length - 1 ? () => select(rows[index + 1]) : undefined;
  const close = () => setSelected(null);

  const list = (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, height: "100%" }}>
      {toolbar ? <Box sx={{ px: 2, py: 1.5, borderBottom: `1px solid ${theme.palette.divider}`, flexShrink: 0 }}>{toolbar}</Box> : null}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: wide ? "auto" : "visible" }}>
        {placeholder ?? (
          <Box component="ul" aria-label={label} sx={{ m: 0, p: 0 }}>
            {rows.map((row) => (
              <MailListRow key={row.key} row={row} selected={selected?.key === row.key} onSelect={() => select(row)} showMailbox={showMailbox} compact={wide} interview={findInterviewMailLink(interviewLinks, row.mailboxId, row.id)} />
            ))}
          </Box>
        )}
        {footer && !placeholder ? <Box sx={{ borderTop: `1px solid ${theme.palette.divider}` }}>{footer}</Box> : null}
      </Box>
    </Box>
  );

  const frame = { bgcolor: "background.paper", border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", overflow: "hidden", minWidth: 0 } as const;

  if (!wide || (placeholder && rows.length === 0)) {
    // Narrow screens, or nothing to read yet (loading / empty / error): one column, no reading pane.
    return (
      <>
        <Box sx={{ ...frame, ...(wide ? { minHeight: 420 } : null) }}>{list}</Box>
        <MailReaderDrawer target={active ? selected?.target ?? null : null} onClose={close} onPrevious={onPrevious} onNext={onNext} />
      </>
    );
  }

  return (
    <Box
      sx={{
        ...frame,
        display: "grid",
        gridTemplateColumns: "minmax(340px, 400px) minmax(0, 1fr)",
        height: "max(600px, calc(100vh - 248px))",
      }}
    >
      <Box sx={{ borderRight: `1px solid ${theme.palette.divider}`, minHeight: 0, minWidth: 0 }}>{list}</Box>
      <Box sx={{ minHeight: 0, minWidth: 0 }}>
        <MailReader target={selected?.target ?? null} onClose={close} onPrevious={onPrevious} onNext={onNext} variant="pane" keyboard={active} />
      </Box>
    </Box>
  );
}
