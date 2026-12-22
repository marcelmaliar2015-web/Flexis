// First run: Welcome -> Server -> Approve (pair) -> Notifications -> Done.
// The brand panel on the left shows where you are; the step itself is on the right.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Body1,
  Button,
  Field,
  Input,
  Link,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  ProgressBar,
  Spinner,
  Switch,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from "@fluentui/react-components";
import {
  AlertOn20Regular,
  ArrowLeft16Regular,
  ArrowRight20Regular,
  Checkmark12Filled,
  Checkmark20Regular,
  Copy20Regular,
  Desktop20Regular,
  Globe20Regular,
  LockClosed16Filled,
  LockClosed20Regular,
  Open20Regular,
  Send20Regular,
  ShieldCheckmark24Filled,
  Speaker220Regular,
  Warning16Filled,
  Warning24Filled,
  PersonAvailable20Regular,
  CalendarClock20Regular,
} from "@fluentui/react-icons";
import { BrandMark } from "../components/BrandMark";
import { useNotify } from "../components/toast";
import { errorKind, errorMessage, listen } from "../lib/bridge";
import { api } from "../lib/commands";
import { useApp } from "../lib/store";
import type { PairingTicket, ServerInfo } from "../lib/types";
import { brandSurface } from "../theme/theme";
import { LabelChoices, NotificationStyleChoice, useSaveSettings } from "../pages/SettingsPage";

const useStyles = makeStyles({
  root: { height: "100%", display: "flex", backgroundColor: tokens.colorNeutralBackground2 },
  panel: {
    position: "relative",
    width: "38%",
    minWidth: "290px",
    maxWidth: "420px",
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    gap: "28px",
    padding: "32px 32px 24px",
    boxSizing: "border-box",
    backgroundImage: brandSurface,
    color: "#fff",
    overflow: "hidden",
  },
  panelBrand: { display: "flex", alignItems: "center", gap: "10px", fontSize: "17px", fontWeight: 700, letterSpacing: "-0.2px" },
  panelBrandSub: { fontWeight: 500, opacity: 0.7 },
  headline: { margin: 0, fontSize: "26px", lineHeight: "32px", fontWeight: 700, letterSpacing: "-0.4px" },
  lead: { margin: "10px 0 0", fontSize: "14px", lineHeight: "21px", opacity: 0.8 },
  steps: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "4px" },
  step: { display: "flex", alignItems: "center", gap: "12px", padding: "7px 0", fontSize: "13.5px", opacity: 0.6, transitionProperty: "opacity", transitionDuration: "200ms" },
  stepOn: { opacity: 1, fontWeight: 600 },
  stepDone: { opacity: 0.85 },
  bullet: {
    width: "24px",
    height: "24px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "12px",
    fontWeight: 700,
    border: "1.5px solid rgba(255,255,255,.45)",
    flexShrink: 0,
    boxSizing: "border-box",
  },
  bulletOn: { backgroundColor: "#fff", color: "#312e81", border: "none", boxShadow: "0 0 0 4px rgba(255,255,255,.18)" },
  bulletDone: { backgroundColor: "rgba(255,255,255,.22)", border: "none" },
  grow: { flex: 1 },
  toast: {
    display: "flex",
    gap: "10px",
    alignItems: "flex-start",
    padding: "12px",
    borderRadius: "12px",
    backgroundColor: "rgba(255,255,255,.12)",
    border: "1px solid rgba(255,255,255,.18)",
    fontSize: "12.5px",
    lineHeight: "17px",
    animationName: "fx-float",
    animationDuration: "5s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
  toastIcon: { width: "30px", height: "30px", borderRadius: "50%", backgroundColor: "rgba(255,255,255,.9)", color: "#6d28d9", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  toastTitle: { fontWeight: 700 },
  toastOver: { fontSize: "11px", fontWeight: 600, letterSpacing: "0.4px", textTransform: "uppercase", opacity: 0.75 },
  panelFoot: { fontSize: "12px", opacity: 0.7, display: "flex", gap: "6px", alignItems: "center" },
  footLink: { color: "#fff", textDecorationLine: "underline", ":hover": { color: "#fff" } },
  content: { flex: 1, minWidth: 0, overflowY: "auto", display: "flex", flexDirection: "column" },
  contentInner: {
    width: "100%",
    maxWidth: "480px",
    margin: "auto",
    padding: "36px 40px",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: "22px",
  },
  wide: { maxWidth: "620px" },
  header: { display: "flex", flexDirection: "column", gap: "8px" },
  eyebrow: { fontSize: "12px", fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: tokens.colorBrandForeground1 },
  title: { margin: 0, fontSize: "26px", lineHeight: "32px", fontWeight: 700, letterSpacing: "-0.3px", color: tokens.colorNeutralForeground1 },
  muted: { color: tokens.colorNeutralForeground2, fontSize: "14px", lineHeight: "21px" },
  subtle: { color: tokens.colorNeutralForeground3, fontSize: "12.5px" },
  actions: { display: "flex", gap: "10px", alignItems: "center" },
  row: { display: "flex", alignItems: "center", gap: "8px" },
  between: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
  features: { display: "flex", flexDirection: "column", gap: "12px" },
  feature: { display: "flex", gap: "14px", alignItems: "flex-start" },
  featureIcon: {
    width: "36px",
    height: "36px",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  featureText: { display: "flex", flexDirection: "column", gap: "2px", fontSize: "13px", color: tokens.colorNeutralForeground2 },
  featureTitle: { fontSize: "14px", fontWeight: 600, color: tokens.colorNeutralForeground1 },
  server: {
    display: "flex",
    gap: "12px",
    alignItems: "center",
    padding: "14px 16px",
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  serverText: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, flex: 1 },
  serverName: { fontSize: "14px", fontWeight: 600 },
  ellipsis: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  secure: { color: tokens.colorPaletteGreenForeground1, flexShrink: 0 },
  insecure: { color: tokens.colorPaletteMarigoldForeground1, flexShrink: 0 },
  secureLine: { display: "flex", alignItems: "center", gap: "4px", color: tokens.colorNeutralForeground3, fontSize: "12px" },
  hint: { display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: tokens.colorNeutralForeground3 },
  codeBox: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "22px 12px",
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px dashed ${tokens.colorBrandStroke2}`,
    position: "relative",
  },
  code: {
    fontFamily: "'Cascadia Mono', 'Cascadia Code', Consolas, monospace",
    fontSize: "36px",
    lineHeight: "44px",
    fontWeight: 700,
    letterSpacing: "0.14em",
    color: tokens.colorBrandForeground1,
    userSelect: "all",
  },
  copyBtn: { position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)" },
  numbered: { margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" },
  num: {
    width: "22px",
    height: "22px",
    borderRadius: "50%",
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground1,
    fontSize: "12px",
    fontWeight: 700,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  numRow: { display: "flex", gap: "10px", alignItems: "center", fontSize: "13.5px", color: tokens.colorNeutralForeground2 },
  waiting: { display: "flex", flexDirection: "column", gap: "8px" },
  setupBox: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  setupLabel: { fontSize: "13px", fontWeight: 600, color: tokens.colorNeutralForeground1 },
  setupRow: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "10px 14px",
    borderRadius: tokens.borderRadiusLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    fontSize: "13px",
  },
  done: { display: "flex", flexDirection: "column", alignItems: "center", gap: "14px", textAlign: "center" },
  doneMark: {
    width: "84px",
    height: "84px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundImage: brandSurface,
    boxShadow: "0 0 0 10px rgba(79,70,229,.10), 0 20px 40px -18px rgba(49,46,129,.8)",
    animationName: "fx-pop",
    animationDuration: "420ms",
    animationTimingFunction: "cubic-bezier(.16,1,.3,1)",
  },
});

type StepName = "welcome" | "connect" | "verified" | "pair" | "setup" | "done";
type Step =
  | { name: "welcome" }
  | { name: "connect" }
  | { name: "verified"; server: ServerInfo }
  | { name: "pair"; server: ServerInfo; ticket: PairingTicket }
  | { name: "setup" }
  | { name: "done" };

const PROGRESS: Array<{ key: StepName[]; label: string }> = [
  { key: ["welcome"], label: "Welcome" },
  { key: ["connect", "verified"], label: "Connect to your server" },
  { key: ["pair"], label: "Approve this computer" },
  { key: ["setup"], label: "Choose notifications" },
  { key: ["done"], label: "Done" },
];

export function Onboarding() {
  const s = useStyles();
  const { state } = useApp();
  const [step, setStep] = useState<Step>(() => {
    const dev = import.meta.env.DEV ? new URLSearchParams(location.search).get("step") : null;
    if (state.account) return { name: dev === "done" ? "done" : "setup" };
    if (dev === "server") return { name: "connect" };
    if (state.signedOutReason || state.lastOrigin) return { name: "connect" };
    return { name: "welcome" };
  });

  // Paired: continue with the notification setup.
  useEffect(() => {
    if (state.account && state.setupPending && (step.name === "pair" || step.name === "connect" || step.name === "welcome")) {
      setStep({ name: "setup" });
    }
  }, [state.account, state.setupPending, step.name]);

  const current = PROGRESS.findIndex((p) => p.key.includes(step.name));

  return (
    <div className={s.root}>
      <aside className={s.panel}>
        <div className={s.panelBrand}>
          <BrandMark size={34} />
          <span>
            Flexis <span className={s.panelBrandSub}>Desktop</span>
          </span>
        </div>
        <div>
          <h2 className={s.headline}>Never miss the mail that matters.</h2>
          <p className={s.lead}>Flexis watches your inbox with Mail Check and tells you the moment something needs you.</p>
        </div>
        <ol className={s.steps} aria-label="Setup progress">
          {PROGRESS.map((p, i) => (
            <li key={p.label} className={mergeClasses(s.step, i === current && s.stepOn, i < current && s.stepDone)} aria-current={i === current ? "step" : undefined}>
              <span className={mergeClasses(s.bullet, i === current && s.bulletOn, i < current && s.bulletDone)}>
                {i < current ? <Checkmark12Filled /> : i + 1}
              </span>
              {p.label}
            </li>
          ))}
        </ol>
        <span className={s.grow} />
        <div className={s.toast} aria-hidden="true" data-fx-loop>
          <span className={s.toastIcon}>
            <CalendarClock20Regular />
          </span>
          <span>
            <div className={s.toastOver}>Schedule · now</div>
            <div className={s.toastTitle}>Daniel Ortiz</div>
            Interview loop — can we do Thursday 2 pm?
          </span>
        </div>
        <div className={s.panelFoot}>
          Version {state.appVersion} ·
          <Link as="button" type="button" className={s.footLink} onClick={() => void api.openLogsFolder()}>
            Open logs
          </Link>
        </div>
      </aside>

      <main className={s.content}>
        <div key={step.name} className={mergeClasses(s.contentInner, step.name === "setup" && s.wide, "fx-page")}>
          {step.name === "welcome" && <WelcomeStep onNext={() => setStep({ name: "connect" })} />}
          {step.name === "connect" && (
            <ConnectStep onVerified={(server) => setStep({ name: "verified", server })} initialUrl={state.lastOrigin ?? ""} onBack={() => setStep({ name: "welcome" })} />
          )}
          {step.name === "verified" && (
            <VerifiedStep
              server={step.server}
              onBack={() => setStep({ name: "connect" })}
              onTicket={(ticket) => setStep({ name: "pair", server: step.server, ticket })}
            />
          )}
          {step.name === "pair" && (
            <PairStep
              server={step.server}
              ticket={step.ticket}
              onRestart={(ticket) => setStep({ name: "pair", server: step.server, ticket })}
              onCancel={() => setStep({ name: "verified", server: step.server })}
            />
          )}
          {step.name === "setup" && <SetupStep onNext={() => setStep({ name: "done" })} />}
          {step.name === "done" && <DoneStep />}
        </div>
      </main>
    </div>
  );
}

function Header({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  const s = useStyles();
  return (
    <div className={s.header}>
      <span className={s.eyebrow}>{eyebrow}</span>
      <h1 className={s.title}>{title}</h1>
      {children && <span className={s.muted}>{children}</span>}
    </div>
  );
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  const s = useStyles();
  const features = [
    { icon: <AlertOn20Regular />, title: "Instant, focused alerts", text: "Only for the labels you pick, like Schedule and Availability." },
    { icon: <PersonAvailable20Regular />, title: "One click to the mail", text: "Open it straight in Flexis from the notification." },
    { icon: <LockClosed20Regular />, title: "No password on this computer", text: "You approve this computer in Flexis; the sign-in stays in Windows Credential Manager." },
  ];
  return (
    <>
      <Header eyebrow="Welcome" title="Let's set up Flexis Desktop">
        It takes about a minute: connect to your Flexis server, approve this computer, and choose what you want to hear about.
      </Header>
      <div className={mergeClasses(s.features, "fx-stagger")}>
        {features.map((f) => (
          <div key={f.title} className={s.feature}>
            <span className={s.featureIcon}>{f.icon}</span>
            <span className={s.featureText}>
              <span className={s.featureTitle}>{f.title}</span>
              {f.text}
            </span>
          </div>
        ))}
      </div>
      <div className={s.actions}>
        <Button appearance="primary" size="large" icon={<ArrowRight20Regular />} iconPosition="after" onClick={onNext} autoFocus>
          Get started
        </Button>
      </div>
    </>
  );
}

/** Instant hints while typing; the server check does the real validation. */
function addressHint(raw: string): { tone: "error" | "warning"; text: string } | null {
  const u = raw.trim();
  if (!u) return null;
  if (/\s/.test(u)) return { tone: "error", text: "A server address can't contain spaces." };
  const m = /^([a-z][a-z0-9+.-]*):\/\//i.exec(u);
  if (m && !/^https?$/i.test(m[1])) return { tone: "error", text: "Use an https:// address." };
  if (/^http:\/\//i.test(u) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(u))
    return { tone: "warning", text: "Plain http:// only works for localhost. Flexis will use https:// for this server." };
  const host = u.replace(/^https?:\/\//i, "").split(/[/:?#]/)[0];
  if (host && !host.includes(".") && host !== "localhost") return { tone: "warning", text: "That doesn't look like a full address, e.g. flexis.yourcompany.com." };
  return null;
}

function friendlyError(err: unknown, url: string): { title: string; text: string } {
  const host = url.trim().replace(/^https?:\/\//i, "").split(/[/?#]/)[0] || "the server";
  switch (errorKind(err)) {
    case "invalidUrl":
      return { title: "Check the address", text: errorMessage(err) };
    case "notFlexis":
      return { title: "Not a Flexis server", text: `${host} answered, but it isn't a Flexis server. Check the address with your administrator.` };
    case "network":
      return { title: `Can't reach ${host}`, text: `Check the address and your internet connection. Details: ${errorMessage(err)}` };
    case "server":
      return { title: "The server had a problem", text: `${errorMessage(err)}. Try again in a moment.` };
    case "badResponse":
      return { title: "Unexpected answer", text: `${host} didn't answer like a Flexis server. ${errorMessage(err)}` };
    default:
      return { title: "Couldn't connect", text: errorMessage(err) };
  }
}

function ConnectStep({ onVerified, initialUrl, onBack }: { onVerified: (s: ServerInfo) => void; initialUrl: string; onBack: () => void }) {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; text: string } | null>(null);
  const hint = useMemo(() => addressHint(url), [url]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (hint?.tone === "error") return;
    setBusy(true);
    setError(null);
    try {
      const info = await api.checkServer(url);
      dispatch({ type: "dismissReason" });
      onVerified(info);
    } catch (err) {
      setError(friendlyError(err, url));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} style={{ display: "contents" }}>
      <Header eyebrow="Step 2 of 5" title="Connect to your Flexis server">
        Enter the address you use for Flexis in the browser.
      </Header>
      {state.signedOutReason && (
        <MessageBar intent="warning" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>You were signed out</MessageBarTitle>
            {state.signedOutReason}
          </MessageBarBody>
        </MessageBar>
      )}
      <Field
        label="Server address"
        validationState={hint?.tone === "error" ? "error" : hint ? "warning" : "none"}
        validationMessage={hint?.text}
      >
        <Input
          size="large"
          value={url}
          onChange={(_, d) => {
            setUrl(d.value);
            setError(null);
          }}
          placeholder="https://flexis.yourcompany.com"
          contentBefore={<Globe20Regular />}
          autoFocus
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          disabled={busy}
        />
      </Field>
      {error && (
        <MessageBar intent="error" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>{error.title}</MessageBarTitle>
            {error.text}
          </MessageBarBody>
        </MessageBar>
      )}
      <div className={s.actions}>
        <Button appearance="primary" size="large" type="submit" disabled={busy || !url.trim() || hint?.tone === "error"} icon={busy ? <Spinner size="tiny" /> : undefined}>
          {busy ? "Checking server…" : "Continue"}
        </Button>
        {!state.signedOutReason && (
          <Button appearance="subtle" icon={<ArrowLeft16Regular />} onClick={onBack} disabled={busy}>
            Back
          </Button>
        )}
      </div>
      <span className={s.hint}>
        <LockClosed16Filled /> Only secure (https://) servers are accepted, and certificates are always checked.
      </span>
    </form>
  );
}

function VerifiedStep({ server, onBack, onTicket }: { server: ServerInfo; onBack: () => void; onTicket: (t: PairingTicket) => void }) {
  const s = useStyles();
  const { state } = useApp();
  const [deviceName, setDeviceName] = useState(state.defaultDeviceName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pair = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onTicket(await api.startPairing(server.origin, deviceName));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={pair} style={{ display: "contents" }}>
      <Header eyebrow="Step 2 of 5" title="Server found">
        Name this computer so you recognise it in Flexis.
      </Header>
      <div className={s.server}>
        {server.secure ? <ShieldCheckmark24Filled className={s.secure} /> : <Warning24Filled className={s.insecure} />}
        <div className={s.serverText}>
          <span className={mergeClasses(s.serverName, s.ellipsis)}>{server.serverName}</span>
          <span className={mergeClasses(s.subtle, s.ellipsis)} data-selectable>
            {server.host}
          </span>
          <span className={s.secureLine}>
            {server.secure ? <LockClosed16Filled /> : <Warning16Filled />}
            {server.secure ? "Secure connection" : "Development server, not encrypted"}
          </span>
        </div>
        <Link as="button" type="button" onClick={onBack} disabled={busy}>
          Change
        </Link>
      </div>
      <Field label="Device name" hint="Shown in Flexis under Settings › Devices.">
        <Input size="large" value={deviceName} onChange={(_, d) => setDeviceName(d.value)} contentBefore={<Desktop20Regular />} maxLength={64} disabled={busy} />
      </Field>
      {error && (
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      <div className={s.actions}>
        <Button appearance="primary" size="large" type="submit" disabled={busy} icon={busy ? <Spinner size="tiny" /> : <ArrowRight20Regular />} iconPosition="after">
          {busy ? "Starting…" : "Get pairing code"}
        </Button>
      </div>
    </form>
  );
}

function useCountdown(until: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, Math.round((until - now) / 1000));
}

function PairStep({
  server,
  ticket,
  onRestart,
  onCancel,
}: {
  server: ServerInfo;
  ticket: PairingTicket;
  onRestart: (t: PairingTicket) => void;
  onCancel: () => void;
}) {
  const s = useStyles();
  const { dispatch } = useApp();
  const [outcome, setOutcome] = useState<"pending" | "approved" | "denied" | "expired" | "error">("pending");
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const total = useRef(Math.max(1, Math.round((ticket.expiresAt - Date.now()) / 1000)));
  const left = useCountdown(ticket.expiresAt);

  useEffect(() => {
    setOutcome("pending");
    setMessage(null);
    total.current = Math.max(1, Math.round((ticket.expiresAt - Date.now()) / 1000));
    const unlisten = listen("pairing", (u) => {
      if (u.status === "pending") return;
      setOutcome(u.status);
      setMessage(u.message ?? null);
      if (u.status === "approved" && u.account) {
        const account = u.account;
        setTimeout(() => dispatch({ type: "signedIn", account, setup: true }), 900);
      }
    });
    return () => {
      unlisten.then((f) => f());
    };
  }, [ticket, dispatch]);

  useEffect(() => {
    if (left === 0 && outcome === "pending") setOutcome("expired");
  }, [left, outcome]);

  const copy = async () => {
    await navigator.clipboard.writeText(ticket.userCode).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const restart = async () => {
    setRestarting(true);
    try {
      onRestart(await api.startPairing(server.origin, ticket.deviceName));
    } catch (e) {
      setOutcome("error");
      setMessage(errorMessage(e));
    } finally {
      setRestarting(false);
    }
  };

  const cancel = () => {
    api.cancelPairing();
    onCancel();
  };

  if (outcome === "approved") {
    return (
      <div className={s.done}>
        <SuccessMark />
        <h1 className={s.title}>Approved</h1>
        <Body1 className={s.muted}>
          {ticket.deviceName} is now paired with {server.serverName}.
        </Body1>
      </div>
    );
  }

  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");

  return (
    <>
      <Header eyebrow="Step 3 of 5" title="Approve this computer" />
      <ol className={s.numbered}>
        <li className={s.numRow}>
          <span className={s.num}>1</span>Open the approval page in Flexis (sign in if asked).
        </li>
        <li className={s.numRow}>
          <span className={s.num}>2</span>Check that the code matches, then choose Approve.
        </li>
      </ol>

      <div className={s.codeBox}>
        <span className={s.code} aria-label={`Pairing code ${ticket.userCode.split("").join(" ")}`}>
          {ticket.userCode}
        </span>
        <Tooltip content={copied ? "Copied" : "Copy code"} relationship="label">
          <Button className={s.copyBtn} appearance="subtle" icon={copied ? <Checkmark20Regular /> : <Copy20Regular />} onClick={copy} />
        </Tooltip>
      </div>

      {outcome === "pending" && (
        <>
          <div className={s.actions}>
            <Button appearance="primary" size="large" icon={<Open20Regular />} onClick={() => api.openPairingPage()}>
              Open approval page
            </Button>
          </div>
          <div className={s.waiting}>
            <div className={s.between}>
              <div className={s.row}>
                <Spinner size="extra-tiny" />
                <span className={s.subtle}>Waiting for approval…</span>
              </div>
              <span className={s.subtle}>
                Code expires in {mm}:{ss}
              </span>
            </div>
            <ProgressBar value={left / total.current} thickness="medium" shape="rounded" />
          </div>
        </>
      )}

      {outcome === "denied" && (
        <MessageBar intent="error" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>Request denied</MessageBarTitle>
            The pairing was denied in Flexis. If that wasn't you, you can try again.
          </MessageBarBody>
          <MessageBarActions>
            <Button size="small" onClick={restart} disabled={restarting}>
              Try again
            </Button>
          </MessageBarActions>
        </MessageBar>
      )}
      {outcome === "expired" && (
        <MessageBar intent="warning" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>The code expired</MessageBarTitle>
            Codes are valid for 10 minutes. Get a new one to continue.
          </MessageBarBody>
          <MessageBarActions>
            <Button size="small" onClick={restart} disabled={restarting}>
              Get a new code
            </Button>
          </MessageBarActions>
        </MessageBar>
      )}
      {outcome === "error" && (
        <MessageBar intent="error" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>Pairing failed</MessageBarTitle>
            {message ?? "Something went wrong."}
          </MessageBarBody>
          <MessageBarActions>
            <Button size="small" onClick={restart} disabled={restarting}>
              Try again
            </Button>
          </MessageBarActions>
        </MessageBar>
      )}

      <div className={s.between}>
        <span className={s.subtle}>
          {ticket.deviceName} · {ticket.host}
        </span>
        <Button appearance="subtle" size="small" icon={<ArrowLeft16Regular />} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </>
  );
}

function SetupStep({ onNext }: { onNext: () => void }) {
  const s = useStyles();
  const { state } = useApp();
  const notify = useNotify();
  const { save } = useSaveSettings();
  const settings = state.settings;

  // The label list arrives from the server right after pairing; ask for it again in case it hasn't.
  useEffect(() => {
    api.refreshAccount().catch(() => undefined);
  }, []);

  return (
    <>
      <Header eyebrow="Step 4 of 5" title="How should Flexis notify you?">
        You can change all of this later in Settings.
      </Header>
      <div className={s.setupBox}>
        <span className={s.setupLabel}>Style</span>
        <NotificationStyleChoice value={settings.notificationStyle} onChange={(v) => save({ notificationStyle: v })} />
      </div>
      <div className={s.setupBox}>
        <span className={s.setupLabel}>Notify me for</span>
        <LabelChoices
          settings={settings}
          onToggle={(slug, on) => save({ labels: on ? [...settings.labels, slug] : settings.labels.filter((l) => l !== slug) })}
        />
      </div>
      <div className={s.setupRow}>
        <Speaker220Regular />
        <span style={{ flex: 1 }}>Play a sound</span>
        <Switch checked={settings.sound} onChange={(_, d) => save({ sound: d.checked })} aria-label="Play a sound" />
      </div>
      <div className={s.actions}>
        <Button appearance="primary" size="large" icon={<ArrowRight20Regular />} iconPosition="after" onClick={onNext}>
          Continue
        </Button>
        <Button size="large" icon={<Send20Regular />} onClick={() => api.sendTestNotification().then(() => notify("Test notification sent"))}>
          Send a test
        </Button>
      </div>
    </>
  );
}

function SuccessMark() {
  const s = useStyles();
  return (
    <span className={s.doneMark}>
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path className="fx-check" d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function DoneStep() {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const a = state.account;
  return (
    <div className={s.done}>
      <SuccessMark />
      <h1 className={s.title}>You're all set{a?.userName ? `, ${a.userName.split(" ")[0]}` : ""}</h1>
      <Body1 className={s.muted}>
        Flexis runs quietly in the notification area and lets you know when Mail Check labels a mail for you.
      </Body1>
      <Button appearance="primary" size="large" onClick={() => dispatch({ type: "setupDone" })} autoFocus>
        Open Flexis
      </Button>
    </div>
  );
}
