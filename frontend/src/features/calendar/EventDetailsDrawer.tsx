import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import {
  Ban,
  BanknoteX,
  BriefcaseBusiness,
  CalendarDays,
  CircleCheck,
  Clock3,
  ExternalLink,
  FileText,
  Globe2,
  Mail,
  NotebookText,
  Pencil,
  RotateCcw,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { motion, type Variants } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import type { InterviewStatus } from "@/shared/api/interviews";
import { formatDateTimeMedium } from "@/shared/time/formatTime";
import { formatTimeZoneLabel } from "@/shared/time/timeZones";
import type { MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import { useCalendar } from "@/features/calendar/CalendarContext";
import { eventStateLabels, liveness, type CalendarEvent } from "@/features/calendar/calendarModel";
import { countdown, formatDuration, formatMinute, zonedDayAndMinute } from "@/features/calendar/dateMath";
import { eventColors } from "@/features/calendar/palette";
import { formatDay } from "@/features/calendar/viewRange";
import { StatusChip } from "@/ui/page";
import type { StatusTone } from "@/ui/status";
import { reducedVariants } from "@/ui/motion";

const stateTones: Record<CalendarEvent["state"], StatusTone> = {
  upcoming: "violet",
  "needs-outcome": "amber",
  finished: "green",
  "not-billed": "sky",
  cancelled: "gray",
  tentative: "sky",
};

const list: Variants = { initial: {}, enter: { transition: { staggerChildren: 0.035, delayChildren: 0.08 } } };
const item: Variants = {
  initial: { opacity: 0, y: 10 },
  enter: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 420, damping: 34 } },
};

type EventDetailsDrawerProps = {
  event: CalendarEvent | null;
  canEdit: boolean;
  /** The other zone worth showing (app vs device), or null when they match. */
  otherTimeZone: string | null;
  pendingStatus: boolean;
  onClose: () => void;
  onStatus: (event: CalendarEvent, status: InterviewStatus) => void;
  onEdit: (event: CalendarEvent) => void;
  onDelete: (event: CalendarEvent) => void;
  onReadMail: (target: MailReaderTarget) => void;
};

export function EventDetailsDrawer(props: EventDetailsDrawerProps) {
  // Keep the last event while the drawer slides out.
  const [shown, setShown] = useState<CalendarEvent | null>(props.event);
  useEffect(() => {
    if (props.event) setShown(props.event);
  }, [props.event]);
  return (
    <Drawer
      anchor="right"
      open={props.event !== null}
      onClose={props.onClose}
      slotProps={{ paper: { sx: { width: { xs: "100%", sm: 440 }, borderLeft: 0, display: "flex", flexDirection: "column" } }, backdrop: { sx: { backdropFilter: "blur(2px)" } } }}
    >
      {shown ? <DetailsContent key={shown.id} {...props} event={shown} /> : null}
    </Drawer>
  );
}

function DetailsContent({ event, canEdit, otherTimeZone, pendingStatus, onClose, onStatus, onEdit, onDelete, onReadMail }: EventDetailsDrawerProps & { event: CalendarEvent }) {
  const theme = useTheme();
  const { settings, mode, timeZone, now, reduced } = useCalendar();
  const colors = eventColors(event, settings.colorBy, settings.theme, mode);
  const interview = event.interview;
  const suggestion = event.suggestion;
  const live = liveness(event, now, settings.soonMinutes);
  const dark = mode === "dark";
  const variants = reduced ? reducedVariants : item;
  const other = otherTimeZone ? zonedDayAndMinute(event.start, otherTimeZone) : null;

  return (
    <>
      {/* Header band */}
      <Box
        sx={{
          position: "relative",
          px: 3,
          pt: 2.5,
          pb: 2.25,
          background: `linear-gradient(160deg, ${alpha(colors.solid, dark ? 0.32 : 0.16)} 0%, ${alpha(colors.solid, dark ? 0.08 : 0.04)} 70%, transparent 100%)`,
          borderBottom: `1px solid ${theme.palette.divider}`,
          "&::before": { content: '""', position: "absolute", left: 0, right: 0, top: 0, height: 4, bgcolor: colors.solid },
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
          <StatusChip status={eventStateLabels[event.state]} tone={stateTones[event.state]} />
          {live ? <StatusChip status={live === "live" ? "Happening now" : `Starts ${countdown(event.start - now)}`} tone="indigo" /> : null}
          <Box sx={{ flex: 1 }} />
          <IconButton aria-label="Close details" onClick={onClose} size="small">
            <X size={18} />
          </IconButton>
        </Box>
        <Typography component="h2" sx={{ m: 0, fontSize: 22, lineHeight: "28px", fontWeight: 750, letterSpacing: "-0.2px", textDecoration: event.state === "cancelled" ? "line-through" : "none" }}>
          {event.company || "Interview"}
        </Typography>
        {event.position ? <Typography sx={{ mt: 0.25, fontSize: 14.5, color: "text.secondary", fontWeight: 550 }}>{event.position}</Typography> : null}
        {event.title ? (
          <Box sx={{ mt: 1.25, display: "inline-flex", alignItems: "center", gap: 0.75, px: 1, py: "3px", borderRadius: "6px", bgcolor: alpha(colors.solid, dark ? 0.22 : 0.12), fontSize: 12.5, fontWeight: 650 }}>
            {event.title}
          </Box>
        ) : null}
      </Box>

      <motion.div variants={list} initial="initial" animate="enter" style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "grid", gap: 16, alignContent: "start" }}>
        {event.rejected && interview?.rejection ? (
          <motion.div variants={variants}>
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => onReadMail({ mailboxId: interview.rejection!.mailboxId, id: interview.rejection!.messageId, subject: interview.rejection!.subject, from: interview.rejection!.from })}>
                  Read
                </Button>
              }
            >
              A rejection arrived {formatDateTimeMedium(interview.rejection.receivedAt, timeZone)}. Cancel this interview, or keep it from Job Application.
            </Alert>
          </motion.div>
        ) : null}
        {event.state === "not-billed" ? (
          <motion.div variants={variants}>
            <Alert severity="info" icon={<BanknoteX size={18} />}>
              Finished, not billed: it took place, but Financial and invoices don&apos;t count it.
            </Alert>
          </motion.div>
        ) : null}
        {event.state === "needs-outcome" ? (
          <motion.div variants={variants}>
            <Alert severity="warning">This interview&apos;s time has passed. Mark it finished (it counts on Financial) or cancelled.</Alert>
          </motion.div>
        ) : null}
        {event.kind === "suggestion" ? (
          <motion.div variants={variants}>
            <Alert severity="info" icon={<Mail size={18} />}>
              Found in your mail{suggestion?.sameAsInterviewId ? " — probably a new time for an interview already on your list" : ""}. It isn&apos;t on your interview list yet: review it in Job Application to add it.
            </Alert>
          </motion.div>
        ) : null}

        <motion.div variants={variants}>
          <DetailRow icon={CalendarDays} label="Date">
            {formatDay(event.day, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
          </DetailRow>
        </motion.div>
        <motion.div variants={variants}>
          <DetailRow icon={Clock3} label="Time">
            {formatMinute(event.startMinute, settings.timeFormat)} – {formatMinute(event.endMinute, settings.timeFormat)}
            <Box component="span" sx={{ color: "text.secondary" }}>
              {" "}
              · {formatDuration(event.durationMinutes)}
              {event.durationKnown ? "" : " (default length)"}
            </Box>
          </DetailRow>
        </motion.div>
        <motion.div variants={variants}>
          <DetailRow icon={Globe2} label="Time zone">
            {formatTimeZoneLabel(timeZone, new Date(event.start))}
            {other && otherTimeZone ? (
              <Box sx={{ fontSize: 12.5, color: "text.secondary", mt: 0.25 }}>
                {formatMinute(other.minute, settings.timeFormat)}
                {other.day !== event.day ? ` (${formatDay(other.day, { weekday: "short", month: "short", day: "numeric" })})` : ""} in {formatTimeZoneLabel(otherTimeZone, new Date(event.start))}
              </Box>
            ) : null}
          </DetailRow>
        </motion.div>
        {event.profileTitle ? (
          <motion.div variants={variants}>
            <DetailRow icon={UserRound} label="Profile">
              {event.profileTitle}
            </DetailRow>
          </motion.div>
        ) : null}
        {interview?.listingId ? (
          <motion.div variants={variants}>
            <DetailRow icon={BriefcaseBusiness} label="Job">
              {interview.listingId}
              {interview.linked ? "" : <Box component="span" sx={{ color: "text.secondary" }}> · no longer on the profile sheet</Box>}
            </DetailRow>
          </motion.div>
        ) : null}
        {interview?.notes ? (
          <motion.div variants={variants}>
            <DetailRow icon={NotebookText} label="Notes">
              <Box sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{interview.notes}</Box>
            </DetailRow>
          </motion.div>
        ) : null}

        <motion.div variants={variants} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {interview?.link ? (
            <Button size="small" variant="outlined" href={interview.link} target="_blank" rel="noopener noreferrer" startIcon={<ExternalLink size={14} />}>
              Job posting
            </Button>
          ) : null}
          {interview?.resumeUrl ? (
            <Button size="small" variant="outlined" href={interview.resumeUrl} target="_blank" rel="noopener noreferrer" startIcon={<FileText size={14} />}>
              Resume
            </Button>
          ) : null}
          {interview?.source === "mail" && interview.mailConnectionId ? (
            <Button size="small" variant="outlined" startIcon={<Mail size={14} />} onClick={() => onReadMail({ mailboxId: interview.mailConnectionId!, id: interview.messageId })}>
              Open mail
            </Button>
          ) : null}
          {suggestion ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<Mail size={14} />}
              onClick={() => onReadMail({ mailboxId: suggestion.mailConnectionId, id: suggestion.messageId, subject: suggestion.subject, from: suggestion.from })}
            >
              Open mail
            </Button>
          ) : null}
        </motion.div>
        {interview ? (
          <motion.div variants={variants}>
            <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
              {interview.source === "mail" ? "Added from mail" : "Added by hand"} · {formatDateTimeMedium(interview.createdAt, timeZone)}
              {interview.statusChangedAt ? ` · status changed ${formatDateTimeMedium(interview.statusChangedAt, timeZone)}` : ""}
            </Typography>
          </motion.div>
        ) : null}
      </motion.div>

      {/* Actions */}
      <Box sx={{ px: 3, py: 2, borderTop: `1px solid ${theme.palette.divider}`, bgcolor: theme.palette.surface.subtle, display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
        {event.kind === "suggestion" ? (
          <Button component={RouterLink} to="/job-application?tab=interviews" variant="contained" size="small" onClick={onClose}>
            Review in Job Application
          </Button>
        ) : canEdit && interview ? (
          <>
            {interview.status === "not-started" ? (
              <>
                <Button size="small" variant="contained" color="success" startIcon={<CircleCheck size={15} />} disabled={pendingStatus} onClick={() => onStatus(event, "finished")}>
                  Mark finished
                </Button>
                <Tooltip title="It took place, but Financial doesn't count it">
                  <Button size="small" variant="outlined" color="info" startIcon={<BanknoteX size={15} />} disabled={pendingStatus} onClick={() => onStatus(event, "not-billed")}>
                    Not billed
                  </Button>
                </Tooltip>
                <Button size="small" variant="outlined" color="inherit" startIcon={<Ban size={15} />} disabled={pendingStatus} onClick={() => onStatus(event, "cancelled")}>
                  Cancel
                </Button>
              </>
            ) : (
              <>
                {interview.status === "finished" ? (
                  <Tooltip title="Keep it as held, but stop counting it on Financial">
                    <Button size="small" variant="outlined" color="info" startIcon={<BanknoteX size={15} />} disabled={pendingStatus} onClick={() => onStatus(event, "not-billed")}>
                      Don&apos;t bill
                    </Button>
                  </Tooltip>
                ) : interview.status === "not-billed" ? (
                  <Tooltip title="Count it on Financial">
                    <Button size="small" variant="outlined" color="success" startIcon={<CircleCheck size={15} />} disabled={pendingStatus} onClick={() => onStatus(event, "finished")}>
                      Bill it
                    </Button>
                  </Tooltip>
                ) : null}
                <Button size="small" variant="outlined" startIcon={<RotateCcw size={15} />} disabled={pendingStatus} onClick={() => onStatus(event, "not-started")}>
                  Reopen
                </Button>
              </>
            )}
            <Box sx={{ flex: 1 }} />
            <Tooltip title="Edit">
              <IconButton aria-label="Edit interview" onClick={() => onEdit(event)}>
                <Pencil size={17} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Delete">
              <IconButton aria-label="Delete interview" onClick={() => onDelete(event)} sx={{ "&:hover": { color: "error.main" } }}>
                <Trash2 size={17} />
              </IconButton>
            </Tooltip>
          </>
        ) : (
          <Link component={RouterLink} to="/job-application?tab=interviews" underline="hover" sx={{ fontSize: 13, fontWeight: 600 }}>
            Open in Job Application
          </Link>
        )}
      </Box>
    </>
  );
}

function DetailRow({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "32px minmax(0, 1fr)", gap: 1.5, alignItems: "start" }}>
      <Box sx={{ width: 32, height: 32, borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: theme.palette.surface.subtle, color: "text.secondary" }}>
        <Icon size={16} aria-hidden />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="overline" component="div" sx={{ color: "text.secondary", lineHeight: "14px", fontSize: 10.5 }}>
          {label}
        </Typography>
        <Box sx={{ fontSize: 14, fontWeight: 550, mt: "2px" }}>{children}</Box>
      </Box>
    </Box>
  );
}
