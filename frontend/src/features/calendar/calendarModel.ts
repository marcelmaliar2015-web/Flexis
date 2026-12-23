import type { Interview, InterviewBoard, InterviewSuggestion } from "@/shared/api/interviews";
import type { CalendarSettings } from "@/shared/types/calendar";
import { MINUTES_PER_DAY, zonedDayAndMinute } from "@/features/calendar/dateMath";

/** Upcoming = not started, still ahead; needs outcome = not started and its time passed; tentative = mail suggestion. */
export type EventState = "upcoming" | "needs-outcome" | "finished" | "not-billed" | "cancelled" | "tentative";

export const eventStateLabels: Record<EventState, string> = {
  upcoming: "Upcoming",
  "needs-outcome": "Needs outcome",
  finished: "Finished",
  "not-billed": "Not billed",
  cancelled: "Cancelled",
  tentative: "Suggested",
};

export const eventStates: EventState[] = ["upcoming", "needs-outcome", "finished", "not-billed", "cancelled", "tentative"];

export type CalendarEvent = {
  /** "i:<id>" for interviews, "s:<id>" for suggestions. */
  id: string;
  kind: "interview" | "suggestion";
  interview: Interview | null;
  suggestion: InterviewSuggestion | null;
  /** Instants (ms). */
  start: number;
  end: number;
  /** Day number and minutes in the calendar's time zone. endMinute counts from the start day (may pass 1440). */
  day: number;
  startMinute: number;
  endMinute: number;
  durationMinutes: number;
  durationKnown: boolean;
  company: string;
  position: string;
  title: string;
  profileId: string;
  profileTitle: string;
  state: EventState;
  /** A rejection mail arrived while it was still Not started. */
  rejected: boolean;
  /** Lowercased company, position, title and profile for search. */
  haystack: string;
};

function stateOf(item: Interview): EventState {
  if (item.status === "finished") return "finished";
  if (item.status === "not-billed") return "not-billed";
  if (item.status === "cancelled") return "cancelled";
  return item.needsOutcome ? "needs-outcome" : "upcoming";
}

function place(start: number, minutes: number, timeZone: string) {
  const { day, minute } = zonedDayAndMinute(start, timeZone);
  const end = start + minutes * 60_000;
  const endWall = zonedDayAndMinute(end, timeZone);
  // Wall-clock end relative to the start day (DST days keep the drawn length honest to the clock).
  let endMinute = endWall.minute + (endWall.day - day) * MINUTES_PER_DAY;
  if (endMinute <= minute) endMinute = minute + minutes;
  return { day, startMinute: minute, endMinute, end };
}

export type CalendarData = {
  /** Every timed event, sorted by start. */
  events: CalendarEvent[];
  /** Interviews without a time (not cancelled). */
  unscheduled: Interview[];
};

/** Board → calendar events in a time zone. Computed once per board/zone/duration. */
export function buildCalendarData(board: InterviewBoard | undefined, timeZone: string, settings: Pick<CalendarSettings, "defaultDurationMinutes">): CalendarData {
  if (!board) return { events: [], unscheduled: [] };
  const events: CalendarEvent[] = [];
  const unscheduled: Interview[] = [];
  const fallback = settings.defaultDurationMinutes > 0 ? settings.defaultDurationMinutes : 60;

  for (const item of board.interviews) {
    const start = item.scheduledAt ? Date.parse(item.scheduledAt) : Number.NaN;
    if (!Number.isFinite(start)) {
      if (item.status !== "cancelled") unscheduled.push(item);
      continue;
    }
    const known = item.durationMinutes > 0;
    const minutes = known ? item.durationMinutes : fallback;
    events.push({
      id: `i:${item.id}`,
      kind: "interview",
      interview: item,
      suggestion: null,
      start,
      ...place(start, minutes, timeZone),
      durationMinutes: minutes,
      durationKnown: known,
      company: item.company,
      position: item.position,
      title: item.title,
      profileId: item.profileId,
      profileTitle: item.profileTitle,
      state: stateOf(item),
      rejected: Boolean(item.rejectionNeedsAttention && item.rejection),
      haystack: [item.company, item.position, item.title, item.profileTitle, item.listingId].join(" ").toLowerCase(),
    });
  }

  for (const suggestion of board.suggestions) {
    const start = suggestion.scheduledAt ? Date.parse(suggestion.scheduledAt) : Number.NaN;
    if (!Number.isFinite(start)) continue;
    const known = (suggestion.durationMinutes ?? 0) > 0;
    const minutes = known ? suggestion.durationMinutes! : fallback;
    const candidate = suggestion.candidates[0];
    events.push({
      id: `s:${suggestion.id}`,
      kind: "suggestion",
      interview: null,
      suggestion,
      start,
      ...place(start, minutes, timeZone),
      durationMinutes: minutes,
      durationKnown: known,
      company: suggestion.company || candidate?.company || "",
      position: suggestion.position || candidate?.position || "",
      title: suggestion.title || suggestion.subject,
      profileId: candidate?.profileId ?? "",
      profileTitle: candidate?.profileTitle ?? "",
      state: "tentative",
      rejected: false,
      haystack: [suggestion.company, suggestion.position, suggestion.title, suggestion.subject, candidate?.profileTitle ?? ""].join(" ").toLowerCase(),
    });
  }

  events.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  unscheduled.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { events, unscheduled };
}

export type CalendarFilter = {
  states: Set<EventState>;
  /** null = every profile. */
  profiles: Set<string> | null;
  query: string;
};

export function filterFromSettings(settings: Pick<CalendarSettings, "showFinished" | "showCancelled" | "showSuggestions">): Set<EventState> {
  const states = new Set<EventState>(["upcoming", "needs-outcome"]);
  if (settings.showFinished) {
    states.add("finished");
    states.add("not-billed");
  }
  if (settings.showCancelled) states.add("cancelled");
  if (settings.showSuggestions) states.add("tentative");
  return states;
}

export function matchesFilter(event: CalendarEvent, filter: CalendarFilter): boolean {
  if (!filter.states.has(event.state)) return false;
  if (filter.profiles && event.kind === "interview" && !filter.profiles.has(event.profileId)) return false;
  if (filter.query && !event.haystack.includes(filter.query)) return false;
  return true;
}

/** Events grouped by calendar day (start day). */
export function groupByDay(events: CalendarEvent[]): Map<number, CalendarEvent[]> {
  const map = new Map<number, CalendarEvent[]>();
  for (const event of events) {
    const list = map.get(event.day);
    if (list) list.push(event);
    else map.set(event.day, [event]);
  }
  return map;
}

/** "Starting soon" and "happening now" for a not-started interview. */
export function liveness(event: CalendarEvent, now: number, soonMinutes: number): "live" | "soon" | null {
  if (event.state !== "upcoming" && event.state !== "needs-outcome") return null;
  if (now >= event.start && now < event.end) return "live";
  if (soonMinutes > 0 && event.start > now && event.start - now <= soonMinutes * 60_000) return "soon";
  return null;
}
