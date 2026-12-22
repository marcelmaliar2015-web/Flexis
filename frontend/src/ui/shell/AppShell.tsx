import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { pageVariants, useMotionSafe } from "@/ui/motion";
import { layout } from "@/ui/theme/tokens";
import { ImpersonationBanner } from "@/ui/shell/ImpersonationBanner";
import { Sidebar, type SidebarProps } from "@/ui/shell/Sidebar";
import { TopBar, type TopBarProps } from "@/ui/shell/TopBar";
import { TopProgress } from "@/ui/shell/TopProgress";
import type { ShellImpersonation } from "@/ui/shell/types";

/**
 * Page transition: the new page fades in with an 8 px rise (emphasized); the old one fades out quickly.
 * With react-router pass `useOutlet()` as children and `location.pathname` as routeKey so the exiting
 * page keeps its content while it fades.
 */
export function RouteTransition({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  const { pick } = useMotionSafe();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={routeKey} variants={pick(pageVariants)} initial="initial" animate="enter" exit="exit" style={{ minHeight: "100%" }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export type AppShellProps = {
  sidebar: Omit<SidebarProps, "collapsed" | "onCollapsedChange" | "pathname" | "onNavigate">;
  pathname: string;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  topBar: Omit<TopBarProps, "scrolled" | "onOpenNav" | "narrow" | "progress">;
  impersonation?: ShellImpersonation | null;
  onExitImpersonation?: () => void;
  exitingImpersonation?: boolean;
  /** Thin progress bar under the top bar (group switch, route data). */
  loading?: boolean;
  /** Changing this cross-fades the content (use the active group id). */
  contentKey?: string;
  /** Key for the page transition (pathname). Defaults to pathname. */
  routeKey?: string;
  /** Extra layer pinned to the viewport (assistant button, toasts). */
  overlay?: ReactNode;
  children: ReactNode;
};

/**
 * The app frame (ADR 062): sidebar (264 / 72 px rail, drawer on narrow screens), sticky 56 px top bar with
 * breadcrumb, search and actions, impersonation strip, and a scrolling content pane with page transitions.
 */
export function AppShell({
  sidebar,
  pathname,
  collapsed,
  onCollapsedChange,
  topBar,
  impersonation,
  onExitImpersonation,
  exitingImpersonation,
  loading = false,
  contentKey = "",
  routeKey,
  overlay,
  children,
}: AppShellProps) {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down("md"), { noSsr: true });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return undefined;
    const onScroll = () => setScrolled(element.scrollTop > 4);
    onScroll();
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, []);

  // New page starts at the top.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [routeKey, pathname]);

  return (
    <Box sx={{ height: "100dvh", display: "flex", bgcolor: "background.default", color: "text.primary", overflow: "hidden" }}>
      {narrow ? (
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          slotProps={{ paper: { sx: { width: layout.sidebarWidth, borderRadius: 0, border: 0 } } }}
        >
          <Sidebar {...sidebar} pathname={pathname} collapsed={false} collapsible={false} onNavigate={() => setDrawerOpen(false)} />
        </Drawer>
      ) : (
        <Sidebar {...sidebar} pathname={pathname} collapsed={collapsed} onCollapsedChange={onCollapsedChange} />
      )}

      <Box ref={scrollRef} component="main" sx={{ flex: 1, minWidth: 0, height: "100%", overflowY: "auto", overflowX: "hidden", scrollbarGutter: "stable", position: "relative" }}>
        <Box sx={{ position: "sticky", top: 0, zIndex: theme.zIndex.appBar }}>
          <TopBar {...topBar} scrolled={scrolled} narrow={narrow} onOpenNav={() => setDrawerOpen(true)} progress={<TopProgress active={loading} />} />
          <AnimatePresence initial={false}>
            {impersonation ? (
              <ImpersonationBanner
                key="impersonation"
                {...impersonation}
                onExit={onExitImpersonation ?? (() => undefined)}
                exiting={exitingImpersonation}
              />
            ) : null}
          </AnimatePresence>
        </Box>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={contentKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] } }}
            exit={{ opacity: 0, transition: { duration: 0.1, ease: [0.4, 0, 1, 1] } }}
          >
            <RouteTransition routeKey={routeKey ?? pathname}>{children}</RouteTransition>
          </motion.div>
        </AnimatePresence>
      </Box>
      {overlay}
    </Box>
  );
}
