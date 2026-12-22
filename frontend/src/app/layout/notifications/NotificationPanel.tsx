import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { ArrowUpRight, BellOff, Check, CheckCheck, CloudOff, Inbox, Settings2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { groupNotifications, notificationGroupLabels, relativeTime } from "@/app/layout/notifications/notificationGroups";
import type { AppNotification, NotificationBoard } from "@/shared/api/notifications";
import { kindColor, kindIcon, toneLabel } from "@/shared/notifications/notificationKinds";
import { formatDateTime } from "@/shared/time/formatTime";
import { EmptyState } from "@/ui/page/EmptyState";
import { ErrorState } from "@/ui/page/ErrorState";
import { cssTransition, transition } from "@/ui/motion";

export type NotificationFilter = "all" | "unread" | `kind:${string}`;

export type NotificationPanelProps = {
  board: NotificationBoard | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  retrying?: boolean;
  timeZone: string;
  now: number;
  onOpen: (item: AppNotification) => void;
  onMarkRead: (item: AppNotification) => void;
  onMarkAllRead: () => void;
  markAllPending?: boolean;
  onDismiss: (item: AppNotification) => void;
  /** Settings view (mute kinds, desktop alerts). */
  settings: ReactNode;
  initialFilter?: NotificationFilter;
  initialShowSettings?: boolean;
};

function FilterPill({ selected, label, count, onClick, tone }: { selected: boolean; label: string; count?: number; onClick: () => void; tone?: string }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  return (
    <ButtonBase
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      sx={{
        flexShrink: 0,
        height: 28,
        px: "10px",
        gap: "6px",
        borderRadius: 99,
        fontSize: 12.5,
        fontWeight: selected ? 650 : 550,
        whiteSpace: "nowrap",
        color: selected ? (dark ? "#e0e7ff" : theme.palette.primary.dark) : "text.secondary",
        bgcolor: selected ? alpha(theme.palette.primary.main, dark ? 0.2 : 0.1) : "transparent",
        border: `1px solid ${selected ? alpha(theme.palette.primary.main, 0.3) : "transparent"}`,
        transition: cssTransition("instant", "background-color", "color", "border-color"),
        "&:hover": { bgcolor: selected ? undefined : theme.palette.surface.subtle, color: "text.primary" },
        "&.Mui-focusVisible": { boxShadow: `0 0 0 2px ${theme.palette.surface.focusRing}` },
      }}
    >
      {tone ? <Box component="span" sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: tone }} /> : null}
      {label}
      {count !== undefined && count > 0 ? (
        <Box component="span" sx={{ fontSize: 11, fontWeight: 700, fontVariantNumeric: "tabular-nums", opacity: selected ? 1 : 0.75 }}>
          {count}
        </Box>
      ) : null}
    </ButtonBase>
  );
}

function RowSkeleton() {
  return (
    <Box sx={{ display: "flex", gap: 1.5, px: 2, py: 1.5 }}>
      <Skeleton variant="rounded" width={34} height={34} sx={{ borderRadius: "50%", flexShrink: 0 }} />
      <Box sx={{ flex: 1 }}>
        <Skeleton variant="text" width="62%" height={18} />
        <Skeleton variant="text" width="88%" height={16} />
        <Skeleton variant="text" width="30%" height={14} />
      </Box>
    </Box>
  );
}

type RowProps = {
  item: AppNotification;
  categoryLabel: string;
  now: number;
  timeZone: string;
  expanded: boolean;
  onActivate: () => void;
  onMarkRead: () => void;
  onDismiss: () => void;
  onOpen: () => void;
  index: number;
};

function NotificationRow({ item, categoryLabel, now, timeZone, expanded, onActivate, onMarkRead, onDismiss, onOpen, index }: RowProps) {
  const theme = useTheme();
  const reduced = useReducedMotion() ?? false;
  const mode = theme.palette.mode;
  const dark = mode === "dark";
  const color = kindColor(item.category, item.severity, mode);
  const Icon = kindIcon(item.category);
  const unread = !item.read;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onDismiss();
    } else if ((event.key === "r" || event.key === "R") && unread) {
      event.preventDefault();
      onMarkRead();
    }
  };

  return (
    <motion.li
      layout={reduced ? false : "position"}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0, transition: { ...transition.base, delay: reduced ? 0 : Math.min(index, 7) * 0.03 } }}
      exit={{ opacity: 0, height: 0, transition: transition.exitBase }}
      style={{ listStyle: "none", position: "relative", overflow: "hidden" }}
    >
      <Box
        sx={{
          position: "relative",
          "&:hover .nf-actions, &:focus-within .nf-actions": { opacity: 1, pointerEvents: "auto" },
          "&:hover .nf-time, &:focus-within .nf-time": { opacity: 0 },
          "@media (hover: none)": { "& .nf-actions": { opacity: 1, pointerEvents: "auto" }, "& .nf-time": { opacity: 0 } },
        }}
      >
        <ButtonBase
          data-notification-row
          onClick={onActivate}
          onKeyDown={onKeyDown}
          aria-expanded={item.link ? undefined : expanded}
          aria-label={`${unread ? "Unread. " : ""}${toneLabel[item.severity]}. ${item.title}. ${item.detail}`}
          sx={{
            width: "100%",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "flex-start",
            gap: 1.5,
            px: 2,
            py: 1.375,
            textAlign: "left",
            bgcolor: unread ? alpha(theme.palette.primary.main, dark ? 0.07 : 0.035) : "transparent",
            transition: cssTransition("instant", "background-color"),
            "&:hover": { bgcolor: theme.palette.surface.subtle },
            "&.Mui-focusVisible": { bgcolor: theme.palette.surface.subtle, boxShadow: `inset 3px 0 0 ${theme.palette.primary.main}` },
          }}
        >
          <Box sx={{ position: "relative", flexShrink: 0 }}>
            <Box aria-hidden sx={{ width: 34, height: 34, borderRadius: "50%", display: "grid", placeItems: "center", color, bgcolor: alpha(color, dark ? 0.18 : 0.1), opacity: unread ? 1 : 0.7 }}>
              <Icon size={16} strokeWidth={2} />
            </Box>
            {item.severity === "critical" || item.severity === "warning" ? (
              <Box
                component="span"
                title={toneLabel[item.severity]}
                sx={{ position: "absolute", right: -2, bottom: -2, width: 11, height: 11, borderRadius: "50%", bgcolor: color, boxShadow: `0 0 0 2px ${theme.palette.background.paper}` }}
              />
            ) : null}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: "19px", fontWeight: unread ? 650 : 500, color: unread ? "text.primary" : "text.secondary", overflowWrap: "anywhere" }}>
                {item.title}
              </Box>
              <Box
                className="nf-time"
                component="span"
                title={formatDateTime(item.at, timeZone)}
                sx={{ flexShrink: 0, fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums", transition: cssTransition("fast", "opacity"), display: "inline-flex", alignItems: "center", gap: 0.75 }}
              >
                {relativeTime(item.at, now)}
                {unread ? <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "primary.main" }} /> : null}
              </Box>
            </Box>
            {item.detail ? (
              <Box
                sx={{
                  mt: "2px",
                  fontSize: 13,
                  lineHeight: "18px",
                  color: "text.secondary",
                  ...(expanded ? { whiteSpace: "normal", overflowWrap: "anywhere" } : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }),
                }}
              >
                {item.detail}
              </Box>
            ) : null}
            <Box sx={{ mt: "4px", display: "flex", alignItems: "center", gap: 0.75, fontSize: 11.5, fontWeight: 550, color: "text.secondary" }}>
              <span>{categoryLabel}</span>
              {item.link && item.action ? (
                <>
                  <Box component="span" aria-hidden sx={{ opacity: 0.5 }}>
                    ·
                  </Box>
                  <Box component="span" sx={{ color: "primary.main", fontWeight: 650, display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                    {item.action}
                    <ArrowUpRight size={12} />
                  </Box>
                </>
              ) : null}
            </Box>
          </Box>
        </ButtonBase>
        <Box
          className="nf-actions"
          sx={{
            position: "absolute",
            top: 8,
            right: 10,
            display: "flex",
            gap: "2px",
            p: "2px",
            borderRadius: "8px",
            bgcolor: theme.palette.background.paper,
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: "0 4px 12px -6px rgba(15,18,34,.25)",
            opacity: 0,
            pointerEvents: "none",
            transition: cssTransition("fast", "opacity"),
          }}
        >
          {unread ? (
            <Tooltip title="Mark as read (R)">
              <IconButton size="small" aria-label={`Mark ${item.title} as read`} onClick={onMarkRead} sx={{ width: 26, height: 26 }}>
                <Check size={14} />
              </IconButton>
            </Tooltip>
          ) : null}
          {item.link ? (
            <Tooltip title={item.action || "Open"}>
              <IconButton size="small" aria-label={`Open ${item.title}`} onClick={onOpen} sx={{ width: 26, height: 26 }}>
                <ArrowUpRight size={14} />
              </IconButton>
            </Tooltip>
          ) : null}
          <Tooltip title="Dismiss (Del). It comes back only if it changes">
            <IconButton size="small" aria-label={`Dismiss ${item.title}`} onClick={onDismiss} sx={{ width: 26, height: 26 }}>
              <X size={14} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </motion.li>
  );
}

/** Notification panel body: header, filters, grouped list, settings. Presentational (data comes in as props). */
export function NotificationPanel({
  board,
  loading,
  error,
  onRetry,
  retrying,
  timeZone,
  now,
  onOpen,
  onMarkRead,
  onMarkAllRead,
  markAllPending,
  onDismiss,
  settings,
  initialFilter = "all",
  initialShowSettings = false,
}: NotificationPanelProps) {
  const theme = useTheme();
  const [filter, setFilter] = useState<NotificationFilter>(initialFilter);
  const [showSettings, setShowSettings] = useState(initialShowSettings);
  const [expanded, setExpanded] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const all = board?.items ?? [];
  const unread = board?.unread ?? all.filter((item) => !item.read).length;
  const categoryLabel = useMemo(() => new Map((board?.categories ?? []).map((category) => [category.id, category.label])), [board]);
  const kinds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of all) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    return [...counts.entries()].map(([id, count]) => ({ id, count, label: categoryLabel.get(id) ?? id }));
  }, [all, categoryLabel]);
  const activeFilter = filter.startsWith("kind:") && !kinds.some((kind) => `kind:${kind.id}` === filter) ? "all" : filter;
  const items = useMemo(() => {
    if (activeFilter === "unread") return all.filter((item) => !item.read);
    if (activeFilter.startsWith("kind:")) {
      const id = activeFilter.slice(5);
      return all.filter((item) => item.category === id);
    }
    return all;
  }, [all, activeFilter]);
  const groups = useMemo(() => groupNotifications(items, now, timeZone), [items, now, timeZone]);

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-notification-row]") ?? []);
    if (rows.length === 0) return;
    event.preventDefault();
    const current = rows.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : event.key === "ArrowDown" ? Math.min(rows.length - 1, current + 1) : Math.max(0, current < 0 ? 0 : current - 1);
    rows[next]?.focus();
  };

  let rowIndex = 0;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
      <Box sx={{ px: 2, pt: 1.75, pb: showSettings ? 1.5 : 1.25, borderBottom: `1px solid ${theme.palette.divider}` }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Box component="h2" id="notifications-title" sx={{ m: 0, fontSize: 15, lineHeight: "22px", fontWeight: 650 }}>
            {showSettings ? "Notification settings" : "Notifications"}
          </Box>
          {!showSettings && unread > 0 ? (
            <Box component="span" sx={{ px: "7px", height: 20, display: "inline-grid", placeItems: "center", borderRadius: 99, fontSize: 11.5, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "primary.main", bgcolor: alpha(theme.palette.primary.main, 0.12) }}>
              {unread} new
            </Box>
          ) : null}
          <Box sx={{ flex: 1 }} />
          {showSettings ? (
            <Button size="small" variant="text" onClick={() => setShowSettings(false)}>
              Done
            </Button>
          ) : (
            <>
              <Button size="small" variant="text" startIcon={<CheckCheck size={15} />} disabled={unread === 0 || markAllPending} onClick={onMarkAllRead}>
                Mark all read
              </Button>
              <Tooltip title="Notification settings">
                <IconButton size="small" aria-label="Notification settings" onClick={() => setShowSettings(true)}>
                  <Settings2 size={16} />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
        {showSettings ? null : (
          <Box role="tablist" aria-label="Filter notifications" sx={{ mt: 1.25, mx: -0.5, px: 0.5, display: "flex", gap: 0.5, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, maskImage: kinds.length > 2 ? "linear-gradient(90deg, #000 calc(100% - 28px), transparent)" : "none", pr: kinds.length > 2 ? 3 : 0.5 }}>
            <FilterPill selected={activeFilter === "all"} label="All" count={all.length} onClick={() => setFilter("all")} />
            <FilterPill selected={activeFilter === "unread"} label="Unread" count={unread} onClick={() => setFilter("unread")} />
            {kinds.length > 1
              ? kinds.map((kind) => (
                  <FilterPill
                    key={kind.id}
                    selected={activeFilter === `kind:${kind.id}`}
                    label={kind.label}
                    count={kind.count}
                    tone={kindColor(kind.id, "info", theme.palette.mode)}
                    onClick={() => setFilter(`kind:${kind.id}`)}
                  />
                ))
              : null}
          </Box>
        )}
      </Box>

      <Box ref={listRef} onKeyDown={onListKeyDown} sx={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain" }}>
        {showSettings ? (
          settings
        ) : loading ? (
          <Box aria-busy="true" aria-label="Loading notifications" sx={{ py: 0.5 }}>
            <RowSkeleton />
            <RowSkeleton />
            <RowSkeleton />
            <RowSkeleton />
          </Box>
        ) : error && !board ? (
          <ErrorState compact title="Notifications could not be loaded" message="They are retried every minute." onRetry={onRetry} retrying={retrying} />
        ) : items.length === 0 ? (
          activeFilter === "all" || activeFilter === "unread" ? (
            <EmptyState
              compact
              icon={activeFilter === "unread" && all.length > 0 ? CheckCheck : Inbox}
              title={activeFilter === "unread" || all.length === 0 ? "You're all caught up" : "Nothing to report"}
              description="Interview reminders, mail that needs action, AI limits and failed runs show up here."
              action={
                activeFilter === "unread" && all.length > 0 ? (
                  <Button size="small" variant="outlined" onClick={() => setFilter("all")}>
                    Show all {all.length}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <EmptyState compact animated={false} icon={BellOff} title="Nothing here" description="No notifications of this kind right now." />
          )
        ) : (
          <Box role="list" aria-labelledby="notifications-title">
            {groups.map((group) => (
              <Box key={group.id} component="section" aria-label={notificationGroupLabels[group.id]}>
                <Box
                  sx={{
                    position: "sticky",
                    top: 0,
                    zIndex: 1,
                    px: 2,
                    py: 0.75,
                    fontSize: 11,
                    fontWeight: 650,
                    letterSpacing: "0.6px",
                    textTransform: "uppercase",
                    color: "text.secondary",
                    bgcolor: alpha(theme.palette.background.paper, 0.94),
                    backdropFilter: "blur(6px)",
                    borderBottom: `1px solid ${theme.palette.divider}`,
                  }}
                >
                  {notificationGroupLabels[group.id]}
                </Box>
                <Box component="ul" sx={{ m: 0, p: 0, "& > li + li": { borderTop: `1px solid ${theme.palette.divider}` } }}>
                  <AnimatePresence initial={false}>
                    {group.items.map((item) => (
                      <NotificationRow
                        key={item.key}
                        index={rowIndex++}
                        item={item}
                        categoryLabel={categoryLabel.get(item.category) ?? item.category}
                        now={now}
                        timeZone={timeZone}
                        expanded={expanded === item.key}
                        onActivate={() => {
                          if (item.link) {
                            onOpen(item);
                            return;
                          }
                          if (!item.read) onMarkRead(item);
                          setExpanded((current) => (current === item.key ? null : item.key));
                        }}
                        onOpen={() => onOpen(item)}
                        onMarkRead={() => onMarkRead(item)}
                        onDismiss={() => onDismiss(item)}
                      />
                    ))}
                  </AnimatePresence>
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Box>

      {!showSettings && board && board.unavailable.length > 0 ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, py: 1, borderTop: `1px solid ${theme.palette.divider}`, fontSize: 12, color: "text.secondary", bgcolor: theme.palette.surface.subtle }}>
          <CloudOff size={14} style={{ flexShrink: 0 }} />
          Could not check: {board.unavailable.join(", ")}. Trying again in a minute.
        </Box>
      ) : !showSettings && items.length > 0 ? (
        <Box sx={{ display: { xs: "none", md: "flex" }, gap: 1.5, px: 2, py: 0.875, borderTop: `1px solid ${theme.palette.divider}`, fontSize: 11.5, color: "text.secondary", bgcolor: theme.palette.surface.subtle }}>
          <span>↑↓ move</span>
          <span>Enter open</span>
          <span>R read</span>
          <span>Del dismiss</span>
        </Box>
      ) : null}
    </Box>
  );
}
