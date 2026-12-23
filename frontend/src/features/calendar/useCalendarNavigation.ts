import { useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { calendarViews, type CalendarSettings, type CalendarView } from "@/shared/types/calendar";
import { dayKey, parseDayKey } from "@/features/calendar/dateMath";
import { stepAnchor } from "@/features/calendar/viewRange";

export type CalendarNavigation = {
  view: CalendarView;
  anchor: number;
  /** -1 / 1 after prev / next, 0 after a view change or jump (drives the slide direction). */
  direction: number;
  setView: (view: CalendarView) => void;
  step: (direction: 1 | -1) => void;
  goToday: () => void;
  goTo: (day: number, view?: CalendarView) => void;
};

/** View and date live in the URL (?view=week&date=2026-12-23) so reload and Back work. */
export function useCalendarNavigation(settings: CalendarSettings, today: number): CalendarNavigation {
  const [params, setParams] = useSearchParams();
  const rawView = params.get("view");
  const view: CalendarView = calendarViews.includes(rawView as CalendarView) ? (rawView as CalendarView) : settings.defaultView;
  const anchor = parseDayKey(params.get("date")) ?? today;
  const directionRef = useRef(0);

  const write = useCallback(
    (nextView: CalendarView, nextAnchor: number, direction: number) => {
      directionRef.current = direction;
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("view", nextView);
          if (nextAnchor === today) next.delete("date");
          else next.set("date", dayKey(nextAnchor));
          return next;
        },
        { replace: false },
      );
    },
    [setParams, today],
  );

  const setView = useCallback((next: CalendarView) => write(next, anchor, 0), [write, anchor]);
  const step = useCallback((direction: 1 | -1) => write(view, stepAnchor(view, anchor, direction, settings), direction), [write, view, anchor, settings]);
  const goToday = useCallback(() => write(view, today, today === anchor ? 0 : today > anchor ? 1 : -1), [write, view, today, anchor]);
  const goTo = useCallback((day: number, nextView?: CalendarView) => write(nextView ?? view, day, day === anchor ? 0 : day > anchor ? 1 : -1), [write, view, anchor]);

  return useMemo(
    () => ({ view, anchor, direction: directionRef.current, setView, step, goToday, goTo }),
    [view, anchor, setView, step, goToday, goTo],
  );
}
