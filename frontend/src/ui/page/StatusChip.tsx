import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { motion, useAnimationControls, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { statusColors, type StatusTone } from "@/ui/status";
import { cssTransition } from "@/ui/motion";

type StatusChipProps = {
  /** Status text (Applied, Interview, Offer…) — mapped through ui/status. */
  status: string;
  /** Override the tone instead of mapping from the text. */
  tone?: StatusTone;
  size?: "small" | "medium";
  /** Hide the leading dot. */
  plain?: boolean;
};

/** Status chip: label + dot (never color alone). On change the color cross-fades with one subtle pulse. */
export function StatusChip({ status, tone, size = "small", plain = false }: StatusChipProps) {
  const theme = useTheme();
  const reduced = useReducedMotion() ?? false;
  const colors = statusColors(tone ?? status, theme.palette.mode);
  const controls = useAnimationControls();
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current !== status && !reduced) {
      void controls.start({ scale: [1, 1.08, 1], transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] } });
    }
    previous.current = status;
  }, [status, reduced, controls]);

  return (
    <motion.span
      animate={controls}
      style={{ display: "inline-flex", verticalAlign: "middle" }}
    >
      <Box
        component="span"
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          height: size === "small" ? 22 : 26,
          px: size === "small" ? "8px" : "10px",
          borderRadius: "6px",
          fontSize: size === "small" ? 12 : 12.5,
          fontWeight: 600,
          whiteSpace: "nowrap",
          color: colors.fg,
          bgcolor: colors.bg,
          border: `1px solid ${colors.border}`,
          transition: cssTransition("fast", "background-color", "color", "border-color"),
        }}
      >
        {plain ? null : <Box component="span" aria-hidden sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: colors.solid, flexShrink: 0 }} />}
        {status}
      </Box>
    </motion.span>
  );
}
