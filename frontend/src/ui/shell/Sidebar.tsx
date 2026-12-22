import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { useTheme } from "@mui/material/styles";
import { MonitorDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useCallback, useId, useState, type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { FlexisLogo, FlexisMark } from "@/ui/brand/FlexisLogo";
import { brandGradient } from "@/ui/theme/tokens";
import { cssTransition, transition } from "@/ui/motion";
import { layout } from "@/ui/theme/tokens";
import { GroupSwitcher, type GroupSwitcherProps } from "@/ui/shell/GroupSwitcher";
import { NavItem, isNavItemActive } from "@/ui/shell/NavItem";
import { UserRow, type UserMenuProps } from "@/ui/shell/UserMenu";
import type { ShellGroup, ShellNavItem, ShellNavSection } from "@/ui/shell/types";

const collapsedStorageKey = "flexis.sidebar.collapsed";

/** Collapsed state remembered in localStorage. */
export function usePersistentSidebarCollapsed(): [boolean, (next: boolean) => void] {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(collapsedStorageKey) === "1";
    } catch {
      return false;
    }
  });
  const update = useCallback((next: boolean) => {
    setCollapsed(next);
    try {
      localStorage.setItem(collapsedStorageKey, next ? "1" : "0");
    } catch {
      // Private mode: not remembered.
    }
  }, []);
  return [collapsed, update];
}

export type SidebarProps = {
  sections: ShellNavSection[];
  /** Settings, Help: pinned at the bottom above the user row. */
  footerItems?: ShellNavItem[];
  pathname: string;
  collapsed: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Hide the collapse control (mobile drawer). */
  collapsible?: boolean;
  homePath?: string;
  groups?: ShellGroup[];
  activeGroupId?: string | null;
  onSwitchGroup?: (groupId: string) => void;
  /** Extra group switcher options (Super Admin section, lazy loading). */
  groupSwitcherProps?: Pick<GroupSwitcherProps, "otherGroups" | "otherGroupsLabel" | "otherGroupsLoading" | "onOpen" | "alwaysShow" | "groupsLabel">;
  user?: UserMenuProps;
  /** The Desktop promo card for the expanded sidebar (e.g. existing <DesktopAppPromo />). */
  promo?: ReactNode;
  /** Collapsed-rail replacement for the promo; defaults to a compact gradient icon link. */
  promoRail?: ReactNode;
  /** Called after a nav link is clicked (closes the mobile drawer). */
  onNavigate?: () => void;
};

/** Compact gradient icon button that stands in for the Desktop card on the collapsed rail. */
export function DesktopRailButton({ to = "/settings?tab=devices", label = "Flexis Desktop" }: { to?: string; label?: string }) {
  return (
    <Tooltip title={label} placement="right">
      <ButtonBase
        component={RouterLink}
        to={to}
        aria-label={label}
        sx={{
          width: 40,
          height: 40,
          borderRadius: "11px",
          color: "#c7d2fe",
          background: `radial-gradient(90% 90% at 100% 0%, rgba(56,189,248,.45), transparent 60%), ${brandGradient}`,
          boxShadow: "0 8px 18px -10px rgba(49,46,129,.9), inset 0 1px 0 rgba(255,255,255,.14)",
          transition: cssTransition("fast", "transform", "box-shadow"),
          "&:hover": { transform: "translateY(-1px)", color: "#fff" },
        }}
      >
        <MonitorDown size={18} />
      </ButtonBase>
    </Tooltip>
  );
}

function SectionLabel({ label, collapsed }: { label: string; collapsed: boolean }) {
  const theme = useTheme();
  return (
    <Box sx={{ height: 28, display: "flex", alignItems: "flex-end", px: "10px", pb: "6px", position: "relative" }}>
      <AnimatePresence initial={false}>
        {collapsed ? (
          <motion.span
            key="rule"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: transition.fast }}
            exit={{ opacity: 0, transition: { duration: 0.06 } }}
            style={{ position: "absolute", left: 8, right: 8, bottom: 12, height: 1, background: theme.palette.divider }}
          />
        ) : (
          <motion.span
            key="label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { ...transition.fast, delay: 0.12 } }}
            exit={{ opacity: 0, transition: { duration: 0.06 } }}
            style={{
              fontSize: 11,
              lineHeight: "14px",
              fontWeight: 650,
              letterSpacing: "0.6px",
              textTransform: "uppercase",
              color: theme.palette.surface.tertiaryText,
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </Box>
  );
}

/**
 * Left navigation (264 px, collapsible to a 72 px icon rail). Presentational: all data comes in as props.
 * Width animates (emphasized); labels fade out first and in last; icons stay fixed.
 */
export function Sidebar({
  sections,
  footerItems = [],
  pathname,
  collapsed,
  onCollapsedChange,
  collapsible = true,
  homePath = "/dashboard",
  groups = [],
  activeGroupId = null,
  onSwitchGroup,
  groupSwitcherProps,
  user,
  promo,
  promoRail,
  onNavigate,
}: SidebarProps) {
  const theme = useTheme();
  const reduced = useReducedMotion() ?? false;
  const scope = useId();
  const [headerHover, setHeaderHover] = useState(false);
  const width = collapsed ? layout.sidebarCollapsedWidth : layout.sidebarWidth;
  const allItems = [...sections.flatMap((section) => section.items), ...footerItems];
  const activeId = allItems.find((item) => isNavItemActive(item, pathname))?.id ?? null;

  return (
    <motion.nav
      aria-label="Main"
      initial={false}
      animate={{ width }}
      transition={reduced ? { duration: 0 } : transition.emphasized}
      style={{
        width,
        flexShrink: 0,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: theme.palette.background.paper,
        borderRight: `1px solid ${theme.palette.divider}`,
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Header: logo + collapse */}
      <Box
        onMouseEnter={() => setHeaderHover(true)}
        onMouseLeave={() => setHeaderHover(false)}
        sx={{ height: layout.topBarHeight, flexShrink: 0, display: "flex", alignItems: "center", px: "16px", gap: 1, position: "relative" }}
      >
        {collapsed ? (
          <Box sx={{ width: 40, height: 40, display: "grid", placeItems: "center", position: "relative" }}>
            <Box sx={{ position: "absolute", transition: cssTransition("fast", "opacity", "transform"), opacity: headerHover && collapsible ? 0 : 1, transform: headerHover && collapsible ? "scale(.9)" : "none" }}>
              <FlexisMark size={30} />
            </Box>
            {collapsible ? (
              <Tooltip title="Expand sidebar" placement="right">
                <IconButton
                  onClick={() => onCollapsedChange?.(false)}
                  aria-label="Expand sidebar"
                  onFocus={() => setHeaderHover(true)}
                  onBlur={() => setHeaderHover(false)}
                  sx={{ position: "absolute", opacity: headerHover ? 1 : 0, transition: cssTransition("fast", "opacity") }}
                >
                  <PanelLeftOpen size={18} />
                </IconButton>
              </Tooltip>
            ) : null}
          </Box>
        ) : (
          <>
            <Box component={RouterLink} to={homePath} aria-label="Flexis home" sx={{ display: "flex", textDecoration: "none", borderRadius: "8px", pl: "4px" }} onClick={onNavigate}>
              <FlexisLogo size={30} />
            </Box>
            <Box sx={{ flex: 1 }} />
            {collapsible ? (
              <Tooltip title="Collapse sidebar">
                <IconButton onClick={() => onCollapsedChange?.(true)} aria-label="Collapse sidebar" size="small" sx={{ mr: "-6px" }}>
                  <PanelLeftClose size={17} />
                </IconButton>
              </Tooltip>
            ) : null}
          </>
        )}
      </Box>

      {onSwitchGroup && (groups.length > 1 || groupSwitcherProps?.otherGroups !== undefined || groupSwitcherProps?.alwaysShow) ? (
        <Box sx={{ px: collapsed ? "16px" : "12px", pb: "8px", flexShrink: 0 }}>
          <GroupSwitcher {...groupSwitcherProps} groups={groups} activeGroupId={activeGroupId} onSwitch={onSwitchGroup} collapsed={collapsed} />
        </Box>
      ) : null}

      <LayoutGroup id={scope}>
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overflowX: "hidden",
            px: collapsed ? "16px" : "12px",
            pb: 1,
            scrollbarWidth: "thin",
          }}
        >
          {sections.map((section) =>
            section.items.length === 0 ? null : (
              <Box key={section.id} component="section" aria-label={section.label} sx={{ mt: "4px" }}>
                {section.label ? <SectionLabel label={section.label} collapsed={collapsed} /> : null}
                <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: "2px" }}>
                  {section.items.map((item) => (
                    <li key={item.id}>
                      <NavItem item={item} active={item.id === activeId} collapsed={collapsed} layoutScope={scope} onNavigate={onNavigate} />
                    </li>
                  ))}
                </Box>
              </Box>
            ),
          )}
        </Box>

        <Box sx={{ flexShrink: 0, px: collapsed ? "16px" : "12px", pb: "12px", display: "grid", gap: "8px" }}>
          {promo || promoRail ? (
            <Box sx={{ display: "flex", justifyContent: "center" }}>
              {collapsed ? promoRail ?? <DesktopRailButton /> : <Box sx={{ width: "100%" }}>{promo}</Box>}
            </Box>
          ) : null}
          {footerItems.length > 0 ? (
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: "2px" }}>
              {footerItems.map((item) => (
                <li key={item.id}>
                  <NavItem item={item} active={item.id === activeId} collapsed={collapsed} layoutScope={scope} onNavigate={onNavigate} />
                </li>
              ))}
            </Box>
          ) : null}
          {user ? (
            <Box sx={{ borderTop: `1px solid ${theme.palette.divider}`, pt: "8px", mx: collapsed ? "-4px" : 0 }}>
              <UserRow {...user} collapsed={collapsed} />
            </Box>
          ) : null}
        </Box>
      </LayoutGroup>
    </motion.nav>
  );
}
