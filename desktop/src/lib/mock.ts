// Development-only mock of the Rust core, used when the UI runs in a normal browser
// (`npm run dev`). It is loaded via a dynamic import guarded by `import.meta.env.DEV`, so it
// never ships. Query parameters pick a scenario for UI review / screenshots:
//   ?scenario=connect|connect-reason|pair|main   &page=activity|settings|account|about
//   &conn=connected|connecting|offline   &update=available|downloading   &empty=1   &paused=1

import type {
  Account,
  Bootstrap,
  ConnectionStatus,
  EventMap,
  MailEvent,
  PairingTicket,
  ServerInfo,
  UiSettings,
  UpdateUi,
} from "./types";

type Handler = (payload: unknown) => void;

const q = new URLSearchParams(location.search);
const scenario = q.get("scenario") ?? "main";

const minutesAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();

const ORIGIN = "https://flexis.contoso.com";
const account: Account = {
  origin: ORIGIN,
  host: "flexis.contoso.com",
  serverName: "Contoso Flexis",
  userName: "Mina Park",
  deviceName: "MINA-LAPTOP",
  deviceId: "dev_7Hq2c9",
};

const knownLabels = [
  { slug: "schedule", name: "Schedule" },
  { slug: "availability", name: "Availability" },
  { slug: "need-action", name: "Need action" },
  { slug: "fyi", name: "FYI" },
  { slug: "newsletter", name: "Newsletter" },
];

let n = 0;
const mail = (label: string, subject: string, from: string, mailbox: string, ago: number): MailEvent => {
  n += 1;
  const l = knownLabels.find((k) => k.slug === label)!;
  return {
    id: `m${n}`,
    cursor: String(1000 + n),
    mailboxId: mailbox,
    mailboxEmail: mailbox,
    messageId: `<${n}@mail>`,
    label,
    labelName: l.name,
    subject,
    from,
    receivedAt: minutesAgo(ago + 1),
    labeledAt: minutesAgo(ago),
    openUrl: `${ORIGIN}/mail/${n}`,
  };
};

const feed: MailEvent[] = q.get("empty")
  ? []
  : [
      mail("schedule", "Interview loop for Senior Data Engineer — can we do Thursday 2 pm?", "Daniel Ortiz <daniel.ortiz@fabrikam.com>", "mina.park@contoso.com", 3),
      mail("availability", "Are you free next week for the Q1 planning workshop?", "\"Chen, Wei\" <wei.chen@contoso.com>", "mina.park@contoso.com", 26),
      mail("schedule", "Rescheduled: Vendor onboarding call moved to Monday 10:30", "Priya Raman <priya@northwind.io>", "projects@contoso.com", 95),
      mail("availability", "Quick check — availability for a 30 min sync on Friday?", "Lucas Meyer <lucas.meyer@adatum.com>", "mina.park@contoso.com", 180),
      mail("schedule", "Team offsite: please confirm the dates (Jan 14–15)", "Hannah Kim <hannah.kim@contoso.com>", "mina.park@contoso.com", 60 * 22),
      mail("availability", "Can you cover the support rotation on the 3rd?", "Support Desk <support@contoso.com>", "projects@contoso.com", 60 * 27),
      mail("schedule", "Contract review meeting — proposed times", "Legal Team <legal@fabrikam.com>", "mina.park@contoso.com", 60 * 50),
      mail("schedule", "Dentist appointment reminder for Tuesday, 9:00", "Bright Smile Clinic <no-reply@brightsmile.example>", "mina.park@contoso.com", 60 * 24 * 4),
    ];

let settings: UiSettings = {
  labels: ["availability", "schedule"],
  knownLabels,
  defaultLabels: ["schedule", "availability"],
  sound: true,
  closeToTray: true,
  autoInstallUpdates: false,
  startWithWindows: true,
  paused: !!q.get("paused"),
  pausedUntil: q.get("paused") ? Date.now() + 47 * 60000 : null,
};

const conn = q.get("conn");
let connection: ConnectionStatus =
  conn === "offline"
    ? { state: "offline", retryAt: Date.now() + 32000, message: "Can't reach the server" }
    : conn === "connecting"
      ? { state: "connecting" }
      : { state: "connected" };

let update: UpdateUi =
  q.get("update") === "available"
    ? {
        status: "available",
        version: "0.2.0",
        notes: "• Click a notification to open the mail in Flexis\n• Quiet hours\n• Faster reconnects after sleep",
        downloaded: 0,
        lastChecked: Date.now() - 5 * 60000,
      }
    : q.get("update") === "downloading"
      ? { status: "downloading", version: "0.2.0", notes: "Bug fixes and improvements.", downloaded: 3_400_000, total: 6_100_000 }
      : { status: "upToDate", downloaded: 0, lastChecked: Date.now() - 2 * 3600000 };

const signedIn = scenario === "main";

export function createMockBridge() {
  const handlers = new Map<string, Set<Handler>>();
  const emit = <K extends keyof EventMap>(event: K, payload: EventMap[K]) =>
    handlers.get(event)?.forEach((h) => h(payload));
  const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const commands: Record<string, (args: Record<string, unknown>) => unknown> = {
    get_bootstrap: (): Bootstrap => ({
      appVersion: "0.1.0",
      platform: "windows",
      account: signedIn ? account : null,
      settings,
      connection: signedIn ? connection : { state: "signedOut" },
      update,
      feed: signedIn ? feed : [],
      lastOrigin: scenario === "connect-reason" ? ORIGIN : null,
      defaultDeviceName: "MINA-LAPTOP",
    }),
    check_server: async ({ url }): Promise<ServerInfo> => {
      await delay(500);
      const u = String(url).trim();
      if (!u) throw { kind: "invalidUrl", message: "Enter your Flexis server address." };
      if (u.startsWith("http://") && !/localhost|127\.0\.0\.1/.test(u))
        throw { kind: "invalidUrl", message: "Flexis requires a secure (https://) connection. Plain http:// is only allowed for localhost." };
      if (u.includes("example.org")) throw { kind: "notFlexis", message: "This server is not a Flexis server." };
      const host = u.replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
      return { origin: `https://${host}`, host, secure: true, serverName: "Contoso Flexis", apiVersion: 1, latestVersion: "0.1.0" };
    },
    start_pairing: async ({ deviceName }): Promise<PairingTicket> => {
      await delay(400);
      return {
        userCode: "KDQX-7MRT",
        verificationUri: `${ORIGIN}/devices/pair?code=KDQX-7MRT`,
        expiresAt: Date.now() + 9 * 60000 + 41000,
        interval: 5,
        host: "flexis.contoso.com",
        deviceName: String(deviceName || "MINA-LAPTOP"),
      };
    },
    cancel_pairing: () => undefined,
    open_pairing_page: () => {
      // Simulate the user approving in the browser.
      setTimeout(() => emit("pairing", { status: "approved", account }), 2500);
    },
    open_url: ({ url }) => console.info("[mock] open", url),
    update_settings: ({ patch }) => {
      const p = patch as Record<string, unknown>;
      settings = { ...settings, ...(p as Partial<UiSettings>) };
      if (p.resetLabels) settings.labels = [...settings.defaultLabels];
      emit("settings-changed", settings);
      return settings;
    },
    set_pause: ({ until, indefinite }) => {
      settings = { ...settings, paused: !!indefinite || !!until, pausedUntil: indefinite ? null : (until as number | null) };
      emit("settings-changed", settings);
      return settings;
    },
    refresh_account: () => account,
    send_test_notification: () => console.info("[mock] toast"),
    open_logs_folder: () => console.info("[mock] open logs"),
    reconnect_now: () => {
      connection = { state: "connecting" };
      emit("connection-status", connection);
      setTimeout(() => emit("connection-status", (connection = { state: "connected" })), 1200);
    },
    sign_out: async () => {
      await delay(300);
      emit("session-ended", { reason: "", origin: ORIGIN });
      return { serverConfirmed: true };
    },
    check_for_updates: async () => {
      emit("update-state", (update = { ...update, status: "checking" }));
      await delay(900);
      update = { status: "upToDate", downloaded: 0, lastChecked: Date.now() };
      emit("update-state", update);
      return update;
    },
    install_update: async () => {
      const total = 6_100_000;
      for (let d = 0; d <= total; d += 610_000) {
        emit("update-state", (update = { ...update, status: "downloading", downloaded: d, total }));
        await delay(150);
      }
      emit("update-state", (update = { ...update, status: "installing" }));
    },
  };

  return {
    async invoke<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      const fn = commands[cmd];
      if (!fn) throw { kind: "other", message: `mock: unknown command ${cmd}` };
      return (await fn(args)) as T;
    },
    async listen<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler as Handler);
      if (event === "session-ended" && scenario === "connect-reason") {
        setTimeout(() => emit("session-ended", { reason: "This computer was removed from your Flexis account (device access was revoked).", origin: ORIGIN }), 200);
      }
      return () => handlers.get(event)!.delete(handler as Handler);
    },
  };
}
