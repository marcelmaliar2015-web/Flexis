import { useEffect, useState } from "react";
import { Spinner, Tooltip, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import type { ConnectionStatus } from "../lib/types";

const useStyles = makeStyles({
  pill: {
    display: "inline-flex",
    alignItems: "center",
    gap: "7px",
    height: "24px",
    padding: "0 10px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground2,
  },
  ok: { color: "#15803d", backgroundColor: "rgba(22,163,74,.08)", border: "1px solid rgba(22,163,74,.22)" },
  okDark: { color: "#86efac", backgroundColor: "rgba(74,222,128,.10)", border: "1px solid rgba(74,222,128,.22)" },
  bad: { color: tokens.colorPaletteRedForeground1, backgroundColor: tokens.colorPaletteRedBackground1, border: `1px solid ${tokens.colorPaletteRedBorder1}` },
  dot: { width: "7px", height: "7px", borderRadius: "50%", backgroundColor: "currentColor", flexShrink: 0 },
  live: { animationName: "fx-pulse", animationDuration: "2.4s", animationIterationCount: "infinite" },
});

export function useSecondsUntil(t: number | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!t) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [t]);
  return t ? Math.max(0, Math.ceil((t - now) / 1000)) : 0;
}

/** Short status text and tone for the connection. */
export function connectionText(status: ConnectionStatus, secs: number): { text: string; tone: "ok" | "busy" | "bad" | "off" } {
  switch (status.state) {
    case "connected":
      return { text: "Connected", tone: "ok" };
    case "connecting":
      return { text: "Connecting…", tone: "busy" };
    case "offline":
      return { text: secs > 0 ? `Offline · retry in ${secs}s` : "Offline · retrying…", tone: "bad" };
    default:
      return { text: "Signed out", tone: "off" };
  }
}

export function StatusPill({ status, host, dark }: { status: ConnectionStatus; host?: string; dark?: boolean }) {
  const s = useStyles();
  const secs = useSecondsUntil(status.state === "offline" ? status.retryAt : undefined);
  const { text, tone } = connectionText(status, secs);
  const tip =
    status.state === "connected"
      ? host
        ? `Receiving live updates from ${host}`
        : "Receiving live updates"
      : status.state === "offline"
        ? status.message
        : status.state === "connecting"
          ? `Connecting to ${host ?? "the server"}`
          : "Not connected";
  return (
    <Tooltip content={tip} relationship="description">
      <span
        className={mergeClasses(s.pill, tone === "ok" && (dark ? s.okDark : s.ok), tone === "bad" && s.bad)}
        role="status"
      >
        {tone === "busy" ? <Spinner size="extra-tiny" /> : <span className={mergeClasses(s.dot, tone === "ok" && s.live)} data-fx-loop />}
        {text}
      </span>
    </Tooltip>
  );
}
