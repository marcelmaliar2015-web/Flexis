import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useTheme } from "@mui/material/styles";
import { motion, AnimatePresence, useAnimationControls, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { transition } from "@/ui/motion";
import { shadows } from "@/ui/theme/tokens";

type SaveBarProps = {
  /** Visible while there are unsaved changes. */
  open: boolean;
  onSave: () => void;
  onDiscard: () => void;
  saving?: boolean;
  /** Change this number to shake the bar once (e.g. leaving with invalid fields). */
  shakeSignal?: number;
  message?: string;
  saveLabel?: string;
  saveDisabled?: boolean;
};

/** Sticky "Unsaved changes · Discard · Save" bar; slides up when dirty, shakes once (6 px) on request. */
export function SaveBar({ open, onSave, onDiscard, saving = false, shakeSignal = 0, message = "Unsaved changes", saveLabel = "Save changes", saveDisabled }: SaveBarProps) {
  const theme = useTheme();
  const reduced = useReducedMotion() ?? false;
  const controls = useAnimationControls();
  const dark = theme.palette.mode === "dark";

  useEffect(() => {
    if (shakeSignal > 0 && !reduced) {
      void controls.start({ x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.36 } });
    }
  }, [shakeSignal, reduced, controls]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="savebar"
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1, transition: transition.emphasized }}
          exit={{ y: 16, opacity: 0, transition: transition.exitEmphasized }}
          style={{ position: "sticky", bottom: 16, zIndex: 5, display: "flex", justifyContent: "center", pointerEvents: "none", marginTop: 16 }}
        >
          <motion.div animate={controls} style={{ pointerEvents: "auto", width: "min(640px, 100%)" }}>
            <Box
              role="region"
              aria-label="Unsaved changes"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                p: "8px 8px 8px 16px",
                borderRadius: "12px",
                color: "#fff",
                bgcolor: dark ? "#1f2340" : "#151829",
                border: `1px solid ${dark ? "#30365e" : "#151829"}`,
                boxShadow: dark ? shadows.panelDark : shadows.panel,
              }}
            >
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#fbbf24", flexShrink: 0 }} />
              <Box sx={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 550, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{message}</Box>
              <Button variant="text" size="small" onClick={onDiscard} disabled={saving} sx={{ color: "#c9ccdd", "&:hover": { bgcolor: "rgba(255,255,255,.08)", color: "#fff" } }}>
                Discard
              </Button>
              <Button size="small" onClick={onSave} loading={saving} disabled={saveDisabled} sx={{ bgcolor: "#fff", color: "#151829", "&:hover": { bgcolor: "#e9eaf5" }, "&.MuiButton-colorPrimary:hover": { bgcolor: "#e9eaf5" } }}>
                {saveLabel}
              </Button>
            </Box>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
