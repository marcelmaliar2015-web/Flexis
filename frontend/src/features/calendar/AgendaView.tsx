import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha, useTheme } from "@mui/material/styles";
import { CalendarSearch } from "lucide-react";
import { motion } from "motion/react";
import { memo, type ReactNode } from "react";
import { useCalendar } from "@/features/calendar/CalendarContext";
import { eventStateLabels, liveness, type CalendarEvent } from "@/features/calendar/calendarModel";
import { countdown, formatDuration, formatMinute, ymdOf } from "@/features/calendar/dateMath";
import { StateGlyph, eventAriaLabel } from "@/features/calendar/EventVisuals";
import { AgendaActivityRow } from "@/features/calendar/ActivityVisuals";
import { eventColors, hatch } from "@/features/calendar/palette";
import { formatDay, type ViewRange } from "@/features/calendar/viewRange";
import { EmptyState } from "@/ui/page";
import { cssTransition, staggerDelay, transition } from "@/ui/motion";

type AgendaViewProps = {
  range: ViewRange;
  byDay: Map<number, CalendarEvent[]>;
  /** Past, not started, before the range: shown first as "Past — needs outcome". */
  pastNeedsOutcome: CalendarEvent[];
};

export function AgendaView({ range, byDay, pastNeedsOutcome }: AgendaViewProps) {
  const { today, activity } = useCalendar();
  const groups = range.days.map((day) => ({ day, events: byDay.get(day) ?? [] })).filter((group) => group.events.length > 0 || activity.days.has(group.day));

  if (groups.length === 0 && pastNeedsOutcome.length === 0) {
    return <EmptyState icon={CalendarSearch} title="No interviews in this range" description="Nothing is scheduled in these days. Move ahead, widen the agenda range in Settings, or check your filters." />;
  }

  let order = 0;
  return (
    <Box sx={{ overflow: "auto", maxHeight: { xs: "calc(100dvh - 250px)", md: "calc(100dvh - 268px)" }, minHeight: 320, overscrollBehavior: "contain" }}>
      {pastNeedsOutcome.length > 0 ? (
        <AgendaGroup title="Past — needs outcome" subtitle={`${pastNeedsOutcome.length} to close`} tone="warning">
          {pastNeedsOutcome.map((event) => (
            <AgendaRow key={event.id} event={event} index={order++} showDate />
          ))}
        </AgendaGroup>
      ) : null}
      {groups.map(({ day, events }) => (
        <AgendaGroup
          key={day}
          title={day === today ? "Today" : day === today + 1 ? "Tomorrow" : formatDay(day, { weekday: "long" })}
          subtitle={formatDay(day, { month: "long", day: "numeric", year: ymdOf(day).year === ymdOf(today).year ? undefined : "numeric" })}
          tone={day === today ? "accent" : "default"}
        >
          {events.map((event) => (
            <AgendaRow key={event.id} event={event} index={order++} />
          ))}
          <AgendaActivityRow day={day} />
        </AgendaGroup>
      ))}
    </Box>
  );
}

function AgendaGroup({ title, subtitle, tone, children }: { title: string; subtitle: string; tone: "default" | "accent" | "warning"; children: ReactNode }) {
  const theme = useTheme();
  const { accent } = useCalendar();
  const color = tone === "accent" ? accent : tone === "warning" ? theme.palette.warning.main : theme.palette.text.primary;
  return (
    <Box component="section" aria-label={`${title}, ${subtitle}`}>
      <Box
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 2,
          display: "flex",
          alignItems: "baseline",
          gap: 1,
          px: 2.5,
          py: 1,
          bgcolor: alpha(theme.palette.background.paper, 0.94),
          backdropFilter: "blur(8px)",
          borderBottom: `1px solid ${theme.palette.divider}`,
          borderTop: `1px solid ${theme.palette.divider}`,
          mt: "-1px",
        }}
      >
        <Box sx={{ fontSize: 13.5, fontWeight: 750, color }}>{title}</Box>
        <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>{subtitle}</Box>
      </Box>
      <Box sx={{ display: "grid", gap: "6px", p: "10px 16px 14px" }}>{children}</Box>
    </Box>
  );
}

const AgendaRow = memo(function AgendaRow({ event, index, showDate = false }: { event: CalendarEvent; index: number; showDate?: boolean }) {
  const theme = useTheme();
  const { settings, mode, now, open, selectedId, reduced } = useCalendar();
  const colors = eventColors(event, settings.colorBy, settings.theme, mode);
  const stateColors = eventColors(event, "status", settings.theme, mode);
  const live = liveness(event, now, settings.soonMinutes);
  const selected = selectedId === event.id;
  const tentative = event.state === "tentative";
  const cancelled = event.state === "cancelled";
  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, transition: reduced ? transition.reduced : { ...transition.emphasized, delay: staggerDelay(index, 25) } }}
    >
      <ButtonBase
        onClick={() => open(event)}
        aria-label={eventAriaLabel(event, settings.timeFormat)}
        sx={{
          width: "100%",
          display: "grid",
          gridTemplateColumns: { xs: "72px 4px minmax(0, 1fr)", sm: "116px 4px minmax(0, 1fr) auto" },
          alignItems: "center",
          gap: 1.5,
          textAlign: "left",
          px: 1.5,
          py: 1.25,
          borderRadius: "10px",
          border: `1px ${tentative ? "dashed" : "solid"} ${selected ? colors.solid : "transparent"}`,
          backgroundImage: tentative ? hatch(colors.solid, mode) : undefined,
          opacity: cancelled ? 0.6 : 1,
          transition: cssTransition("fast", "background-color", "transform", "border-color", "box-shadow"),
          "&:hover": { bgcolor: colors.bg, transform: "translateX(2px)" },
          "&.Mui-focusVisible": { outline: `2px solid ${colors.solid}`, outlineOffset: 1 },
          ...(live ? { boxShadow: `inset 0 0 0 1px ${colors.border}, 0 6px 18px -10px ${colors.glow}`, bgcolor: colors.bg } : {}),
        }}
      >
        <Box sx={{ fontVariantNumeric: "tabular-nums" }}>
          {showDate ? <Box sx={{ fontSize: 11.5, fontWeight: 650, color: "warning.main" }}>{formatDay(event.day, { month: "short", day: "numeric" })}</Box> : null}
          <Box sx={{ fontSize: 13, fontWeight: 650 }}>{formatMinute(event.startMinute, settings.timeFormat)}</Box>
          <Box sx={{ fontSize: 11.5, color: "text.secondary", display: { xs: "none", sm: "block" } }}>
            {formatMinute(event.endMinute, settings.timeFormat)} · {formatDuration(event.durationMinutes)}
          </Box>
        </Box>
        <Box aria-hidden sx={{ alignSelf: "stretch", borderRadius: 4, bgcolor: colors.solid, minHeight: 36 }} />
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
            <Box sx={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textDecoration: cancelled ? "line-through" : "none" }}>
              {event.company || "Interview"}
            </Box>
            <StateGlyph event={event} size={13} />
          </Box>
          <Box sx={{ fontSize: 12.5, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {[event.position, event.title, event.profileTitle].filter(Boolean).join(" · ") || "—"}
          </Box>
        </Box>
        <Box sx={{ display: { xs: "none", sm: "flex" }, alignItems: "center", gap: 1 }}>
          {live ? (
            <Box sx={{ fontSize: 11.5, fontWeight: 700, color: colors.solid }}>{live === "live" ? "Happening now" : countdown(event.start - now)}</Box>
          ) : event.state === "upcoming" && event.start > now && event.start - now < 7 * 86_400_000 ? (
            <Box sx={{ fontSize: 11.5, fontWeight: 600, color: "text.secondary" }}>{countdown(event.start - now)}</Box>
          ) : null}
          <Box
            sx={{
              fontSize: 11.5,
              fontWeight: 650,
              px: 1,
              py: "2px",
              borderRadius: "6px",
              color: "text.primary",
              bgcolor: alpha(stateColors.solid, theme.palette.mode === "dark" ? 0.22 : 0.12),
              border: `1px solid ${stateColors.border}`,
              whiteSpace: "nowrap",
            }}
          >
            {eventStateLabels[event.state]}
          </Box>
        </Box>
      </ButtonBase>
    </motion.div>
  );
});
