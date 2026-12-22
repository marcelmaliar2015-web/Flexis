import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import {
  automationPipelinesQueryKey,
  getAutomationPipelines,
  runPipelineAutomation,
} from "@/shared/api/automation";
import { jobPipelineQueryKey } from "@/shared/api/pipeline";
import { jobResumeRunsQueryKey, jobResumeSummaryQueryKey } from "@/shared/api/resume";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import type { AutomationRunRequest } from "@/shared/types/automation";

/**
 * Pipeline automation state shared by the nav, the Operations tab and the Automation page. Polls every
 * 2 s while a run is active (every 60 s otherwise) and refreshes the pipeline views when a run ends.
 */
export function useAutomationRun(enabled = true) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: automationPipelinesQueryKey,
    queryFn: getAutomationPipelines,
    enabled,
    refetchInterval: (current) => (current.state.data?.running ? 2_000 : 60_000),
  });
  const running = query.data?.running ?? null;

  const wasRunning = useRef(false);
  useEffect(() => {
    const active = running !== null;
    if (wasRunning.current && !active) {
      void queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
      void queryClient.invalidateQueries({ queryKey: jobResumeSummaryQueryKey });
      void queryClient.invalidateQueries({ queryKey: jobResumeRunsQueryKey });
      void queryClient.invalidateQueries({ queryKey: ["job-application", "resume", "listings"] });
      void refreshJobApplicationWorkspace(queryClient);
    }
    wasRunning.current = active;
  }, [running, queryClient]);

  const runMutation = useMutation({
    mutationFn: (request: AutomationRunRequest) => runPipelineAutomation(request),
    onSuccess: (next) => {
      queryClient.setQueryData(automationPipelinesQueryKey, next);
      wasRunning.current = next.running !== null;
    },
  });

  return { query, data: query.data, running, runMutation };
}
