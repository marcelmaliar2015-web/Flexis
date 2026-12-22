import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { UserRoundCheck } from "lucide-react";
import { motion } from "motion/react";
import { transition } from "@/ui/motion";
import { layout } from "@/ui/theme/tokens";
import type { ShellImpersonation } from "@/ui/shell/types";

type ImpersonationBannerProps = ShellImpersonation & {
  onExit: () => void;
  exiting?: boolean;
};

/**
 * Full-width 40 px strip under the top bar while impersonating (ADR 061). Cannot be dismissed.
 * Render inside <AnimatePresence> (AppShell does this) so it slides down on start and up on exit.
 */
export function ImpersonationBanner({ personName, groupName, detail, onExit, exiting }: ImpersonationBannerProps) {
  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: layout.bannerHeight, opacity: 1, transition: transition.emphasized }}
      exit={{ height: 0, opacity: 0, transition: transition.exitEmphasized }}
      style={{ overflow: "hidden", flexShrink: 0 }}
    >
      <Box
        sx={{
          height: layout.bannerHeight,
          px: { xs: 2, md: 4 },
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          color: "#fff",
          background: "linear-gradient(90deg, #b91c1c 0%, #dc2626 45%, #be185d 100%)",
          boxShadow: "inset 0 -1px 0 rgba(0,0,0,0.12)",
          fontSize: 13.5,
        }}
      >
        <Box sx={{ width: 24, height: 24, borderRadius: "7px", display: "grid", placeItems: "center", bgcolor: "rgba(255,255,255,0.18)", flexShrink: 0 }}>
          <UserRoundCheck size={14} aria-hidden />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          Viewing as <strong>{personName}</strong>
          {groupName ? <> ({groupName})</> : null}
          {detail ? <Box component="span" sx={{ opacity: 0.8, display: { xs: "none", sm: "inline" } }}> · {detail}</Box> : null}
        </Box>
        <Button
          size="small"
          onClick={onExit}
          aria-label="Exit impersonation"
          loading={exiting}
          sx={{
            minHeight: 28,
            bgcolor: "#fff",
            color: "#991b1b",
            fontWeight: 650,
            boxShadow: "none",
            "&:hover": { bgcolor: "#fee2e2", boxShadow: "none" },
          }}
        >
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
            Exit impersonation
          </Box>
          <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
            Exit
          </Box>
        </Button>
      </Box>
    </motion.div>
  );
}
