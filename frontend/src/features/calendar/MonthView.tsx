import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Popover from "@mui/material/Popover";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { memo, useState } from "react";
import { monthChipLimits, monthRowHeights, useCalendar } from "@/features/calendar/CalendarContext";
import type { CalendarEvent } from "@/features/calendar/calendarModel";
import { isoWeek, weekdayOf, ymdOf } from "@/features/calendar/dateMath";
import { EventChip } from "@/features/calendar/EventVisuals";
import { ActivityDayLine } from "@/features/calendar/ActivityVisuals";
import { formatDay, type ViewRange } from "@/features/calendar/viewRange";
import { cssTransition } from "@/ui/motion";

type MonthViewProps = {
  range: ViewRange;
  anchor: number;
  byDay: Map<number, CalendarEvent[]>;
};

export function MonthView({ range, anchor, byDay }: MonthViewProps) {
  const theme = useTheme();
  const { settings } = useCalendar();
  const month = ymdOf(anchor).month;
  const columns = range.columns;
  const rows: number[][] = [];
  for (let index = 0; index < range.days.length; index += columns) rows.push(range.days.slice(index, index + columns));
  const weekNumbers = settings.showWeekNumbers;
  const template = `${weekNumbers ? "36px " : ""}repeat(${columns}, minmax(0, 1fr))`;
  const [more, setMore] = useState<{ anchorEl: HTMLElement; day: number } | null>(null);

  return (
    <Box role="grid" aria-label={formatDay(anchor, { month: "long", year: "numeric" })} sx={{ display: "grid", minWidth: columns > 5 ? 640 : 480 }}>
      <Box role="row" sx={{ display: "grid", gridTemplateColumns: template, borderBottom: `1px solid ${theme.palette.divider}` }}>
        {weekNumbers ? <Box role="columnheader" aria-label="Week number" /> : null}
        {rows[0]?.map((day) => (
          <Box
            role="columnheader"
            key={day}
            sx={{ py: 1, px: 1.25, fontSize: 11.5, fontWeight: 650, letterSpacing: ".5px", textTransform: "uppercase", color: "text.secondary" }}
          >
            {formatDay(day, { weekday: "short" })}
          </Box>
        ))}
      </Box>
      {rows.map((week) => (
        <Box role="row" key={week[0]} sx={{ display: "grid", gridTemplateColumns: template, "&:not(:last-of-type)": { borderBottom: `1px solid ${theme.palette.divider}` } }}>
          {weekNumbers ? (
            <Box
              role="rowheader"
              aria-label={`Week ${isoWeek(week[0] + 3)}`}
              sx={{ pt: 1.25, textAlign: "center", fontSize: 11, fontWeight: 650, color: "text.secondary", opacity: 0.8, fontVariantNumeric: "tabular-nums", borderRight: `1px solid ${theme.palette.divider}` }}
            >
              W{isoWeek(week[0] + 3)}
            </Box>
          ) : null}
          {week.map((day, column) => (
            <MonthCell
              key={day}
              day={day}
              outside={ymdOf(day).month !== month}
              events={byDay.get(day)}
              lastColumn={column === week.length - 1}
              onMore={(anchorEl) => setMore({ anchorEl, day })}
            />
          ))}
        </Box>
      ))}
      <Popover
        open={more !== null}
        anchorEl={more?.anchorEl}
        onClose={() => setMore(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        transformOrigin={{ vertical: "top", horizontal: "center" }}
        slotProps={{ paper: { sx: { width: 260, p: 1.25, borderRadius: "12px" } } }}
      >
        {more ? (
          <>
            <Typography sx={{ fontSize: 12, fontWeight: 650, color: "text.secondary", textTransform: "uppercase", letterSpacing: ".5px", mb: 1, px: 0.5 }}>
              {formatDay(more.day, { weekday: "long", month: "short", day: "numeric" })}
            </Typography>
            <Box sx={{ display: "grid", gap: "4px" }} onClick={() => setMore(null)}>
              {(byDay.get(more.day) ?? []).map((event) => (
                <EventChip key={event.id} event={event} />
              ))}
            </Box>
          </>
        ) : null}
      </Popover>
    </Box>
  );
}

const MonthCell = memo(function MonthCell({
  day,
  outside,
  events,
  lastColumn,
  onMore,
}: {
  day: number;
  outside: boolean;
  events: CalendarEvent[] | undefined;
  lastColumn: boolean;
  onMore: (anchor: HTMLElement) => void;
}) {
  const theme = useTheme();
  const { settings, today, accent, openDay } = useCalendar();
  const isToday = day === today;
  const weekday = weekdayOf(day);
  const weekend = weekday === 0 || weekday === 6;
  const limit = monthChipLimits[settings.density];
  const list = events ?? [];
  const visible = list.length > limit ? list.slice(0, limit - 1) : list;
  const hidden = list.length - visible.length;
  const dark = theme.palette.mode === "dark";
  const { day: dayOfMonth } = ymdOf(day);

  return (
    <Box
      role="gridcell"
      aria-label={`${formatDay(day, { weekday: "long", month: "long", day: "numeric" })}${list.length ? `, ${list.length} interview${list.length === 1 ? "" : "s"}` : ""}`}
      aria-current={isToday ? "date" : undefined}
      sx={{
        minHeight: monthRowHeights[settings.density],
        p: "6px",
        display: "flex",
        flexDirection: "column",
        gap: "3px",
        minWidth: 0,
        borderRight: lastColumn ? "none" : `1px solid ${theme.palette.divider}`,
        bgcolor: weekend ? alpha(theme.palette.text.primary, dark ? 0.025 : 0.018) : "transparent",
        transition: cssTransition("fast", "background-color"),
        "&:hover": { bgcolor: alpha(accent, dark ? 0.06 : 0.035) },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: "2px" }}>
        <ButtonBase
          onClick={() => openDay(day)}
          aria-label={`Open ${formatDay(day, { weekday: "long", month: "long", day: "numeric" })} in day view`}
          sx={{
            minWidth: 26,
            height: 26,
            px: "6px",
            borderRadius: "13px",
            fontSize: 12.5,
            fontWeight: isToday ? 750 : 600,
            fontVariantNumeric: "tabular-nums",
            color: isToday ? "#fff" : outside ? "text.disabled" : "text.primary",
            bgcolor: isToday ? accent : "transparent",
            boxShadow: isToday ? `0 0 0 3px ${alpha(accent, 0.22)}` : "none",
            transition: cssTransition("fast", "background-color", "color"),
            "&:hover": { bgcolor: isToday ? accent : alpha(accent, 0.12) },
            "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 1 },
          }}
        >
          {dayOfMonth === 1 ? formatDay(day, { month: "short", day: "numeric" }) : dayOfMonth}
        </ButtonBase>
      </Box>
      <Box sx={{ opacity: outside ? 0.55 : 1, display: "flex", mt: "-3px" }}>
        <ActivityDayLine day={day} />
      </Box>
      <Box sx={{ display: "grid", gap: "3px", opacity: outside ? 0.55 : 1, minWidth: 0 }}>
        {visible.map((event) => (
          <EventChip key={event.id} event={event} />
        ))}
        {hidden > 0 ? (
          <ButtonBase
            onClick={(e) => onMore(e.currentTarget)}
            aria-label={`Show ${hidden} more on ${formatDay(day, { month: "long", day: "numeric" })}`}
            sx={{ justifyContent: "flex-start", height: 20, px: "6px", borderRadius: "6px", fontSize: 12, fontWeight: 650, color: "text.secondary", "&:hover": { bgcolor: theme.palette.surface.subtle, color: "text.primary" } }}
          >
            +{hidden} more
          </ButtonBase>
        ) : null}
      </Box>
    </Box>
  );
});
