import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import type { JobResumeRunItem, JobResumeRunStep } from "@/shared/types/resume";

/** Re-renders every second while `active`, so elapsed times tick between polls. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) {
      return undefined;
    }

    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

export function formatElapsed(from: string | null, to: string | null, now: number): string {
  if (!from) {
    return "";
  }

  const end = to ? Date.parse(to) : now;
  const seconds = Math.max(0, Math.round((end - Date.parse(from)) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
}

/** Current step of a running item, e.g. "Step 3 of 7: Step 2: AI writes the resume". */
export function currentStepText(item: JobResumeRunItem): string | null {
  const index = item.steps.findIndex((step) => step.state === "running");
  if (index < 0) {
    return null;
  }

  return `${index + 1}/${item.steps.length} ${item.steps[index].label}`;
}

const stepMarks: Record<Exclude<JobResumeRunStep["state"], "running">, { mark: string; color: string }> = {
  done: { mark: "✓", color: "success.main" },
  failed: { mark: "✕", color: "error.main" },
  skipped: { mark: "–", color: "text.disabled" },
  pending: { mark: "○", color: "text.disabled" },
};

function StepIcon({ step }: { step: JobResumeRunStep }) {
  if (step.state === "running") {
    return <CircularProgress size={14} />;
  }

  const { mark, color } = stepMarks[step.state];
  return (
    <Typography component="span" variant="body2" sx={{ color, fontWeight: 700, lineHeight: 1.4 }}>
      {mark}
    </Typography>
  );
}

/** Step list of one listing: what is done (with time and details), what runs now, and what is left. */
export function ResumeRunSteps({ item }: { item: JobResumeRunItem }) {
  const running = item.state === "running";
  const now = useNow(running);
  if (item.steps.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Preparing…
      </Typography>
    );
  }

  return (
    <Stack spacing={0.75}>
      {item.steps.map((step) => (
        <Stack key={step.key} direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
          <Box sx={{ width: 20, display: "flex", justifyContent: "center", pt: 0.25 }}>
            <StepIcon step={step} />
          </Box>
          <Stack sx={{ minWidth: 0 }}>
            <Typography
              variant="body2"
              color={step.state === "pending" || step.state === "skipped" ? "text.secondary" : "text.primary"}
              sx={{ fontWeight: step.state === "running" ? 600 : 400 }}
            >
              {step.label}
              {step.startedAt ? (
                <Box component="span" sx={{ color: "text.secondary", fontWeight: 400 }}>
                  {` · ${formatElapsed(step.startedAt, step.finishedAt, now)}`}
                </Box>
              ) : null}
            </Typography>
            {step.detail ? (
              <Typography
                variant="caption"
                color={step.state === "failed" ? "error" : "text.secondary"}
                sx={{ wordBreak: "break-word" }}
              >
                {step.detail}
              </Typography>
            ) : step.state === "running" && (step.key === "ai" || step.key === "career" || step.key === "resume") ? (
              <Typography variant="caption" color="text.secondary">
                Waiting for the AI reply. The model thinks before it writes, so this is usually the longest step.
              </Typography>
            ) : null}
          </Stack>
        </Stack>
      ))}
    </Stack>
  );
}
