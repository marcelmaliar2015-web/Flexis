import Box from "@mui/material/Box";
import Popover from "@mui/material/Popover";
import Switch from "@mui/material/Switch";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MonitorSmartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { NotificationPanel } from "@/app/layout/notifications/NotificationPanel";
import {
  dismissNotifications,
  getNotifications,
  markNotificationsRead,
  notificationsQueryKey,
  setNotificationPreferences,
  type AppNotification,
  type NotificationBoard,
  type NotificationCategory,
  type NotificationRef,
} from "@/shared/api/notifications";
import { kindColor, kindIcon } from "@/shared/notifications/notificationKinds";
import { pushToast, type ToastKind } from "@/shared/notifications/toastStore";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { NotificationBellButton } from "@/ui/shell/TopBar";

const desktopAlertsKey = "flexis.notifications.desktop";
const seenForDesktopKey = "flexis.notifications.desktopSeen";
const toastKinds = new Set<string>(["interviews", "mail", "ai", "jobright", "automation", "resume", "integrations", "sheets"]);

function refOf(item: AppNotification): NotificationRef {
  return { key: item.key, fingerprint: item.fingerprint };
}

function versionOf(item: AppNotification): string {
  return `${item.key}|${item.fingerprint}`;
}

function desktopAlertsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

type SettingsViewProps = {
  categories: NotificationCategory[];
  pending: boolean;
  onToggleMute: (id: string, muted: boolean) => void;
  desktop: boolean;
  onToggleDesktop: (on: boolean) => void;
};

function SettingRow({ title, description, checked, disabled, onChange, icon }: { title: string; description: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void; icon: React.ReactNode }) {
  const id = `nf-setting-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <Box component="li" sx={{ display: "flex", alignItems: "flex-start", gap: 1.5, px: 2, py: 1.25, "& + &": { borderTop: (theme) => `1px solid ${theme.palette.divider}` } }}>
      {icon}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box component="label" htmlFor={id} sx={{ display: "block", fontSize: 13.5, fontWeight: 600, lineHeight: "19px", cursor: disabled ? "default" : "pointer" }}>
          {title}
        </Box>
        <Box sx={{ fontSize: 12.5, lineHeight: "17px", color: "text.secondary" }}>{description}</Box>
      </Box>
      <Switch id={id} size="small" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} sx={{ mt: "1px" }} />
    </Box>
  );
}

export function NotificationSettingsView({ categories, pending, onToggleMute, desktop, onToggleDesktop }: SettingsViewProps) {
  const theme = useTheme();
  const tile = (category: string) => {
    const Icon = kindIcon(category);
    const color = kindColor(category, "info", theme.palette.mode);
    return (
      <Box sx={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", color, bgcolor: `${color}1f` }}>
        <Icon size={14} />
      </Box>
    );
  };
  return (
    <Box>
      <Box sx={{ px: 2, pt: 1.5, pb: 0.5, fontSize: 12.5, lineHeight: "18px", color: "text.secondary" }}>
        Muted kinds stay off the bell, except problems that stop Flexis from working (shown in red).
      </Box>
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
        {categories.map((category) => (
          <SettingRow
            key={category.id}
            icon={tile(category.id)}
            title={category.label}
            description={category.description}
            checked={!category.muted}
            disabled={pending}
            onChange={(checked) => onToggleMute(category.id, !checked)}
          />
        ))}
      </Box>
      <Box sx={{ px: 2, pt: 1.5, pb: 0.5, fontSize: 11, fontWeight: 650, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary", borderTop: `1px solid ${theme.palette.divider}` }}>
        This browser
      </Box>
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
        <SettingRow
          icon={
            <Box sx={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", color: "text.secondary", bgcolor: theme.palette.surface.subtle }}>
              <MonitorSmartphone size={14} />
            </Box>
          }
          title="Desktop alerts"
          description={
            desktopAlertsSupported()
              ? "Pop up a system notification in this browser for new items that need you, while Flexis is open."
              : "This browser does not support system notifications."
          }
          checked={desktop}
          disabled={!desktopAlertsSupported()}
          onChange={onToggleDesktop}
        />
      </Box>
    </Box>
  );
}

/**
 * The bell in the top bar: things to do or know across Flexis (interviews, mail, AI limits, failed runs,
 * connections). Separate from "Issues", the technical error log of this tab. Polls every minute; new items that
 * arrive while Flexis is open also show as a toast (and as a desktop alert when enabled).
 */
export function NotificationBell() {
  const timeZone = useTimeZone();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [desktop, setDesktop] = useState(() => desktopAlertsSupported() && localStorage.getItem(desktopAlertsKey) === "on");
  const [now, setNow] = useState(() => Date.now());
  const seenForToast = useRef<Set<string> | null>(null);
  const open = Boolean(anchor);

  const query = useQuery({
    queryKey: notificationsQueryKey,
    queryFn: getNotifications,
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
  });
  const board = query.data;

  useEffect(() => {
    if (open) {
      setNow(Date.now());
    }
  }, [open, board]);

  const setBoard = (update: (current: NotificationBoard) => NotificationBoard) => {
    queryClient.setQueryData<NotificationBoard>(notificationsQueryKey, (current) => (current ? update(current) : current));
  };

  const readMutation = useMutation({
    mutationFn: markNotificationsRead,
    onMutate: (items) => {
      const keys = items ? new Set(items.map((item) => item.key)) : null;
      setBoard((current) => {
        const next = current.items.map((item) => (keys === null || keys.has(item.key) ? { ...item, read: true } : item));
        return { ...current, items: next, unread: next.filter((item) => !item.read).length };
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationsQueryKey }),
  });

  const dismissMutation = useMutation({
    mutationFn: dismissNotifications,
    onMutate: (items) => {
      const keys = items ? new Set(items.map((item) => item.key)) : null;
      setBoard((current) => {
        const next = current.items.filter((item) => keys !== null && !keys.has(item.key));
        return { ...current, items: next, unread: next.filter((item) => !item.read).length };
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationsQueryKey }),
  });

  const preferencesMutation = useMutation({
    mutationFn: setNotificationPreferences,
    onSuccess: (next) => queryClient.setQueryData(notificationsQueryKey, next),
  });

  const openItem = (item: AppNotification) => {
    if (!item.read) {
      readMutation.mutate([refOf(item)]);
    }
    if (item.link) {
      setAnchor(null);
      navigate(item.link);
    }
  };

  const openItemRef = useRef(openItem);
  openItemRef.current = openItem;

  // In-app toasts for items that arrive while Flexis is open (never for what was already there on load).
  useEffect(() => {
    if (!board) {
      return;
    }
    const live = board.items.map(versionOf);
    if (seenForToast.current === null) {
      seenForToast.current = new Set(live);
      return;
    }
    const seen = seenForToast.current;
    const fresh = board.items.filter((item) => !item.read && !seen.has(versionOf(item)));
    seenForToast.current = new Set([...seen, ...live]);
    if (open) {
      return;
    }
    for (const item of fresh.slice(0, 3)) {
      pushToast({
        id: `notification-${item.key}`,
        tone: item.severity === "critical" ? "error" : item.severity === "warning" ? "warning" : item.severity === "success" ? "success" : "info",
        kind: (toastKinds.has(item.category) ? item.category : "generic") as ToastKind,
        title: item.title,
        message: item.detail || undefined,
        autoHideMs: item.severity === "critical" ? null : 8_000,
        action: item.link ? { label: item.action || "Open", onClick: () => openItemRef.current(item) } : undefined,
      });
    }
  }, [board, open]);

  // Desktop alerts: once per notification version, only for things that need the user.
  useEffect(() => {
    if (!board || !desktop || !desktopAlertsSupported() || Notification.permission !== "granted") {
      return;
    }
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(seenForDesktopKey) ?? "[]") as string[];
    } catch {
      seen = [];
    }
    const seenSet = new Set(seen);
    const fresh = board.items.filter(
      (item) => !item.read && (item.severity === "critical" || item.severity === "warning") && !seenSet.has(versionOf(item)),
    );
    for (const item of fresh.slice(0, 3)) {
      const alert = new Notification(item.title, { body: item.detail, tag: item.key });
      alert.onclick = () => {
        window.focus();
        if (item.link) {
          navigate(item.link);
        }
      };
    }
    localStorage.setItem(seenForDesktopKey, JSON.stringify(board.items.map(versionOf)));
  }, [board, desktop, navigate]);

  const toggleDesktop = async (on: boolean) => {
    if (!desktopAlertsSupported()) {
      return;
    }
    if (on && Notification.permission !== "granted") {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setDesktop(false);
        localStorage.setItem(desktopAlertsKey, "off");
        return;
      }
    }
    if (on && board) {
      // Only alert for what arrives from now on.
      localStorage.setItem(seenForDesktopKey, JSON.stringify(board.items.map(versionOf)));
    }
    setDesktop(on);
    localStorage.setItem(desktopAlertsKey, on ? "on" : "off");
  };

  const toggleMute = (id: string, muted: boolean) => {
    const current = (board?.categories ?? []).filter((category) => category.muted).map((category) => category.id);
    const next = muted ? [...new Set([...current, id])] : current.filter((value) => value !== id);
    preferencesMutation.mutate(next);
  };

  const unread = board?.unread ?? 0;
  const urgent = (board?.items ?? []).some((item) => !item.read && item.severity === "critical");

  return (
    <>
      <NotificationBellButton count={unread} tone={urgent ? "error" : "primary"} expanded={open} onClick={(event) => setAnchor(event.currentTarget)} />
      <Popover
        open={open}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-labelledby": "notifications-title",
            sx: {
              mt: 1,
              width: 400,
              maxWidth: "calc(100vw - 24px)",
              maxHeight: "min(620px, calc(100dvh - 88px))",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              borderRadius: "14px",
            },
          } as object,
        }}
      >
        <NotificationPanel
          board={board}
          loading={query.isPending}
          error={query.isError}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
          timeZone={timeZone}
          now={now}
          onOpen={openItem}
          onMarkRead={(item) => readMutation.mutate([refOf(item)])}
          onMarkAllRead={() => readMutation.mutate(null)}
          markAllPending={readMutation.isPending}
          onDismiss={(item) => dismissMutation.mutate([refOf(item)])}
          settings={
            <NotificationSettingsView
              categories={board?.categories ?? []}
              pending={preferencesMutation.isPending}
              onToggleMute={toggleMute}
              desktop={desktop}
              onToggleDesktop={(on) => void toggleDesktop(on)}
            />
          }
        />
      </Popover>
    </>
  );
}
