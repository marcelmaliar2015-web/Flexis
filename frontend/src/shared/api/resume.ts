import { getJson, postJson, putJson } from "@/shared/api/client";
import type {
  JobResumeBoard,
  JobResumeGenerateRequest,
  JobResumeContent,
  JobResumeListings,
  JobResumeProfileSummary,
  JobResumeRun,
  JobResumeOwnerOptionsWrite,
  JobResumeProfileWrite,
} from "@/shared/types/resume";

export const jobResumeQueryKey = ["job-application", "resume"] as const;

export function getJobResumeBoard(): Promise<JobResumeBoard> {
  return getJson<JobResumeBoard>("/api/job-application/resume");
}

export function updateJobResumeOwnerOptions(
  request: JobResumeOwnerOptionsWrite,
): Promise<JobResumeBoard> {
  return putJson<JobResumeBoard>("/api/job-application/resume/owner-options", request);
}

export function updateJobResumeProfile(
  profileId: string,
  request: JobResumeProfileWrite,
): Promise<JobResumeBoard> {
  return putJson<JobResumeBoard>(`/api/job-application/resume/profiles/${profileId}`, request);
}

export const jobResumeRunsQueryKey = ["job-application", "resume", "runs"] as const;

export function jobResumeListingsQueryKey(profileId: string) {
  return ["job-application", "resume", "listings", profileId] as const;
}

export function getJobResumeListings(profileId: string): Promise<JobResumeListings> {
  return getJson<JobResumeListings>(`/api/job-application/resume/profiles/${profileId}/listings`);
}

export function startJobResumeGeneration(
  profileId: string,
  request: JobResumeGenerateRequest,
): Promise<JobResumeRun> {
  return postJson<JobResumeRun>(`/api/job-application/resume/profiles/${profileId}/generate`, request);
}

export function listJobResumeRuns(): Promise<JobResumeRun[]> {
  return getJson<JobResumeRun[]>("/api/job-application/resume/runs");
}

export function cancelJobResumeRun(runId: string): Promise<JobResumeRun> {
  return postJson<JobResumeRun>(`/api/job-application/resume/runs/${runId}/cancel`, {});
}

/** Sample resume (fictional data) rendered in a style. Served without auth so an img tag can load it. */
export function jobResumeStylePreviewUrl(styleId: number): string {
  return `/api/job-application/resume/styles/${styleId}/preview`;
}

export const jobResumeSummaryQueryKey = ["job-application", "resume", "summary"] as const;

/** Per-profile counts: listing rows, resumes generated, and rows still to generate. */
export function getJobResumeSummary(): Promise<JobResumeProfileSummary[]> {
  return getJson<JobResumeProfileSummary[]>("/api/job-application/resume/summary");
}

/** Prompt sent and raw AI reply for the latest generation of one listing. */
export function getJobResumeContent(profileId: string, listingKey: string): Promise<JobResumeContent> {
  return getJson<JobResumeContent>(
    `/api/job-application/resume/profiles/${profileId}/listings/content?listingKey=${encodeURIComponent(listingKey)}`,
  );
}
