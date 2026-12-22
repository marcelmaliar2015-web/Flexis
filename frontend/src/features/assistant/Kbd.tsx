import Box from "@mui/material/Box";
import type { ReactNode } from "react";
import { useAssistantTokens } from "@/features/assistant/theme";

/** A keyboard key hint. `onBrand` styles it for the gradient header / button. */
export function Kbd({ children, onBrand = false }: { children: ReactNode; onBrand?: boolean }) {
  const t = useAssistantTokens();
  return (
    <Box
      component="kbd"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 18,
        height: 18,
        px: "4px",
        borderRadius: "5px",
        fontFamily: "inherit",
        fontSize: 10.5,
        fontWeight: 600,
        lineHeight: 1,
        color: onBrand ? "rgba(255,255,255,0.92)" : t.textSecondary,
        bgcolor: onBrand ? "rgba(255,255,255,0.14)" : t.paper,
        border: `1px solid ${onBrand ? "rgba(255,255,255,0.2)" : t.divider}`,
        boxShadow: onBrand ? "none" : `0 1px 0 ${t.divider}`,
      }}
    >
      {children}
    </Box>
  );
}
