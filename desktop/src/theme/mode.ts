import { useEffect, useState } from "react";

export type ThemePref = "system" | "light" | "dark";

/** True when the UI should be dark: the setting, or the Windows light/dark mode (followed live). */
export function useDarkMode(pref: ThemePref | string | undefined): boolean {
  const query = "(prefers-color-scheme: dark)";
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setSystemDark(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  if (pref === "light") return false;
  if (pref === "dark") return true;
  return systemDark;
}

import { createContext, useContext } from "react";

export const DarkContext = createContext(false);
export const useIsDark = () => useContext(DarkContext);
