// Activity: the recent labelled mail, live; pause / resume notifications.
import { useEffect, useMemo, useState } from "react";
import {
  Body1,
  Body1Strong,
  Button,
  Caption1,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  SplitButton,
  ToggleButton,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
  type MenuButtonProps,
} from "@fluentui/react-components";
import {
  AlertOff20Regular,
  AlertSnooze20Regular,
  Alert20Regular,
  MailInbox48Regular,
  Open16Regular,
  ArrowClockwise16Regular,
} from "@fluentui/react-icons";
import { Page } from "../components/Section";
import { StatusPill } from "../components/StatusPill";
import { LabelBadge } from "../components/LabelBadge";
import { useNotify } from "../components/toast";
import { useApp } from "../lib/store";
import { api } from "../lib/commands";
import { dayGroup, fullDateTime, relativeTime, senderName, timeOfDay, tomorrowMorning } from "../lib/format";
import { labelDisplayName } from "../lib/labels";
import type { MailEvent } from "../lib/types";

const useStyles = makeStyles({
  chips: { display: "flex", gap: "8px", flexWrap: "wrap" },
  chipCount: { marginLeft: "6px", color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightRegular },
  card: {
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2,
    overflow: "hidden",
  },
  group: {
    padding: "10px 20px 6px",
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
    backgroundColor: tokens.colorNeutralBackground1,
    ":not(:first-child)": { borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  },
  row: {
    display: "grid",
    gridTemplateColumns: "112px minmax(0, 1fr) auto 32px",
    "@media (max-width: 880px)": { columnGap: "12px", padding: "10px 8px 10px 16px" },
    alignItems: "center",
    columnGap: "16px",
    padding: "10px 12px 10px 20px",
    minHeight: "60px",
    boxSizing: "border-box",
    cursor: "default",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
  rowFresh: {
    animationName: { from: { backgroundColor: tokens.colorBrandBackground2 }, to: { backgroundColor: "transparent" } },
    animationDuration: "2.5s",
    animationTimingFunction: "ease-out",
  },
  main: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  ellipsis: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  meta: { color: tokens.colorNeutralForeground3 },
  time: { color: tokens.colorNeutralForeground3, textAlign: "right", whiteSpace: "nowrap" },
  empty: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    padding: "56px 24px 60px",
  },
  emptyIcon: {
    width: "88px",
    height: "88px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground3,
    marginBottom: "8px",
  },
  emptyText: { maxWidth: "380px", color: tokens.colorNeutralForeground2 },
  emptyActions: { marginTop: "12px" },
  footer: { color: tokens.colorNeutralForeground3, textAlign: "center" },
});

function PauseControl() {
  const { state, dispatch } = useApp();
  const notify = useNotify();
  const { paused } = state.settings;
  const apply = async (until: number | null, indefinite = false) => {
    const settings = await api.setPause(until, indefinite);
    dispatch({ type: "settings", settings });
    if (settings.paused) notify(settings.pausedUntil ? `Notifications paused until ${timeOfDay(settings.pausedUntil)}` : "Notifications paused", "info");
    else notify("Notifications resumed");
  };

  if (paused) {
    return (
      <Button icon={<Alert20Regular />} onClick={() => apply(null)}>
        Resume notifications
      </Button>
    );
  }
  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        {(triggerProps: MenuButtonProps) => (
          <SplitButton
            menuButton={triggerProps}
            primaryActionButton={{ onClick: () => apply(Date.now() + 3600_000) }}
            icon={<AlertSnooze20Regular />}
          >
            Pause for 1 hour
          </SplitButton>
        )}
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          <MenuItem icon={<AlertSnooze20Regular />} onClick={() => apply(Date.now() + 3600_000)}>
            For 1 hour
          </MenuItem>
          <MenuItem icon={<AlertSnooze20Regular />} onClick={() => apply(tomorrowMorning())}>
            Until tomorrow, {timeOfDay(tomorrowMorning()).replace(/^\w+ /, "")}
          </MenuItem>
          <MenuItem icon={<AlertOff20Regular />} onClick={() => apply(null, true)}>
            Until I turn them back on
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}

/** Re-render every 30 s so relative times stay current. */
function useTick(ms: number) {
  const [, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export function ActivityPage() {
  const s = useStyles();
  const { state } = useApp();
  const notify = useNotify();
  const { feed, connection, account, settings } = state;
  const [filter, setFilter] = useState<string | null>(null);
  const [freshIds] = useState(() => new Set<string>());
  const [initialIds] = useState(() => new Set(feed.map((f) => f.id)));
  useTick(30_000);

  // Highlight items that arrive while the page is open.
  for (const f of feed) if (!initialIds.has(f.id)) freshIds.add(f.id);

  const counts = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    for (const f of feed) {
      const e = m.get(f.label) ?? { name: labelDisplayName(f.label, f.labelName), n: 0 };
      e.n += 1;
      m.set(f.label, e);
    }
    return m;
  }, [feed]);

  const activeFilter = filter && counts.has(filter) ? filter : null;
  const visible = activeFilter ? feed.filter((f) => f.label === activeFilter) : feed;

  const groups = useMemo(() => {
    const out: Array<{ title: string; items: MailEvent[] }> = [];
    for (const item of visible) {
      const title = dayGroup(item.labeledAt ?? item.receivedAt);
      const last = out[out.length - 1];
      if (last && last.title === title) last.items.push(item);
      else out.push({ title, items: [item] });
    }
    return out;
  }, [visible]);

  // Chosen labels in the server's order, e.g. "Schedule or Availability".
  const order = (slug: string) => {
    const i = settings.knownLabels.findIndex((k) => k.slug === slug);
    return i < 0 ? 999 : i;
  };
  const chosen = [...settings.labels]
    .sort((a, b) => order(a) - order(b))
    .map((l) => labelDisplayName(l, settings.knownLabels.find((k) => k.slug === l)?.name))
    .join(" or ");

  const open = (item: MailEvent) => {
    if (item.openUrl) api.openUrl(item.openUrl).catch(() => notify("This mail can't be opened", "error"));
  };

  return (
    <Page title="Activity" titleExtra={<StatusPill status={connection} host={account?.host} />} actions={<PauseControl />}>
      {settings.paused && (
        <MessageBar intent="warning">
          <MessageBarBody>
            Notifications are paused{settings.pausedUntil ? ` until ${timeOfDay(settings.pausedUntil)}` : ""}. New mail still appears here.
          </MessageBarBody>
        </MessageBar>
      )}
      {connection.state === "offline" && (
        <MessageBar intent="error">
          <MessageBarBody>Can't reach {account?.host ?? "the server"}. Flexis keeps trying in the background.</MessageBarBody>
          <MessageBarActions>
            <Button size="small" icon={<ArrowClockwise16Regular />} onClick={() => api.reconnectNow()}>
              Retry now
            </Button>
          </MessageBarActions>
        </MessageBar>
      )}

      {feed.length > 0 && counts.size > 1 && (
        <div className={s.chips} role="toolbar" aria-label="Filter by label">
          <ToggleButton shape="circular" size="small" checked={!activeFilter} onClick={() => setFilter(null)}>
            All<span className={s.chipCount}>{feed.length}</span>
          </ToggleButton>
          {[...counts.entries()].map(([slug, { name, n }]) => (
            <ToggleButton key={slug} shape="circular" size="small" checked={activeFilter === slug} onClick={() => setFilter(activeFilter === slug ? null : slug)}>
              {name}
              <span className={s.chipCount}>{n}</span>
            </ToggleButton>
          ))}
        </div>
      )}

      <div className={s.card}>
        {feed.length === 0 ? (
          <div className={s.empty}>
            <div className={s.emptyIcon}>
              <MailInbox48Regular />
            </div>
            <Body1Strong>No notifications yet</Body1Strong>
            <Body1 className={s.emptyText}>
              When Mail Check labels a mail {chosen || "with a label you chose"}, it shows up here and as a Windows notification.
            </Body1>
            <div className={s.emptyActions}>
              <Button onClick={() => api.sendTestNotification().then(() => notify("Test notification sent"))}>Send a test notification</Button>
            </div>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.title} role="list" aria-label={g.title}>
              <div className={s.group}>{g.title}</div>
              {g.items.map((item) => (
                <div
                  key={item.id}
                  role="listitem"
                  className={mergeClasses(s.row, freshIds.has(item.id) && s.rowFresh)}
                  onDoubleClick={() => open(item)}
                >
                  <div>
                    <LabelBadge slug={item.label} name={item.labelName} />
                  </div>
                  <div className={s.main}>
                    <Body1Strong className={s.ellipsis} title={item.subject}>
                      {item.subject || "(no subject)"}
                    </Body1Strong>
                    <Caption1 className={mergeClasses(s.meta, s.ellipsis)} title={`${item.from}\nTo: ${item.mailboxEmail}`}>
                      {senderName(item.from)} · {item.mailboxEmail}
                    </Caption1>
                  </div>
                  <Tooltip content={fullDateTime(item.labeledAt ?? item.receivedAt)} relationship="description">
                    <Caption1 className={s.time}>{relativeTime(item.labeledAt ?? item.receivedAt)}</Caption1>
                  </Tooltip>
                  <Tooltip content="Open in Flexis" relationship="label">
                    <Button appearance="subtle" size="small" icon={<Open16Regular />} disabled={!item.openUrl} onClick={() => open(item)} />
                  </Tooltip>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
      {feed.length > 0 && <Caption1 className={s.footer}>Showing the latest {feed.length} labelled mails. Double-click a mail to open it in Flexis.</Caption1>}
    </Page>
  );
}
