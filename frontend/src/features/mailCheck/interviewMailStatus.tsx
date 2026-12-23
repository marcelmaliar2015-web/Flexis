import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { alpha, useTheme } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck2, CalendarClock, CalendarX2 } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { FlexisTag } from "@/features/mailCheck/insights/FlexisTag";
import { getInterviews, interviewsQueryKey } from "@/shared/api/interviews";
import { getMailMessageState, mailMessageStateQueryKey } from "@/shared/api/mailCheck";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { formatDateTimeMedium } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { StatusChip } from "@/ui/page";

/** What became of a mail that scheduled an interview (from the interviews board, ADR 066 Interviews tab). */
export type InterviewMailLink = {
  mailConnectionId: string;
  messageId: string;
  state: "added" | "pending" | "dismissed";
  interviewId: string | null;
  suggestionId: string | null;
  scheduledAt: string | null;
};

const linkKey = (mailboxId: string, messageId: string) => `${mailboxId}|${messageId}`;

/** Mail → interview state, shared by the inbox rows and the reader. Empty when the Interviews tab is hidden. */
export function useInterviewMailLinks(): Map<string, InterviewMailLink> {
  const canView = usePermissions().canViewTab("JobApplication", "interviews");
  const query = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, enabled: canView, staleTime: 60_000 });
  return useMemo(() => {
    const links = (query.data as { mailLinks?: InterviewMailLink[] } | undefined)?.mailLinks ?? [];
    return new Map(links.map((link) => [linkKey(link.mailConnectionId, link.messageId), link]));
  }, [query.data]);
}

export function findInterviewMailLink(links: Map<string, InterviewMailLink>, mailboxId: string, messageId: string) {
  return links.get(linkKey(mailboxId, messageId)) ?? null;
}

const chip: Record<InterviewMailLink["state"], { label: string; tone: "green" | "amber" | "gray"; title: string }> = {
  added: { label: "Interview added", tone: "green", title: "This interview is on your Interviews list and Calendar." },
  pending: { label: "Needs review", tone: "amber", title: "Flexis found an interview in this mail. Open it to review and add it." },
  dismissed: { label: "Dismissed", tone: "gray", title: "The interview suggestion from this mail was dismissed." },
};

/** A small status next to a mail's label in the list. Display only: the row itself is the button. */
export function InterviewMailChip({ link }: { link: InterviewMailLink | null }) {
  if (!link) return null;
  const meta = chip[link.state];
  return (
    <Box component="span" title={meta.title} sx={{ display: "inline-flex" }}>
      <StatusChip status={meta.label} tone={meta.tone} />
    </Box>
  );
}

/** The reader's interview card, beside the job application match: what Flexis did with the interview this mail scheduled. */
export function MailReaderInterview({ mailboxId, messageId, onNavigate }: { mailboxId: string; messageId: string; onNavigate: () => void }) {
  const theme = useTheme();
  const navigate = useNavigate();
  const timeZone = useTimeZone();
  const links = useInterviewMailLinks();
  const canView = usePermissions().canViewTab("JobApplication", "interviews");
  // Same query (and cache) as the reader's label chips.
  const stateQuery = useQuery({ queryKey: mailMessageStateQueryKey(mailboxId, messageId), queryFn: () => getMailMessageState(mailboxId, messageId), retry: false });
  const link = findInterviewMailLink(links, mailboxId, messageId);
  if (!canView || (!link && stateQuery.data?.labelSlug !== "scheduled")) return null;

  const go = (path: string) => {
    onNavigate();
    navigate(path);
  };
  const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const accent = link?.state === "added" ? theme.palette.success.main : link?.state === "pending" ? theme.palette.warning.main : theme.palette.text.secondary;
  const Icon = link?.state === "added" ? CalendarCheck2 : link?.state === "dismissed" ? CalendarX2 : CalendarClock;

  const text =
    link?.state === "added"
      ? link.scheduledAt
        ? `On your calendar for ${formatDateTimeMedium(link.scheduledAt, timeZone)}.`
        : "On your Interviews list (no time set yet)."
      : link?.state === "pending"
        ? `Flexis found an interview${link.scheduledAt ? ` on ${formatDateTimeMedium(link.scheduledAt, timeZone)}` : ""}. Review it to add it to Interviews and the Calendar.`
        : link?.state === "dismissed"
          ? "The interview suggestion from this mail was dismissed."
          : "Flexis is reading the interview from this mail; it shows here within a few minutes.";

  return (
    <Box
      sx={{
        borderRadius: "10px",
        border: `1px solid ${alpha(accent, link ? 0.35 : 0.2)}`,
        bgcolor: link ? alpha(accent, theme.palette.mode === "dark" ? 0.07 : 0.035) : "transparent",
        px: 1.75,
        py: 1.25,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, fontSize: 11.5, fontWeight: 650, letterSpacing: "0.5px", textTransform: "uppercase", color: link ? accent : "text.secondary", mb: 0.5 }}>
        <Icon size={13} />
        Interview
        {link ? <InterviewMailChip link={link} /> : null}
        <FlexisTag />
      </Box>
      <Box sx={{ fontSize: 13, color: "text.secondary" }}>{text}</Box>
      {link && link.state !== "dismissed" ? (
        <Box sx={{ display: "flex", gap: 0.75, mt: 1.25, flexWrap: "wrap", "& .MuiButton-root": { whiteSpace: "nowrap" } }}>
          {link.state === "pending" ? (
            <Button size="small" variant="contained" color="warning" onClick={() => go("/job-application?tab=interviews")}>
              Review & add
            </Button>
          ) : (
            <>
              {link.scheduledAt ? (
                <Button size="small" variant="contained" onClick={() => go(`/calendar?view=day&date=${dayOf(link.scheduledAt!)}`)}>
                  Open in Calendar
                </Button>
              ) : null}
              <Button size="small" variant={link.scheduledAt ? "text" : "contained"} onClick={() => go("/job-application?tab=interviews")}>
                Open in Interviews
              </Button>
            </>
          )}
        </Box>
      ) : null}
    </Box>
  );
}
