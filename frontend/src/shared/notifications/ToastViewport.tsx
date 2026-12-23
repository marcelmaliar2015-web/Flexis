import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import { alpha, keyframes, useTheme } from "@mui/material/styles";
import { Bug, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo, useSyncExternalStore } from "react";
import { isIssueLogAvailable, openIssueLog, subscribeIssueLog } from "@/shared/notifications/issueLogStore";
import { dismissIssueToast, getIssueToast, subscribeIssues } from "@/shared/notifications/issueStore";
import { kindColor, kindIcon, toneIcon, type NotificationTone } from "@/shared/notifications/notificationKinds";
import { dismissToast, getToasts, maxVisibleToasts, subscribeToasts, type Toast, type ToastTone } from "@/shared/notifications/toastStore";
import { shadows } from "@/ui/theme/tokens";

const drain = keyframes`
  from { transform: scaleX(1); }
  to { transform: scaleX(0); }
`;

const toneToNotification: Record<ToastTone, NotificationTone> = {
  success: "success",
  info: "info",
  warning: "warning",
  error: "critical",
};

function useIssueToast(): Toast | null {
  const issue = useSyncExternalStore(subscribeIssues, getIssueToast, () => null);
  // Signed out: say that something failed, but never offer the technical log.
  const canOpenLog = useSyncExternalStore(subscribeIssueLog, isIssueLogAvailable, () => false);
  return useMemo(() => {
    if (!issue) {
      return null;
    }
    return {
      id: `issue-${issue.id}`,
      tone: issue.severity === "error" ? "error" : "warning",
      kind: "issue",
      title: issue.severity === "error" ? "Something went wrong" : "Heads up",
      message: issue.message,
      autoHideMs: issue.severity === "error" ? null : 8_000,
      action: canOpenLog ? { label: "Details", onClick: openIssueLog } : undefined,
      onDismiss: dismissIssueToast,
    } satisfies Toast;
  }, [issue, canOpenLog]);
}

/** Stacked toasts, bottom-left (bottom-right belongs to the assistant), newest closest to the corner. */
export function ToastViewport() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getToasts);
  const issue = useIssueToast();
  const all = issue ? [...toasts, issue] : toasts;
  const visible = all.slice(-maxVisibleToasts);

  return (
    <Box
      aria-live="polite"
      aria-label="Notifications"
      role="region"
      sx={{
        position: "fixed",
        // The signed-in shell moves toasts past the sidebar (sets --fx-toast-left) so they never cover navigation.
        left: { xs: 12, sm: "var(--fx-toast-left, 24px)" },
        right: { xs: 12, sm: "auto" },
        bottom: { xs: 12, sm: 24 },
        zIndex: 1400,
        display: "flex",
        flexDirection: "column",
        gap: 1,
        width: { xs: "auto", sm: 380 },
        pointerEvents: "none",
        "@media print": { display: "none" },
      }}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {visible.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onClose={() => (toast.id.startsWith("issue-") ? dismissIssueToast() : dismissToast(toast.id))} />
        ))}
      </AnimatePresence>
    </Box>
  );
}

export function ToastCard({ toast, onClose, ref }: { toast: Toast; onClose: () => void; ref?: React.Ref<HTMLDivElement> }) {
  const theme = useTheme();
  const reduced = useReducedMotion() ?? false;
  const mode = theme.palette.mode;
  const dark = mode === "dark";
  const tone = toneToNotification[toast.tone];
  const color = toast.kind && toast.kind !== "generic" && toast.kind !== "issue" ? kindColor(toast.kind, tone, mode) : kindColor("", tone, mode);
  const Icon = toast.kind === "issue" ? Bug : toast.kind && toast.kind !== "generic" ? kindIcon(toast.kind) : toneIcon[tone];
  const autoHide = toast.autoHideMs ?? null;

  return (
    <motion.div
      ref={ref}
      layout={!reduced}
      initial={reduced ? { opacity: 0 } : { opacity: 0, x: -16, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1, transition: reduced ? { duration: 0.12 } : { type: "spring", stiffness: 420, damping: 32 } }}
      exit={{ opacity: 0, x: reduced ? 0 : -12, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } }}
      style={{ pointerEvents: "auto" }}
    >
      <Box
        role={toast.tone === "error" ? "alert" : "status"}
        sx={{
          position: "relative",
          overflow: "hidden",
          display: "flex",
          alignItems: "flex-start",
          gap: 1.5,
          p: "12px 8px 12px 12px",
          borderRadius: "12px",
          bgcolor: dark ? "#1b1e3a" : "#ffffff",
          border: `1px solid ${dark ? "#2d3257" : theme.palette.divider}`,
          boxShadow: dark ? shadows.panelDark : shadows.panel,
          color: "text.primary",
          "&:hover .toast-progress, &:focus-within .toast-progress": { animationPlayState: "paused" },
        }}
      >
        <Box
          aria-hidden
          sx={{
            width: 32,
            height: 32,
            flexShrink: 0,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            color,
            bgcolor: alpha(color, dark ? 0.18 : 0.1),
          }}
        >
          <Icon size={16} strokeWidth={2} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, pt: "1px" }}>
          <Box sx={{ fontSize: 13.5, fontWeight: 650, lineHeight: "18px" }}>{toast.title}</Box>
          {toast.message ? (
            <Box
              sx={{
                mt: "2px",
                fontSize: 13,
                lineHeight: "18px",
                color: "text.secondary",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
                overflowWrap: "anywhere",
              }}
            >
              {toast.message}
            </Box>
          ) : null}
          {toast.action ? (
            <ButtonBase
              onClick={() => {
                toast.action?.onClick();
                onClose();
              }}
              sx={{
                mt: "6px",
                ml: "-6px",
                px: "6px",
                height: 26,
                borderRadius: "6px",
                fontSize: 13,
                fontWeight: 650,
                color: "primary.main",
                "&:hover": { bgcolor: alpha(theme.palette.primary.main, 0.08) },
                "&.Mui-focusVisible": { boxShadow: `0 0 0 2px ${theme.palette.surface.focusRing}` },
              }}
            >
              {toast.action.label}
            </ButtonBase>
          ) : null}
        </Box>
        <IconButton size="small" onClick={onClose} aria-label="Dismiss" sx={{ width: 28, height: 28, mt: "-2px" }}>
          <X size={15} />
        </IconButton>
        {autoHide ? (
          <Box
            className="toast-progress"
            aria-hidden
            onAnimationEnd={onClose}
            sx={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 2,
              bgcolor: alpha(color, 0.7),
              transformOrigin: "left",
              animation: `${drain} ${autoHide}ms linear forwards`,
            }}
          />
        ) : null}
      </Box>
    </motion.div>
  );
}
