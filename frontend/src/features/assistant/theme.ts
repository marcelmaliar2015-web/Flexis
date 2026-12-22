import { useTheme } from "@mui/material/styles";
import { brandSurface, modeTokens, radius, shadows, type ColorMode, type ModeTokens } from "@/ui/theme/tokens";

export type AssistantTokens = ModeTokens & {
  mode: ColorMode;
  brandSurface: string;
  panelShadow: string;
  menuShadow: string;
  radius: typeof radius;
  /** Hairline on the gradient header. */
  onBrandBorder: string;
};

/** Design tokens for the assistant in the current color mode (ADR 062 tokens, ui/theme/tokens). */
export function useAssistantTokens(): AssistantTokens {
  const theme = useTheme();
  const mode: ColorMode = theme.palette.mode === "dark" ? "dark" : "light";
  return {
    ...modeTokens[mode],
    mode,
    brandSurface,
    panelShadow: mode === "dark" ? shadows.panelDark : shadows.panel,
    menuShadow: mode === "dark" ? shadows.menuDark : shadows.menu,
    radius,
    onBrandBorder: "rgba(255, 255, 255, 0.14)",
  };
}
