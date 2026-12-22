import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, styled, useTheme, type Theme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  dismissNotifications,
  getNotifications,
  markNotificationsRead,
  notificationsQueryKey,
  setNotificationPreferences,
  type AppNotification,
  type NotificationBoard,
  type NotificationRef,
  type NotificationSeverity,
} from "@/shared/api/notifications";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";

const desktopAlertsKey = "flexis.notifications.desktop";
const seenForDesktopKey = "flexis.notifications.desktopSeen";

const Trigger = styled(IconButton)(({ theme }) => ({
  width: 38,
  height: 38,
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  color: theme.palette.text.primary,
  "&:hover": {
    backgroundColor: theme.palette.action.hover,
    borderColor: theme.palette.primary.light,
  },
}));

const Row = styled(Box, { shouldForwardProp: (prop) => prop !== "unread" })<{ unread: boolean }>(
  ({ theme, unread }) => ({
    display: "flex",
    gap: theme.spacing(1.25),
    padding: theme.spacing(1.25, 2),
    borderBottom: `1px solid ${theme.palette.divider}`,
    backgroundColor: unread ? alpha(theme.palette.primary.main, 0.045) : "transparent",
    "&:hover .notification-dismiss": { opacity: 1 },
  }),
);

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 9.5a6 6 0 1 1 12 0c0 3.6.9 5.6 1.8 6.7.3.4 0 .8-.4.8H4.6c-.5 0-.7-.4-.4-.8.9-1.1 1.8-3.1 1.8-6.7Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M9.8 20a2.3 2.3 0 0 0 4.4 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function severityColor(severity: NotificationSeverity, theme: Theme): string {
  switch (severity) {
    case "critical":
      return theme.palette.error.main;
    case "warning":
      return theme.palette.warning.main;
    case "success":
      return theme.palette.success.main;
    default:
      return theme.palette.info.main;
  }
}

const severityLabel: Record<NotificationSeverity, string> = {
  critical: "Needs fixing",
  warning: "Needs attention",
  info: "For your information",
  success: "Done",
};

function relativeTime(value: string, now: number): string {
  const diff = new Date(value).getTime() - now;
  const minutes = Math.round(Math.abs(diff) / 60000);
  const future = diff > 0;
  if (minutes < 1) {
    return "just now";
  }
  const text =
    minutes < 60
      ? `${minutes} min`
      : minutes < 60 * 24
        ? `${Math.round(minutes / 60)} h`
        : `${Math.round(minutes / 1440)} d`;
  return future ? `in ${text}` : `${text} ago`;
}

function refOf(item: AppNotification): NotificationRef {
  return { key: item.key, fingerprint: item.fingerprint };
}

function desktopAlertsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/**
 * The bell in the header: things to do or know across Flexis (interviews, mail, AI limits, failed runs,
 * connections). Separate from "Issues", which is the technical error log of this browser tab.
 */
export function NotificationBell() {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const anchor = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"unread" | "all">("unread");
  const [showSettings, setShowSettings] = useState(false);
  const [desktop, setDesktop] = useState(
    () => desktopAlertsSupported() && localStorage.getItem(desktopAlertsKey) === "on",
  );
  const [now, setNow] = useState(() => Date.now());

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
      (item) =>
        !item.read &&
        (item.severity === "critical" || item.severity === "warning") &&
        !seenSet.has(`${item.key}|${item.fingerprint}`),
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
    const live = board.items.map((item) => `${item.key}|${item.fingerprint}`);
    localStorage.setItem(seenForDesktopKey, JSON.stringify(live));
  }, [board, desktop, navigate]);

  const setBoard = (update: (current: NotificationBoard) => NotificationBoard) => {
    queryClient.setQueryData<NotificationBoard>(notificationsQueryKey, (current) =>
      current ? update(current) : current,
    );
  };

  const readMutation = useMutation({
    mutationFn: markNotificationsRead,
    onMutate: (items) => {
      const keys = items ? new Set(items.map((item) => item.key)) : null;
      setBoard((current) => {
        const next = current.items.map((item) =>
          keys === null || keys.has(item.key) ? { ...item, read: true } : item,
        );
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

  const items = useMemo(() => {
    const all = board?.items ?? [];
    return view === "unread" ? all.filter((item) => !item.read) : all;
  }, [board, view]);
  const unread = board?.unread ?? 0;
  const urgent = (board?.items ?? []).some((item) => !item.read && item.severity === "critical");
  const categoryLabel = useMemo(
    () => new Map((board?.categories ?? []).map((category) => [category.id, category.label])),
    [board],
  );

  const openItem = (item: AppNotification) => {
    if (!item.read) {
      readMutation.mutate([refOf(item)]);
    }
    if (item.link) {
      setOpen(false);
      navigate(item.link);
    }
  };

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
      localStorage.setItem(
        seenForDesktopKey,
        JSON.stringify(board.items.map((item) => `${item.key}|${item.fingerprint}`)),
      );
    }
    setDesktop(on);
    localStorage.setItem(desktopAlertsKey, on ? "on" : "off");
  };

  const toggleMute = (id: string, muted: boolean) => {
    const current = (board?.categories ?? []).filter((category) => category.muted).map((category) => category.id);
    const next = muted ? [...new Set([...current, id])] : current.filter((value) => value !== id);
    preferencesMutation.mutate(next);
  };

  const triggerLabel =
    unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <>
      <Tooltip title="Notifications">
        <Badge
          color={urgent ? "error" : "primary"}
          badgeContent={unread}
          max={99}
          overlap="circular"
        >
          <Trigger ref={anchor} aria-label={triggerLabel} onClick={() => setOpen(true)}>
            <BellIcon />
          </Trigger>
        </Badge>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchor.current}
        onClose={() => {
          setOpen(false);
          setShowSettings(false);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            sx: {
              mt: 1,
              width: 420,
              maxWidth: "calc(100vw - 24px)",
              maxHeight: "min(640px, calc(100dvh - 96px))",
              display: "flex",
              flexDirection: "column",
            },
          },
        }}
      >
        <Stack spacing={1.25} sx={{ px: 2, pt: 1.75, pb: 1.25, borderBottom: 1, borderColor: "divider" }}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
              Notifications
            </Typography>
            <Stack direction="row" spacing={0.5}>
              <Button
                size="small"
                variant="text"
                disabled={unread === 0 || readMutation.isPending}
                onClick={() => readMutation.mutate(null)}
              >
                Mark all read
              </Button>
              <Button size="small" variant="text" onClick={() => setShowSettings((value) => !value)}>
                {showSettings ? "Back" : "Settings"}
              </Button>
            </Stack>
          </Stack>
          {showSettings ? null : (
            <ToggleButtonGroup
              size="small"
              exclusive
              value={view}
              onChange={(_event, value: "unread" | "all" | null) => {
                if (value) {
                  setView(value);
                }
              }}
            >
              <ToggleButton value="unread">Unread {unread > 0 ? `(${unread})` : ""}</ToggleButton>
              <ToggleButton value="all">All {board ? `(${board.items.length})` : ""}</ToggleButton>
            </ToggleButtonGroup>
          )}
        </Stack>

        <Box sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
          {showSettings ? (
            <Stack spacing={1.5} sx={{ p: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Muted kinds stay off the bell, except problems that stop Flexis from working (shown in red).
              </Typography>
              {(board?.categories ?? []).map((category) => (
                <FormControlLabel
                  key={category.id}
                  sx={{ alignItems: "flex-start", m: 0, gap: 1 }}
                  control={
                    <Switch
                      size="small"
                      checked={!category.muted}
                      disabled={preferencesMutation.isPending}
                      onChange={(event) => toggleMute(category.id, !event.target.checked)}
                    />
                  }
                  label={
                    <Stack spacing={0.25}>
                      <Typography variant="body2">{category.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {category.description}
                      </Typography>
                    </Stack>
                  }
                />
              ))}
              <Divider />
              <FormControlLabel
                sx={{ alignItems: "flex-start", m: 0, gap: 1 }}
                control={
                  <Switch
                    size="small"
                    checked={desktop}
                    disabled={!desktopAlertsSupported()}
                    onChange={(event) => void toggleDesktop(event.target.checked)}
                  />
                }
                label={
                  <Stack spacing={0.25}>
                    <Typography variant="body2">Desktop alerts</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {desktopAlertsSupported()
                        ? "Pop up a system notification in this browser for new items that need you, while Flexis is open."
                        : "This browser does not support system notifications."}
                    </Typography>
                  </Stack>
                }
              />
            </Stack>
          ) : query.isPending ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
              Loading…
            </Typography>
          ) : query.isError && !board ? (
            <Typography variant="body2" color="error" sx={{ p: 2 }}>
              Notifications could not be loaded. They are retried every minute.
            </Typography>
          ) : items.length === 0 ? (
            <Stack spacing={0.5} sx={{ p: 3, textAlign: "center" }}>
              <Typography variant="body2">
                {view === "unread" ? "You're all caught up." : "Nothing to report."}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Interview reminders, mail that needs action, AI limits and failed runs show up here.
              </Typography>
            </Stack>
          ) : (
            items.map((item) => (
              <Row key={item.key} unread={!item.read}>
                <Box
                  role="img"
                  aria-label={severityLabel[item.severity]}
                  title={severityLabel[item.severity]}
                  sx={{
                    width: 8,
                    height: 8,
                    mt: 0.85,
                    borderRadius: "50%",
                    flexShrink: 0,
                    backgroundColor: severityColor(item.severity, theme),
                    opacity: item.read ? 0.45 : 1,
                  }}
                />
                <Stack spacing={0.4} sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: item.read ? 400 : 600, overflowWrap: "anywhere" }}
                  >
                    {item.title}
                  </Typography>
                  {item.detail ? (
                    <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                      {item.detail}
                    </Typography>
                  ) : null}
                  <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      title={formatDateTime(item.at, timeZone)}
                    >
                      {categoryLabel.get(item.category) ?? item.category} · {relativeTime(item.at, now)}
                    </Typography>
                    {item.link ? (
                      <Button
                        size="small"
                        variant="text"
                        sx={{ minWidth: 0, px: 0.75, py: 0 }}
                        onClick={() => openItem(item)}
                      >
                        {item.action || "Open"}
                      </Button>
                    ) : null}
                    {!item.read ? (
                      <Button
                        size="small"
                        variant="text"
                        color="inherit"
                        sx={{ minWidth: 0, px: 0.75, py: 0, color: "text.secondary" }}
                        onClick={() => readMutation.mutate([refOf(item)])}
                      >
                        Mark read
                      </Button>
                    ) : null}
                  </Stack>
                </Stack>
                <Tooltip title="Dismiss — it comes back only if it changes">
                  <IconButton
                    className="notification-dismiss"
                    size="small"
                    aria-label={`Dismiss ${item.title}`}
                    onClick={() => dismissMutation.mutate([refOf(item)])}
                    sx={{ alignSelf: "flex-start", opacity: { xs: 1, md: 0.35 }, width: 26, height: 26 }}
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                      <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </IconButton>
                </Tooltip>
              </Row>
            ))
          )}
        </Box>

        {!showSettings && board && board.unavailable.length > 0 ? (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ px: 2, py: 1, borderTop: 1, borderColor: "divider" }}
          >
            Could not check: {board.unavailable.join(", ")}. Trying again in a minute.
          </Typography>
        ) : null}
      </Popover>
    </>
  );
}
