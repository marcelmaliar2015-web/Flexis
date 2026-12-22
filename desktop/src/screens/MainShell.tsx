// Signed-in window: brand sidebar (logo, navigation, connection card) on the left, the page on the right.
import type { ReactElement } from "react";
import {
  Avatar,
  Button,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from "@fluentui/react-components";
import {
  Alert20Filled,
  Alert20Regular,
  AlertSnooze16Regular,
  Info20Filled,
  Info20Regular,
  PersonCircle20Filled,
  PersonCircle20Regular,
  Settings20Filled,
  Settings20Regular,
  WeatherMoon16Regular,
  bundleIcon,
} from "@fluentui/react-icons";
import { BrandMark } from "../components/BrandMark";
import { connectionText, useSecondsUntil } from "../components/StatusPill";
import { useApp } from "../lib/store";
import { api } from "../lib/commands";
import { initials, timeOfDay } from "../lib/format";
import type { Page } from "../lib/types";
import { brandSurface } from "../theme/theme";
import { ActivityPage } from "../pages/ActivityPage";
import { SettingsPage } from "../pages/SettingsPage";
import { AccountPage } from "../pages/AccountPage";
import { AboutPage } from "../pages/AboutPage";

const ActivityIcon = bundleIcon(Alert20Filled, Alert20Regular);
const SettingsIcon = bundleIcon(Settings20Filled, Settings20Regular);
const AccountIcon = bundleIcon(PersonCircle20Filled, PersonCircle20Regular);
const AboutIcon = bundleIcon(Info20Filled, Info20Regular);

const useStyles = makeStyles({
  root: { display: "flex", height: "100%", backgroundColor: tokens.colorNeutralBackground2 },
  nav: {
    width: "248px",
    flexShrink: 0,
    "@media (max-width: 900px)": { width: "212px" },
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "18px 12px 12px",
    boxSizing: "border-box",
    backgroundColor: tokens.colorNeutralBackground1,
    borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  brand: { display: "flex", alignItems: "center", gap: "10px", padding: "2px 8px 18px" },
  brandText: { display: "flex", flexDirection: "column", lineHeight: 1.1 },
  brandName: { fontWeight: 700, fontSize: "16px", letterSpacing: "-0.2px", color: tokens.colorNeutralForeground1 },
  brandSub: { fontSize: "11.5px", fontWeight: 500, color: tokens.colorNeutralForeground3 },
  overline: {
    fontSize: "11px",
    fontWeight: 600,
    letterSpacing: "0.6px",
    textTransform: "uppercase",
    color: tokens.colorNeutralForeground3,
    padding: "4px 10px 6px",
  },
  item: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "11px",
    height: "38px",
    padding: "0 10px",
    border: "none",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: "transparent",
    color: tokens.colorNeutralForeground2,
    fontFamily: "inherit",
    fontSize: "13.5px",
    fontWeight: 500,
    textAlign: "left",
    cursor: "pointer",
    transitionProperty: "background-color, color",
    transitionDuration: "80ms",
    ":hover": { backgroundColor: tokens.colorSubtleBackgroundHover, color: tokens.colorNeutralForeground1 },
    ":focus-visible": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "1px" },
  },
  active: {
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground1,
    fontWeight: 600,
    ":hover": { backgroundColor: tokens.colorBrandBackground2, color: tokens.colorBrandForeground1 },
    "::before": {
      content: '""',
      position: "absolute",
      left: "-12px",
      top: "9px",
      bottom: "9px",
      width: "3px",
      borderRadius: "0 3px 3px 0",
      backgroundColor: tokens.colorBrandForeground1,
      animationName: "fx-pop",
      animationDuration: "200ms",
    },
  },
  itemIcon: { display: "flex", fontSize: "20px" },
  itemLabel: { flex: 1 },
  count: {
    minWidth: "20px",
    height: "20px",
    padding: "0 6px",
    boxSizing: "border-box",
    borderRadius: "999px",
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    fontSize: "11px",
    fontWeight: 700,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontVariantNumeric: "tabular-nums",
    animationName: "fx-pop",
    animationDuration: "200ms",
  },
  dot: { width: "8px", height: "8px", borderRadius: "50%", backgroundColor: tokens.colorBrandBackground },
  grow: { flex: 1 },
  card: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "14px",
    borderRadius: tokens.borderRadiusLarge,
    backgroundImage: brandSurface,
    color: "#fff",
    border: "none",
    textAlign: "left",
    fontFamily: "inherit",
    cursor: "pointer",
    boxShadow: "0 14px 30px -16px rgba(49, 46, 129, 0.8)",
    transitionProperty: "transform, box-shadow",
    transitionDuration: "140ms",
    ":hover": { transform: "translateY(-1px)", boxShadow: "0 18px 34px -14px rgba(49, 46, 129, 0.85)" },
    ":focus-visible": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "2px" },
  },
  cardTop: { display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: 600, whiteSpace: "nowrap", minWidth: 0 },
  liveDot: { width: "8px", height: "8px", borderRadius: "50%", flexShrink: 0 },
  pulse: { animationName: "fx-pulse", animationDuration: "2.4s", animationIterationCount: "infinite", color: "rgba(74,222,128,.7)" },
  host: { opacity: 0.75, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 },
  me: { display: "flex", alignItems: "center", gap: "10px", minWidth: 0 },
  meText: { display: "flex", flexDirection: "column", minWidth: 0, gap: "1px" },
  meName: { fontSize: "13px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  meSub: { fontSize: "11.5px", opacity: 0.75, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  chip: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    alignSelf: "flex-start",
    padding: "3px 8px",
    borderRadius: "999px",
    backgroundColor: "rgba(255,255,255,.14)",
    fontSize: "11.5px",
    fontWeight: 600,
  },
  main: { flex: 1, minWidth: 0, overflowY: "auto", display: "flex", flexDirection: "column" },
  banner: { width: "100%", maxWidth: "848px" },
  bannerWrap: {
    display: "flex",
    justifyContent: "center",
    padding: "16px 36px 0",
    "@media (max-width: 900px)": { padding: "16px 22px 0" },
    animationName: "fx-rise",
    animationDuration: "280ms",
  },
});

function NavButton({
  page,
  icon,
  label,
  extra,
}: {
  page: Page;
  icon: ReactElement;
  label: string;
  extra?: ReactElement | null;
}) {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const active = state.page === page;
  return (
    <button
      type="button"
      className={mergeClasses(s.item, active && s.active)}
      aria-current={active ? "page" : undefined}
      onClick={() => dispatch({ type: "page", page })}
    >
      <span className={s.itemIcon}>{icon}</span>
      <span className={s.itemLabel}>{label}</span>
      {extra}
    </button>
  );
}

function ConnectionCard() {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const { account, connection, settings } = state;
  const secs = useSecondsUntil(connection.state === "offline" ? connection.retryAt : undefined);
  if (!account) return null;
  const { text, tone } = connectionText(connection, secs);
  const dotColor = tone === "ok" ? "#4ade80" : tone === "bad" ? "#f87171" : tone === "busy" ? "#fbbf24" : "#cbd5e1";
  const sub = [account.groupName, account.deviceName].filter(Boolean).join(" · ") || account.host;
  return (
    <Tooltip content="Account and connection" relationship="description" positioning="after">
      <button type="button" className={s.card} onClick={() => dispatch({ type: "page", page: "account" })}>
        <span className={s.cardTop}>
          <span className={mergeClasses(s.liveDot, tone === "ok" && s.pulse)} style={{ backgroundColor: dotColor }} data-fx-loop />
          {text}
          {tone === "ok" && <span className={s.host}>· {account.host}</span>}
        </span>
        <span className={s.me}>
          <Avatar size={32} name={account.userName || account.host} initials={initials(account.userName || account.host)} color="colorful" />
          <span className={s.meText}>
            <span className={s.meName}>{account.userName || "Signed in"}</span>
            <span className={s.meSub}>{sub}</span>
          </span>
        </span>
        {(settings.paused || settings.quietNow) && (
          <span className={s.chip}>
            {settings.paused ? <AlertSnooze16Regular /> : <WeatherMoon16Regular />}
            {settings.paused
              ? settings.pausedUntil
                ? `Paused until ${timeOfDay(settings.pausedUntil)}`
                : "Notifications paused"
              : "Quiet hours"}
          </span>
        )}
      </button>
    </Tooltip>
  );
}

export function MainShell() {
  const s = useStyles();
  const { state, dispatch } = useApp();
  const { page, update, feed } = state;
  const updateReady = update.status === "available";
  const unread = feed.filter((f) => !f.read).length;

  return (
    <div className={s.root}>
      <nav className={s.nav} aria-label="Flexis">
        <div className={s.brand}>
          <BrandMark size={32} />
          <span className={s.brandText}>
            <span className={s.brandName}>Flexis</span>
            <span className={s.brandSub}>Desktop</span>
          </span>
        </div>
        <div className={s.overline}>Menu</div>
        <NavButton
          page="activity"
          icon={<ActivityIcon />}
          label="Activity"
          extra={unread > 0 ? <span className={s.count} aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span> : null}
        />
        <NavButton page="settings" icon={<SettingsIcon />} label="Settings" />
        <NavButton page="account" icon={<AccountIcon />} label="Account" />
        <NavButton page="about" icon={<AboutIcon />} label="About" extra={updateReady ? <span className={s.dot} aria-label="Update available" /> : null} />
        <span className={s.grow} />
        <ConnectionCard />
      </nav>

      <main className={s.main}>
        {updateReady && page !== "about" && (
          <div className={s.bannerWrap}>
            <MessageBar intent={update.critical ? "warning" : "info"} className={s.banner}>
              <MessageBarBody>
                <MessageBarTitle>{update.critical ? "Important update" : "Update available"}</MessageBarTitle>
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
        <div key={page}>
          {page === "activity" && <ActivityPage />}
          {page === "settings" && <SettingsPage />}
          {page === "account" && <AccountPage />}
          {page === "about" && <AboutPage />}
        </div>
      </main>
    </div>
  );
}
