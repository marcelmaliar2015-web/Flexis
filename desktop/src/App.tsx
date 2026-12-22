import { useEffect, useState } from "react";
import { FluentProvider, Spinner, Toaster, makeStyles, tokens, webDarkTheme, webLightTheme } from "@fluentui/react-components";
import { AppProvider, useApp } from "./lib/store";
import { Onboarding } from "./screens/Onboarding";
import { MainShell } from "./screens/MainShell";
import { TOASTER_ID } from "./components/toast";

/** Follows the Windows light/dark setting live. */
function useOsDarkMode() {
  const query = "(prefers-color-scheme: dark)";
  const [dark, setDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setDark(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return dark;
}

const useStyles = makeStyles({
  provider: {
    height: "100%",
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
  },
  center: {
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
});

function Root() {
  const { state } = useApp();
  const s = useStyles();
  if (!state.loaded) {
    return (
      <div className={s.center}>
        <Spinner size="small" />
      </div>
    );
  }
  if (state.loadError) {
    return <div className={s.center}>Flexis could not start: {state.loadError}</div>;
  }
  return state.account ? <MainShell /> : <Onboarding />;
}

export function App() {
  const dark = useOsDarkMode();
  const s = useStyles();
  return (
    // Styling goes on an inner element: FluentProvider copies its classes onto portal nodes
    // (menus, dialogs, toasts), which must not get the full-window layout.
    <FluentProvider theme={dark ? webDarkTheme : webLightTheme} style={{ height: "100%" }}>
      <div className={s.provider}>
        <AppProvider>
          <Root />
          <Toaster toasterId={TOASTER_ID} position="bottom-end" pauseOnHover />
        </AppProvider>
      </div>
    </FluentProvider>
  );
}
