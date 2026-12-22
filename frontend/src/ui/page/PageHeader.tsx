import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: ReactNode;
  /** One line under the title. */
  description?: ReactNode;
  /** Optional status chip next to the title. */
  status?: ReactNode;
  /** Small overline above the title (e.g. group name). */
  overline?: ReactNode;
  /** Right-aligned actions: secondary buttons first, at most one primary last. */
  actions?: ReactNode;
  /** KPI strip (3–5 StatTiles) right under the header on overview pages. */
  kpis?: ReactNode;
};

/** Page title · description · actions, plus an optional KPI strip. */
export function PageHeader({ title, description, status, overline, actions, kpis }: PageHeaderProps) {
  return (
    <Box component="header" sx={{ mb: 3 }}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", sm: "flex-end" }, gap: 2, flexWrap: "wrap" }}>
        <Box sx={{ flex: "1 1 320px", minWidth: 0 }}>
          {overline ? (
            <Typography variant="overline" component="div" sx={{ color: "text.secondary", mb: 0.5 }}>
              {overline}
            </Typography>
          ) : null}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
            <Typography variant="pageTitle" component="h1" sx={{ m: 0 }}>
              {title}
            </Typography>
            {status}
          </Box>
          {description ? (
            <Typography variant="body1" sx={{ color: "text.secondary", mt: 0.5, maxWidth: 720 }}>
              {description}
            </Typography>
          ) : null}
        </Box>
        {actions ? <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>{actions}</Box> : null}
      </Box>
      {kpis ? (
        <Box sx={{ mt: 3, display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(auto-fit, minmax(200px, 1fr))" } }}>
          {kpis}
        </Box>
      ) : null}
    </Box>
  );
}
