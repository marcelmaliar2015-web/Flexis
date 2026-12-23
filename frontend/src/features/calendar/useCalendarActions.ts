import { useMutation, useQueryClient } from "@tanstack/react-query";
import { userFacingError } from "@/shared/api/errors";
import { jobFinancialQueryKey, jobStatisticsQueryKey } from "@/shared/api/financial";
import { deleteInterview, interviewsQueryKey, setInterviewStatus, type InterviewBoard, type InterviewStatus } from "@/shared/api/interviews";
import { notificationsQueryKey } from "@/shared/api/notifications";
import { pushToast } from "@/shared/notifications/toastStore";

const statusVerb: Record<InterviewStatus, string> = {
  finished: "Marked finished",
  "not-billed": "Marked finished, not billed",
  cancelled: "Marked cancelled",
  "not-started": "Reopened",
};

/** Status change (optimistic) and delete for calendar events, with toasts. */
export function useCalendarActions() {
  const queryClient = useQueryClient();

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: interviewsQueryKey }),
      queryClient.invalidateQueries({ queryKey: jobFinancialQueryKey }),
      queryClient.invalidateQueries({ queryKey: jobStatisticsQueryKey }),
      queryClient.invalidateQueries({ queryKey: notificationsQueryKey }),
    ]);
  }

  const status = useMutation({
    mutationFn: ({ id, status }: { id: string; status: InterviewStatus; company: string }) => setInterviewStatus(id, status),
    onMutate: async ({ id, status: next }) => {
      await queryClient.cancelQueries({ queryKey: interviewsQueryKey });
      const previous = queryClient.getQueryData<InterviewBoard>(interviewsQueryKey);
      if (previous) {
        queryClient.setQueryData<InterviewBoard>(interviewsQueryKey, {
          ...previous,
          interviews: previous.interviews.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: next,
                  needsOutcome: next === "not-started" && item.scheduledAt !== null && Date.parse(item.scheduledAt) < Date.now(),
                }
              : item,
          ),
        });
      }
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(interviewsQueryKey, context.previous);
      pushToast({ tone: "error", kind: "interviews", title: "Couldn't change the status", message: userFacingError(error) ?? undefined });
    },
    onSuccess: (_saved, { status: next, company }) => {
      pushToast({ tone: "success", kind: "interviews", title: statusVerb[next], message: company || undefined });
    },
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: ({ id }: { id: string; company: string }) => deleteInterview(id),
    onSuccess: async (_v, { company }) => {
      pushToast({ tone: "success", kind: "interviews", title: "Interview deleted", message: company || undefined });
      await refresh();
    },
    onError: (error) => pushToast({ tone: "error", kind: "interviews", title: "Couldn't delete the interview", message: userFacingError(error) ?? undefined }),
  });

  return { status, remove, refresh };
}
