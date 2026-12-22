import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import { jobResumeRunsQueryKey, listJobResumeRuns } from "@/shared/api/resume";
import { usePermissions } from "@/shared/auth/AuthProvider";
import type { JobResumeRun } from "@/shared/types/resume";

const activePollMs = 2500;
const idlePollMs = 60_000;

export type ResumeRunsState = {
  runs: JobResumeRun[];
  running: boolean;
  activeFor: (profileId: string) => JobResumeRun | null;
  latestFor: (profileId: string) => JobResumeRun | null;
};

/**
 * Resume generation runs live on the server (ADR 040), so they keep going when you change page.
 * This hook polls them quickly while one is running and slowly otherwise, and refreshes a profile's
 * listings whenever its run makes progress.
 */
export function useResumeRuns(): ResumeRunsState {
  const queryClient = useQueryClient();
  // Only for people who can see Job Application in the active group (ADR 061).
  const canView = usePermissions().canView("JobApplication");
  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
    enabled: canView,
  });
  const connected = canView && connectionQuery.data?.connected === true;
  const runsQuery = useQuery({
    queryKey: jobResumeRunsQueryKey,
    queryFn: listJobResumeRuns,
    enabled: connected,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((run) => run.state === "running") ? activePollMs : idlePollMs,
  });
  const runs = runsQuery.data ?? [];

  const progress = useRef(new Map<string, number>());
  useEffect(() => {
    for (const run of runs) {
      const seen = progress.current.get(run.runId);
      const done = run.completed + (run.state === "running" ? 0 : 1);
      if (seen !== undefined && seen !== done) {
        void queryClient.invalidateQueries({
          queryKey: ["job-application", "resume", "listings", run.profileId],
        });
        void queryClient.invalidateQueries({ queryKey: ["job-application", "resume", "summary"] });
      }

      progress.current.set(run.runId, done);
    }
  }, [queryClient, runs]);

  const ordered = [...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return {
    runs,
    running: runs.some((run) => run.state === "running"),
    activeFor: (profileId) =>
      ordered.find((run) => run.profileId === profileId && run.state === "running") ?? null,
    latestFor: (profileId) => ordered.find((run) => run.profileId === profileId) ?? null,
  };
}
