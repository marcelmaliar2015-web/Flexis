// Mirrors the payloads of the Rust core (src-tauri/src/models.rs, settings.rs, updates.rs).

export interface Label {
  slug: string;
  name: string;
}

export interface MailEvent {
  id: string;
  cursor: string;
  mailboxId: string;
  mailboxEmail: string;
  messageId: string;
  label: string;
  labelName: string;
  subject: string;
  from: string;
  receivedAt?: string | null;
  labeledAt?: string | null;
  openUrl?: string | null;
  /** Seen by the user (opened or marked read). */
  read?: boolean;
}

export type ConnectionStatus =
  | { state: "connecting" }
  | { state: "connected" }
  | { state: "offline"; retryAt: number; message: string }
  | { state: "signedOut" };

export interface Account {
  origin: string;
  host: string;
  serverName: string;
  userName: string;
  deviceName: string;
  deviceId: string;
  /** The user's Flexis group, when the server reports one. */
  groupName?: string | null;
}

export interface UiSettings {
  labels: string[];
  knownLabels: Label[];
  defaultLabels: string[];
  sound: boolean;
  closeToTray: boolean;
  autoInstallUpdates: boolean;
  startWithWindows: boolean;
  paused: boolean;
  pausedUntil?: number | null;
  notificationStyle: NotificationStyle;
  /** Seconds a popup stays; 0 = until dismissed. */
  popupSeconds: number;
  theme: ThemePref;
  quietHours: QuietHours;
  /** Quiet hours are in effect right now. */
  quietNow: boolean;
}

export type NotificationStyle = "flexis" | "windows";
export type ThemePref = "system" | "light" | "dark";

export interface QuietHours {
  enabled: boolean;
  /** Minutes after local midnight. */
  start: number;
  end: number;
}

export type SettingsPatch = Partial<{
  labels: string[];
  resetLabels: boolean;
  sound: boolean;
  closeToTray: boolean;
  autoInstallUpdates: boolean;
  startWithWindows: boolean;
  notificationStyle: NotificationStyle;
  popupSeconds: number;
  theme: ThemePref;
  quietHours: QuietHours;
}>;

/** One card in the Flexis notification popup (src-tauri/src/popup.rs). */
export interface PopupToast {
  id: string;
  kind: "mail" | "test" | "info";
  label?: string | null;
  labelName?: string | null;
  title: string;
  body: string;
  detail?: string | null;
  mailId?: string | null;
  openUrl?: string | null;
  at: number;
}

export interface PopupInit {
  toasts: PopupToast[];
  settings: UiSettings;
}

export type UpdateStatus = "idle" | "checking" | "upToDate" | "available" | "downloading" | "installing" | "error";

export interface UpdateUi {
  status: UpdateStatus;
  version?: string | null;
  notes?: string | null;
  date?: string | null;
  downloaded: number;
  total?: number | null;
  message?: string | null;
  lastChecked?: number | null;
  /** major | minor | patch | prerelease: size of the offered update (semantic versioning). */
  kind?: "major" | "minor" | "patch" | "prerelease" | null;
  /** Server-marked critical update: installs even with automatic updates off. */
  critical?: boolean;
}

export interface Bootstrap {
  appVersion: string;
  platform: string;
  account: Account | null;
  settings: UiSettings;
  connection: ConnectionStatus;
  update: UpdateUi;
  feed: MailEvent[];
  lastOrigin: string | null;
  defaultDeviceName: string;
}

export interface ServerInfo {
  origin: string;
  host: string;
  secure: boolean;
  serverName: string;
  apiVersion?: number | null;
  latestVersion?: string | null;
}

export interface PairingTicket {
  userCode: string;
  verificationUri: string;
  expiresAt: number;
  interval: number;
  host: string;
  deviceName: string;
}

export interface PairingUpdate {
  status: "pending" | "approved" | "denied" | "expired" | "error";
  message?: string | null;
  account?: Account | null;
}

export interface SessionEnded {
  reason: string;
  origin?: string | null;
}

export interface AppError {
  kind: string;
  message: string;
}

export type Page = "activity" | "settings" | "account" | "about";

/** Events emitted by the Rust core, by name. */
export interface EventMap {
  "connection-status": ConnectionStatus;
  mail: MailEvent;
  "feed-reset": MailEvent[];
  pairing: PairingUpdate;
  "session-ended": SessionEnded;
  "account-changed": Account | null;
  "settings-changed": UiSettings;
  "update-state": UpdateUi;
  navigate: Page;
  "focus-mail": string;
  "popup-toast": PopupToast;
  "popup-clear": null;
}
