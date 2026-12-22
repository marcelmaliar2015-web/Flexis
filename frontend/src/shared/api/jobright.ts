import { deleteJson, getJson, postJson, putJson } from "@/shared/api/client";
import type { JobrightSettingsWrite, JobrightStatus } from "@/shared/types/jobright";

export const jobrightQueryKey = ["jobright"] as const;

export function getJobright(): Promise<JobrightStatus> {
  return getJson<JobrightStatus>("/api/job-application/jobright");
}

export function saveJobrightSession(session: string): Promise<JobrightStatus> {
  return putJson<JobrightStatus>("/api/job-application/jobright/session", { session });
}

export function checkJobrightSession(): Promise<JobrightStatus> {
  return postJson<JobrightStatus>("/api/job-application/jobright/session/check", {});
}

export function clearJobrightSession(): Promise<JobrightStatus> {
  return deleteJson<JobrightStatus>("/api/job-application/jobright/session");
}

export function saveJobrightSettings(settings: JobrightSettingsWrite): Promise<JobrightStatus> {
  return putJson<JobrightStatus>("/api/job-application/jobright/settings", settings);
}

export function runJobright(): Promise<JobrightStatus> {
  return postJson<JobrightStatus>("/api/job-application/jobright/run", {});
}

export function clearJobrightHistory(): Promise<JobrightStatus> {
  return deleteJson<JobrightStatus>("/api/job-application/jobright/history");
}
