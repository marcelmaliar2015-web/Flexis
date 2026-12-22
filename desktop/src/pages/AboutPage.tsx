import { useState } from "react";
import {
  Badge,
  Body1,
  Button,
  Caption1,
  Link,
  ProgressBar,
  Spinner,
  Subtitle2,
  Switch,
  Text,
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
} from "@fluentui/react-icons";
import { BrandMark } from "../components/BrandMark";
import { Page, Section, SettingRow } from "../components/Section";
import { useNotify } from "../components/toast";
import { errorMessage } from "../lib/bridge";
import { api } from "../lib/commands";
import { formatBytes, relativeTime } from "../lib/format";
import { useApp } from "../lib/store";

const useStyles = makeStyles({
  hero: { display: "flex", alignItems: "center", gap: "18px", padding: "22px 20px" },
  heroText: { display: "flex", flexDirection: "column", gap: "2px" },
  appName: { fontSize: tokens.fontSizeBase500, lineHeight: tokens.lineHeightBase500, fontWeight: tokens.fontWeightSemibold },
  muted: { color: tokens.colorNeutralForeground3 },
  ok: { color: tokens.colorPaletteGreenForeground1 },
  err: { color: tokens.colorPaletteRedForeground1 },
  brand: { color: tokens.colorBrandForeground1 },
  notes: {
    margin: 0,
    whiteSpace: "pre-wrap",
    fontFamily: "inherit",
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    color: tokens.colorNeutralForeground2,
    padding: "12px 14px",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    maxHeight: "160px",
    overflowY: "auto",
    userSelect: "text",
  },
  progress: { display: "flex", flexDirection: "column", gap: "6px" },
  details: { display: "flex", flexDirection: "column", gap: "16px" },
  footer: { color: tokens.colorNeutralForeground3, textAlign: "center" },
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
    <Page title="About">
      <Section>
        <div className={s.hero}>
          <BrandMark size={56} />
          <div className={s.heroText}>
            <Text className={s.appName}>Flexis Desktop</Text>
            <Body1 className={s.muted}>
              Version {state.appVersion}
              {state.appVersion.includes("-") ? " (beta channel)" : ""}
            </Body1>
            <Caption1 className={s.muted}>Notifications for Flexis Mail Check</Caption1>
          </div>
        </div>
      </Section>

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
              <Subtitle2>What's new {badge}</Subtitle2>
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
      <Section title="Troubleshooting">
        <SettingRow
          icon={<DocumentText20Regular />}
          title="Logs"
          description="Flexis.log records connections and errors; crash.log records any crash. Attach them when reporting a problem."
          control={<Button onClick={() => void api.openLogsFolder()}>Open logs folder</Button>}
        />
      </Section>
      <Caption1 className={s.footer}>© {new Date().getFullYear()} Flexis. Updates are signed and verified before they are installed.</Caption1>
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
