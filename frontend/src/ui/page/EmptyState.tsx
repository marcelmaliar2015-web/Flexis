import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { keyframes } from "@mui/material/styles";
import { Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { reducedMotionQuery } from "@/ui/motion";
import { brandGradient } from "@/ui/theme/tokens";

const float = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
`;

type EmptyStateProps = {
  title: string;
  description?: ReactNode;
  /** One primary action (and optionally a secondary). */
  action?: ReactNode;
  icon?: LucideIcon;
  /** Gentle 5 s float of the illustration (only one per screen). */
  animated?: boolean;
  /** Tighter layout for use inside a table frame or small card. */
  compact?: boolean;
};

/** Small gradient illustration, title, one sentence, primary action. */
export function EmptyState({ title, description, action, icon: Icon = Inbox, animated = true, compact = false }: EmptyStateProps) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", py: compact ? 4 : 7, px: 3 }}>
      <Box
        aria-hidden
        sx={{
          position: "relative",
          width: compact ? 72 : 88,
          height: compact ? 60 : 72,
          mb: compact ? 2 : 2.5,
          animation: animated ? `${float} 5s ease-in-out infinite` : "none",
          [reducedMotionQuery]: { animation: "none" },
        }}
      >
        <Box sx={{ position: "absolute", left: "8%", right: "8%", top: 0, bottom: "22%", borderRadius: "12px", background: "linear-gradient(180deg, rgba(124,58,237,.16), rgba(79,70,229,.06))", transform: "rotate(-6deg)" }} />
        <Box
          sx={{
            position: "absolute",
            inset: "10% 0 0 0",
            borderRadius: "14px",
            display: "grid",
            placeItems: "center",
            color: "#fff",
            background: `radial-gradient(90% 80% at 100% 0%, rgba(56,189,248,.5), transparent 60%), ${brandGradient}`,
            boxShadow: "0 14px 28px -14px rgba(49,46,129,.7), inset 0 1px 0 rgba(255,255,255,.16)",
          }}
        >
          <Icon size={compact ? 24 : 28} strokeWidth={1.8} />
        </Box>
      </Box>
      <Typography variant="sectionTitle" component="h3" sx={{ m: 0 }}>
        {title}
      </Typography>
      {description ? (
        <Typography variant="body1" sx={{ color: "text.secondary", mt: 0.75, maxWidth: 420 }}>
          {description}
        </Typography>
      ) : null}
      {action ? <Box sx={{ mt: 2.5, display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>{action}</Box> : null}
    </Box>
  );
}
