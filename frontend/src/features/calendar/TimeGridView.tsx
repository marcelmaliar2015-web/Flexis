import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha, useTheme } from "@mui/material/styles";
import { motion } from "motion/react";
import { memo, useLayoutEffect, useMemo, useRef, type MouseEvent } from "react";
import { hourHeights, useCalendar } from "@/features/calendar/CalendarContext";
import type { CalendarEvent } from "@/features/calendar/calendarModel";
import { formatHour, isoWeek, layoutOverlaps, weekdayOf, ymdOf, zonedDayAndMinute, MINUTES_PER_DAY } from "@/features/calendar/dateMath";
import { EventBlock } from "@/features/calendar/EventVisuals";
import { ActivityHeaderChip, ActivityRail, RAIL_WIDTH } from "@/features/calendar/ActivityVisuals";
import { workingDaysOrDefault, formatDay, type ViewRange } from "@/features/calendar/viewRange";
import { staggerDelay, transition } from "@/ui/motion";

const GUTTER = 60;
const HEADER = 58;

type TimeGridProps = {
  range: ViewRange;
  byDay: Map<number, CalendarEvent[]>;
};

/** Visible hours: the settings' window, stretched to fit events in range. */
function hourWindow(range: ViewRange, byDay: Map<number, CalendarEvent[]>, startHour: number, endHour: number): [number, number] {
  let first = startHour;
  let last = Math.max(endHour, startHour + 1);
  for (const day of range.days) {
    for (const event of byDay.get(day) ?? []) {
      first = Math.min(first, Math.floor(event.startMinute / 60));
      last = Math.max(last, Math.ceil(Math.min(event.endMinute, MINUTES_PER_DAY) / 60));
    }
  }
  return [Math.max(0, first), Math.min(24, last)];
}

export function TimeGridView({ range, byDay }: TimeGridProps) {
  const theme = useTheme();
  const { settings, today, now, timeZone, accent, activity } = useCalendar();
  const hasActivity = range.days.some((day) => activity.days.has(day));
  const headerHeight = hasActivity ? HEADER + 18 : HEADER;
  const hourHeight = hourHeights[settings.density];
  const pxPerMinute = hourHeight / 60;
  const [startHour, endHour] = useMemo(() => hourWindow(range, byDay, settings.dayStartHour, settings.dayEndHour), [range, byDay, settings.dayStartHour, settings.dayEndHour]);
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index);
  const bodyHeight = (endHour - startHour) * hourHeight;
  const scrollRef = useRef<HTMLDivElement>(null);
  const nowWall = zonedDayAndMinute(now, timeZone);
  const showsToday = range.days.includes(today);
  const nowTop = (nowWall.minute - startHour * 60) * pxPerMinute;
  const nowVisible = showsToday && nowWall.minute >= startHour * 60 && nowWall.minute <= endHour * 60;
  const dark = theme.palette.mode === "dark";
  const columns = range.days.length;

  // On open / range change: scroll to now (when today is shown), else to the earliest of work start and the first event.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    let targetMinute = settings.workStartHour * 60;
    if (showsToday) {
      targetMinute = nowWall.minute - 90;
    } else {
      for (const day of range.days) {
        const first = byDay.get(day)?.[0];
        if (first) targetMinute = Math.min(targetMinute, first.startMinute - 30);
      }
    }
    element.scrollTop = Math.max(0, (targetMinute - startHour * 60) * pxPerMinute);
    // Only when the range or density changes, not on every tick.
  }, [range.first, range.last, columns, hourHeight]);

  const working = useMemo(() => new Set(workingDaysOrDefault(settings.workingDays)), [settings.workingDays]);
  const template = `${GUTTER}px repeat(${columns}, minmax(${columns > 1 ? 96 : 0}px, 1fr))`;
  const lineColor = theme.palette.divider;
  const halfLine = alpha(theme.palette.divider, 0.55);

  return (
    <Box
      ref={scrollRef}
      role="grid"
      aria-label={columns === 1 ? formatDay(range.first, { weekday: "long", month: "long", day: "numeric" }) : "Week"}
      sx={{ position: "relative", overflow: "auto", maxHeight: { xs: "calc(100dvh - 250px)", md: "calc(100dvh - 268px)" }, minHeight: 420, overscrollBehavior: "contain" }}
    >
      <Box sx={{ minWidth: columns > 1 ? GUTTER + columns * 96 : undefined }}>
        {/* Sticky day header */}
        <Box
          role="row"
          sx={{
            position: "sticky",
            top: 0,
            zIndex: 6,
            display: "grid",
            gridTemplateColumns: template,
            height: headerHeight,
            bgcolor: alpha(theme.palette.background.paper, 0.92),
            backdropFilter: "saturate(1.4) blur(8px)",
            borderBottom: `1px solid ${lineColor}`,
          }}
        >
          <Box role="columnheader" sx={{ display: "grid", placeItems: "end center", pb: 1, fontSize: 11, fontWeight: 650, color: "text.secondary" }}>
            {settings.showWeekNumbers ? `W${isoWeek(range.first)}` : ""}
          </Box>
          {range.days.map((day) => (
            <DayHeader key={day} day={day} count={byDay.get(day)?.length ?? 0} isToday={day === today} accent={accent} />
          ))}
        </Box>

        {/* Body */}
        <Box sx={{ display: "grid", gridTemplateColumns: template, position: "relative", height: bodyHeight }}>
          <Box aria-hidden sx={{ position: "relative" }}>
            {hours.map((hour, index) =>
              index === 0 ? null : (
                <Box
                  key={hour}
                  sx={{ position: "absolute", top: index * hourHeight - 7, right: 8, fontSize: 11, fontWeight: 550, color: "text.secondary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
                >
                  {formatHour(hour, settings.timeFormat)}
                </Box>
              ),
            )}
          </Box>
          {range.days.map((day, dayIndex) => (
            <DayColumn
              key={day}
              day={day}
              dayIndex={dayIndex}
              events={byDay.get(day)}
              startHour={startHour}
              endHour={endHour}
              pxPerMinute={pxPerMinute}
              hourHeight={hourHeight}
              workingDay={working.has(weekdayOf(day))}
              lineColor={lineColor}
              halfLine={halfLine}
              dark={dark}
            />
          ))}
          {nowVisible ? (
            <Box aria-hidden sx={{ position: "absolute", left: GUTTER, right: 0, top: nowTop, height: 0, zIndex: 5, pointerEvents: "none" }}>
              <Box sx={{ position: "absolute", inset: 0, borderTop: `1px dashed ${alpha(accent, 0.35)}` }} />
              <Box
                sx={{
                  position: "absolute",
                  top: -1,
                  height: 2,
                  bgcolor: accent,
                  boxShadow: `0 0 8px ${alpha(accent, 0.6)}`,
                  left: `${(range.days.indexOf(today) / columns) * 100}%`,
                  width: `${100 / columns}%`,
                }}
              >
                <Box sx={{ position: "absolute", left: -5, top: -4, width: 10, height: 10, borderRadius: "50%", bgcolor: accent, boxShadow: `0 0 0 3px ${alpha(accent, 0.25)}` }} />
              </Box>
            </Box>
          ) : null}
        </Box>
      </Box>
    </Box>
  );
}

function DayHeader({ day, count, isToday, accent }: { day: number; count: number; isToday: boolean; accent: string }) {
  const theme = useTheme();
  const { openDay } = useCalendar();
  const label = formatDay(day, { weekday: "long", month: "long", day: "numeric" });
  return (
    <Box role="columnheader" aria-label={`${label}${count ? `, ${count} interview${count === 1 ? "" : "s"}` : ""}`} sx={{ borderLeft: `1px solid ${theme.palette.divider}`, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", pb: "3px" }}>
      <ButtonBase
        onClick={() => openDay(day)}
        aria-label={`Open ${label} in day view`}
        sx={{
          width: "100%",
          flex: 1,
          minHeight: HEADER - 4,
          display: "flex",
          flexDirection: "column",
          gap: "2px",
          "&:hover .cal-daynum": { bgcolor: isToday ? accent : alpha(accent, 0.12) },
          "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: -2 },
        }}
      >
        <Box sx={{ fontSize: 11, fontWeight: 650, letterSpacing: ".6px", textTransform: "uppercase", color: isToday ? accent : "text.secondary" }}>
          {formatDay(day, { weekday: "short" })}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <Box
            className="cal-daynum"
            sx={{
              minWidth: 28,
              height: 28,
              px: "4px",
              borderRadius: "14px",
              display: "grid",
              placeItems: "center",
              fontSize: 15,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              color: isToday ? "#fff" : "text.primary",
              bgcolor: isToday ? accent : "transparent",
              boxShadow: isToday ? `0 4px 12px -4px ${alpha(accent, 0.7)}` : "none",
              transition: "background-color 140ms",
            }}
          >
            {ymdOf(day).day}
          </Box>
          {count > 0 ? (
            <Box sx={{ fontSize: 10.5, fontWeight: 700, color: accent, bgcolor: alpha(accent, 0.12), borderRadius: "8px", px: "6px", lineHeight: "16px" }}>{count}</Box>
          ) : null}
        </Box>
      </ButtonBase>
      <ActivityHeaderChip day={day} />
    </Box>
  );
}

const DayColumn = memo(function DayColumn({
  day,
  dayIndex,
  events,
  startHour,
  endHour,
  pxPerMinute,
  hourHeight,
  workingDay,
  lineColor,
  halfLine,
  dark,
}: {
  day: number;
  dayIndex: number;
  events: CalendarEvent[] | undefined;
  startHour: number;
  endHour: number;
  pxPerMinute: number;
  hourHeight: number;
  workingDay: boolean;
  lineColor: string;
  halfLine: string;
  dark: boolean;
}) {
  const { settings, today, reduced, createAt, activity } = useCalendar();
  // Leave room for the activity rail at the left edge.
  const inset = activity.days.get(day)?.hours.size ? RAIL_WIDTH + 1 : 2;
  const list = useMemo(() => events ?? [], [events]);
  const placements = useMemo(() => layoutOverlaps(list.map((event) => ({ id: event.id, start: event.startMinute, end: Math.max(event.endMinute, event.startMinute + 15) }))), [list]);
  const offHours = dark ? "rgba(255,255,255,0.028)" : "rgba(15,18,34,0.028)";
  const workTop = (Math.max(settings.workStartHour, startHour) - startHour) * hourHeight;
  const workBottom = (Math.min(settings.workEndHour, endHour) - startHour) * hourHeight;
  const total = (endHour - startHour) * hourHeight;

  function onDoubleClick(event: MouseEvent<HTMLDivElement>) {
    if (!createAt) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const minute = startHour * 60 + (event.clientY - rect.top) / pxPerMinute;
    createAt(day, Math.max(0, Math.min(MINUTES_PER_DAY - 30, Math.floor(minute / 30) * 30)));
  }

  return (
    <Box
      role="gridcell"
      aria-label={formatDay(day, { weekday: "long", month: "long", day: "numeric" })}
      onDoubleClick={onDoubleClick}
      sx={{
        position: "relative",
        borderLeft: `1px solid ${lineColor}`,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${hourHeight / 2 - 1}px, ${halfLine} ${hourHeight / 2 - 1}px, transparent ${hourHeight / 2}px, transparent ${hourHeight - 1}px, ${lineColor} ${hourHeight - 1}px, ${lineColor} ${hourHeight}px)`,
        bgcolor: day === today ? (dark ? "rgba(255,255,255,0.018)" : "rgba(79,70,229,0.018)") : "transparent",
        cursor: createAt ? "cell" : "default",
      }}
    >
      <ActivityRail day={day} startHour={startHour} endHour={endHour} hourHeight={hourHeight} />
      {/* Off-hours shading */}
      {workingDay ? (
        <>
          {workTop > 0 ? <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: 0, height: workTop, bgcolor: offHours, pointerEvents: "none" }} /> : null}
          {workBottom < total ? <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: Math.max(0, workBottom), bottom: 0, bgcolor: offHours, pointerEvents: "none" }} /> : null}
        </>
      ) : (
        <Box aria-hidden sx={{ position: "absolute", inset: 0, bgcolor: offHours, pointerEvents: "none" }} />
      )}
      {list.map((event, index) => {
        const place = placements.get(event.id) ?? { column: 0, columns: 1, span: 1 };
        const top = (event.startMinute - startHour * 60) * pxPerMinute;
        const bottom = (Math.min(event.endMinute, endHour * 60) - startHour * 60) * pxPerMinute;
        const height = Math.max(20, bottom - top - 2);
        const width = (place.span / place.columns) * 100;
        const left = (place.column / place.columns) * 100;
        return (
          <motion.div
            key={event.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: reduced ? transition.reduced : { ...transition.emphasized, delay: staggerDelay(dayIndex + index, 22) } }}
            style={{ position: "absolute", top, height, left: `calc(${inset}px + (100% - ${inset + 3}px) * ${left / 100})`, width: `calc((100% - ${inset + 3}px) * ${width / 100} - 2px)`, zIndex: 1 + place.column }}
          >
            <EventBlock event={event} height={height} style={{ inset: 0 }} />
          </motion.div>
        );
      })}
    </Box>
  );
});
