import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { Check, Minus, X } from "lucide-react";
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

const stepTone: Record<JobResumeRunStep["state"], string> = {
  done: "success.main",
  failed: "error.main",
  skipped: "text.disabled",
  pending: "text.disabled",
  running: "primary.main",
};

function StepIcon({ step }: { step: JobResumeRunStep }) {
  const theme = useTheme();
  const base = {
    width: 20,
    height: 20,
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    position: "relative" as const,
    zIndex: 1,
  };
  if (step.state === "running") {
    return (
      <Box sx={{ ...base, bgcolor: "background.paper" }}>
        <CircularProgress size={16} thickness={5} aria-label="Running" />
      </Box>
    );
  }

  if (step.state === "done") {
    return (
      <Box sx={{ ...base, color: "#fff", bgcolor: "success.main" }} aria-label="Done">
        <Check size={12} strokeWidth={3} />
      </Box>
    );
  }

  if (step.state === "failed") {
    return (
      <Box sx={{ ...base, color: "#fff", bgcolor: "error.main" }} aria-label="Failed">
        <X size={12} strokeWidth={3} />
      </Box>
    );
  }

  return (
    <Box
      sx={{ ...base, color: "text.disabled", bgcolor: "background.paper", border: `1.5px solid ${theme.palette.surface.strongDivider}` }}
      aria-label={step.state === "skipped" ? "Skipped" : "Pending"}
    >
      {step.state === "skipped" ? <Minus size={11} strokeWidth={2.5} /> : null}
    </Box>
  );
}

/** Step list of one listing: what is done (with time and details), what runs now, and what is left. */
export function ResumeRunSteps({ item }: { item: JobResumeRunItem }) {
  const theme = useTheme();
  const running = item.state === "running";
  const now = useNow(running);
  if (item.steps.length === 0) {
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <CircularProgress size={14} />
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          Preparing…
        </Typography>
      </Stack>
    );
  }

  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {item.steps.map((step, index) => {
        const last = index === item.steps.length - 1;
        return (
          <Box component="li" key={step.key} sx={{ display: "flex", gap: 1.25, position: "relative", pb: last ? 0 : 1.25 }}>
            {last ? null : (
              <Box
                aria-hidden
                sx={{
                  position: "absolute",
                  left: 9.25,
                  top: 22,
                  bottom: 2,
                  width: 1.5,
                  borderRadius: 1,
                  bgcolor: step.state === "done" ? "success.main" : theme.palette.divider,
                  opacity: step.state === "done" ? 0.45 : 1,
                }}
              />
            )}
            <StepIcon step={step} />
            <Box sx={{ minWidth: 0, flex: 1, pt: "1px" }}>
              <Typography
                variant="body2"
                sx={{
                  color: step.state === "pending" || step.state === "skipped" ? "text.secondary" : "text.primary",
                  fontWeight: step.state === "running" ? 600 : 450,
                  lineHeight: "18px",
                }}
              >
                {step.label}
                {step.startedAt ? (
                  <Box component="span" sx={{ color: "text.secondary", fontWeight: 400, fontVariantNumeric: "tabular-nums" }}>
                    {` · ${formatElapsed(step.startedAt, step.finishedAt, now)}`}
                  </Box>
                ) : null}
              </Typography>
              {step.detail ? (
                <Typography
                  variant="caption"
                  component="div"
                  sx={{ color: step.state === "failed" ? stepTone.failed : "text.secondary", wordBreak: "break-word", mt: "2px" }}
                >
                  {step.detail}
                </Typography>
              ) : step.state === "running" && (step.key === "ai" || step.key === "career" || step.key === "resume") ? (
                <Typography variant="caption" component="div" sx={{ color: "text.secondary", mt: "2px" }}>
                  Waiting for the AI reply. The model thinks before it writes, so this is usually the longest step.
                </Typography>
              ) : null}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
