import { useEffect, useState } from "react";
import { Button, Checkbox, Link, Switch, makeStyles, tokens } from "@fluentui/react-components";
import {
  AlertBadge20Regular,
  ArrowEnter20Regular,
  Speaker220Regular,
  Send20Regular,
  WindowArrowUp20Regular,
} from "@fluentui/react-icons";
import { Page, Section, SettingRow } from "../components/Section";
import { LabelDot } from "../components/LabelBadge";
import { useNotify } from "../components/toast";
import { errorMessage } from "../lib/bridge";
import { api } from "../lib/commands";
import { labelDisplayName } from "../lib/labels";
import { useApp } from "../lib/store";
import type { SettingsPatch } from "../lib/types";

const useStyles = makeStyles({
  labels: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gap: "2px 16px",
    padding: "4px 0 0",
  },
  labelText: { display: "inline-flex", alignItems: "center", gap: "8px" },
  muted: { color: tokens.colorNeutralForeground3 },
});

export function SettingsPage() {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const notify = useNotify();
  const settings = state.settings;
  const [saving, setSaving] = useState(false);

  // Refresh the label list from the server when the page opens (cached copy is shown meanwhile).
  useEffect(() => {
    api.refreshAccount().catch(() => undefined);
  }, []);

  const save = async (patch: SettingsPatch) => {
    setSaving(true);
    try {
      dispatch({ type: "settings", settings: await api.updateSettings(patch) });
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  };

  // Labels from the server, plus any chosen label the server no longer lists.
  const known = [...settings.knownLabels];
  for (const slug of [...settings.defaultLabels, ...settings.labels]) {
    if (!known.some((k) => k.slug === slug)) known.push({ slug, name: labelDisplayName(slug) });
  }
  const isDefault =
    [...settings.labels].sort().join(",") === [...settings.defaultLabels].sort().join(",");

  const toggleLabel = (slug: string, on: boolean) => {
    const next = on ? [...settings.labels, slug] : settings.labels.filter((l) => l !== slug);
    save({ labels: next });
  };

  return (
    <Page title="Settings">
      <Section title="Notifications">
        <SettingRow
          icon={<AlertBadge20Regular />}
          title="Notify me for"
          description="Show a Windows notification when Mail Check gives a mail one of these labels."
          control={
            <Link as="button" disabled={isDefault || saving} onClick={() => save({ resetLabels: true })}>
              Restore defaults
            </Link>
          }
        >
          <div className={s.labels} role="group" aria-label="Labels">
            {known.map((l) => (
              <Checkbox
                key={l.slug}
                checked={settings.labels.includes(l.slug)}
                onChange={(_, d) => toggleLabel(l.slug, !!d.checked)}
                label={
                  <span className={s.labelText}>
                    <LabelDot slug={l.slug} />
                    {l.name}
                  </span>
                }
              />
            ))}
          </div>
        </SettingRow>
        <SettingRow
          icon={<Speaker220Regular />}
          title="Play a sound"
          description="Use the Windows notification sound."
          control={<Switch checked={settings.sound} onChange={(_, d) => save({ sound: d.checked })} aria-label="Play a sound" />}
        />
        <SettingRow
          icon={<Send20Regular />}
          title="Test notification"
          description="Check that notifications appear on this computer."
          control={
            <Button onClick={() => api.sendTestNotification().then(() => notify("Test notification sent"))}>Send test</Button>
          }
        />
      </Section>

      <Section title="Startup and background">
        <SettingRow
          icon={<ArrowEnter20Regular />}
          title="Start with Windows"
          description="Open Flexis in the notification area when you sign in to Windows."
          control={
            <Switch
              checked={settings.startWithWindows}
              onChange={(_, d) => save({ startWithWindows: d.checked })}
              aria-label="Start with Windows"
            />
          }
        />
        <SettingRow
          icon={<WindowArrowUp20Regular />}
          title="Keep running when closed"
          description="Closing the window keeps Flexis in the notification area so you still get notifications."
          control={
            <Switch checked={settings.closeToTray} onChange={(_, d) => save({ closeToTray: d.checked })} aria-label="Keep running when closed" />
          }
        />
      </Section>
    </Page>
  );
}
