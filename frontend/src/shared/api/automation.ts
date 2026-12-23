import { getJson, postJson, putJson } from "@/shared/api/client";
import type {
  AutomationPipelines,
  AutomationRunRequest,
  PipelineAutomationWrite,
  StatusUnlockCreate,
  StatusUnlocks,
} from "@/shared/types/automation";

export const automationPipelinesQueryKey = ["automation-pipelines"] as const;

export function getAutomationPipelines(): Promise<AutomationPipelines> {
  return getJson<AutomationPipelines>("/api/automation/pipelines");
}

export function savePipelineAutomation(
  pipelineId: string,
  settings: PipelineAutomationWrite,
): Promise<AutomationPipelines> {
  return putJson<AutomationPipelines>(`/api/automation/pipelines/${pipelineId}`, settings);
}

export function runPipelineAutomation(request: AutomationRunRequest): Promise<AutomationPipelines> {
  return postJson<AutomationPipelines>("/api/automation/pipelines/run", request);
}

/** Stops the queued or running pipeline automation run. */
export function cancelPipelineAutomationRun(): Promise<AutomationPipelines> {
  return postJson<AutomationPipelines>("/api/automation/pipelines/run/cancel", {});
}

export function intervalLabel(hours: number): string {
  return hours === 1 ? "Every hour" : `Every ${hours} hours`;
}

export const statusUnlocksQueryKey = ["automation-status-unlocks"] as const;

export function getStatusUnlocks(): Promise<StatusUnlocks> {
  return getJson<StatusUnlocks>("/api/automation/status-unlocks");
}

export function createStatusUnlock(request: StatusUnlockCreate): Promise<StatusUnlocks> {
  return postJson<StatusUnlocks>("/api/automation/status-unlocks", request);
}

export function endStatusUnlock(id: string): Promise<StatusUnlocks> {
  return postJson<StatusUnlocks>(`/api/automation/status-unlocks/${id}/end`, {});
}

export function extendStatusUnlock(id: string, hours: number): Promise<StatusUnlocks> {
  return postJson<StatusUnlocks>(`/api/automation/status-unlocks/${id}/extend`, { hours });
}
