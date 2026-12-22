import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Tooltip from "@mui/material/Tooltip";
import { alpha, keyframes, useTheme } from "@mui/material/styles";
import { Lock } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Link as RouterLink } from "react-router-dom";
import { cssTransition, reducedMotionQuery, transition } from "@/ui/motion";
import { layout } from "@/ui/theme/tokens";
import type { ShellNavItem } from "@/ui/shell/types";

const busyPulse = keyframes`
  0% { box-shadow: 0 0 0 0 var(--busy-ring); opacity: 1; }
  70% { box-shadow: 0 0 0 5px transparent; opacity: .85; }
  100% { box-shadow: 0 0 0 0 transparent; opacity: 1; }
`;

export function isNavItemActive(item: ShellNavItem, pathname: string): boolean {
  if (item.match?.(pathname)) return true;
  return pathname === item.path || pathname.startsWith(`${item.path}/`);
}

type NavItemProps = {
  item: ShellNavItem;
  active: boolean;
  collapsed: boolean;
  /** layoutId scope for the sliding highlight; items of one sidebar share it. */
  layoutScope: string;
  onNavigate?: () => void;
};

/** One sidebar link: 36 px, 20 px icon, sliding active pill with a 3 px indicator bar. */
export function NavItem({ item, active, collapsed, layoutScope, onNavigate }: NavItemProps) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const Icon = item.icon;
  const showCount = typeof item.count === "number" && item.count > 0;
  const countColors =
    item.countTone === "warning"
      ? { bg: alpha(theme.palette.warning.main, dark ? 0.2 : 0.14), fg: dark ? "#fcd34d" : "#b45309" }
      : item.countTone === "neutral"
        ? { bg: theme.palette.surface.subtle, fg: theme.palette.text.secondary }
        : { bg: alpha(theme.palette.primary.main, dark ? 0.22 : 0.12), fg: dark ? "#c7d2fe" : theme.palette.primary.dark };

  const tooltip = collapsed
    ? [item.label, item.viewOnly ? "View only" : null, item.busy ? item.busyTitle ?? "Working…" : null, showCount ? `${item.count}` : null]
        .filter(Boolean)
        .join(" · ")
    : item.viewOnly
      ? "View only: you can look but not change"
      : "";

  const link = (
    <ButtonBase
      component={RouterLink}
      to={item.path}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      sx={{
        position: "relative",
        width: "100%",
        height: layout.navItemHeight,
        borderRadius: "8px",
        justifyContent: "flex-start",
        gap: "12px",
        px: "10px",
        color: active ? (dark ? "#e0e7ff" : theme.palette.primary.dark) : theme.palette.text.secondary,
        fontSize: 14,
        fontWeight: active ? 600 : 500,
        textDecoration: "none",
        overflow: "hidden",
        whiteSpace: "nowrap",
        transition: cssTransition("instant", "color", "background-color"),
        "&::before": {
          content: '""',
          position: "absolute",
          inset: 0,
          borderRadius: "inherit",
          backgroundColor: theme.palette.surface.subtle,
          opacity: 0,
          transition: cssTransition("instant", "opacity"),
        },
        "&:hover": { color: active ? undefined : theme.palette.text.primary },
        "&:hover::before": { opacity: active ? 0 : 1 },
        "&:hover .nav-lock": { opacity: 1 },
        "&.Mui-focusVisible": { boxShadow: `0 0 0 2px ${theme.palette.surface.focusRing}` },
      }}
    >
      {active ? (
        <motion.span
          layoutId={`${layoutScope}-pill`}
          transition={transition.layout}
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 8,
            background: alpha(theme.palette.primary.main, dark ? 0.16 : 0.1),
          }}
        >
          <motion.span
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={transition.base}
            style={{
              position: "absolute",
              left: 0,
              top: 8,
              bottom: 8,
              width: 3,
              borderRadius: 3,
              background: theme.palette.primary.main,
              transformOrigin: "center",
            }}
          />
        </motion.span>
      ) : null}
      <Box
        component="span"
        sx={{ position: "relative", display: "grid", placeItems: "center", width: 20, height: 20, flexShrink: 0 }}
      >
        <Icon size={19} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
        {collapsed && (item.busy || showCount) ? (
          <Box
            component="span"
            sx={{
              position: "absolute",
              top: -3,
              right: -4,
              width: 7,
              height: 7,
              borderRadius: "50%",
              border: `1.5px solid ${theme.palette.background.paper}`,
              bgcolor: item.busy ? theme.palette.primary.main : theme.palette.warning.main,
              boxSizing: "content-box",
            }}
          />
        ) : null}
      </Box>
      <AnimatePresence initial={false}>
        {collapsed ? null : (
          <motion.span
            key="label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { ...transition.fast, delay: 0.12 } }}
            exit={{ opacity: 0, transition: { duration: 0.06 } }}
            style={{ position: "relative", flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}
          >
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", textAlign: "left" }}>{item.label}</span>
            {item.viewOnly ? (
              <Box component="span" className="nav-lock" sx={{ display: "grid", opacity: 0.55, transition: cssTransition("fast", "opacity") }}>
                <Lock size={13} strokeWidth={2} aria-label="View only" />
              </Box>
            ) : null}
            {item.busy ? (
              <Box
                component="span"
                role="status"
                aria-label={item.busyTitle ?? "Working"}
                title={item.busyTitle}
                sx={{
                  "--busy-ring": alpha(theme.palette.primary.main, 0.45),
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  flexShrink: 0,
                  bgcolor: theme.palette.primary.main,
                  animation: `${busyPulse} 1.6s ease-out infinite`,
                  [reducedMotionQuery]: { animation: "none" },
                }}
              />
            ) : null}
            {showCount ? (
              <Box
                component="span"
                sx={{
                  minWidth: 20,
                  height: 18,
                  px: "6px",
                  borderRadius: 99,
                  display: "inline-grid",
                  placeItems: "center",
                  fontSize: 11,
                  fontWeight: 700,
                  fontVariantNumeric: "tabular-nums",
                  bgcolor: countColors.bg,
                  color: countColors.fg,
                }}
              >
                {item.count! > 99 ? "99+" : item.count}
              </Box>
            ) : null}
          </motion.span>
        )}
      </AnimatePresence>
    </ButtonBase>
  );

  return tooltip ? (
    <Tooltip title={tooltip} placement="right" enterDelay={collapsed ? 150 : 400}>
      {link}
    </Tooltip>
  ) : (
    link
  );
}
