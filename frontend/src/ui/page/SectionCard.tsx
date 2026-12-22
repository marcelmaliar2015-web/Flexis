import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import type { ReactNode } from "react";
import { layout } from "@/ui/theme/tokens";

type SectionCardProps = {
  title?: ReactNode;
  description?: ReactNode;
  /** Right-aligned header actions. */
  actions?: ReactNode;
  /** Optional leading icon in the header. */
  icon?: ReactNode;
  footer?: ReactNode;
  /** Remove body padding (tables that go edge to edge). */
  flush?: boolean;
  children?: ReactNode;
  id?: string;
};

/** Card with title + optional description + right-aligned actions; 20 px body. Borders, no shadow. */
export function SectionCard({ title, description, actions, icon, footer, flush = false, children, id }: SectionCardProps) {
  const theme = useTheme();
  const hasHeader = Boolean(title || actions);
  return (
    <Box
      component="section"
      id={id}
      aria-label={typeof title === "string" ? title : undefined}
      sx={{ bgcolor: "background.paper", border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", overflow: "hidden", minWidth: 0 }}
    >
      {hasHeader ? (
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            gap: 1.5,
            flexWrap: { xs: "wrap", sm: "nowrap" },
            px: `${layout.cardPadding}px`,
            pt: "16px",
            pb: flush ? "16px" : 0,
            borderBottom: flush ? `1px solid ${theme.palette.divider}` : "none",
          }}
        >
          {icon ? (
            <Box sx={{ width: 32, height: 32, borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: theme.palette.surface.subtle, color: "primary.main", flexShrink: 0 }}>
              {icon}
            </Box>
          ) : null}
          <Box sx={{ flex: { xs: "1 1 200px", sm: 1 }, minWidth: 0, minHeight: 32, display: "flex", flexDirection: "column", justifyContent: "center" }}>
            {title ? (
              <Typography variant="sectionTitle" component="h2" sx={{ m: 0 }}>
                {title}
              </Typography>
            ) : null}
            {description ? (
              <Typography variant="body2" sx={{ color: "text.secondary", mt: "2px" }}>
                {description}
              </Typography>
            ) : null}
          </Box>
          {actions ? <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>{actions}</Box> : null}
        </Box>
      ) : null}
      <Box sx={{ p: flush ? 0 : `${layout.cardPadding}px`, pt: flush ? 0 : hasHeader ? "16px" : `${layout.cardPadding}px` }}>{children}</Box>
      {footer ? (
        <Box sx={{ px: `${layout.cardPadding}px`, py: "12px", borderTop: `1px solid ${theme.palette.divider}`, bgcolor: theme.palette.surface.subtle }}>{footer}</Box>
      ) : null}
    </Box>
  );
}
