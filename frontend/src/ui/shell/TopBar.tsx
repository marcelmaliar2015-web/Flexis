import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { Bell, Menu as MenuIcon, Search } from "lucide-react";
import { motion, useAnimationControls, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { cssTransition } from "@/ui/motion";
import { layout } from "@/ui/theme/tokens";
import { Breadcrumbs } from "@/ui/shell/Breadcrumbs";
import { UserMenuButton, type UserMenuProps } from "@/ui/shell/UserMenu";
import type { ShellBreadcrumb } from "@/ui/shell/types";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** "Search jobs, companies, IDs… ⌘K": opens the assistant panel on the Search tab. */
export function SearchTrigger({ onOpen, placeholder = "Search jobs, companies, IDs…", compact = false }: { onOpen: () => void; placeholder?: string; compact?: boolean }) {
  const theme = useTheme();
  if (compact) {
    return (
      <Tooltip title={`Search (${isMac ? "⌘" : "Ctrl+"}K)`}>
        <IconButton onClick={onOpen} aria-label="Search">
          <Search size={18} />
        </IconButton>
      </Tooltip>
    );
  }
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label="Search"
      aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
      sx={{
        width: { md: 260, lg: 320 },
        height: 36,
        px: "10px",
        gap: "8px",
        justifyContent: "flex-start",
        borderRadius: "9px",
        color: "text.secondary",
        fontSize: 13.5,
        bgcolor: theme.palette.surface.subtle,
        border: `1px solid ${theme.palette.divider}`,
        transition: cssTransition("instant", "background-color", "border-color"),
        "&:hover": { bgcolor: theme.palette.background.paper, borderColor: theme.palette.surface.strongDivider },
      }}
    >
      <Search size={16} aria-hidden />
      <Box component="span" sx={{ flex: 1, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {placeholder}
      </Box>
      <Box
        component="kbd"
        sx={{
          fontFamily: "inherit",
          fontSize: 11,
          fontWeight: 600,
          px: "6px",
          height: 20,
          display: "inline-grid",
          placeItems: "center",
          borderRadius: "5px",
          color: "text.secondary",
          bgcolor: theme.palette.background.paper,
          border: `1px solid ${theme.palette.divider}`,
          boxShadow: `0 1px 0 ${theme.palette.divider}`,
        }}
      >
        {isMac ? "⌘K" : "Ctrl K"}
      </Box>
    </ButtonBase>
  );
}

/** Bell with count badge: one 300 ms wiggle when the count goes up, badge pops on change. Never loops. */
export function NotificationBellButton({
  count = 0,
  onClick,
  label = "Notifications",
  tone = "error",
  expanded,
}: {
  count?: number;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  label?: string;
  /** Badge color: "error" for something urgent, "primary" otherwise. */
  tone?: "error" | "primary";
  /** Popover open state (aria-expanded + pressed look). */
  expanded?: boolean;
}) {
  const theme = useTheme();
  const controls = useAnimationControls();
  const reduced = useReducedMotion() ?? false;
  const previous = useRef(count);
  useEffect(() => {
    if (count > previous.current && !reduced) {
      void controls.start({ rotate: [0, 14, -12, 8, -4, 0], transition: { duration: 0.3, ease: "easeInOut" } });
    }
    previous.current = count;
  }, [count, controls, reduced]);

  return (
    <Tooltip title={label}>
      <IconButton
        onClick={onClick}
        aria-label={count > 0 ? `${label}, ${count} unread` : label}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        sx={expanded ? { bgcolor: theme.palette.surface.subtle, color: theme.palette.text.primary } : undefined}
      >
        <Badge
          color={tone}
          invisible={count <= 0}
          badgeContent={
            <motion.span key={count} initial={reduced ? false : { scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 18 }} style={{ display: "inline-block" }}>
              {count > 99 ? "99+" : count}
            </motion.span>
          }
          overlap="circular"
          sx={{
            "& .MuiBadge-badge": {
              top: 3,
              right: 3,
              height: 16,
              minWidth: 16,
              px: "4px",
              fontSize: 10,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              boxShadow: `0 0 0 2px ${theme.palette.background.default}`,
            },
          }}
        >
          <motion.span animate={controls} style={{ display: "grid", transformOrigin: "50% 10%" }}>
            <Bell size={18} />
          </motion.span>
        </Badge>
      </IconButton>
    </Tooltip>
  );
}

export type TopBarProps = {
  breadcrumbs: ShellBreadcrumb[];
  /** Page scrolled: hairline border + stronger blur. */
  scrolled?: boolean;
  onOpenSearch?: () => void;
  searchPlaceholder?: string;
  /** Right cluster slot before the bell (sync status, clock …): 36 px icon buttons with tooltips. */
  actions?: ReactNode;
  /** Replace the default bell (e.g. the existing NotificationBell with its own popover). */
  notifications?: ReactNode;
  notificationCount?: number;
  onOpenNotifications?: (event: React.MouseEvent<HTMLElement>) => void;
  user?: UserMenuProps;
  /** Narrow screens: show the menu button that opens the sidebar drawer. */
  onOpenNav?: () => void;
  narrow?: boolean;
  /** Slot rendered at the bottom edge (TopProgress). */
  progress?: ReactNode;
};

/** 56 px sticky top bar: translucent background + blur, breadcrumb left, search and actions right. */
export function TopBar({
  breadcrumbs,
  scrolled = false,
  onOpenSearch,
  searchPlaceholder,
  actions,
  notifications,
  notificationCount,
  onOpenNotifications,
  user,
  onOpenNav,
  narrow = false,
  progress,
}: TopBarProps) {
  const theme = useTheme();
  return (
    <Box
      component="header"
      sx={{
        position: "relative",
        height: layout.topBarHeight,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: { xs: 2, md: 4 },
        backgroundColor: alpha(theme.palette.background.default, scrolled ? 0.8 : 0.92),
        backdropFilter: scrolled ? "saturate(1.6) blur(12px)" : "none",
        WebkitBackdropFilter: scrolled ? "saturate(1.6) blur(12px)" : "none",
        borderBottom: `1px solid ${scrolled ? theme.palette.divider : "transparent"}`,
        transition: cssTransition("fast", "border-color", "background-color", "backdrop-filter"),
      }}
    >
      {narrow && onOpenNav ? (
        <IconButton onClick={onOpenNav} aria-label="Open navigation" sx={{ ml: -1 }}>
          <MenuIcon size={19} />
        </IconButton>
      ) : null}
      <Box sx={{ flex: 1, minWidth: 0, display: "flex" }}>
        <Breadcrumbs items={breadcrumbs} />
      </Box>
      {onOpenSearch ? <SearchTrigger onOpen={onOpenSearch} placeholder={searchPlaceholder} compact={narrow} /> : null}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, ml: { xs: 0, md: 1 } }}>
        {actions}
        {notifications ?? (onOpenNotifications || notificationCount !== undefined ? <NotificationBellButton count={notificationCount} onClick={onOpenNotifications} /> : null)}
        {user ? <UserMenuButton {...user} /> : null}
      </Box>
      {progress}
    </Box>
  );
}
