// App-wide state, fed by the bootstrap snapshot and kept current by core events.
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";
import { listen } from "./bridge";
import { api } from "./commands";
import type { Account, Bootstrap, ConnectionStatus, MailEvent, Page, UiSettings, UpdateUi } from "./types";

export interface AppModel {
  loaded: boolean;
  loadError?: string;
  appVersion: string;
  defaultDeviceName: string;
  account: Account | null;
  settings: UiSettings;
  connection: ConnectionStatus;
  update: UpdateUi;
  feed: MailEvent[];
  lastOrigin: string | null;
  /** Why the app signed out on its own (shown on the Connect screen). */
  signedOutReason: string | null;
  page: Page;
}

type Action =
  | { type: "bootstrap"; data: Bootstrap }
  | { type: "loadError"; message: string }
  | { type: "connection"; status: ConnectionStatus }
  | { type: "mail"; event: MailEvent }
  | { type: "feed"; feed: MailEvent[] }
  | { type: "account"; account: Account | null }
  | { type: "signedIn"; account: Account }
  | { type: "sessionEnded"; reason: string; origin?: string | null }
  | { type: "settings"; settings: UiSettings }
  | { type: "update"; update: UpdateUi }
  | { type: "page"; page: Page }
  | { type: "dismissReason" };

const initial: AppModel = {
  loaded: false,
  appVersion: "",
  defaultDeviceName: "",
  account: null,
  settings: {
    labels: [],
    knownLabels: [],
    defaultLabels: [],
    sound: true,
    closeToTray: true,
    autoInstallUpdates: false,
    startWithWindows: false,
    paused: false,
  },
  connection: { state: "signedOut" },
  update: { status: "idle", downloaded: 0 },
  feed: [],
  lastOrigin: null,
  signedOutReason: null,
  page: "activity",
};

function reducer(s: AppModel, a: Action): AppModel {
  switch (a.type) {
    case "bootstrap":
      return {
        ...s,
        loaded: true,
        appVersion: a.data.appVersion,
        defaultDeviceName: a.data.defaultDeviceName,
        account: a.data.account,
        settings: a.data.settings,
        connection: a.data.connection,
        update: a.data.update,
        feed: a.data.feed,
        lastOrigin: a.data.lastOrigin,
      };
    case "loadError":
      return { ...s, loaded: true, loadError: a.message };
    case "connection":
      return { ...s, connection: a.status };
    case "mail":
      if (s.feed.some((f) => f.id === a.event.id)) return s;
      return { ...s, feed: [a.event, ...s.feed].slice(0, 100) };
    case "feed":
      return { ...s, feed: a.feed };
    case "account":
      return { ...s, account: a.account ?? s.account };
    case "signedIn":
      return { ...s, account: a.account, lastOrigin: a.account.origin, signedOutReason: null, page: "activity" };
    case "sessionEnded":
      return {
        ...s,
        account: null,
        feed: [],
        connection: { state: "signedOut" },
        signedOutReason: a.reason || null,
        lastOrigin: a.origin ?? s.lastOrigin,
      };
    case "settings":
      return { ...s, settings: a.settings };
    case "update":
      return { ...s, update: a.update };
    case "page":
      return { ...s, page: a.page };
    case "dismissReason":
      return { ...s, signedOutReason: null };
  }
}

const Ctx = createContext<{ state: AppModel; dispatch: React.Dispatch<Action> } | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);

  useEffect(() => {
    let disposed = false;
    const unlisteners: Array<() => void> = [];
    const on = async <T,>(p: Promise<T>) => {
      const u = (await p) as unknown as () => void;
      if (disposed) u();
      else unlisteners.push(u);
    };
    // Subscribe first, then load the snapshot, so nothing emitted in between is lost.
    Promise.all([
      on(listen("connection-status", (status) => dispatch({ type: "connection", status }))),
      on(listen("mail", (event) => dispatch({ type: "mail", event }))),
      on(listen("feed-reset", (feed) => dispatch({ type: "feed", feed }))),
      on(listen("account-changed", (account) => dispatch({ type: "account", account }))),
      on(listen("session-ended", (e) => dispatch({ type: "sessionEnded", reason: e.reason, origin: e.origin }))),
      on(listen("settings-changed", (settings) => dispatch({ type: "settings", settings }))),
      on(listen("update-state", (update) => dispatch({ type: "update", update }))),
      on(listen("navigate", (page) => dispatch({ type: "page", page }))),
    ])
      .then(() => api.bootstrap())
      .then((data) => !disposed && dispatch({ type: "bootstrap", data }))
      .catch((e) => !disposed && dispatch({ type: "loadError", message: String(e?.message ?? e) }));
    return () => {
      disposed = true;
      unlisteners.forEach((u) => u());
    };
  }, []);

  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp outside AppProvider");
  return ctx;
}
