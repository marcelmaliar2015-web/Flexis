import { useState } from "react";
import {
  Badge,
  Button,
  Link,
  ProgressBar,
  Spinner,
  Switch,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import {
  DocumentText20Regular,
  ArrowDownload20Regular,
  ArrowSync20Regular,
  CheckmarkCircle20Filled,
  ErrorCircle20Filled,
  Globe20Regular,
  ArrowCircleUp20Filled,
  PlugConnected20Regular,
  Send20Regular,
  ShieldCheckmark16Regular,
  Sparkle16Regular,
} from "@fluentui/react-icons";
import { BrandMark } from "../components/BrandMark";
import { brandSurface } from "../theme/theme";
import { Page, Section, SettingRow } from "../components/Section";
import { useNotify } from "../components/toast";
import { errorMessage } from "../lib/bridge";
import { api } from "../lib/commands";
import { formatBytes, relativeTime } from "../lib/format";
import { useApp } from "../lib/store";

const useStyles = makeStyles({
  hero: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "20px",
    padding: "26px 28px",
    borderRadius: tokens.borderRadiusXLarge,
    backgroundImage: brandSurface,
    color: "#fff",
    overflow: "hidden",
    boxShadow: "0 24px 48px -24px rgba(49, 46, 129, 0.7)",
  },
  heroMark: {
    padding: "4px",
    borderRadius: "22px",
    backgroundColor: "rgba(255,255,255,.12)",
    animationName: "fx-float",
    animationDuration: "5s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
  heroText: { display: "flex", flexDirection: "column", gap: "4px", flex: 1, minWidth: 0 },
  appName: { fontSize: "22px", lineHeight: "28px", fontWeight: 700, letterSpacing: "-0.2px" },
  heroSub: { fontSize: "13px", opacity: 0.8 },
  heroChips: { display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "6px" },
  heroChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "3px 10px",
    borderRadius: "999px",
    backgroundColor: "rgba(255,255,255,.14)",
    fontSize: "12px",
    fontWeight: 600,
  },
  muted: { color: tokens.colorNeutralForeground3 },
  ok: { color: tokens.colorPaletteGreenForeground1 },
  err: { color: tokens.colorPaletteRedForeground1 },
  brand: { color: tokens.colorBrandForeground1 },
  notes: {
    margin: 0,
    whiteSpace: "pre-wrap",
    fontFamily: "inherit",
    fontSize: "13px",
    lineHeight: "20px",
    color: tokens.colorNeutralForeground2,
    padding: "12px 14px",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    maxHeight: "160px",
    overflowY: "auto",
    userSelect: "text",
  },
  progress: { display: "flex", flexDirection: "column", gap: "8px" },
  notesHead: { display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600 },
  details: { display: "flex", flexDirection: "column", gap: "16px" },
  footer: { color: tokens.colorNeutralForeground3, textAlign: "center", fontSize: "12px" },
});

export function AboutPage() {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const notify = useNotify();
  const { update, settings, account } = state;
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      await api.checkForUpdates();
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setChecking(false);
    }
  };

  const install = () => api.installUpdate().catch((e) => notify(errorMessage(e), "error"));

  const busy = checking || update.status === "checking";
  const working = update.status === "downloading" || update.status === "installing";

  let icon = <ArrowSync20Regular />;
  let title = "Check for updates";
  let description: React.ReactNode = update.lastChecked ? `Last checked ${relativeTime(new Date(update.lastChecked).toISOString()).toLowerCase()}` : "Flexis checks for updates every few hours.";
  let control: React.ReactNode = (
    <Button onClick={check} disabled={busy} icon={busy ? <Spinner size="tiny" /> : undefined}>
      {busy ? "Checking…" : "Check for updates"}
    </Button>
  );

  const badge =
    update.status === "available" || working ? (
      <Badge appearance="tint" color={update.critical ? "danger" : update.kind === "major" ? "important" : "brand"} size="small">
        {update.critical ? "Critical" : update.kind ? kindLabel[update.kind] : "Update"}
      </Badge>
    ) : null;

  if (update.status === "upToDate" && !busy) {
    icon = <CheckmarkCircle20Filled className={s.ok} />;
    title = "You're up to date";
  } else if (update.status === "error" && !busy) {
    icon = <ErrorCircle20Filled className={s.err} />;
    title = "Couldn't check for updates";
    description = update.message ?? description;
  } else if (update.status === "available") {
    icon = <ArrowCircleUp20Filled className={s.brand} />;
    title = `Update available: Flexis ${update.version}`;
    description = update.critical
      ? "Important update: it installs now and Flexis restarts in a few seconds."
      : `${updateKindText(update.kind)} Flexis restarts to finish installing. It takes a few seconds.`;
    control = (
      <Button appearance="primary" icon={<ArrowDownload20Regular />} onClick={install}>
        Install and restart
      </Button>
    );
  } else if (working) {
    icon = <ArrowDownload20Regular className={s.brand} />;
    title = update.status === "installing" ? `Installing Flexis ${update.version}…` : `Downloading Flexis ${update.version}…`;
    description =
      update.status === "installing"
        ? "Flexis will restart automatically."
        : update.total
          ? `${formatBytes(update.downloaded)} of ${formatBytes(update.total)}`
          : formatBytes(update.downloaded);
    control = null;
  }

  return (
    <Page title="About" subtitle="Version, updates and help when something isn't working.">
      <div className={s.hero}>
        <span className={s.heroMark} data-fx-loop>
          <BrandMark size={64} />
        </span>
        <div className={s.heroText}>
          <span className={s.appName}>Flexis Desktop</span>
          <span className={s.heroSub}>Live notifications for Flexis Mail Check</span>
          <div className={s.heroChips}>
            <span className={s.heroChip}>Version {state.appVersion}</span>
            <span className={s.heroChip}>
              <Sparkle16Regular />
              {state.appVersion.includes("-") ? "Beta channel" : "Stable channel"}
            </span>
            <span className={s.heroChip}>
              <ShieldCheckmark16Regular />
              Signed updates
            </span>
          </div>
        </div>
      </div>

      <Section title="Updates">
        <SettingRow icon={icon} title={title} description={description} control={control}>
          {(working || (update.status === "available" && update.notes)) && (
          <div className={s.details}>
          {working && (
            <div className={s.progress}>
              <ProgressBar
                value={update.status === "installing" || !update.total ? undefined : update.downloaded / update.total}
                thickness="large"
                shape="rounded"
              />
            </div>
          )}
          {(update.status === "available" || working) && update.notes && (
            <div className={s.progress}>
              <span className={s.notesHead}>What's new {badge}</span>
              <pre className={s.notes}>{update.notes}</pre>
            </div>
          )}
          </div>
          )}
        </SettingRow>
        <SettingRow
          icon={<ArrowDownload20Regular />}
          title="Install updates automatically"
          description="When off, Flexis tells you about new versions and asks before installing."
          control={
            <Switch
              checked={settings.autoInstallUpdates}
              onChange={async (_, d) => dispatch({ type: "settings", settings: await api.updateSettings({ autoInstallUpdates: d.checked }) })}
              aria-label="Install updates automatically"
            />
          }
        />
      </Section>

      {account && (
        <Section title="Links">
          <SettingRow
            icon={<Globe20Regular />}
            title="Flexis web app"
            description={account.host}
            control={<Link as="button" onClick={() => api.openUrl(account.origin)}>Open in browser</Link>}
          />
          <SettingRow
            icon={<ArrowDownload20Regular />}
            title="Installer"
            description="Download the latest Flexis Desktop installer, for example to set up another computer."
            control={<Link as="button" onClick={() => api.openUrl(`${account.origin}/api/desktop/download`)}>Download</Link>}
          />
        </Section>
      )}
      <Section title="Troubleshooting" description="If notifications don't arrive, try these in order.">
        {account && (
          <SettingRow
            icon={<PlugConnected20Regular />}
            title="Reconnect now"
            description={`Opens a fresh live connection to ${account.host}.`}
            control={
              <Button
                onClick={() => {
                  api.reconnectNow();
                  notify("Reconnecting…", "info");
                }}
              >
                Reconnect
              </Button>
            }
          />
        )}
        <SettingRow
          icon={<Send20Regular />}
          title="Send a test notification"
          description="Shows a sample notification in your current style."
          control={<Button onClick={() => api.sendTestNotification().then(() => notify("Test notification sent"))}>Send test</Button>}
        />
        <SettingRow
          icon={<DocumentText20Regular />}
          title="Logs"
          description="Flexis.log records connections and errors; crash.log records any crash. Attach them when reporting a problem."
          control={<Button onClick={() => void api.openLogsFolder()}>Open logs folder</Button>}
        />
      </Section>
      <span className={s.footer}>© {new Date().getFullYear()} Flexis. Updates are signed and verified before they are installed.</span>
    </Page>
  );
}

const kindLabel = { major: "Major update", minor: "New features", patch: "Bug fixes", prerelease: "Beta" } as const;

function updateKindText(kind: "major" | "minor" | "patch" | "prerelease" | null | undefined): string {
  switch (kind) {
    case "major":
      return "A major version with bigger changes.";
    case "minor":
      return "New features and improvements.";
    case "patch":
      return "Bug fixes and small improvements.";
    case "prerelease":
      return "A beta build.";
    default:
      return "";
  }
}
