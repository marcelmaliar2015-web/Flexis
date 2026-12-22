// Activity: a live timeline of labelled mail, grouped by day, with unread state, filters and search.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Input,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  SplitButton,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
  type MenuButtonProps,
} from "@fluentui/react-components";
import {
  AlertOff20Regular,
  AlertSnooze20Regular,
  Alert48Regular,
  AlertOn20Regular,
  ArrowClockwise16Regular,
  CheckmarkCircle16Regular,
  MailCheckmark20Regular,
  Open16Regular,
  Search20Regular,
  Send20Regular,
  WeatherMoon20Regular,
} from "@fluentui/react-icons";
import { Page } from "../components/Section";
import { StatusPill } from "../components/StatusPill";
import { KindIcon, LabelBadge } from "../components/LabelBadge";
import { EmptyState } from "../components/EmptyState";
import { SkeletonRows } from "../components/Skeleton";
import { useNotify } from "../components/toast";
import { useApp } from "../lib/store";
import { api } from "../lib/commands";
import { dayGroup, fullDateTime, relativeTime, senderName, timeOfDay, tomorrowMorning } from "../lib/format";
import { labelDisplayName, useLabelColor } from "../lib/labels";
import type { MailEvent } from "../lib/types";
import { useIsDark } from "../theme/mode";

const useStyles = makeStyles({
  toolbar: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" },
  chip: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "30px",
    padding: "0 12px",
    borderRadius: "999px",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground2,
    fontFamily: "inherit",
    fontSize: "12.5px",
    fontWeight: 500,
    cursor: "pointer",
    transitionProperty: "background-color, border-color, color",
    transitionDuration: "140ms",
    ":hover": { backgroundColor: tokens.colorSubtleBackgroundHover, color: tokens.colorNeutralForeground1 },
    ":focus-visible": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "1px" },
  },
  chipOn: {
    backgroundColor: tokens.colorBrandBackground2,
    border: `1px solid ${tokens.colorBrandStroke2}`,
    color: tokens.colorBrandForeground1,
    fontWeight: 600,
    ":hover": { backgroundColor: tokens.colorBrandBackground2, color: tokens.colorBrandForeground1 },
  },
  chipCount: { opacity: 0.7, fontVariantNumeric: "tabular-nums" },
  chipDot: { width: "7px", height: "7px", borderRadius: "50%" },
  divider: { width: "1px", height: "20px", backgroundColor: tokens.colorNeutralStroke2, margin: "0 2px" },
  grow: { flex: 1 },
  search: { width: "220px", animationName: "fx-fade", animationDuration: "140ms" },
  groups: { display: "flex", flexDirection: "column", gap: "18px" },
  groupHead: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "0 4px 8px",
    fontSize: "11.5px",
    fontWeight: 600,
    letterSpacing: "0.6px",
    textTransform: "uppercase",
    color: tokens.colorNeutralForeground3,
  },
  card: {
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    overflow: "hidden",
  },
  row: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "36px minmax(0, 1fr) auto",
    alignItems: "center",
    columnGap: "14px",
    padding: "12px 16px 12px 18px",
    minHeight: "68px",
    boxSizing: "border-box",
    cursor: "pointer",
    outline: "none",
    transitionProperty: "background-color",
    transitionDuration: "80ms",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    ":focus-visible": { boxShadow: `inset 0 0 0 2px ${tokens.colorStrokeFocus2}` },
    ":not(:last-child)::after": {
      content: '""',
      position: "absolute",
      left: "70px",
      right: "16px",
      bottom: 0,
      height: "1px",
      backgroundColor: tokens.colorNeutralStroke3,
    },
    // Timeline thread between the icons of one day.
    ":not(:last-child)::before": {
      content: '""',
      position: "absolute",
      left: "35px",
      top: "52px",
      bottom: "-16px",
      width: "2px",
      borderRadius: "2px",
      backgroundColor: tokens.colorNeutralStroke2,
      zIndex: 0,
    },
  },
  rowUnread: { backgroundColor: "var(--fx-unread)" },
  rowFresh: { animationName: "fx-highlight", animationDuration: "2.2s", animationTimingFunction: "ease-out" },
  iconCell: { position: "relative", zIndex: 1 },
  main: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  topLine: { display: "flex", alignItems: "center", gap: "8px", minWidth: 0 },
  sender: { fontSize: "13.5px", fontWeight: 500, color: tokens.colorNeutralForeground1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  senderUnread: { fontWeight: 700 },
  subject: { fontSize: "13px", lineHeight: "18px", color: tokens.colorNeutralForeground2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  subjectUnread: { color: tokens.colorNeutralForeground1, fontWeight: 500 },
  meta: { fontSize: "12px", color: tokens.colorNeutralForeground3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  side: { display: "flex", alignItems: "center", gap: "10px" },
  time: { fontSize: "12px", color: tokens.colorNeutralForeground3, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" },
  unreadDot: { width: "8px", height: "8px", borderRadius: "50%", backgroundColor: tokens.colorBrandBackground, flexShrink: 0 },
  readSpace: { width: "8px" },
  open: { opacity: 0, transitionProperty: "opacity", transitionDuration: "80ms" },
  openVisible: { opacity: 1 },
  footer: { color: tokens.colorNeutralForeground3, textAlign: "center", fontSize: "12px" },
  noMatch: { padding: "36px 24px", textAlign: "center", color: tokens.colorNeutralForeground3, fontSize: "13px" },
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
      <Button icon={<AlertOn20Regular />} appearance="primary" onClick={() => apply(null)}>
        Resume notifications
      </Button>
    );
  }
  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        {(triggerProps: MenuButtonProps) => (
          <SplitButton menuButton={triggerProps} primaryActionButton={{ onClick: () => apply(Date.now() + 3600_000) }} icon={<AlertSnooze20Regular />}>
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

const minutesText = (m: number) => {
  const d = new Date();
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};

export function ActivityPage() {
  const s = useStyles();
  const dark = useIsDark();
  const { state, dispatch } = useApp();
  const notify = useNotify();
  const { feed, connection, account, settings, focusMailId, feedLoaded } = state;
  const [filter, setFilter] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [freshIds] = useState(() => new Set<string>());
  const [initialIds] = useState(() => new Set(feed.map((f) => f.id)));
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  useTick(30_000);

  // Highlight items that arrive while the page is open.
  for (const f of feed) if (!initialIds.has(f.id)) freshIds.add(f.id);

  // A popup was clicked: scroll to its mail and highlight it.
  useEffect(() => {
    if (!focusMailId) return;
    setFilter(null);
    setUnreadOnly(false);
    setQuery("");
    freshIds.add(focusMailId);
    const t = setTimeout(() => {
      rowRefs.current.get(focusMailId)?.scrollIntoView({ block: "center", behavior: "smooth" });
      dispatch({ type: "focusMail", id: null });
    }, 60);
    return () => clearTimeout(t);
  }, [focusMailId, dispatch, freshIds]);

  const counts = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    for (const f of feed) {
      const e = m.get(f.label) ?? { name: labelDisplayName(f.label, f.labelName), n: 0 };
      e.n += 1;
      m.set(f.label, e);
    }
    return m;
  }, [feed]);
  const unread = feed.filter((f) => !f.read).length;

  const activeFilter = filter && counts.has(filter) ? filter : null;
  const q = query.trim().toLowerCase();
  const visible = feed.filter(
    (f) =>
      (!activeFilter || f.label === activeFilter) &&
      (!unreadOnly || !f.read) &&
      (!q || `${f.subject} ${f.from} ${f.mailboxEmail}`.toLowerCase().includes(q)),
  );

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

  const markRead = (item: MailEvent) => {
    if (!item.read) api.markRead([item.id]).catch(() => undefined);
  };
  const open = (item: MailEvent) => {
    markRead(item);
    if (item.openUrl) api.openUrl(item.openUrl).catch(() => notify("This mail can't be opened", "error"));
  };
  const test = () => api.sendTestNotification().then(() => notify("Test notification sent"));

  const loading = feed.length === 0 && !feedLoaded && connection.state === "connecting";

  return (
    <Page
      title="Activity"
      subtitle="Mail that Mail Check labelled for you, live as it happens."
      titleExtra={<StatusPill status={connection} host={account?.host} dark={dark} />}
      actions={<PauseControl />}
    >
      {settings.paused && (
        <MessageBar intent="warning" icon={<AlertSnooze20Regular />}>
          <MessageBarBody>
            Notifications are paused{settings.pausedUntil ? ` until ${timeOfDay(settings.pausedUntil)}` : ""}. New mail still appears here.
          </MessageBarBody>
        </MessageBar>
      )}
      {!settings.paused && settings.quietNow && (
        <MessageBar intent="info" icon={<WeatherMoon20Regular />}>
          <MessageBarBody>
            Quiet hours until {minutesText(settings.quietHours.end)}: new mail appears here without a notification.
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

      {feed.length > 0 && (
        <div className={s.toolbar} role="toolbar" aria-label="Filter activity">
          <button type="button" className={mergeClasses(s.chip, !unreadOnly && !activeFilter && s.chipOn)} onClick={() => { setUnreadOnly(false); setFilter(null); }}>
            All <span className={s.chipCount}>{feed.length}</span>
          </button>
          <button type="button" className={mergeClasses(s.chip, unreadOnly && s.chipOn)} onClick={() => setUnreadOnly(!unreadOnly)} aria-pressed={unreadOnly}>
            Unread <span className={s.chipCount}>{unread}</span>
          </button>
          {counts.size > 1 && <span className={s.divider} />}
          {counts.size > 1 &&
            [...counts.entries()].map(([slug, { name, n }]) => (
              <button
                key={slug}
                type="button"
                className={mergeClasses(s.chip, activeFilter === slug && s.chipOn)}
                aria-pressed={activeFilter === slug}
                onClick={() => setFilter(activeFilter === slug ? null : slug)}
              >
                <LabelChipDot slug={slug} />
                {name} <span className={s.chipCount}>{n}</span>
              </button>
            ))}
          <span className={s.grow} />
          {searchOpen || query ? (
            <Input
              className={s.search}
              size="small"
              contentBefore={<Search20Regular />}
              placeholder="Sender, subject or mailbox"
              value={query}
              autoFocus
              onChange={(_, d) => setQuery(d.value)}
              onBlur={() => !query && setSearchOpen(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  setSearchOpen(false);
                }
              }}
              aria-label="Search activity"
            />
          ) : (
            <Tooltip content="Search" relationship="label">
              <Button appearance="subtle" icon={<Search20Regular />} onClick={() => setSearchOpen(true)} />
            </Tooltip>
          )}
          <Tooltip content="Mark all as read" relationship="label">
            <Button appearance="subtle" icon={<MailCheckmark20Regular />} disabled={unread === 0} onClick={() => api.markRead()} />
          </Tooltip>
        </div>
      )}

      {loading ? (
        <div className={s.card}>
          <SkeletonRows count={5} />
        </div>
      ) : feed.length === 0 ? (
        <div className={s.card}>
          <EmptyState
            icon={<Alert48Regular />}
            title="You're all caught up"
            actions={
              <Button appearance="primary" icon={<Send20Regular />} onClick={test}>
                Send a test notification
              </Button>
            }
          >
            When Mail Check labels a mail {chosen || "with a label you chose"}, it appears here and pops up on your desktop.
          </EmptyState>
        </div>
      ) : groups.length === 0 ? (
        <div className={s.card}>
          <div className={s.noMatch}>
            {unreadOnly && !q && !activeFilter ? (
              <>
                <CheckmarkCircle16Regular /> Nothing unread. Nice.
              </>
            ) : (
              "No mail matches this filter."
            )}
          </div>
        </div>
      ) : (
        <div className={s.groups} style={{ ["--fx-unread" as string]: dark ? "rgba(129,140,248,.06)" : "rgba(79,70,229,.035)" }}>
          {groups.map((g) => (
            <section key={g.title} aria-label={g.title}>
              <div className={s.groupHead}>
                {g.title} · {g.items.length}
              </div>
              <div className={s.card} role="list">
                {g.items.map((item) => (
                  <div
                    key={item.id}
                    ref={(el) => {
                      if (el) rowRefs.current.set(item.id, el);
                      else rowRefs.current.delete(item.id);
                    }}
                    role="listitem"
                    tabIndex={0}
                    className={mergeClasses(s.row, !item.read && s.rowUnread, freshIds.has(item.id) && s.rowFresh)}
                    onMouseEnter={() => setHover(item.id)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(item.id)}
                    onClick={() => markRead(item)}
                    onDoubleClick={() => open(item)}
                    onKeyDown={(e) => e.key === "Enter" && open(item)}
                    aria-label={`${item.read ? "" : "Unread. "}${labelDisplayName(item.label, item.labelName)}: ${item.subject} from ${senderName(item.from)}`}
                  >
                    <span className={s.iconCell}>
                      <KindIcon slug={item.label} ring />
                    </span>
                    <div className={s.main}>
                      <div className={s.topLine}>
                        <span className={mergeClasses(s.sender, !item.read && s.senderUnread)} title={item.from}>
                          {senderName(item.from)}
                        </span>
                        <LabelBadge slug={item.label} name={item.labelName} />
                      </div>
                      <span className={mergeClasses(s.subject, !item.read && s.subjectUnread)} title={item.subject}>
                        {item.subject || "(no subject)"}
                      </span>
                      <span className={s.meta}>To {item.mailboxEmail}</span>
                    </div>
                    <div className={s.side}>
                      <Tooltip content="Open in Flexis" relationship="label">
                        <Button
                          className={mergeClasses(s.open, hover === item.id && s.openVisible)}
                          appearance="subtle"
                          size="small"
                          icon={<Open16Regular />}
                          disabled={!item.openUrl}
                          onClick={(e) => {
                            e.stopPropagation();
                            open(item);
                          }}
                        />
                      </Tooltip>
                      <Tooltip content={fullDateTime(item.labeledAt ?? item.receivedAt)} relationship="description">
                        <span className={s.time}>{relativeTime(item.labeledAt ?? item.receivedAt)}</span>
                      </Tooltip>
                      {item.read ? <span className={s.readSpace} /> : <span className={s.unreadDot} aria-hidden="true" />}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {feed.length > 0 && <span className={s.footer}>Showing the latest {feed.length} labelled mails · double-click or press Enter to open one in Flexis</span>}
    </Page>
  );
}

function LabelChipDot({ slug }: { slug: string }) {
  const s = useStyles();
  return <span className={s.chipDot} style={{ backgroundColor: useLabelColor(slug).solid }} />;
}
