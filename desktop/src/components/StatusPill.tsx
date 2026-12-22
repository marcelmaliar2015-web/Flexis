import { useEffect, useState } from "react";
import { Spinner, Tooltip, makeStyles, tokens } from "@fluentui/react-components";
import type { ConnectionStatus } from "../lib/types";

const useStyles = makeStyles({
  pill: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "24px",
    padding: "0 10px",
    borderRadius: tokens.borderRadiusCircular,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground2,
    whiteSpace: "nowrap",
  },
  dot: { width: "8px", height: "8px", borderRadius: "50%" },
});

function useSecondsUntil(t: number | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!t) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [t]);
  return t ? Math.max(0, Math.ceil((t - now) / 1000)) : 0;
}

export function StatusPill({ status, host }: { status: ConnectionStatus; host?: string }) {
  const s = useStyles();
  const secs = useSecondsUntil(status.state === "offline" ? status.retryAt : undefined);

  let dot: string | null = null;
  let text: string;
  let tip: string;
  switch (status.state) {
    case "connected":
      dot = tokens.colorPaletteGreenBorderActive;
      text = "Connected";
      tip = host ? `Receiving live updates from ${host}` : "Receiving live updates";
      break;
    case "connecting":
      text = "Connecting…";
      tip = host ? `Connecting to ${host}` : "Connecting";
      break;
    case "offline":
      dot = tokens.colorPaletteRedBorderActive;
      text = secs > 0 ? `Offline · retrying in ${secs}s` : "Offline · retrying…";
      tip = status.message;
      break;
    default:
      dot = tokens.colorNeutralStrokeAccessible;
      text = "Signed out";
      tip = "Not connected";
  }
  return (
    <Tooltip content={tip} relationship="description">
      <span className={s.pill} role="status">
        {dot ? <span className={s.dot} style={{ backgroundColor: dot }} /> : <Spinner size="extra-tiny" />}
        {text}
      </span>
    </Tooltip>
  );
}
