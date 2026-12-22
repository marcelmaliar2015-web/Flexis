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
}

export type SettingsPatch = Partial<{
  labels: string[];
  resetLabels: boolean;
  sound: boolean;
  closeToTray: boolean;
  autoInstallUpdates: boolean;
  startWithWindows: boolean;
}>;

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
}
