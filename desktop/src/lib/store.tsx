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
  /** Pairing finished but the first-run setup (notification preferences) is still showing. */
  setupPending: boolean;
  /** Feed item to scroll to and highlight (a popup was clicked). */
  focusMailId: string | null;
  /** The feed has been loaded from the server at least once this session (or came from disk). */
  feedLoaded: boolean;
}

type Action =
  | { type: "bootstrap"; data: Bootstrap }
  | { type: "loadError"; message: string }
  | { type: "connection"; status: ConnectionStatus }
  | { type: "mail"; event: MailEvent }
  | { type: "feed"; feed: MailEvent[] }
  | { type: "account"; account: Account | null }
  | { type: "signedIn"; account: Account; setup?: boolean }
  | { type: "setupDone" }
  | { type: "focusMail"; id: string | null }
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
    notificationStyle: "flexis",
    popupSeconds: 8,
    theme: "system",
    quietHours: { enabled: false, start: 22 * 60, end: 7 * 60 },
    quietNow: false,
  },
  connection: { state: "signedOut" },
  update: { status: "idle", downloaded: 0 },
  feed: [],
  lastOrigin: null,
  signedOutReason: null,
  page: (import.meta.env.DEV && (new URLSearchParams(location.search).get("page") as Page)) || "activity",
  // Dev mock only: `?step=setup|done` opens the first-run setup for review.
  setupPending: import.meta.env.DEV && /[?&]step=(setup|done)/.test(location.search),
  focusMailId: null,
  feedLoaded: false,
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
        feedLoaded: a.data.feed.length > 0,
        lastOrigin: a.data.lastOrigin,
      };
    case "loadError":
      return { ...s, loaded: true, loadError: a.message };
    case "connection":
      return { ...s, connection: a.status };
    case "mail":
      if (s.feed.some((f) => f.id === a.event.id)) return s;
      return { ...s, feed: [{ ...a.event, read: false }, ...s.feed].slice(0, 100) };
    case "feed":
      return { ...s, feed: a.feed, feedLoaded: true };
    case "account":
      return { ...s, account: a.account ?? s.account };
    case "signedIn":
      return { ...s, account: a.account, lastOrigin: a.account.origin, signedOutReason: null, page: "activity", setupPending: !!a.setup };
    case "setupDone":
      return { ...s, setupPending: false, page: "activity" };
    case "focusMail":
      return { ...s, focusMailId: a.id, page: a.id ? "activity" : s.page };
    case "sessionEnded":
      return {
        ...s,
        account: null,
        setupPending: false,
        feed: [],
        feedLoaded: false,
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
      on(listen("focus-mail", (id) => dispatch({ type: "focusMail", id }))),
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
