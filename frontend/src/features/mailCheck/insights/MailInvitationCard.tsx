import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { alpha, useTheme } from "@mui/material/styles";
import { CalendarDays, Clock, Download, Globe, MapPin, UserRound, Users, Video } from "lucide-react";
import type { ReactNode } from "react";
import type { MailInvitation } from "@/shared/types/mailCheck";
import { StatusChip } from "@/ui/page";
import type { StatusTone } from "@/ui/status";

function isValidZone(zone: string | null | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function toDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "Wed, Dec 30, 2026 · 3:00 – 3:45 PM" in `timeZone`. */
function formatWhen(start: Date, end: Date | null, timeZone: string): string {
  const day = new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const time = new Intl.DateTimeFormat(undefined, { timeZone, hour: "numeric", minute: "2-digit" });
  if (!end || end.getTime() <= start.getTime()) {
    return `${day.format(start)} · ${time.format(start)}`;
  }
  if (day.format(start) === day.format(end)) {
    return `${day.format(start)} · ${time.formatRange(start, end)}`;
  }
  const full = new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return full.formatRange(start, end);
}

/** All-day dates are midnight UTC with an exclusive end. */
function formatAllDay(start: Date, end: Date | null): string {
  const day = new Intl.DateTimeFormat(undefined, { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const last = end ? new Date(end.getTime() - 86_400_000) : start;
  return last.getTime() > start.getTime() ? `${day.formatRange(start, last)} · All day` : `${day.format(start)} · All day`;
}

function formatDuration(start: Date, end: Date | null): string | null {
  if (!end) return null;
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
  if (minutes <= 0) return null;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

function zoneName(zone: string, at: Date): string {
  const part = new Intl.DateTimeFormat(undefined, { timeZone: zone, timeZoneName: "short" })
    .formatToParts(at)
    .find((item) => item.type === "timeZoneName")?.value;
  return part ? `${zone.replace(/_/g, " ")} (${part})` : zone.replace(/_/g, " ");
}

// ---- .ics download ----

function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function icsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsDate(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

/** Folds lines longer than 75 characters (continuation lines start with a space). */
function fold(line: string): string {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let index = 75; index < line.length; index += 74) parts.push(` ${line.slice(index, index + 74)}`);
  return parts.join("\r\n");
}

function buildInvitationIcs(invitation: MailInvitation, now: Date = new Date()): string | null {
  const start = toDate(invitation.start);
  if (!start) return null;
  const end = toDate(invitation.end);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Flexis//Mail Check//EN", "METHOD:PUBLISH", "BEGIN:VEVENT"];
  lines.push(`UID:${invitation.uid || `${start.getTime()}-${Math.random().toString(36).slice(2)}@flexis`}`);
  lines.push(`DTSTAMP:${icsUtc(now)}`);
  if (invitation.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${icsDate(start)}`);
    lines.push(`DTEND;VALUE=DATE:${icsDate(end && end > start ? end : new Date(start.getTime() + 86_400_000))}`);
  } else {
    lines.push(`DTSTART:${icsUtc(start)}`);
    if (end && end > start) lines.push(`DTEND:${icsUtc(end)}`);
  }
  if (invitation.sequence != null) lines.push(`SEQUENCE:${invitation.sequence}`);
  lines.push(`SUMMARY:${icsText(invitation.title || "Meeting")}`);
  const location = invitation.location || invitation.meetingUrl;
  if (location) lines.push(`LOCATION:${icsText(location)}`);
  if (invitation.meetingUrl) {
    lines.push(`URL:${invitation.meetingUrl}`);
    lines.push(`DESCRIPTION:${icsText(`Join: ${invitation.meetingUrl}`)}`);
  }
  if (invitation.organizer?.email) {
    const name = invitation.organizer.name ? `;CN="${invitation.organizer.name.replace(/"/g, "'")}"` : "";
    lines.push(`ORGANIZER${name}:mailto:${invitation.organizer.email}`);
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

function downloadIcs(invitation: MailInvitation) {
  const ics = buildInvitationIcs(invitation);
  if (!ics) return;
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${(invitation.title || "invitation").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "invitation"}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

// ---- Card ----

const methodBadge: Record<string, { label: string; tone: StatusTone }> = {
  request: { label: "Invitation", tone: "indigo" },
  updated: { label: "Updated", tone: "amber" },
  cancel: { label: "Cancelled", tone: "red" },
  reply: { label: "Reply", tone: "gray" },
  publish: { label: "Event", tone: "sky" },
  unknown: { label: "Event", tone: "sky" },
};

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, fontSize: 13, minWidth: 0 }}>
      <Box sx={{ color: "text.secondary", display: "inline-flex", pt: "2px", flexShrink: 0 }}>{icon}</Box>
      <Box sx={{ minWidth: 0, wordBreak: "break-word" }}>{children}</Box>
    </Box>
  );
}

/** The calendar invitation a mail carries: when, where, who, join link and "Add to calendar". */
export function MailInvitationCard({ invitation, timeZone }: { invitation: MailInvitation; timeZone: string }) {
  const theme = useTheme();
  const start = toDate(invitation.start);
  const end = toDate(invitation.end);
  const cancelled = invitation.method === "cancel";
  const badge = invitation.method === "request" && invitation.updated ? methodBadge.updated : methodBadge[invitation.method] ?? methodBadge.unknown;
  const originalZone = !invitation.allDay && isValidZone(invitation.timeZoneId) ? invitation.timeZoneId : null;
  const showOriginal =
    start !== null && originalZone !== null && formatWhen(start, end, originalZone) !== formatWhen(start, end, timeZone);
  const duration = start && !invitation.allDay ? formatDuration(start, end) : null;
  const organizer = invitation.organizer;
  const organizerText = organizer
    ? organizer.name && organizer.email && organizer.name !== organizer.email
      ? `${organizer.name} <${organizer.email}>`
      : organizer.name || organizer.email
    : null;
  const location =
    invitation.location && invitation.location.trim() !== invitation.meetingUrl ? invitation.location.trim() : null;
  const accent = cancelled ? theme.palette.error.main : theme.palette.primary.main;

  return (
    <Box
      aria-label="Calendar invitation"
      sx={{
        borderRadius: "10px",
        border: `1px solid ${alpha(accent, 0.35)}`,
        bgcolor: alpha(accent, theme.palette.mode === "dark" ? 0.07 : 0.035),
        px: 1.75,
        py: 1.25,
        display: "grid",
        gap: 0.75,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, fontSize: 11.5, fontWeight: 650, letterSpacing: "0.5px", textTransform: "uppercase", color: cancelled ? "error.main" : "primary.main" }}>
          <CalendarDays size={13} />
          Calendar invitation
        </Box>
        <StatusChip status={badge.label} tone={badge.tone} />
      </Box>
      <Box sx={{ fontSize: 15, fontWeight: 650, wordBreak: "break-word", textDecoration: cancelled ? "line-through" : "none" }}>
        {invitation.title || "Untitled event"}
      </Box>
      {start ? (
        <Row icon={<Clock size={14} />}>
          <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", textDecoration: cancelled ? "line-through" : "none" }}>
            {invitation.allDay ? formatAllDay(start, end) : formatWhen(start, end, timeZone)}
          </Box>
          {duration ? (
            <Box component="span" sx={{ color: "text.secondary" }}>
              {" "}
              · {duration}
            </Box>
          ) : null}
          {showOriginal && originalZone ? (
            <Box sx={{ fontSize: 12, color: "text.secondary", display: "flex", alignItems: "center", gap: 0.5, mt: 0.25 }}>
              <Globe size={12} />
              {formatWhen(start, end, originalZone)} · {zoneName(originalZone, start)}
            </Box>
          ) : null}
        </Row>
      ) : (
        <Row icon={<Clock size={14} />}>
          <Box component="span" sx={{ color: "text.secondary" }}>
            No time in the invitation
          </Box>
        </Row>
      )}
      {location ? <Row icon={<MapPin size={14} />}>{location}</Row> : null}
      {organizerText ? (
        <Row icon={<UserRound size={14} />}>
          <Box component="span" sx={{ color: "text.secondary" }}>
            Organizer:{" "}
          </Box>
          {organizerText}
        </Row>
      ) : null}
      {invitation.attendeeCount > 0 ? (
        <Row icon={<Users size={14} />}>
          {invitation.attendeeCount} {invitation.attendeeCount === 1 ? "guest" : "guests"}
        </Row>
      ) : null}
      {(invitation.meetingUrl && !cancelled) || (start && !cancelled) ? (
        <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap", "& .MuiButton-root": { whiteSpace: "nowrap" } }}>
          {invitation.meetingUrl && !cancelled ? (
            <Button size="small" variant="contained" href={invitation.meetingUrl} target="_blank" rel="noopener noreferrer" startIcon={<Video size={14} />}>
              {invitation.meetingProvider ? `Join ${invitation.meetingProvider}` : "Join meeting"}
            </Button>
          ) : null}
          {start && !cancelled ? (
            <Button size="small" variant="text" onClick={() => downloadIcs(invitation)} startIcon={<Download size={14} />}>
              Add to calendar
            </Button>
          ) : null}
        </Box>
      ) : null}
    </Box>
  );
}
