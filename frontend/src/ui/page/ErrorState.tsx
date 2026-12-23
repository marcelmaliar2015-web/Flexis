import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { ChevronDown, RotateCw, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { transition } from "@/ui/motion";
import { monoFamily } from "@/ui/theme/tokens";

type ErrorStateProps = {
  title?: string;
  /** Plain-language message. */
  message: ReactNode;
  onRetry?: () => void;
  /** Label of the retry button (default "Try again"). */
  retryLabel?: string;
  retrying?: boolean;
  /** Technical detail, collapsed by default. */
  detail?: string;
  compact?: boolean;
};

/** Icon, plain-language message, Retry; technical detail collapsible. */
export function ErrorState({ title = "Something went wrong", message, onRetry, retryLabel = "Try again", retrying, detail, compact = false }: ErrorStateProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Box role="alert" sx={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", py: compact ? 4 : 6, px: 3 }}>
      <Box sx={{ width: 48, height: 48, borderRadius: "14px", display: "grid", placeItems: "center", mb: 2, color: "error.main", bgcolor: alpha(theme.palette.error.main, 0.1) }}>
        <TriangleAlert size={22} />
      </Box>
      <Typography variant="sectionTitle" component="h3" sx={{ m: 0 }}>
        {title}
      </Typography>
      <Typography variant="body1" sx={{ color: "text.secondary", mt: 0.75, maxWidth: 440 }}>
        {message}
      </Typography>
      {onRetry ? (
        <Button variant="outlined" onClick={onRetry} loading={retrying} startIcon={<RotateCw size={15} />} sx={{ mt: 2.5 }}>
          {retryLabel}
        </Button>
      ) : null}
      {detail ? (
        <Box sx={{ mt: 2, width: "100%", maxWidth: 520 }}>
          <ButtonBase
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            sx={{ fontSize: 12.5, fontWeight: 600, color: "text.secondary", gap: 0.5, borderRadius: "6px", px: 1, py: 0.5, "&:hover": { color: "text.primary" } }}
          >
            Technical details
            <ChevronDown size={14} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 200ms cubic-bezier(.2,.8,.2,1)" }} />
          </ButtonBase>
          <AnimatePresence initial={false}>
            {open ? (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: transition.base }} exit={{ height: 0, opacity: 0, transition: transition.exitBase }} style={{ overflow: "hidden" }}>
                <Box
                  component="pre"
                  sx={{ mt: 1, mb: 0, p: 1.5, textAlign: "left", fontFamily: monoFamily, fontSize: 12, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word", borderRadius: "8px", bgcolor: theme.palette.surface.subtle, border: `1px solid ${theme.palette.divider}`, color: "text.secondary" }}
                >
                  {detail}
                </Box>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </Box>
      ) : null}
    </Box>
  );
}
