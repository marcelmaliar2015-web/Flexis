import Box from "@mui/material/Box";
import { alpha, useTheme } from "@mui/material/styles";
import { Sparkles } from "lucide-react";

/** Marks a block as Flexis's own finding, not part of the mail. */
export function FlexisTag() {
  const theme = useTheme();
  return (
    <Box
      component="span"
      sx={{
        ml: "auto",
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        px: 0.75,
        height: 20,
        borderRadius: "999px",
        fontSize: 10.5,
        fontWeight: 650,
        letterSpacing: "0.3px",
        textTransform: "none",
        color: "primary.main",
        bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.16 : 0.08),
      }}
    >
      <Sparkles size={11} />
      Found by Flexis
    </Box>
  );
}

