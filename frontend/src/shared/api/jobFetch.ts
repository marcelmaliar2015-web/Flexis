import { deleteJson, deleteRequest, getJson, postJson, putJson } from "@/shared/api/client";
import { isApiError, userFacingError } from "@/shared/api/errors";
import type {
  FetchBoard,
  FetchBoardBulkAction,
  FetchBoardBulkResult,
  FetchBoardDiscovery,
  FetchFeed,
  FetchFeedWrite,
  FetchOverview,
  FetchPreset,
  FetchPresetWrite,
  FetchRun,
  FetchCompanyStatistics,
  FetchStatistics,
  JobrightAccount,
} from "@/shared/types/jobFetch";

const base = "/api/automation/fetch";

/** Root key: invalidating it refreshes everything on Automation → Sources. */
export const jobFetchRootQueryKey = ["job-fetch"] as const;
export const jobFetchOverviewQueryKey = ["job-fetch", "overview"] as const;
export const jobFetchFeedsQueryKey = ["job-fetch", "feeds"] as const;
export const jobFetchBoardsQueryKey = ["job-fetch", "boards"] as const;
export const jobFetchJobrightQueryKey = ["job-fetch", "jobright"] as const;
export const jobFetchStatisticsQueryKey = ["job-fetch", "statistics"] as const;
export const jobFetchCompanyStatisticsQueryKey = ["job-fetch", "statistics", "companies"] as const;

export function jobFetchRunsQueryKey(feedId: string | null, limit: number) {
  return ["job-fetch", "runs", feedId ?? "all", limit] as const;
}

/** Overview: feeds, presets (seeds the built-in ones on first load), engines, jobright account, options. */
export function getFetchOverview(): Promise<FetchOverview> {
  return getJson<FetchOverview>(base);
}

/** Feeds only, without seeding presets (dashboard). */
export function listFetchFeeds(): Promise<FetchFeed[]> {
  return getJson<FetchFeed[]>(`${base}/feeds`);
}

export function listFetchRuns(feedId: string | null, limit = 30): Promise<FetchRun[]> {
  const query = new URLSearchParams({ limit: String(limit) });
  if (feedId) query.set("feedId", feedId);
  return getJson<FetchRun[]>(`${base}/runs?${query.toString()}`);
}

export function getFetchStatistics(): Promise<FetchStatistics> {
  return getJson<FetchStatistics>(`${base}/statistics`);
}

/** Per feed: which company boards give fitting jobs, jobs added per company, and Himalayas/jobright lookup results. */
export function getFetchCompanyStatistics(): Promise<FetchCompanyStatistics> {
  return getJson<FetchCompanyStatistics>(`${base}/statistics/companies`);
}

// Presets

export function createFetchPreset(request: FetchPresetWrite): Promise<FetchPreset> {
  return postJson<FetchPreset>(`${base}/presets`, request);
}

export function updateFetchPreset(id: string, request: FetchPresetWrite): Promise<FetchPreset> {
  return putJson<FetchPreset>(`${base}/presets/${id}`, request);
}

export function duplicateFetchPreset(id: string): Promise<FetchPreset> {
  return postJson<FetchPreset>(`${base}/presets/${id}/duplicate`, {});
}

export function deleteFetchPreset(id: string): Promise<void> {
  return deleteRequest(`${base}/presets/${id}`);
}

// Feeds

export function createFetchFeed(request: FetchFeedWrite): Promise<FetchFeed> {
  return postJson<FetchFeed>(`${base}/feeds`, request);
}

export function updateFetchFeed(id: string, request: FetchFeedWrite): Promise<FetchFeed> {
  return putJson<FetchFeed>(`${base}/feeds/${id}`, request);
}

export function deleteFetchFeed(id: string): Promise<void> {
  return deleteRequest(`${base}/feeds/${id}`);
}

export function runFetchFeed(id: string): Promise<FetchFeed> {
  return postJson<FetchFeed>(`${base}/feeds/${id}/run`, {});
}

export function previewFetchFeed(id: string): Promise<FetchFeed> {
  return postJson<FetchFeed>(`${base}/feeds/${id}/preview`, {});
}

/** Stops the feed's queued or running run (preview included). */
export function cancelFetchFeedRun(id: string): Promise<FetchFeed> {
  return postJson<FetchFeed>(`${base}/feeds/${id}/cancel`, {});
}

export function clearFetchFeedHistory(id: string): Promise<FetchFeed> {
  return deleteJson<FetchFeed>(`${base}/feeds/${id}/history`);
}

// Company boards

export function listFetchBoards(): Promise<FetchBoard[]> {
  return getJson<FetchBoard[]>(`${base}/boards`);
}

export function addFetchBoard(url: string, companyName: string | null): Promise<FetchBoard> {
  return postJson<FetchBoard>(`${base}/boards`, { url, companyName });
}

export function discoverFetchBoards(): Promise<FetchBoardDiscovery> {
  return postJson<FetchBoardDiscovery>(`${base}/boards/discover`, {});
}

export function updateFetchBoard(id: string, enabled: boolean): Promise<FetchBoard> {
  return putJson<FetchBoard>(`${base}/boards/${id}`, { enabled });
}

export function bulkFetchBoards(boardIds: string[], action: FetchBoardBulkAction): Promise<FetchBoardBulkResult> {
  return postJson<FetchBoardBulkResult>(`${base}/boards/bulk`, { boardIds, action });
}

export function deleteFetchBoard(id: string): Promise<void> {
  return deleteRequest(`${base}/boards/${id}`);
}

// jobright account

export function getJobrightAccount(): Promise<JobrightAccount> {
  return getJson<JobrightAccount>(`${base}/jobright`);
}

export function saveJobrightSession(session: string): Promise<JobrightAccount> {
  return putJson<JobrightAccount>(`${base}/jobright/session`, { session });
}

export function checkJobrightSession(): Promise<JobrightAccount> {
  return postJson<JobrightAccount>(`${base}/jobright/session/check`, {});
}

export function clearJobrightSession(): Promise<JobrightAccount> {
  return deleteJson<JobrightAccount>(`${base}/jobright/session`);
}

/**
 * Message for an inline error: the server's own text for client errors (validation 400/422, conflict 409, 404),
 * otherwise the generic user-facing message or the fallback.
 */
export function fetchErrorMessage(error: unknown, fallback: string): string {
  if (
    isApiError(error)
    && error.status >= 400
    && error.status < 500
    && error.status !== 401
    && !error.message.includes("Restart backend")
  ) {
    return error.message;
  }
  return userFacingError(error) ?? fallback;
}
