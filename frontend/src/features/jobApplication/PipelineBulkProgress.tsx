import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { ArrowRightLeft, Check, RefreshCw, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import type { PipelineBulkSession } from "@/features/jobApplication/usePipelineBulkRun";
import { useMotionSafe } from "@/ui/motion";

function actionTitle(action: PipelineBulkSession["action"]): string {
  if (action === "update") {
    return "Update all";
  }
  if (action === "forward") {
    return "Forward all";
  }
  return "Delete all";
}

const actionIcons = { update: RefreshCw, forward: ArrowRightLeft, delete: Trash2 } as const;

type PipelineBulkProgressProps = {
  session: PipelineBulkSession;
};

/** Live progress of Update all / Forward all / Delete all: icon, message, count and a determinate bar. */
export function PipelineBulkProgress({ session }: PipelineBulkProgressProps) {
  const theme = useTheme();
  const { reduced } = useMotionSafe();
  const running = session.phase === "running";
  const inProgress = running ? 1 : 0;
  const percent =
    session.total > 0
      ? Math.min(100, Math.round(((session.current + inProgress) / session.total) * 100))
      : 0;
  const countLabel =
    session.action === "delete"
      ? running
        ? "Working"
        : "Done"
      : session.total > 0
        ? `${Math.min(session.current + inProgress, session.total)} / ${session.total}`
        : "0 / 0";
  const accent = running ? theme.palette.primary.main : theme.palette.success.main;
  const ActionIcon = actionIcons[session.action] ?? RefreshCw;
  const dark = theme.palette.mode === "dark";

  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        position: "relative",
        border: `1px solid ${alpha(accent, dark ? 0.4 : 0.3)}`,
        bgcolor: "background.paper",
        backgroundImage: `linear-gradient(90deg, ${alpha(accent, dark ? 0.1 : 0.05)}, transparent 60%)`,
        borderRadius: "12px",
        p: { xs: 2, sm: "16px 20px" },
        transition: "border-color 200ms cubic-bezier(.2,.8,.2,1)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.75 }}>
        <Box
          sx={{
            position: "relative",
            width: 36,
            height: 36,
            borderRadius: "10px",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            color: accent,
            bgcolor: alpha(accent, dark ? 0.16 : 0.1),
          }}
        >
          {running ? (
            <>
              <ActionIcon size={17} />
              <CircularProgress
                size={36}
                thickness={2}
                aria-hidden
                sx={{ position: "absolute", inset: 0, color: alpha(accent, 0.55) }}
              />
            </>
          ) : (
            <motion.span
              key="done"
              initial={reduced ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] } }}
              style={{ display: "inline-flex" }}
            >
              <Check size={19} strokeWidth={2.6} />
            </motion.span>
          )}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography sx={{ fontSize: 14, fontWeight: 650, lineHeight: "20px" }}>
              {actionTitle(session.action)}
              {running ? "" : " finished"}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ color: "text.secondary", overflowWrap: "anywhere" }}>
            {session.message}
          </Typography>
        </Box>
        <Box
          component="span"
          sx={{
            flexShrink: 0,
            px: 1.25,
            height: 26,
            display: "inline-grid",
            placeItems: "center",
            borderRadius: 99,
            fontSize: 12.5,
            fontWeight: 650,
            fontVariantNumeric: "tabular-nums",
            color: accent,
            bgcolor: alpha(accent, dark ? 0.16 : 0.1),
          }}
        >
          {countLabel}
        </Box>
      </Box>
      <LinearProgress
        variant={session.action === "delete" && running ? "indeterminate" : "determinate"}
        value={session.action === "delete" && running ? undefined : running ? percent : 100}
        color={running ? "primary" : "success"}
        aria-label={`${actionTitle(session.action)} progress`}
        sx={{ mt: 1.5, height: 6, borderRadius: 99, "& .MuiLinearProgress-bar": { borderRadius: 99 } }}
      />
      {/* Fixed-height detail line so polling updates never shift the layout. */}
      <Typography
        variant="caption"
        component="div"
        title={session.detail || undefined}
        sx={{ mt: 0.75, minHeight: 16, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
      >
        {session.detail}
      </Typography>
    </Box>
  );
}
