import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { MotionConfig } from "motion/react";
import { useMemo, type ReactNode } from "react";
import { createFlexisTheme } from "@/ui/theme/createFlexisTheme";
import type { ColorMode } from "@/ui/theme/tokens";
import "@/ui/theme/fonts";

type FlexisThemeProviderProps = {
  mode?: ColorMode;
  /** Render CssBaseline (default true). Set false for nested providers. */
  baseline?: boolean;
  children: ReactNode;
};

/**
 * Theme + motion root. `MotionConfig reducedMotion="user"` makes every `motion` transform respect
 * prefers-reduced-motion; components additionally swap movement for a 120 ms fade via useMotionSafe().
 */
export function FlexisThemeProvider({ mode = "light", baseline = true, children }: FlexisThemeProviderProps) {
  const theme = useMemo(() => createFlexisTheme(mode), [mode]);
  return (
    <ThemeProvider theme={theme}>
      {baseline ? <CssBaseline enableColorScheme /> : null}
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ThemeProvider>
  );
}
