import { useCallback, useEffect, useState } from "react";
import type { ColorMode } from "@/ui/theme/tokens";

export type ColorModePreference = ColorMode | "system";

const storageKey = "flexis.colorMode";

function readPreference(): ColorModePreference {
  try {
    const stored = localStorage.getItem(storageKey);
    return stored === "light" || stored === "dark" || stored === "system" ? stored : "light";
  } catch {
    return "light";
  }
}

function systemMode(): ColorMode {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Light / dark / system preference, remembered in localStorage; resolves "system" live. */
export function useColorModePreference(): {
  preference: ColorModePreference;
  mode: ColorMode;
  setPreference: (next: ColorModePreference) => void;
} {
  const [preference, setPreferenceState] = useState<ColorModePreference>(readPreference);
  const [system, setSystem] = useState<ColorMode>(systemMode);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!query) return undefined;
    const onChange = () => setSystem(query.matches ? "dark" : "light");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const setPreference = useCallback((next: ColorModePreference) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Private mode: not remembered.
    }
  }, []);

  return { preference, mode: preference === "system" ? system : preference, setPreference };
}
