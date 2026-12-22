export type JobrightSessionState = "none" | "connected" | "expired";

export type JobrightLastRun = {
  at: string;
  status: "ok" | "partial" | "expired" | "failed" | string;
  message: string;
  read: number;
  added: number;
  skipped: number;
};

export type JobrightRunProgress = {
  queuedAt: string;
  trigger: "manual" | "schedule" | string;
  message: string;
  read: number;
  added: number;
  skipped: number;
  filtered: number;
  /** Skipped because an earlier fetch added them and their row was removed since (fetch history). */
  checked: number;
};

export type JobrightFilters = {
  sort: "recent" | "recommended";
  /** Catch-up: a run that adds fewer than New jobs per fetch passes the shortfall to the next run. */
  catchUpShortfall: boolean;
  remoteOnly: boolean;
  postedWithinHours: number;
  excludeTitleWords: string[];
  skipNoH1b: boolean;
  skipCitizenOnly: boolean;
  skipClearanceRequired: boolean;
  skipWorkAuthRequired: boolean;
  skipTags: string[];
  advancedEnabled: boolean;
  includeTitleWords: string[];
  excludeJdWords: string[];
  excludeCompanies: string[];
  excludeLinkSites: string[];
  onePerCompany: boolean;
  onePerCompanyDays: number;
  preferredTitles: string[];
  rememberChecked: boolean;
  rememberDays: number;
};

export type JobrightStatus = {
  hasSession: boolean;
  sessionState: JobrightSessionState;
  sessionCheckedAt: string | null;
  filterName: string;
  sourceId: string | null;
  locationSheetId: number | null;
  locationName: string;
  maxNewJobs: number;
  maxNewJobsLimit: number;
  intervalHours: number;
  intervalOptions: number[];
  nextRunAt: string | null;
  lastRun: JobrightLastRun | null;
  running: JobrightRunProgress | null;
  filters: JobrightFilters;
  defaultFilters: JobrightFilters;
  postedWithinOptions: number[];
  /** Jobs in the fetch history (checked by earlier runs). */
  historyCount: number;
  /** Jobs earlier runs fell short by; the next run may add this many extra (catch-up on). */
  carryOverJobs: number;
  /** How many new jobs the next fetch may add (New jobs per fetch + carry-over). */
  nextRunTarget: number;
};

export type JobrightSettingsWrite = {
  sourceId: string | null;
  locationSheetId: number | null;
  maxNewJobs: number;
  intervalHours: number;
  filters: JobrightFilters;
};
