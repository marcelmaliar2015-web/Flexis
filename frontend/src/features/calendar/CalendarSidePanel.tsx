import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { CalendarClock, ChevronLeft, ChevronRight, Clock3, Download, FileText, Hourglass, Mail, PencilLine, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Interview } from "@/shared/api/interviews";
import { useCalendar } from "@/features/calendar/CalendarContext";
import { liveness, type CalendarEvent } from "@/features/calendar/calendarModel";
import { addMonths, countdown, formatMinute, range, startOfMonth, startOfWeek, weekdayOf, ymdOf } from "@/features/calendar/dateMath";
import { Dot } from "@/features/calendar/EventVisuals";
import { activityColors } from "@/features/calendar/ActivityVisuals";
import type { DayActivity } from "@/features/calendar/activityModel";
import type { ActivityLayers } from "@/features/calendar/useCalendarActivity";
import { eventColors } from "@/features/calendar/palette";
import { formatDay } from "@/features/calendar/viewRange";
import { cssTransition, transition } from "@/ui/motion";

type SidePanelProps = {
  anchor: number;
  rangeFirst: number;
  rangeLast: number;
  /** Filtered events, sorted by start. */
  events: CalendarEvent[];
  byDay: Map<number, CalendarEvent[]>;
  unscheduled: Interview[];
  suggestionCount: number;
  todayActivity: DayActivity | undefined;
  activityLayers: ActivityLayers;
  onGoTo: (day: number) => void;
  onEditUnscheduled: ((item: Interview) => void) | null;
};

export function CalendarSidePanel({ anchor, rangeFirst, rangeLast, events, byDay, unscheduled, suggestionCount, todayActivity, activityLayers, onGoTo, onEditUnscheduled }: SidePanelProps) {
  const { now, today, settings } = useCalendar();
  const upNext = useMemo(
    () => events.filter((event) => (event.state === "upcoming" || event.state === "tentative") && event.end > now).slice(0, 5),
    [events, now],
  );
  const weekStart = startOfWeek(today, settings.weekStartsOn);
  const thisWeek = events.filter((event) => event.day >= weekStart && event.day <= weekStart + 6 && event.kind === "interview" && event.state !== "cancelled").length;
  const needsOutcome = events.filter((event) => event.state === "needs-outcome").length;

  return (
    <Box component="aside" aria-label="Calendar overview" sx={{ display: "grid", gap: 2, alignContent: "start" }}>
      <MiniMonth anchor={anchor} rangeFirst={rangeFirst} rangeLast={rangeLast} byDay={byDay} onGoTo={onGoTo} />

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1 }}>
        <MiniStat icon={CalendarClock} label="This week" value={thisWeek} />
        <MiniStat icon={Hourglass} label="Need outcome" value={needsOutcome} tone={needsOutcome > 0 ? "warning" : undefined} />
        <MiniStat icon={Mail} label="Suggested" value={suggestionCount} />
      </Box>

      <PanelSection title="Up next">
        {upNext.length === 0 ? (
          <Typography sx={{ fontSize: 12.5, color: "text.secondary", px: 0.5 }}>Nothing coming up.</Typography>
        ) : (
          <AnimatePresence initial={false}>
            {upNext.map((event) => (
              <UpNextItem key={event.id} event={event} />
            ))}
          </AnimatePresence>
        )}
      </PanelSection>

      {activityLayers.jobFetches || activityLayers.resumes ? <TodayActivity day={todayActivity} layers={activityLayers} /> : null}

      {unscheduled.length > 0 ? (
        <PanelSection title={`Unscheduled · ${unscheduled.length}`}>
          {unscheduled.slice(0, 8).map((item) => (
            <Box
              key={item.id}
              sx={(theme) => ({ display: "flex", alignItems: "center", gap: 1, p: "8px 10px", borderRadius: "10px", border: `1px dashed ${theme.palette.divider}` })}
            >
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box sx={{ fontSize: 13, fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.company || "Interview"}</Box>
                <Box sx={{ fontSize: 11.5, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {[item.title, item.position].filter(Boolean).join(" · ") || "No time set"}
                </Box>
              </Box>
              {onEditUnscheduled ? (
                <Tooltip title="Set a time">
                  <IconButton size="small" aria-label={`Set a time for ${item.company || "this interview"}`} onClick={() => onEditUnscheduled(item)}>
                    <PencilLine size={15} />
                  </IconButton>
                </Tooltip>
              ) : null}
            </Box>
          ))}
          {unscheduled.length > 8 ? <Typography sx={{ fontSize: 12, color: "text.secondary", px: 0.5 }}>+{unscheduled.length - 8} more in Job Application</Typography> : null}
        </PanelSection>
      ) : null}
    </Box>
  );
}

function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box component="section" aria-label={title} sx={{ display: "grid", gap: 0.75 }}>
      <Typography variant="overline" component="h3" sx={{ color: "text.secondary", m: 0, px: 0.5 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function MiniStat({ icon: Icon, label, value, tone }: { icon: typeof Clock3; label: string; value: number; tone?: "warning" }) {
  const theme = useTheme();
  const { accent } = useCalendar();
  const color = tone === "warning" ? theme.palette.warning.main : accent;
  return (
    <Box sx={{ p: "10px", borderRadius: "10px", border: `1px solid ${theme.palette.divider}`, bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.07 : 0.04), minWidth: 0 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color }}>
        <Icon size={13} aria-hidden />
        <Box sx={{ fontSize: 18, fontWeight: 750, fontVariantNumeric: "tabular-nums", color: "text.primary" }}>{value}</Box>
      </Box>
      <Box sx={{ fontSize: 11, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</Box>
    </Box>
  );
}

function UpNextItem({ event }: { event: CalendarEvent }) {
  const theme = useTheme();
  const { settings, mode, now, today, open, reduced } = useCalendar();
  const colors = eventColors(event, settings.colorBy, settings.theme, mode);
  const live = liveness(event, now, settings.soonMinutes);
  const when = event.day === today ? "Today" : event.day === today + 1 ? "Tomorrow" : formatDay(event.day, { weekday: "short", month: "short", day: "numeric" });
  return (
    <motion.div
      layout={!reduced}
      initial={{ opacity: 0, y: reduced ? 0 : 6 }}
      animate={{ opacity: 1, y: 0, transition: transition.base }}
      exit={{ opacity: 0, transition: transition.exitFast }}
    >
      <ButtonBase
        onClick={() => open(event)}
        sx={{
          width: "100%",
          display: "flex",
          alignItems: "stretch",
          gap: 1.25,
          textAlign: "left",
          p: "8px 10px",
          borderRadius: "10px",
          border: `1px ${event.state === "tentative" ? "dashed" : "solid"} ${live ? colors.border : theme.palette.divider}`,
          bgcolor: live ? colors.bg : "transparent",
          transition: cssTransition("fast", "background-color", "transform"),
          "&:hover": { bgcolor: colors.bg, transform: "translateY(-1px)" },
          "&.Mui-focusVisible": { outline: `2px solid ${colors.solid}`, outlineOffset: 1 },
        }}
      >
        <Box aria-hidden sx={{ width: 3, borderRadius: 2, bgcolor: colors.solid, flexShrink: 0 }} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
            <Box sx={{ fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{event.company || "Interview"}</Box>
            <Box sx={{ fontSize: 11.5, fontWeight: 700, color: live ? colors.solid : "text.secondary", whiteSpace: "nowrap" }}>
              {live === "live" ? "Now" : countdown(event.start - now)}
            </Box>
          </Box>
          <Box sx={{ fontSize: 11.5, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {when} · {formatMinute(event.startMinute, settings.timeFormat)}
            {event.title ? ` · ${event.title}` : ""}
          </Box>
          {event.state === "tentative" ? (
            <Box sx={{ fontSize: 11, color: "text.secondary", fontStyle: "italic", mt: "2px" }}>From mail · not added yet</Box>
          ) : null}
        </Box>
      </ButtonBase>
    </motion.div>
  );
}

function MiniMonth({ anchor, rangeFirst, rangeLast, byDay, onGoTo }: { anchor: number; rangeFirst: number; rangeLast: number; byDay: Map<number, CalendarEvent[]>; onGoTo: (day: number) => void }) {
  const theme = useTheme();
  const { settings, mode, today, accent } = useCalendar();
  const [month, setMonth] = useState(() => startOfMonth(anchor));
  useEffect(() => setMonth(startOfMonth(anchor)), [anchor]);
  const first = startOfWeek(month, settings.weekStartsOn);
  const days = range(first, first + 41);
  const currentMonth = ymdOf(month).month;
  const dark = theme.palette.mode === "dark";

  return (
    <Box sx={{ p: 1.5, borderRadius: "12px", border: `1px solid ${theme.palette.divider}`, bgcolor: "background.paper" }}>
      <Box sx={{ display: "flex", alignItems: "center", mb: 0.75 }}>
        <Typography sx={{ flex: 1, fontSize: 13.5, fontWeight: 700, pl: 0.5 }} aria-live="polite">
          {formatDay(month, { month: "long", year: "numeric" })}
        </Typography>
        <IconButton size="small" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft size={16} />
        </IconButton>
        <IconButton size="small" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight size={16} />
        </IconButton>
      </Box>
      <Box role="grid" aria-label="Mini calendar" sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", rowGap: "2px" }}>
        {days.slice(0, 7).map((day) => (
          <Box key={`h${day}`} role="columnheader" sx={{ textAlign: "center", fontSize: 10.5, fontWeight: 650, color: "text.secondary", pb: 0.5 }}>
            {formatDay(day, { weekday: "narrow" })}
          </Box>
        ))}
        {days.map((day) => {
          const inRange = day >= rangeFirst && day <= rangeLast;
          const isToday = day === today;
          const outside = ymdOf(day).month !== currentMonth;
          const list = byDay.get(day);
          const weekday = weekdayOf(day);
          const rangeStart = inRange && (day === rangeFirst || weekday === settings.weekStartsOn);
          const rangeEnd = inRange && (day === rangeLast || weekday === (settings.weekStartsOn + 6) % 7);
          return (
            <Box key={day} role="gridcell" sx={{ display: "grid", placeItems: "center", bgcolor: inRange ? alpha(accent, dark ? 0.16 : 0.09) : "transparent", borderRadius: `${rangeStart ? 8 : 0}px ${rangeEnd ? 8 : 0}px ${rangeEnd ? 8 : 0}px ${rangeStart ? 8 : 0}px` }}>
              <ButtonBase
                onClick={() => onGoTo(day)}
                aria-label={`${formatDay(day, { weekday: "long", month: "long", day: "numeric" })}${list ? `, ${list.length} interview${list.length === 1 ? "" : "s"}` : ""}`}
                aria-current={isToday ? "date" : undefined}
                sx={{
                  position: "relative",
                  width: 30,
                  height: 30,
                  borderRadius: "50%",
                  fontSize: 12,
                  fontWeight: isToday ? 750 : 550,
                  fontVariantNumeric: "tabular-nums",
                  color: isToday ? "#fff" : outside ? "text.disabled" : "text.primary",
                  bgcolor: isToday ? accent : "transparent",
                  transition: cssTransition("instant", "background-color"),
                  "&:hover": { bgcolor: isToday ? accent : alpha(accent, 0.14) },
                  "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}` },
                }}
              >
                {ymdOf(day).day}
                {list ? (
                  <Box aria-hidden sx={{ position: "absolute", bottom: 3, left: "50%", transform: "translateX(-50%)", display: "flex", gap: "2px" }}>
                    {list.slice(0, 3).map((event) => (
                      <Dot key={event.id} size={4} color={isToday ? "#fff" : eventColors(event, settings.colorBy, settings.theme, mode).solid} />
                    ))}
                  </Box>
                ) : null}
              </ButtonBase>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

function TodayActivity({ day, layers }: { day: DayActivity | undefined; layers: ActivityLayers }) {
  const theme = useTheme();
  const { mode, openActivity, today } = useCalendar();
  const colors = activityColors(mode);
  const items: { key: string; icon: typeof Download; color: string; value: number; label: string }[] = [];
  if (layers.jobFetches) items.push({ key: "jobs", icon: Download, color: colors.fetch, value: day?.added ?? 0, label: "jobs added" });
  if (layers.resumes) items.push({ key: "resumes", icon: FileText, color: colors.resume, value: day?.resumes.length ?? 0, label: "resumes" });
  if (layers.jobFetches) items.push({ key: "failed", icon: TriangleAlert, color: (day?.failedRuns ?? 0) > 0 ? colors.warn : colors.fetch, value: day?.failedRuns ?? 0, label: "failed runs" });
  const clickable = Boolean(day && (day.fetches.length > 0 || day.resumes.length > 0));
  return (
    <PanelSection title="Today's activity">
      <ButtonBase
        disabled={!clickable}
        onClick={(event) => openActivity(event.currentTarget, today, null)}
        aria-label="Today's job fetches and resumes"
        sx={{ width: "100%", display: "grid", gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, gap: 1, p: "10px", borderRadius: "10px", border: `1px dashed ${theme.palette.divider}`, textAlign: "left", "&:hover": { bgcolor: theme.palette.surface.subtle } }}
      >
        {items.map(({ key, icon: Icon, color, value, label }) => (
          <Box key={key} sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
              <Box component="span" sx={{ display: "inline-flex", color }}>
                <Icon size={13} aria-hidden />
              </Box>
              <Box sx={{ fontSize: 16, fontWeight: 750, fontVariantNumeric: "tabular-nums" }}>{value}</Box>
            </Box>
            <Box sx={{ fontSize: 11, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</Box>
          </Box>
        ))}
      </ButtonBase>
    </PanelSection>
  );
}
