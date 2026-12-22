import { useEffect, useState } from "react";
import { Badge, Button, Checkbox, Dropdown, Link, Option, Switch, makeStyles, tokens } from "@fluentui/react-components";
import {
  ArrowDownload20Regular,
  ArrowEnter20Regular,
  BranchFork20Regular,
  Speaker220Regular,
  Send20Regular,
  Tag20Regular,
  Timer20Regular,
  WeatherMoon20Regular,
  WindowArrowUp20Regular,
} from "@fluentui/react-icons";
import { Page, Section, SettingRow } from "../components/Section";
import { KindIcon } from "../components/LabelBadge";
import { OptionCards } from "../components/OptionCard";
import { PopupStylePreview, ThemePreview, WindowsStylePreview } from "../components/Previews";
import { useNotify } from "../components/toast";
import { errorMessage } from "../lib/bridge";
import { api } from "../lib/commands";
import { labelDisplayName } from "../lib/labels";
import { useApp } from "../lib/store";
import type { NotificationStyle, SettingsPatch, ThemePref, UiSettings } from "../lib/types";
import { useIsDark } from "../theme/mode";

const useStyles = makeStyles({
  labels: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
    gap: "8px",
  },
  label: {
    display: "flex",
    alignItems: "center",
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    paddingRight: "10px",
    backgroundColor: tokens.colorNeutralBackground1,
  },
  labelOn: { border: `1px solid ${tokens.colorBrandStroke2}`, backgroundColor: tokens.colorBrandBackground2 },
  labelText: { display: "inline-flex", alignItems: "center", gap: "10px", fontSize: "13px" },
  choice: { padding: "4px 20px 20px" },
  time: { minWidth: "112px" },
  timeRow: { display: "flex", alignItems: "center", gap: "8px", color: tokens.colorNeutralForeground3, fontSize: "12.5px" },
});

/** Half-hour steps for quiet hours. */
const TIMES = Array.from({ length: 48 }, (_, i) => i * 30);
const timeText = (m: number) => {
  const d = new Date();
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};

const DURATIONS: Array<{ value: number; text: string }> = [
  { value: 5, text: "5 seconds" },
  { value: 8, text: "8 seconds" },
  { value: 15, text: "15 seconds" },
  { value: 30, text: "30 seconds" },
  { value: 0, text: "Until I dismiss them" },
];

/** Shared by Settings and the first-run setup. */
export function useSaveSettings() {
  const { dispatch } = useApp();
  const notify = useNotify();
  const [saving, setSaving] = useState(false);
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
  return { save, saving };
}

export function NotificationStyleChoice({ value, onChange }: { value: NotificationStyle; onChange: (v: NotificationStyle) => void }) {
  const dark = useIsDark();
  return (
    <OptionCards
      label="Notification style"
      value={value}
      onChange={onChange}
      options={[
        {
          value: "flexis",
          title: "Flexis popups",
          description: "Branded cards above the taskbar with Open mail and Dismiss. Recommended.",
          preview: <PopupStylePreview dark={dark} />,
        },
        {
          value: "windows",
          title: "Windows notifications",
          description: "The standard Windows toasts, also listed in the Windows notification center.",
          preview: <WindowsStylePreview dark={dark} />,
        },
      ]}
    />
  );
}

/** The label checklist ("Notify me for"). */
export function LabelChoices({ settings, onToggle }: { settings: UiSettings; onToggle: (slug: string, on: boolean) => void }) {
  const s = useStyles();
  // Labels from the server, plus any chosen label the server no longer lists.
  const known = [...settings.knownLabels];
  for (const slug of [...settings.defaultLabels, ...settings.labels]) {
    if (!known.some((k) => k.slug === slug)) known.push({ slug, name: labelDisplayName(slug) });
  }
  return (
    <div className={s.labels} role="group" aria-label="Labels">
      {known.map((l) => {
        const on = settings.labels.includes(l.slug);
        return (
          <div key={l.slug} className={on ? `${s.label} ${s.labelOn}` : s.label}>
            <Checkbox
              checked={on}
              onChange={(_, d) => onToggle(l.slug, !!d.checked)}
              label={
                <span className={s.labelText}>
                  <KindIcon slug={l.slug} size={26} />
                  {l.name}
                </span>
              }
            />
          </div>
        );
      })}
    </div>
  );
}

export function SettingsPage() {
  const s = useStyles();
  const { state } = useApp();
  const notify = useNotify();
  const settings = state.settings;
  const { save, saving } = useSaveSettings();
  const beta = state.appVersion.includes("-");

  // Refresh the label list from the server when the page opens (cached copy is shown meanwhile).
  useEffect(() => {
    api.refreshAccount().catch(() => undefined);
  }, []);

  const isDefault = [...settings.labels].sort().join(",") === [...settings.defaultLabels].sort().join(",");
  const toggleLabel = (slug: string, on: boolean) => {
    const next = on ? [...settings.labels, slug] : settings.labels.filter((l) => l !== slug);
    save({ labels: next });
  };
  const popups = settings.notificationStyle !== "windows";
  const q = settings.quietHours;

  return (
    <Page title="Settings" subtitle="Notifications, appearance and how Flexis runs on this computer.">
      <Section title="Notifications" description="Choose what pops up, how it looks and when Flexis stays quiet.">
        <SettingRow icon={<WindowArrowUp20Regular />} title="Notification style" description="How new mail is announced on this computer.">
          <NotificationStyleChoice value={settings.notificationStyle} onChange={(v) => save({ notificationStyle: v })} />
        </SettingRow>
        {popups && (
          <SettingRow
            icon={<Timer20Regular />}
            title="Show popups for"
            description="Popups stay while the pointer is over them."
            control={
              <Dropdown
                aria-label="Show popups for"
                className={s.time}
                value={DURATIONS.find((d) => d.value === settings.popupSeconds)?.text ?? ""}
                selectedOptions={[String(settings.popupSeconds)]}
                onOptionSelect={(_, d) => save({ popupSeconds: Number(d.optionValue) })}
              >
                {DURATIONS.map((d) => (
                  <Option key={d.value} value={String(d.value)}>
                    {d.text}
                  </Option>
                ))}
              </Dropdown>
            }
          />
        )}
        <SettingRow
          icon={<Tag20Regular />}
          title="Notify me for"
          description="Mail Check labels that trigger a notification. Other labels stay out of Activity."
          control={
            <Link as="button" disabled={isDefault || saving} onClick={() => save({ resetLabels: true })}>
              Restore defaults
            </Link>
          }
        >
          <LabelChoices settings={settings} onToggle={toggleLabel} />
        </SettingRow>
        <SettingRow
          icon={<Speaker220Regular />}
          title="Play a sound"
          description="The Windows notification sound."
          control={<Switch checked={settings.sound} onChange={(_, d) => save({ sound: d.checked })} aria-label="Play a sound" />}
        />
        <SettingRow
          icon={<WeatherMoon20Regular />}
          title="Quiet hours"
          description={q.enabled ? `Every day from ${timeText(q.start)} to ${timeText(q.end)}, mail is listed in Activity without a notification.` : "Mute notifications every day at set times, e.g. overnight."}
          control={<Switch checked={q.enabled} onChange={(_, d) => save({ quietHours: { ...q, enabled: d.checked } })} aria-label="Quiet hours" />}
        >
          {q.enabled && (
            <div className={s.timeRow}>
              From
              <TimeSelect label="Quiet hours start" value={q.start} onChange={(start) => save({ quietHours: { ...q, start } })} />
              to
              <TimeSelect label="Quiet hours end" value={q.end} onChange={(end) => save({ quietHours: { ...q, end } })} />
            </div>
          )}
        </SettingRow>
        <SettingRow
          icon={<Send20Regular />}
          title="Test notification"
          description="Check how notifications look on this computer."
          control={<Button onClick={() => api.sendTestNotification().then(() => notify("Test notification sent"))}>Send test</Button>}
        />
      </Section>

      <Section title="Appearance">
        <div className={s.choice} style={{ paddingTop: 18 }}>
          <OptionCards<ThemePref>
            label="Theme"
            value={settings.theme}
            onChange={(theme) => save({ theme })}
            options={[
              { value: "system", title: "Use Windows setting", description: "Light or dark, like Windows.", preview: <ThemePreview mode="system" /> },
              { value: "light", title: "Light", preview: <ThemePreview mode="light" /> },
              { value: "dark", title: "Dark", preview: <ThemePreview mode="dark" /> },
            ]}
          />
        </div>
      </Section>

      <Section title="Startup and background">
        <SettingRow
          icon={<ArrowEnter20Regular />}
          title="Start with Windows"
          description="Open Flexis in the notification area when you sign in to Windows."
          control={<Switch checked={settings.startWithWindows} onChange={(_, d) => save({ startWithWindows: d.checked })} aria-label="Start with Windows" />}
        />
        <SettingRow
          icon={<WindowArrowUp20Regular />}
          title="Keep running when closed"
          description="Closing the window keeps Flexis in the notification area so you still get notifications."
          control={<Switch checked={settings.closeToTray} onChange={(_, d) => save({ closeToTray: d.checked })} aria-label="Keep running when closed" />}
        />
      </Section>

      <Section title="Updates">
        <SettingRow
          icon={<ArrowDownload20Regular />}
          title="Install updates automatically"
          description="When off, Flexis tells you about new versions and asks first. Critical updates always install."
          control={<Switch checked={settings.autoInstallUpdates} onChange={(_, d) => save({ autoInstallUpdates: d.checked })} aria-label="Install updates automatically" />}
        />
        <SettingRow
          icon={<BranchFork20Regular />}
          title="Update channel"
          description={beta ? "You're on a beta build: you get betas and the next stable release." : "Stable releases from your Flexis server. Beta builds are installed by your administrator."}
          control={
            <Badge appearance="tint" color={beta ? "warning" : "brand"} shape="rounded">
              {beta ? "Beta" : "Stable"}
            </Badge>
          }
        />
      </Section>
    </Page>
  );
}

function TimeSelect({ label, value, onChange }: { label: string; value: number; onChange: (m: number) => void }) {
  const s = useStyles();
  const v = TIMES.includes(value) ? value : TIMES.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a));
  return (
    <Dropdown
      aria-label={label}
      className={s.time}
      size="small"
      value={timeText(v)}
      selectedOptions={[String(v)]}
      onOptionSelect={(_, d) => onChange(Number(d.optionValue))}
    >
      {TIMES.map((m) => (
        <Option key={m} value={String(m)}>
          {timeText(m)}
        </Option>
      ))}
    </Dropdown>
  );
}
