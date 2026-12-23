export type PipelineAutomation = {
  pipelineId: string;
  profileId: string;
  profileTitle: string;
  sourceTitle: string;
  locationName: string;
  enabled: boolean;
  intervalHours: number;
  generateResumes: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  /** "ok", "warning", "failed", or "" before the first run. */
  lastStatus: string;
  lastMessage: string;
  /** Why resumes can't be generated for this profile (no prompt, no API key…), or null when ready. */
  resumeBlockedReason: string | null;
};

export type AutomationRunItem = {
  pipelineId: string;
  label: string;
  generateResumes: boolean;
  /** "pending", "updating", "done", "warning", or "failed". */
  state: string;
  message: string;
  added: number;
  resumesQueued: number;
};

export type AutomationRun = {
  id: string;
  trigger: "manual" | "schedule" | string;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  state: "queued" | "running" | "done";
  /** "ok", "warning", or "failed" once done. */
  outcome: string;
  message: string;
  /** The user pressed Stop; the run is winding down. */
  stopping: boolean;
  added: number;
  resumesQueued: number;
  items: AutomationRunItem[];
};

export type AutomationPipelines = {
  pipelines: PipelineAutomation[];
  intervalOptions: number[];
  defaultIntervalHours: number;
  maxResumesPerRun: number;
  running: AutomationRun | null;
  lastRun: AutomationRun | null;
};

export type PipelineAutomationWrite = {
  enabled: boolean;
  intervalHours: number;
  generateResumes: boolean;
};

export type AutomationRunRequest = {
  /** Empty or omitted = every pipeline. */
  pipelineIds?: string[];
  generateResumes: boolean;
};

export type StatusUnlockScope = "all" | "rows" | "added";

export type StatusUnlock = {
  id: string;
  profileId: string;
  profileTitle: string;
  scope: StatusUnlockScope;
  rowsLabel: string;
  rowCount: number;
  addedFrom: string | null;
  addedTo: string | null;
  createdAt: string;
  expiresAt: string;
  active: boolean;
  applied: boolean;
  endedEarly: boolean;
  relockedAt: string | null;
};

export type StatusUnlocks = {
  items: StatusUnlock[];
  maxHours: number;
  notice?: string | null;
};

export type StatusUnlockCreate = {
  profileId: string;
  scope: StatusUnlockScope;
  rows?: string | null;
  addedFrom?: string | null;
  addedTo?: string | null;
  hours: number;
};
