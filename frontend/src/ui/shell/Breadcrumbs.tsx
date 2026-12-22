import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { ChevronRight } from "lucide-react";
import { Link as RouterLink } from "react-router-dom";
import { cssTransition } from "@/ui/motion";
import type { ShellBreadcrumb } from "@/ui/shell/types";

/** Current location as "Area / Page"; the last item is the current page (not a link). */
export function Breadcrumbs({ items }: { items: ShellBreadcrumb[] }) {
  const theme = useTheme();
  if (items.length === 0) return null;
  return (
    <Box component="nav" aria-label="Breadcrumb" sx={{ minWidth: 0 }}>
      <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", alignItems: "center", gap: "4px", minWidth: 0 }}>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <Box
              component="li"
              key={`${item.label}-${index}`}
              sx={{ display: "flex", alignItems: "center", gap: "4px", minWidth: 0, flexShrink: last ? 1 : 0, "@media (max-width: 599px)": { display: last ? "flex" : "none" } }}
            >
              {item.path && !last ? (
                <Box
                  component={RouterLink}
                  to={item.path}
                  sx={{
                    fontSize: 14,
                    fontWeight: 500,
                    color: "text.secondary",
                    textDecoration: "none",
                    borderRadius: "6px",
                    px: "4px",
                    mx: "-4px",
                    whiteSpace: "nowrap",
                    transition: cssTransition("instant", "color"),
                    "&:hover": { color: "text.primary" },
                    "&:focus-visible": { boxShadow: `0 0 0 2px ${theme.palette.surface.focusRing}` },
                  }}
                >
                  {item.label}
                </Box>
              ) : (
                <Box
                  component="span"
                  aria-current={last ? "page" : undefined}
                  sx={{ fontSize: 14, fontWeight: last ? 600 : 500, color: last ? "text.primary" : "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                >
                  {item.label}
                </Box>
              )}
              {last ? null : <ChevronRight size={14} color={theme.palette.surface.tertiaryText} aria-hidden style={{ flexShrink: 0 }} />}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
