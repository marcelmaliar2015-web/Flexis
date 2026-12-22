// The Flexis notification popup: a stack of branded toast cards in the bottom-right corner.
// The window is exactly as tall as the stack (see popup.rs); it hides itself when the stack is empty.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, FluentProvider, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { Dismiss16Regular, Open16Regular, Alert20Regular, Info20Regular } from "@fluentui/react-icons";
import { listen } from "../lib/bridge";
import { api } from "../lib/commands";
import { relativeTime } from "../lib/format";
import { LabelIcon, labelColor, labelDisplayName } from "../lib/labels";
import type { PopupToast, UiSettings } from "../lib/types";
import { flexisDark, flexisLight } from "../theme/theme";
import { useDarkMode } from "../theme/mode";
import { BrandMark } from "../components/BrandMark";

/** Cards shown at once; older ones are summarized as "+N more". */
const MAX_VISIBLE = 3;
const EXIT_MS = 180;

const useStyles = makeStyles({
  provider: { backgroundColor: "transparent" },
  stack: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "10px",
    padding: "16px",
    width: "392px",
    boxSizing: "border-box",
  },
  more: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    animationName: "fx-toast-in",
    animationDuration: "280ms",
    animationTimingFunction: "cubic-bezier(.16,1,.3,1)",
  },
  pill: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "28px",
    padding: "0 12px",
    borderRadius: "999px",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground2,
    fontFamily: "inherit",
    fontSize: "12px",
    fontWeight: 600,
    cursor: "pointer",
    boxShadow: "0 8px 20px -10px rgba(15,18,34,.45)",
    ":hover": { color: tokens.colorBrandForeground1, border: `1px solid ${tokens.colorBrandStroke2}` },
  },
  count: {
    minWidth: "18px",
    height: "18px",
    padding: "0 5px",
    boxSizing: "border-box",
    borderRadius: "999px",
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    fontSize: "11px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    position: "relative",
    width: "360px",
    boxSizing: "border-box",
    display: "grid",
    gridTemplateColumns: "40px minmax(0, 1fr)",
    columnGap: "12px",
    padding: "14px 14px 14px 14px",
    borderRadius: "14px",
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    boxShadow: "0 22px 44px -20px rgba(15,18,34,.55), 0 2px 8px -2px rgba(15,18,34,.12)",
    overflow: "hidden",
    cursor: "pointer",
    animationName: "fx-toast-in",
    animationDuration: "320ms",
    animationTimingFunction: "cubic-bezier(.16,1,.3,1)",
    animationFillMode: "both",
    transitionProperty: "transform, box-shadow",
    transitionDuration: "140ms",
    ":hover": { transform: "translateY(-1px)" },
    "::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      backgroundImage: "radial-gradient(70% 90% at 100% 0%, rgba(99,102,241,.10) 0%, rgba(99,102,241,0) 60%)",
      pointerEvents: "none",
    },
  },
  leaving: {
    animationName: "fx-toast-out",
    animationDuration: `${EXIT_MS}ms`,
    animationTimingFunction: "cubic-bezier(.4,0,1,1)",
    animationFillMode: "forwards",
    pointerEvents: "none",
  },
  icon: {
    position: "relative",
    width: "40px",
    height: "40px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "22px",
  },
  badgeMark: {
    position: "absolute",
    right: "-3px",
    bottom: "-3px",
    borderRadius: "6px",
    boxShadow: `0 0 0 2px ${tokens.colorNeutralBackground1}`,
    display: "flex",
  },
  body: { display: "flex", flexDirection: "column", minWidth: 0, gap: "1px", position: "relative" },
  over: { display: "flex", alignItems: "center", gap: "6px", fontSize: "11.5px", lineHeight: "16px", paddingRight: "22px" },
  kind: { fontWeight: 700, letterSpacing: "0.3px", textTransform: "uppercase", fontSize: "11px" },
  app: { color: tokens.colorNeutralForeground3, fontWeight: 500 },
  time: { color: tokens.colorNeutralForeground3, marginLeft: "auto", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" },
  title: {
    fontSize: "14px",
    lineHeight: "20px",
    fontWeight: 650,
    color: tokens.colorNeutralForeground1,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    marginTop: "2px",
  },
  text: {
    fontSize: "13px",
    lineHeight: "18px",
    color: tokens.colorNeutralForeground2,
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  },
  detail: { fontSize: "11.5px", lineHeight: "16px", color: tokens.colorNeutralForeground3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: "2px" },
  actions: { display: "flex", gap: "8px", marginTop: "10px" },
  close: {
    position: "absolute",
    top: "8px",
    right: "8px",
    opacity: 0,
    transitionProperty: "opacity",
    transitionDuration: "80ms",
    zIndex: 1,
  },
  closeShown: { opacity: 1 },
  progress: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "3px",
    transformOrigin: "left center",
    backgroundImage: "linear-gradient(90deg, #4f46e5 0%, #7c3aed 60%, #38bdf8 100%)",
    animationName: "fx-progress",
    animationTimingFunction: "linear",
    animationFillMode: "forwards",
  },
  paused: { animationPlayState: "paused" },
});

type Item = PopupToast & { leaving?: boolean };

export function PopupApp() {
  const s = useStyles();
  const [settings, setSettings] = useState<UiSettings | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [overflow, setOverflow] = useState(0);
  const [hover, setHover] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const dark = useDarkMode(settings?.theme);
  const stackRef = useRef<HTMLDivElement>(null);
  const lastHeight = useRef(-1);

  const remove = useCallback((id: string) => {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), EXIT_MS);
  }, []);

  // Latest list, so a burst of toasts in one tick is stacked correctly (no side effects in updaters).
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;
  const add = useCallback((toasts: PopupToast[]) => {
    if (toasts.length === 0) return;
    let next: Item[] = [...itemsRef.current.filter((t) => !toasts.some((n) => n.id === t.id)), ...toasts];
    const live = next.filter((t) => !t.leaving);
    const extra = live.length - MAX_VISIBLE;
    if (extra > 0) {
      const drop = new Set(live.slice(0, extra).map((t) => t.id));
      next = next.filter((t) => !drop.has(t.id));
      setOverflow((n) => n + extra);
    }
    itemsRef.current = next;
    setItems(next);
  }, []);

  const clearAll = useCallback(() => {
    setItems((list) => list.map((t) => ({ ...t, leaving: true })));
    setTimeout(() => {
      setItems([]);
      setOverflow(0);
    }, EXIT_MS);
  }, []);

  useEffect(() => {
    let disposed = false;
    const offs: Array<() => void> = [];
    const keep = (p: Promise<() => void>) => p.then((u) => (disposed ? u() : offs.push(u)));
    Promise.all([
      keep(listen("popup-toast", (t) => add([t]))),
      keep(listen("popup-clear", () => clearAll())),
      keep(listen("settings-changed", (v) => setSettings(v))),
    ])
      .then(() => api.popupReady())
      .then((init) => {
        if (disposed) return;
        setSettings(init.settings);
        add(init.toasts);
      })
      .catch(() => undefined);
    const t = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => {
      disposed = true;
      offs.forEach((u) => u());
      clearInterval(t);
    };
  }, [add, clearAll]);

  // When the last card is gone, forget the "+N more" count.
  useEffect(() => {
    if (items.length === 0) setOverflow(0);
  }, [items.length]);

  // Size the window to the stack (synchronously after each change, so it works while hidden).
  useLayoutEffect(() => {
    const h = items.length === 0 ? 0 : Math.ceil(stackRef.current?.getBoundingClientRect().height ?? 0);
    if (h !== lastHeight.current) {
      lastHeight.current = h;
      api.popupLayout(h).catch(() => undefined);
    }
  });

  const seconds = settings?.popupSeconds ?? 8;
  const openInApp = (t: Item) => {
    api.popupOpen(t.mailId ?? null).catch(() => undefined);
    remove(t.id);
  };
  const openMail = (t: Item) => {
    if (t.openUrl) api.openUrl(t.openUrl).catch(() => undefined);
    if (t.mailId) api.markRead([t.mailId]).catch(() => undefined);
    remove(t.id);
  };

  return (
    <FluentProvider theme={dark ? flexisDark : flexisLight} className={s.provider}>
      {items.length > 0 && (
        <div
          ref={stackRef}
          className={s.stack}
          role="log"
          aria-live="polite"
          aria-label="Flexis notifications"
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => {
            setHover(false);
            setHoverId(null);
          }}
        >
          {(overflow > 0 || items.length > 1) && (
            <div className={s.more}>
              {overflow > 0 && (
                <button
                  type="button"
                  className={s.pill}
                  onClick={() => {
                    api.popupOpen(null).catch(() => undefined);
                    clearAll();
                  }}
                >
                  <span className={s.count}>+{overflow}</span>
                  more in Activity
                </button>
              )}
              {items.length > 1 && (
                <button type="button" className={s.pill} onClick={clearAll}>
                  Clear all
                </button>
              )}
            </div>
          )}
          {items.map((t) => (
            <ToastCard
              key={t.id}
              toast={t}
              dark={dark}
              seconds={seconds}
              paused={hover}
              showClose={hoverId === t.id}
              onHover={() => setHoverId(t.id)}
              onExpire={() => remove(t.id)}
              onDismiss={() => remove(t.id)}
              onOpen={() => openInApp(t)}
              onOpenMail={() => openMail(t)}
            />
          ))}
        </div>
      )}
    </FluentProvider>
  );
}

function ToastCard({
  toast: t,
  dark,
  seconds,
  paused,
  showClose,
  onHover,
  onExpire,
  onDismiss,
  onOpen,
  onOpenMail,
}: {
  toast: Item;
  dark: boolean;
  seconds: number;
  paused: boolean;
  showClose: boolean;
  onHover: () => void;
  onExpire: () => void;
  onDismiss: () => void;
  onOpen: () => void;
  onOpenMail: () => void;
}) {
  const s = useStyles();
  const slug = t.label ?? (t.kind === "info" ? "fyi" : "applied");
  const c = labelColor(slug, dark);
  const kindName = t.kind === "info" ? "Flexis" : labelDisplayName(slug, t.labelName);
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <div
      className={mergeClasses(s.card, t.leaving && s.leaving)}
      onMouseEnter={onHover}
      onClick={onOpen}
      role="article"
      aria-label={`${kindName}: ${t.title}. ${t.body}`}
    >
      <span className={s.icon} style={{ backgroundColor: c.bg, color: c.fg }}>
        {t.kind === "info" ? <Info20Regular /> : t.kind === "test" ? <Alert20Regular /> : <LabelIcon slug={slug} />}
        <span className={s.badgeMark}>
          <BrandMark size={16} />
        </span>
      </span>
      <div className={s.body}>
        <div className={s.over}>
          {t.kind !== "info" && (
            <span className={s.kind} style={{ color: c.fg }}>
              {kindName}
            </span>
          )}
          <span className={s.app}>{t.kind === "info" ? "Flexis Desktop" : "· Flexis"}</span>
          <span className={s.time}>{relativeTime(new Date(t.at).toISOString())}</span>
        </div>
        <span className={s.title}>{t.title}</span>
        <span className={s.text}>{t.body}</span>
        {t.detail && <span className={s.detail}>{t.kind === "mail" ? `To ${t.detail}` : t.detail}</span>}
        <div className={s.actions} onClick={stop}>
          {t.kind === "mail" && t.openUrl ? (
            <Button size="small" appearance="primary" icon={<Open16Regular />} onClick={onOpenMail}>
              Open mail
            </Button>
          ) : (
            <Button size="small" appearance="primary" onClick={onOpen}>
              Open Flexis
            </Button>
          )}
          <Button size="small" appearance="secondary" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      </div>
      <Button
          aria-label="Dismiss"
          title="Dismiss"
          className={mergeClasses(s.close, showClose && s.closeShown)}
          appearance="subtle"
          size="small"
          icon={<Dismiss16Regular />}
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
        />
      {seconds > 0 && !t.leaving && (
        <span
          className={mergeClasses(s.progress, paused && s.paused)}
          style={{ animationDuration: `${seconds}s`, ["--fx-timer-duration" as string]: `${seconds}s` }}
          data-fx-timer
          onAnimationEnd={onExpire}
        />
      )}
    </div>
  );
}
