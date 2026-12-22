import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { alpha, keyframes, useTheme } from "@mui/material/styles";
import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { reducedMotionQuery } from "@/ui/motion";

const pulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: .45; transform: scale(.8); }
`;

/** Small animated dot for busy tabs (the one allowed loop); static under reduced motion. */
export function BusyDot({ title }: { title: string }) {
  return (
    <Box
      component="span"
      role="status"
      aria-label={title}
      title={title}
      sx={{
        width: 8,
        height: 8,
        borderRadius: "50%",
        bgcolor: "info.main",
        display: "inline-block",
        animation: `${pulse} 1.6s ease-in-out infinite`,
        [reducedMotionQuery]: { animation: "none" },
      }}
    />
  );
}

/** Sub-section inside a SectionCard: small title row + optional action, then content. */
export function SubSection({ title, description, action, children }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Box component="section" aria-label={title} sx={{ display: "grid", gap: 1.75 }}>
      <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h3" sx={{ fontSize: 14, fontWeight: 650, lineHeight: "20px", m: 0 }}>
            {title}
          </Typography>
          {description ? (
            <Typography sx={{ fontSize: 13, color: "text.secondary", mt: "2px", maxWidth: 720 }}>{description}</Typography>
          ) : null}
        </Box>
        {action}
      </Box>
      {children}
    </Box>
  );
}

/** Quiet bordered inset panel (surface.subtle) used for grouped options and live progress. */
export function Inset({ children, tone }: { children: ReactNode; tone?: "info" }) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        border: `1px solid ${tone === "info" ? alpha(theme.palette.info.main, 0.35) : theme.palette.divider}`,
        bgcolor: tone === "info" ? alpha(theme.palette.info.main, theme.palette.mode === "dark" ? 0.08 : 0.04) : theme.palette.surface.subtle,
        borderRadius: "10px",
        p: 2,
        display: "grid",
        gap: 1.25,
        minWidth: 0,
      }}
    >
      {children}
    </Box>
  );
}

/** Setup checklist line: check or warning icon + label. */
export function SetupLine({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 13, color: ok ? "text.primary" : "warning.main", minWidth: 0 }}>
      <Box component="span" sx={{ display: "inline-flex", color: ok ? "success.main" : "warning.main", flexShrink: 0 }}>
        {ok ? <CircleCheck size={15} aria-label="OK" /> : <CircleAlert size={15} aria-label="Needs attention" />}
      </Box>
      <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {label}
      </Box>
    </Box>
  );
}

/** Caption line (12.5 / secondary). */
export function Note({ children, color = "text.secondary" }: { children: ReactNode; color?: string }) {
  return <Typography sx={{ fontSize: 12.5, lineHeight: "17px", color }}>{children}</Typography>;
}
