import { useState } from "react";
import {
  Avatar,
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Spinner,
  Badge,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import {
  Desktop20Regular,
  Globe20Regular,
  LockClosed16Filled,
  Open20Regular,
  SignOut20Regular,
  Tag20Regular,
  PeopleTeam20Regular,
  PeopleTeam16Regular,
} from "@fluentui/react-icons";
import { Page, Section, SettingRow } from "../components/Section";
import { StatusPill } from "../components/StatusPill";
import { useIsDark } from "../theme/mode";
import { useNotify } from "../components/toast";
import { errorMessage } from "../lib/bridge";
import { api } from "../lib/commands";
import { initials } from "../lib/format";
import { useApp } from "../lib/store";

const useStyles = makeStyles({
  profile: { display: "flex", alignItems: "center", gap: "18px", padding: "22px 22px" },
  profileText: { display: "flex", flexDirection: "column", gap: "3px", minWidth: 0, flex: 1 },
  name: { fontSize: "18px", lineHeight: "24px", fontWeight: 700, letterSpacing: "-0.1px" },
  chips: { display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" },
  muted: { color: tokens.colorNeutralForeground3 },
  value: { color: tokens.colorNeutralForeground2, textAlign: "right", userSelect: "text" },
  mono: { fontFamily: "'Cascadia Mono', Consolas, monospace", color: tokens.colorNeutralForeground2, userSelect: "text" },
  secure: { display: "inline-flex", alignItems: "center", gap: "4px" },
  secureIcon: { color: tokens.colorPaletteGreenForeground1 },
});

export function AccountPage() {
  const s = useStyles();
  const { state } = useApp();
  const dark = useIsDark();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const account = state.account;
  if (!account) return null;

  const signOut = async () => {
    setBusy(true);
    try {
      const r = await api.signOut();
      if (!r.serverConfirmed) {
        notify("Signed out on this computer. The server couldn't be reached, so remove this device in Flexis › Settings › Devices.", "warning");
      }
    } catch (e) {
      notify(errorMessage(e), "error");
      setBusy(false);
    }
  };

  return (
    <Page title="Account" subtitle="Who this computer is signed in as, and its connection to Flexis.">
      <Section>
        <div className={s.profile}>
          <Avatar size={64} name={account.userName} initials={initials(account.userName || account.host)} color="colorful" />
          <div className={s.profileText}>
            <span className={s.name}>{account.userName || "Signed in"}</span>
            <Body1 className={s.muted}>Signed in to {account.serverName}</Body1>
            <div className={s.chips}>
              <StatusPill status={state.connection} host={account.host} dark={dark} />
              {account.groupName && (
                <Badge appearance="tint" color="brand" shape="circular" size="large" icon={<PeopleTeam16Regular />}>
                  {account.groupName}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </Section>

      <Section title="Connection">
        <SettingRow
          icon={<Globe20Regular />}
          title="Server"
          description={
            <span className={s.secure}>
              {account.origin.startsWith("https://") && <LockClosed16Filled className={s.secureIcon} />}
              {account.origin.startsWith("https://") ? "Secure connection (HTTPS)" : "Development server, not encrypted"}
            </span>
          }
          control={<Body1 className={s.value}>{account.host}</Body1>}
        />
        {account.groupName && (
          <SettingRow
            icon={<PeopleTeam20Regular />}
            title="Group"
            description="Your current group in Flexis. Switch groups in the web app."
            control={<Body1 className={s.value}>{account.groupName}</Body1>}
          />
        )}
        <SettingRow icon={<Desktop20Regular />} title="Device name" description="How this computer appears in Flexis." control={<Body1 className={s.value}>{account.deviceName}</Body1>} />
        <SettingRow icon={<Tag20Regular />} title="Device ID" control={<Caption1 className={s.mono}>{account.deviceId || "—"}</Caption1>} />
        <SettingRow
          icon={<Open20Regular />}
          title="Manage devices"
          description="See and remove paired computers in Flexis under Settings › Devices."
          control={<Button onClick={() => api.openUrl(`${account.origin}/settings?tab=devices`)}>Open Devices</Button>}
        />
      </Section>

      <Section title="Sign out">
        <SettingRow
          icon={<SignOut20Regular />}
          title="Sign out of this computer"
          description="Removes this computer from your Flexis account. It stops receiving notifications until you pair it again."
          control={
            <Dialog>
              <DialogTrigger disableButtonEnhancement>
                <Button disabled={busy}>Sign out</Button>
              </DialogTrigger>
              <DialogSurface style={{ maxWidth: 440 }}>
                <DialogBody>
                  <DialogTitle>Sign out of Flexis?</DialogTitle>
                  <DialogContent>
                    {account.deviceName} will be removed from {account.serverName} and stop showing notifications. You can pair it again at any time.
                  </DialogContent>
                  <DialogActions>
                    <DialogTrigger disableButtonEnhancement>
                      <Button appearance="secondary">Cancel</Button>
                    </DialogTrigger>
                    <Button appearance="primary" onClick={signOut} disabled={busy} icon={busy ? <Spinner size="tiny" /> : undefined}>
                      Sign out
                    </Button>
                  </DialogActions>
                </DialogBody>
              </DialogSurface>
            </Dialog>
          }
        />
      </Section>
    </Page>
  );
}
