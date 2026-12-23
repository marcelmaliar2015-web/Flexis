import { createContext, useContext } from "react";
import type { CalendarSettings } from "@/shared/types/calendar";
import type { ColorMode } from "@/ui/theme/tokens";
import type { CalendarEvent } from "@/features/calendar/calendarModel";

export type CalendarContextValue = {
  settings: CalendarSettings;
  timeZone: string;
  mode: ColorMode;
  /** Theme accent (today ring, now line). */
  accent: string;
  now: number;
  today: number;
  reduced: boolean;
  selectedId: string | null;
  open: (event: CalendarEvent) => void;
  /** Day header / day number click. */
  openDay: (day: number) => void;
  /** Double-click on an empty slot (null when the user can't add interviews). */
  createAt: ((day: number, minute: number) => void) | null;
};

export const CalendarContext = createContext<CalendarContextValue | null>(null);

export function useCalendar(): CalendarContextValue {
  const value = useContext(CalendarContext);
  if (!value) throw new Error("useCalendar outside <CalendarContext>");
  return value;
}

export const hourHeights: Record<CalendarSettings["density"], number> = { compact: 40, comfortable: 56, spacious: 76 };
export const monthChipLimits: Record<CalendarSettings["density"], number> = { compact: 2, comfortable: 3, spacious: 4 };
export const monthRowHeights: Record<CalendarSettings["density"], number> = { compact: 96, comfortable: 120, spacious: 148 };
