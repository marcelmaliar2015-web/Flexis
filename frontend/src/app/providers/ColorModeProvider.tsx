import { createContext, useContext, useMemo, type ReactNode } from "react";
import { FlexisThemeProvider } from "@/ui/theme/FlexisThemeProvider";
import { useColorModePreference, type ColorModePreference } from "@/ui/theme/useColorModePreference";
import type { ColorMode } from "@/ui/theme/tokens";

type ColorModeContextValue = {
  /** What the user picked (light / dark / system). */
  preference: ColorModePreference;
  /** The resolved palette in use. */
  mode: ColorMode;
  setPreference: (next: ColorModePreference) => void;
};

const ColorModeContext = createContext<ColorModeContextValue | null>(null);

/** App theme root: Flexis theme in the remembered light / dark / system mode (ADR 062). */
export function ColorModeProvider({ children }: { children: ReactNode }) {
  const { preference, mode, setPreference } = useColorModePreference();
  const value = useMemo(() => ({ preference, mode, setPreference }), [preference, mode, setPreference]);
  return (
    <ColorModeContext.Provider value={value}>
      <FlexisThemeProvider mode={mode}>{children}</FlexisThemeProvider>
    </ColorModeContext.Provider>
  );
}

export function useColorMode(): ColorModeContextValue {
  const value = useContext(ColorModeContext);
  if (!value) {
    throw new Error("useColorMode must be used within ColorModeProvider.");
  }
  return value;
}
