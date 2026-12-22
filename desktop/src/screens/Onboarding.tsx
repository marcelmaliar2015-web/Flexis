// Connect (server address) -> Verified (server details, device name) -> Pair (code + approval).
import { useEffect, useRef, useState } from "react";
import {
  Body1,
  Button,
  Caption1,
  Field,
  Input,
  Link,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  ProgressBar,
  Spinner,
  Subtitle2,
  Text,
  Title3,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from "@fluentui/react-components";
import {
  ArrowLeft16Regular,
  CheckmarkCircle48Filled,
  Copy20Regular,
  Desktop20Regular,
  Globe20Regular,
  LockClosed16Filled,
  Open20Regular,
  ShieldCheckmark24Filled,
  Warning16Filled,
  Warning24Filled,
} from "@fluentui/react-icons";
import { BrandMark } from "../components/BrandMark";
import { errorKind, errorMessage, listen } from "../lib/bridge";
import { api } from "../lib/commands";
import { useApp } from "../lib/store";
import type { PairingTicket, ServerInfo } from "../lib/types";

const useStyles = makeStyles({
  root: {
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    overflowY: "auto",
    backgroundColor: tokens.colorNeutralBackground2,
  },
  spacer: { flex: "1 1 0", minHeight: "24px" },
  card: {
    width: "440px",
    maxWidth: "calc(100% - 48px)",
    boxSizing: "border-box",
    padding: "32px 36px 28px",
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusXLarge,
    boxShadow: tokens.shadow8,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    display: "flex",
    flexDirection: "column",
    gap: "20px",
  },
  header: { display: "flex", flexDirection: "column", gap: "6px" },
  brandRow: { display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" },
  brandName: { fontWeight: tokens.fontWeightSemibold, fontSize: tokens.fontSizeBase400 },
  muted: { color: tokens.colorNeutralForeground2 },
  subtle: { color: tokens.colorNeutralForeground3 },
  actions: { display: "flex", flexDirection: "column", gap: "10px" },
  row: { display: "flex", alignItems: "center", gap: "8px" },
  between: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
  server: {
    display: "flex",
    gap: "12px",
    alignItems: "flex-start",
    padding: "14px 16px",
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground3,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  serverText: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, flex: 1 },
  ellipsis: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  secure: { color: tokens.colorPaletteGreenForeground1, flexShrink: 0 },
  insecure: { color: tokens.colorPaletteMarigoldForeground1, flexShrink: 0 },
  secureLine: { display: "flex", alignItems: "center", gap: "4px", color: tokens.colorNeutralForeground3 },
  codeBox: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "18px 12px",
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground3,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    position: "relative",
  },
  code: {
    fontFamily: "'Cascadia Mono', 'Cascadia Code', Consolas, 'SF Mono', monospace",
    fontSize: "34px",
    lineHeight: "40px",
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: "0.12em",
    color: tokens.colorNeutralForeground1,
    userSelect: "all",
  },
  copyBtn: { position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)" },
  steps: { margin: 0, paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "4px", color: tokens.colorNeutralForeground2 },
  waiting: { display: "flex", flexDirection: "column", gap: "8px" },
  success: { display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", padding: "24px 0 8px", textAlign: "center" },
  successIcon: { color: tokens.colorPaletteGreenForeground1 },
  footer: { padding: "16px", color: tokens.colorNeutralForeground3, textAlign: "center" },
});

type Step =
  | { name: "connect" }
  | { name: "verified"; server: ServerInfo }
  | { name: "pair"; server: ServerInfo; ticket: PairingTicket };

export function Onboarding() {
  const s = useStyles();
  const { state } = useApp();
  const [step, setStep] = useState<Step>({ name: "connect" });

  return (
    <div className={s.root}>
      <div className={s.spacer} />
      <div className={s.card}>
        <div className={s.brandRow}>
          <BrandMark size={28} />
          <span className={s.brandName}>Flexis</span>
        </div>
        {step.name === "connect" && <ConnectStep onVerified={(server) => setStep({ name: "verified", server })} initialUrl={state.lastOrigin ?? ""} />}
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
      </div>
      <div className={s.spacer} />
      <Caption1 className={s.footer}>
        Flexis Desktop {state.appVersion} ·{" "}
        <Link as="button" type="button" onClick={() => void api.openLogsFolder()}>
          Open logs
        </Link>
      </Caption1>
    </div>
  );
}

function ConnectStep({ onVerified, initialUrl }: { onVerified: (s: ServerInfo) => void; initialUrl: string }) {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const info = await api.checkServer(url);
      dispatch({ type: "dismissReason" });
      onVerified(info);
    } catch (err) {
      const kind = errorKind(err);
      setError(
        kind === "notFlexis"
          ? "No Flexis server was found at this address. Check the address and try again."
          : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} style={{ display: "contents" }}>
      <div className={s.header}>
        <Title3 as="h1">Connect to Flexis</Title3>
        <Body1 className={s.muted}>
          Enter your Flexis server address. You'll approve this computer in Flexis, so no password is typed here.
        </Body1>
      </div>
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
        validationState={error ? "error" : "none"}
        validationMessage={error ?? undefined}
      >
        <Input
          size="large"
          value={url}
          onChange={(_, d) => setUrl(d.value)}
          placeholder="https://flexis.example.com"
          contentBefore={<Globe20Regular />}
          autoFocus
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          disabled={busy}
          aria-label="Server address"
        />
      </Field>
      <div className={s.actions}>
        <Button appearance="primary" size="large" type="submit" disabled={busy || !url.trim()} icon={busy ? <Spinner size="tiny" /> : undefined}>
          {busy ? "Checking server…" : "Continue"}
        </Button>
      </div>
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
      <div className={s.header}>
        <Title3 as="h1">Pair this computer</Title3>
        <Body1 className={s.muted}>Flexis Desktop will connect to this server and show notifications for your mail.</Body1>
      </div>
      <div className={s.server}>
        {server.secure ? (
          <ShieldCheckmark24Filled className={s.secure} />
        ) : (
          <Warning24Filled className={s.insecure} />
        )}
        <div className={s.serverText}>
          <Subtitle2 className={s.ellipsis}>{server.serverName}</Subtitle2>
          <Text className={mergeClasses(s.ellipsis, s.muted)} data-selectable>
            {server.host}
          </Text>
          <Caption1 className={s.secureLine}>
            {server.secure ? <LockClosed16Filled /> : <Warning16Filled />}
            {server.secure ? "Secure connection" : "Development server, not encrypted"}
          </Caption1>
        </div>
        <Link as="button" type="button" onClick={onBack} disabled={busy}>
          Change
        </Link>
      </div>
      <Field label="Device name" hint="Shown in Flexis under Settings › Devices.">
        <Input value={deviceName} onChange={(_, d) => setDeviceName(d.value)} contentBefore={<Desktop20Regular />} maxLength={64} disabled={busy} />
      </Field>
      {error && (
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      <div className={s.actions}>
        <Button appearance="primary" size="large" type="submit" disabled={busy} icon={busy ? <Spinner size="tiny" /> : undefined}>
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
        setTimeout(() => dispatch({ type: "signedIn", account }), 1100);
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
    setTimeout(() => setCopied(false), 1500);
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
      <div className={s.success}>
        <CheckmarkCircle48Filled className={s.successIcon} />
        <Title3 as="h1">You're connected</Title3>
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
      <div className={s.header}>
        <Title3 as="h1">Approve this computer</Title3>
        <ol className={s.steps}>
          <li>
            <Body1>Open the approval page in Flexis (sign in if asked).</Body1>
          </li>
          <li>
            <Body1>Check that the code matches, then choose Approve.</Body1>
          </li>
        </ol>
      </div>

      <div className={s.codeBox}>
        <span className={s.code} aria-label={`Pairing code ${ticket.userCode.split("").join(" ")}`}>
          {ticket.userCode}
        </span>
        <Tooltip content={copied ? "Copied" : "Copy code"} relationship="label">
          <Button className={s.copyBtn} appearance="subtle" icon={<Copy20Regular />} onClick={copy} />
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
                <Caption1 className={s.muted}>Waiting for approval…</Caption1>
              </div>
              <Caption1 className={s.subtle}>
                Code expires in {mm}:{ss}
              </Caption1>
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
        <Caption1 className={s.subtle}>
          {ticket.deviceName} · {ticket.host}
        </Caption1>
        <Button appearance="subtle" size="small" icon={<ArrowLeft16Regular />} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </>
  );
}
