import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { keyframes } from "@mui/material/styles";
import { Ban, BanknoteX, CircleCheck, Mail, TriangleAlert, XCircle } from "lucide-react";
import { memo, type CSSProperties } from "react";
import { useCalendar } from "@/features/calendar/CalendarContext";
import { eventStateLabels, liveness, type CalendarEvent } from "@/features/calendar/calendarModel";
import { formatMinute } from "@/features/calendar/dateMath";
import { eventColors, hatch, type EventColors } from "@/features/calendar/palette";
import { formatDay } from "@/features/calendar/viewRange";
import { cssTransition, reducedMotionQuery } from "@/ui/motion";

const soonPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 var(--cal-glow), 0 1px 2px rgba(15,18,34,.06); }
  50% { box-shadow: 0 0 0 5px transparent, 0 0 18px -2px var(--cal-glow); }
`;

export function timeRangeLabel(event: CalendarEvent, format: "12h" | "24h"): string {
  return `${formatMinute(event.startMinute, format)} – ${formatMinute(event.endMinute, format)}`;
}

export function eventAriaLabel(event: CalendarEvent, format: "12h" | "24h"): string {
  const parts = [
    event.company || "Interview",
    event.title,
    formatDay(event.day, { weekday: "long", month: "long", day: "numeric" }),
    timeRangeLabel(event, format),
    eventStateLabels[event.state],
  ];
  if (event.rejected) parts.push("rejection received");
  return parts.filter(Boolean).join(", ");
}

/** Small status glyph (never color alone). */
export function StateGlyph({ event, size = 12 }: { event: CalendarEvent; size?: number }) {
  const glyph = (Icon: typeof Ban, color: string, opacity = 1) => (
    <Box component="span" aria-hidden sx={{ display: "inline-flex", flexShrink: 0, color, opacity }}>
      <Icon size={size} />
    </Box>
  );
  if (event.rejected) return glyph(XCircle, "error.main");
  switch (event.state) {
    case "needs-outcome":
      return glyph(TriangleAlert, "warning.main");
    case "finished":
      return glyph(CircleCheck, "success.main", 0.9);
    case "not-billed":
      return glyph(BanknoteX, "info.main", 0.95);
    case "cancelled":
      return glyph(Ban, "text.secondary", 0.8);
    case "tentative":
      return glyph(Mail, "text.secondary", 0.9);
    default:
      return null;
  }
}

/** Shared surface styles for an event (fill, border, hatch, glow, cancelled strike). */
function surfaceSx(event: CalendarEvent, colors: EventColors, mode: "light" | "dark", live: "live" | "soon" | null, selected: boolean) {
  const tentative = event.state === "tentative";
  const cancelled = event.state === "cancelled";
  return {
    "--cal-glow": colors.glow,
    position: "relative" as const,
    overflow: "hidden",
    textAlign: "left" as const,
    color: "text.primary",
    bgcolor: tentative ? "transparent" : colors.bg,
    backgroundImage: tentative ? hatch(colors.solid, mode) : undefined,
    border: `1px ${tentative ? "dashed" : "solid"} ${selected ? colors.solid : colors.border}`,
    opacity: cancelled ? 0.58 : event.state === "finished" || event.state === "not-billed" ? 0.88 : 1,
    textDecoration: cancelled ? "line-through" : "none",
    textDecorationColor: cancelled ? colors.solid : undefined,
    boxShadow: selected ? `0 0 0 2px ${colors.glow}` : "none",
    transition: cssTransition("fast", "transform", "box-shadow", "background-color", "border-color"),
    animation: live && !selected ? `${soonPulse} ${live === "live" ? "1.6s" : "2.4s"} ease-in-out infinite` : "none",
    "&:hover": { bgcolor: tentative ? colors.bg : colors.bgHover, transform: "translateY(-1px)", boxShadow: `0 6px 16px -8px ${colors.glow}`, zIndex: 3 },
    "&.Mui-focusVisible": { outline: `2px solid ${colors.solid}`, outlineOffset: 1, zIndex: 3 },
    [reducedMotionQuery]: { animation: "none", "&:hover": { transform: "none" } },
  };
}

function LiveTag({ live, color }: { live: "live" | "soon"; color: string }) {
  return (
    <Box
      component="span"
      sx={{ fontSize: 9.5, fontWeight: 750, letterSpacing: ".5px", textTransform: "uppercase", px: "5px", py: "1px", borderRadius: "4px", color: "#fff", bgcolor: color, flexShrink: 0, textDecoration: "none" }}
    >
      {live === "live" ? "Now" : "Soon"}
    </Box>
  );
}

/** One-line chip for the month grid and the "+N more" list. */
export const EventChip = memo(function EventChip({ event }: { event: CalendarEvent }) {
  const { settings, mode, now, open, selectedId } = useCalendar();
  const colors = eventColors(event, settings.colorBy, settings.theme, mode);
  const live = liveness(event, now, settings.soonMinutes);
  const selected = selectedId === event.id;
  return (
    <ButtonBase
      onClick={(e) => {
        e.stopPropagation();
        open(event);
      }}
      aria-label={eventAriaLabel(event, settings.timeFormat)}
      sx={{
        ...surfaceSx(event, colors, mode, live, selected),
        width: "100%",
        height: 22,
        borderRadius: "6px",
        px: "6px",
        pl: "8px",
        gap: "5px",
        justifyContent: "flex-start",
        fontSize: 12,
        lineHeight: "20px",
        "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 3, bgcolor: colors.solid },
      }}
    >
      <Box component="span" sx={{ fontWeight: 600, color: "text.secondary", fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
        {formatMinute(event.startMinute, settings.timeFormat, true)}
      </Box>
      <Box component="span" sx={{ fontWeight: 650, minWidth: 0, flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {event.company || event.title || "Interview"}
      </Box>
      {live ? <LiveTag live={live} color={colors.solid} /> : <StateGlyph event={event} size={11} />}
    </ButtonBase>
  );
});

/** Positioned block in the week / day time grid; shows as much as its height allows. */
export const EventBlock = memo(function EventBlock({ event, style, height }: { event: CalendarEvent; style: CSSProperties; height: number }) {
  const { settings, mode, now, open, selectedId } = useCalendar();
  const colors = eventColors(event, settings.colorBy, settings.theme, mode);
  const live = liveness(event, now, settings.soonMinutes);
  const selected = selectedId === event.id;
  const tiny = height < 30;
  const small = height < 50;
  return (
    <ButtonBase
      onClick={(e) => {
        e.stopPropagation();
        open(event);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      aria-label={eventAriaLabel(event, settings.timeFormat)}
      style={style}
      sx={{
        ...surfaceSx(event, colors, mode, live, selected),
        position: "absolute",
        display: "flex",
        flexDirection: tiny ? "row" : "column",
        alignItems: tiny ? "center" : "stretch",
        justifyContent: "flex-start",
        gap: tiny ? "5px" : "1px",
        borderRadius: "8px",
        pl: "9px",
        pr: "6px",
        py: tiny ? 0 : "4px",
        fontSize: 12,
        lineHeight: "16px",
        backdropFilter: "blur(2px)",
        "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 4, bgcolor: colors.solid, borderRadius: "8px 0 0 8px" },
      }}
    >
      <Box component="span" sx={{ display: "flex", alignItems: "center", gap: "5px", minWidth: 0, width: tiny ? "auto" : "100%" }}>
        <Box component="span" sx={{ fontSize: 11, fontWeight: 600, color: "text.secondary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          {small ? formatMinute(event.startMinute, settings.timeFormat, true) : timeRangeLabel(event, settings.timeFormat)}
        </Box>
        <Box component="span" sx={{ flex: 1 }} />
        {live ? <LiveTag live={live} color={colors.solid} /> : <StateGlyph event={event} size={12} />}
      </Box>
      <Box component="span" sx={{ fontWeight: 700, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontSize: tiny ? 11.5 : 12.5 }}>
        {event.company || "Interview"}
      </Box>
      {event.state === "not-billed" && height >= 46 ? (
        <Box component="span" sx={{ alignSelf: "flex-start", fontSize: 10, fontWeight: 700, letterSpacing: ".3px", px: "5px", borderRadius: "4px", color: "info.main", border: 1, borderColor: "currentColor", lineHeight: "14px", textDecoration: "none" }}>
          Not billed
        </Box>
      ) : null}
      {height >= 64 && event.position ? (
        <Box component="span" sx={{ color: "text.secondary", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {event.position}
        </Box>
      ) : null}
      {height >= 84 && event.title ? (
        <Box component="span" sx={{ color: "text.secondary", fontStyle: event.state === "tentative" ? "italic" : "normal", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {event.title}
        </Box>
      ) : null}
      {height >= 104 && event.profileTitle ? (
        <Box component="span" sx={{ mt: "auto", fontSize: 11, color: "text.secondary", opacity: 0.85, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {event.profileTitle}
        </Box>
      ) : null}
    </ButtonBase>
  );
});

/** Colored dot used in legends, mini month and lists. */
export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <Box component="span" aria-hidden sx={{ width: size, height: size, borderRadius: "50%", bgcolor: color, flexShrink: 0, display: "inline-block" }} />;
}
