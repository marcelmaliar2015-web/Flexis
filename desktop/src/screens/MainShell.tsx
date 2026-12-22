// Signed-in window: navigation pane on the left, the selected page on the right.
import {
  Avatar,
  Button,
  Caption1,
  CounterBadge,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  NavDrawer,
  NavDrawerBody,
  NavDrawerFooter,
  NavDrawerHeader,
  NavItem,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
} from "@fluentui/react-components";
import {
  Alert20Filled,
  Alert20Regular,
  Info20Filled,
  Info20Regular,
  PersonCircle20Filled,
  PersonCircle20Regular,
  Settings20Filled,
  Settings20Regular,
  bundleIcon,
} from "@fluentui/react-icons";
import { BrandMark } from "../components/BrandMark";
import { useApp } from "../lib/store";
import { api } from "../lib/commands";
import { initials } from "../lib/format";
import type { Page } from "../lib/types";
import { ActivityPage } from "../pages/ActivityPage";
import { SettingsPage } from "../pages/SettingsPage";
import { AccountPage } from "../pages/AccountPage";
import { AboutPage } from "../pages/AboutPage";

const ActivityIcon = bundleIcon(Alert20Filled, Alert20Regular);
const SettingsIcon = bundleIcon(Settings20Filled, Settings20Regular);
const AccountIcon = bundleIcon(PersonCircle20Filled, PersonCircle20Regular);
const AboutIcon = bundleIcon(Info20Filled, Info20Regular);

const useStyles = makeStyles({
  root: {
    display: "flex",
    height: "100%",
    backgroundColor: tokens.colorNeutralBackground2,
  },
  nav: {
    width: "232px",
    flexShrink: 0,
    "@media (max-width: 880px)": { width: "196px" },
    borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  brand: { display: "flex", alignItems: "center", gap: "10px", padding: "6px 6px 14px" },
  brandName: { fontWeight: tokens.fontWeightSemibold, fontSize: tokens.fontSizeBase400 },
  navLabel: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: "8px" },
  me: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 8px 4px",
    marginTop: "4px",
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
    minWidth: 0,
  },
  meText: { display: "flex", flexDirection: "column", minWidth: 0 },
  ellipsis: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  muted: { color: tokens.colorNeutralForeground3 },
  main: { flex: 1, minWidth: 0, overflowY: "auto", display: "flex", flexDirection: "column" },
  banner: { width: "100%", maxWidth: "808px" },
  bannerWrap: {
    display: "flex",
    justifyContent: "center",
    padding: "16px 36px 0",
    "@media (max-width: 880px)": { padding: "16px 24px 0" },
  },
});

export function MainShell() {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const { page, account, update } = state;
  const updateReady = update.status === "available";

  return (
    <div className={s.root}>
      <NavDrawer
        open
        type="inline"
        className={s.nav}
        selectedValue={page}
        onNavItemSelect={(_, d) => dispatch({ type: "page", page: d.value as Page })}
      >
        <NavDrawerHeader>
          <div className={s.brand}>
            <BrandMark size={26} />
            <span className={s.brandName}>Flexis</span>
          </div>
        </NavDrawerHeader>
        <NavDrawerBody>
          <NavItem icon={<ActivityIcon />} value="activity">
            Activity
          </NavItem>
          <NavItem icon={<SettingsIcon />} value="settings">
            Settings
          </NavItem>
          <NavItem icon={<AccountIcon />} value="account">
            Account
          </NavItem>
          <NavItem icon={<AboutIcon />} value="about">
            <span className={s.navLabel}>
              About
              {updateReady && <CounterBadge dot color="brand" size="small" aria-label="Update available" />}
            </span>
          </NavItem>
        </NavDrawerBody>
        <NavDrawerFooter>
          {account && (
            <div className={s.me}>
              <Avatar size={32} name={account.userName || account.host} initials={initials(account.userName || account.host)} color="colorful" />
              <div className={s.meText}>
                <Text weight="semibold" size={300} className={s.ellipsis}>
                  {account.userName || "Signed in"}
                </Text>
                <Caption1 className={mergeClasses(s.ellipsis, s.muted)}>{account.host}</Caption1>
              </div>
            </div>
          )}
        </NavDrawerFooter>
      </NavDrawer>

      <main className={s.main}>
        {updateReady && page !== "about" && (
          <div className={s.bannerWrap}>
            <MessageBar intent="info" className={s.banner}>
              <MessageBarBody>
                <MessageBarTitle>Update available</MessageBarTitle>
                Flexis {update.version} is ready to install.
              </MessageBarBody>
              <MessageBarActions>
                <Button size="small" onClick={() => dispatch({ type: "page", page: "about" })}>
                  Details
                </Button>
                <Button size="small" appearance="primary" onClick={() => api.installUpdate().catch(() => undefined)}>
                  Install and restart
                </Button>
              </MessageBarActions>
            </MessageBar>
          </div>
        )}
        {page === "activity" && <ActivityPage />}
        {page === "settings" && <SettingsPage />}
        {page === "account" && <AccountPage />}
        {page === "about" && <AboutPage />}
      </main>
    </div>
  );
}
