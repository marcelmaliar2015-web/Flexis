import { FluentProvider, Toaster, makeStyles, tokens } from "@fluentui/react-components";
import { AppProvider, useApp } from "./lib/store";
import { Onboarding } from "./screens/Onboarding";
import { MainShell } from "./screens/MainShell";
import { TOASTER_ID } from "./components/toast";
import { BrandMark } from "./components/BrandMark";
import { flexisDark, flexisLight } from "./theme/theme";
import { DarkContext, useDarkMode } from "./theme/mode";

const useStyles = makeStyles({
  provider: {
    height: "100%",
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
  },
  center: {
    height: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    alignItems: "center",
    justifyContent: "center",
    color: tokens.colorNeutralForeground2,
    textAlign: "center",
    padding: "24px",
    boxSizing: "border-box",
  },
  splashMark: { animationName: "fx-pop", animationDuration: "420ms", animationTimingFunction: "cubic-bezier(.16,1,.3,1)" },
});

function Root() {
  const { state } = useApp();
  const s = useStyles();
  if (!state.loaded) {
    return (
      <div className={s.center} aria-busy="true" aria-label="Starting Flexis">
        <span className={s.splashMark}>
          <BrandMark size={56} />
        </span>
      </div>
    );
  }
  if (state.loadError) {
    return (
      <div className={s.center}>
        <BrandMark size={44} />
        <div>Flexis could not start: {state.loadError}</div>
      </div>
    );
  }
  return state.account && !state.setupPending ? <MainShell /> : <Onboarding />;
}

function Themed() {
  const { state } = useApp();
  const dark = useDarkMode(state.settings.theme);
  const s = useStyles();
  return (
    // Styling goes on an inner element: FluentProvider copies its classes onto portal nodes
    // (menus, dialogs, toasts), which must not get the full-window layout.
    <DarkContext.Provider value={dark}>
      <FluentProvider theme={dark ? flexisDark : flexisLight} style={{ height: "100%" }}>
        <div className={s.provider}>
          <Root />
          <Toaster toasterId={TOASTER_ID} position="bottom-end" pauseOnHover />
        </div>
      </FluentProvider>
    </DarkContext.Provider>
  );
}

export function App() {
  return (
    <AppProvider>
      <Themed />
    </AppProvider>
  );
}
