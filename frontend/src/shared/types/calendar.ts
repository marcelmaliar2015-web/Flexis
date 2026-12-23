/** Calendar page settings (per user). The server normalizes and clamps every value on save. */
export type CalendarView = "month" | "week" | "workweek" | "day" | "agenda";
export type CalendarTimeFormat = "12h" | "24h";
export type CalendarDensity = "compact" | "comfortable" | "spacious";
export type CalendarColorBy = "status" | "profile" | "company";
export type CalendarTheme = "aurora" | "ocean" | "graphite" | "sunset" | "forest";
export type CalendarAgendaDays = 7 | 14 | 30 | 60;

export type CalendarSettings = {
  defaultView: CalendarView;
  /** 0 = Sunday, 1 = Monday, 6 = Saturday. */
  weekStartsOn: 0 | 1 | 6;
  timeFormat: CalendarTimeFormat;
  /** "group" = the app's time zone (yours, else the group's); "device" = this browser's. */
  timeZoneSource: "group" | "device";
  /** Visible grid hours (0–23 / 1–24, end > start). */
  dayStartHour: number;
  dayEndHour: number;
  workStartHour: number;
  workEndHour: number;
  /** 0 = Sunday … 6 = Saturday. */
  workingDays: number[];
  showWeekends: boolean;
  density: CalendarDensity;
  colorBy: CalendarColorBy;
  theme: CalendarTheme;
  showSuggestions: boolean;
  showFinished: boolean;
  showCancelled: boolean;
  showWeekNumbers: boolean;
  /** 15–240; used when an interview has no length. */
  defaultDurationMinutes: number;
  /** 0–240; highlight interviews starting within this many minutes (0 = off). */
  soonMinutes: number;
  agendaDays: CalendarAgendaDays;
  /** Activity layer: job fetch runs (needs Automation › Sources). */
  showJobFetches: boolean;
  /** Activity layer: generated resumes (needs Job Application › Resume). */
  showResumes: boolean;
};

export const defaultCalendarSettings: CalendarSettings = {
  defaultView: "week",
  weekStartsOn: 1,
  timeFormat: "12h",
  timeZoneSource: "group",
  dayStartHour: 7,
  dayEndHour: 21,
  workStartHour: 9,
  workEndHour: 18,
  workingDays: [1, 2, 3, 4, 5],
  showWeekends: true,
  density: "comfortable",
  colorBy: "status",
  theme: "aurora",
  showSuggestions: true,
  showFinished: true,
  showCancelled: false,
  showWeekNumbers: false,
  defaultDurationMinutes: 60,
  soonMinutes: 60,
  agendaDays: 14,
  showJobFetches: true,
  showResumes: true,
};

export type JobFetchActivity = {
  id: string;
  at: string;
  finishedAt: string;
  feedName: string;
  /** "schedule" | "manual" … */
  trigger: string;
  /** "ok" | "partial" | "failed" | "expired" … */
  status: string;
  read: number;
  added: number;
};

export type ResumeActivity = {
  id: string;
  at: string;
  profileId: string;
  company: string;
  position: string;
  succeeded: boolean;
  url: string;
};

/** A list is null when the member can't see that tab. */
export type CalendarActivity = {
  jobFetches: JobFetchActivity[] | null;
  resumes: ResumeActivity[] | null;
};

export const calendarViews: CalendarView[] = ["month", "week", "workweek", "day", "agenda"];
