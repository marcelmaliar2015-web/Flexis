/** Automation → Sources job fetch (ADR 064): feeds, search presets, engines, company boards and runs. */

export type FetchEngineKey = "jobright" | "himalayas" | "greenhouse" | "lever" | "ashby";

export type FetchRunStatus = "ok" | "partial" | "failed" | "expired" | "cancelled" | string;

export type FetchTrigger = "schedule" | "manual" | "preview" | string;

export type FetchEngineRunStatus = "waiting" | "running" | "ok" | "skipped" | "failed" | "expired" | "limited" | string;

/** One engine in a feed's ordered list. */
export type FeedEngineSettings = {
  engine: FetchEngineKey | string;
  enabled: boolean;
  /** At most this many new jobs from this engine per run; null = up to the feed's amount. */
  maxNewJobs: number | null;
  /** Himalayas only: search terms (empty = the whole newest-first feed). */
  keywords: string[] | null;
  /** Himalayas and jobright: add the companies seen to the directory. "off" | "all" (every fetched job) | "matching" (jobs that fit the preset); null = off. */
  companyLookup?: string | null;
};

export type FetchLastRun = {
  at: string;
  status: FetchRunStatus;
  message: string;
  read: number;
  added: number;
  skipped: number;
};

export type FetchEngineProgress = {
  engine: string;
  status: FetchEngineRunStatus;
  note: string;
  read: number;
  added: number;
  skipped: number;
  filtered: number;
  checked: number;
};

export type FetchRunProgress = {
  queuedAt: string;
  /** The user pressed Stop; the run is winding down. */
  stopping: boolean;
  trigger: FetchTrigger;
  message: string;
  target: number;
  read: number;
  added: number;
  skipped: number;
  filtered: number;
  checked: number;
  currentEngine: string | null;
  engines: FetchEngineProgress[];
};

export type FetchFeed = {
  id: string;
  name: string;
  enabled: boolean;
  sourceId: string | null;
  locationSheetId: number | null;
  locationName: string;
  presetId: string;
  presetName: string;
  engines: FeedEngineSettings[];
  maxNewJobs: number;
  catchUpShortfall: boolean;
  carryOverJobs: number;
  nextRunTarget: number;
  intervalHours: number;
  nextRunAt: string | null;
  lastRun: FetchLastRun | null;
  running: FetchRunProgress | null;
  historyCount: number;
  /** After a run, add the Greenhouse / Lever / Ashby companies of its accepted jobs to the company directory. */
  learnCompanies: boolean;
  /** Himalayas companies looked up on Greenhouse / Lever / Ashby per run (0 = off). */
  companyLookups: number;
};

/** The settings of a search preset (same JSON shape as the former jobright filters). */
export type FetchPresetFilters = {
  /** jobright only: "recent" = newest first; "recommended" = jobright's ranking. */
  sort: "recent" | "recommended";
  remoteOnly: boolean;
  /** 0 = any age. */
  postedWithinHours: number;
  /** Location catalog keys (options.locations). Empty = any location. */
  locations: string[];
  acceptWorldwide: boolean;
  acceptUnspecifiedLocation: boolean;
  englishOnly: boolean;
  /** Every engine except jobright: the title must contain one of these. Empty = any role. */
  roleKeywords: string[];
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
  rememberChecked: boolean;
  rememberDays: number;
  preferredTitles: string[];
};

export type FetchPreset = {
  id: string;
  name: string;
  description: string;
  filters: FetchPresetFilters;
  /** Names of the feeds that use this preset. */
  usedBy: string[];
  updatedAt: string;
};

export type FetchEngineInfo = {
  key: FetchEngineKey | string;
  name: string;
  description: string;
  ready: boolean;
  status: string;
  boards: number;
  enabledBoards: number;
};

export type JobrightSessionState = "none" | "connected" | "expired";

export type JobrightAccount = {
  hasSession: boolean;
  sessionState: JobrightSessionState | string;
  sessionCheckedAt: string | null;
  filterName: string;
};

export type FetchLocationOption = {
  key: string;
  label: string;
  kind: "country" | "region" | string;
  countries: string[];
};

export type FetchOptions = {
  intervalOptions: number[];
  postedWithinOptions: number[];
  maxNewJobsLimit: number;
  locations: FetchLocationOption[];
  defaultFilters: FetchPresetFilters;
};

export type FetchOverview = {
  feeds: FetchFeed[];
  presets: FetchPreset[];
  engines: FetchEngineInfo[];
  jobright: JobrightAccount;
  options: FetchOptions;
};

export type FetchBoardProvider = "greenhouse" | "lever" | "ashby";

export type FetchBoard = {
  id: string;
  provider: FetchBoardProvider | string;
  token: string;
  companyName: string;
  /** discovered = from my sheets, learned = from a run's jobs, himalayas = found via Himalayas, manual = added by URL. */
  origin: "discovered" | "learned" | "himalayas" | "manual" | string;
  enabled: boolean;
  lastCheckedAt: string | null;
  lastStatus: string;
  lastJobCount: number;
  url: string;
  /** Where its remote jobs could be done from at the last read: ISO codes, "WW" (worldwide), "?" (not named). */
  remoteRegions: string[];
};

export type FetchBoardBulkAction = "enable" | "disable" | "delete";

export type FetchBoardBulkResult = {
  changed: number;
  boards: FetchBoard[];
};

export type FetchBoardDiscovery = {
  found: number;
  added: number;
  boards: FetchBoard[];
};

export type FetchRunEngine = FetchEngineProgress;

export type FetchSample = {
  engine: string;
  company: string;
  position: string;
  link: string;
  location: string;
  postedAt: string | null;
};

export type FetchRun = {
  id: string;
  feedId: string | null;
  feedName: string;
  startedAt: string;
  finishedAt: string;
  trigger: FetchTrigger;
  status: FetchRunStatus;
  read: number;
  added: number;
  alreadyThere: number;
  filtered: number;
  reasons: Record<string, number>;
  engines: FetchRunEngine[];
  samples: FetchSample[];
  message: string;
};

export type FetchStatisticsRun = {
  feedName: string;
  startedAt: string;
  finishedAt: string;
  trigger: FetchTrigger;
  status: FetchRunStatus;
  read: number;
  added: number;
  alreadyThere: number;
  filtered: number;
  reasons: Record<string, number>;
  message: string;
};

export type FetchListingStat = {
  profileId: string;
  profileTitle: string;
  postedAt: string;
  status: string;
  applied: boolean;
  appliedAt: string | null;
};

export type FetchStatistics = {
  runs: FetchStatisticsRun[];
  listings: FetchListingStat[];
};

// ---- Requests ----

export type FetchPresetWrite = {
  name: string;
  description: string;
  filters: FetchPresetFilters;
};

export type FetchFeedWrite = {
  name: string;
  enabled: boolean;
  sourceId: string | null;
  locationSheetId: number | null;
  presetId: string | null;
  engines: FeedEngineSettings[];
  maxNewJobs: number;
  catchUpShortfall: boolean;
  intervalHours: number;
  learnCompanies?: boolean;
  companyLookups?: number;
};

// Statistics → Job fetch → Companies

export type FetchStatFeed = { id: string; name: string; presetName: string; readsBoards: boolean };

/** "active" | "open" | "quiet" | "never" | "unread" — see FetchCompanyStatisticsService. */
export type FetchBoardActivityKind = "active" | "open" | "quiet" | "never" | "unread";

export type FetchBoardActivity = {
  feedId: string;
  boardId: string;
  company: string;
  provider: string;
  token: string;
  url: string;
  origin: string;
  enabled: boolean;
  remoteRegions: string[];
  firstReadAt: string | null;
  lastReadAt: string | null;
  reads: number;
  open: number;
  matching: number;
  fresh: number;
  lastMatchedAt: string | null;
  lastFreshAt: string | null;
  added30: number;
  addedTotal: number;
  lastAddedAt: string | null;
  activity: FetchBoardActivityKind | string;
};

export type FetchCompanyAdded = {
  feedId: string;
  engine: string;
  company: string;
  boardProvider: string;
  added: number;
  added30: number;
  lastAddedAt: string;
};

export type FetchLookupItem = {
  company: string;
  pending: boolean;
  found: boolean;
  provider: string;
  token: string;
  queuedAt: string;
  checkedAt: string | null;
};

export type FetchLookupStats = {
  source: string;
  queued: number;
  checked: number;
  found: number;
  boardsInDirectory: number;
  boardsEnabled: number;
  openJobs: number;
  jobsAdded: number;
  recent: FetchLookupItem[];
};

export type FetchCompanyStatistics = {
  feeds: FetchStatFeed[];
  boards: FetchBoardActivity[];
  companies: FetchCompanyAdded[];
  lookups: FetchLookupStats[];
};
