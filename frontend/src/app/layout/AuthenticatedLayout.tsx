import Box from "@mui/material/Box";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { Bug, CircleHelp, LogOut, Settings, UserRoundX } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useOutlet } from "react-router-dom";
import { Bone, CardSkeleton } from "@/ui/page";
import { NotificationBell } from "@/app/layout/notifications/NotificationBell";
import { GoogleSyncStatus } from "@/app/layout/topbar/GoogleSyncStatus";
import { MailCheckAutoStatus } from "@/app/layout/topbar/MailCheckAutoStatus";
import { TimeZoneClock } from "@/app/layout/topbar/TimeZoneClock";
import { breadcrumbsFor, useShellNavigation } from "@/app/layout/useShellNavigation";
import { useColorMode } from "@/app/providers/ColorModeProvider";
import { ErrorBoundary } from "@/app/providers/ErrorBoundary";
import { MailCheckRunProvider } from "@/app/providers/MailCheckRunProvider";
import { PipelineBulkRunProvider } from "@/app/providers/PipelineBulkRunProvider";
import { setPendingSignInNotice } from "@/app/router/signInNotice";
import { AssistantLauncher, openAssistant } from "@/features/assistant";
import { DesktopAppPromo } from "@/features/desktop/DesktopAppPromo";
import { adminGroupsQueryKey, listAdminGroups } from "@/shared/api/groups";
import { useAuth, usePermissions } from "@/shared/auth/AuthProvider";
import { readOriginalSession } from "@/shared/auth/tokenStorage";
import { userInitials } from "@/shared/auth/userInitials";
import { appPaths } from "@/shared/config/paths";
import { IssueLogButton } from "@/shared/notifications/IssueLogDrawer";
import { openIssueLog } from "@/shared/notifications/issueLogStore";
import { AppShell } from "@/ui/shell/AppShell";
import { layout } from "@/ui/theme/tokens";
import { usePersistentSidebarCollapsed } from "@/ui/shell/Sidebar";
import type { ShellGroup, ShellImpersonation, ShellMenuAction } from "@/ui/shell/types";
import type { UserMenuProps } from "@/ui/shell/UserMenu";

export function AuthenticatedLayout() {
  return (
    <PipelineBulkRunProvider>
      <MailCheckRunProvider>
        <AuthenticatedShell />
      </MailCheckRunProvider>
    </PipelineBulkRunProvider>
  );
}

function minutesLeft(expiresAt: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 60_000));
}

/** Impersonation strip data (ADR 061): who, which group, time left; refreshed every 30 s. */
function useImpersonation(): ShellImpersonation | null {
  const { session } = useAuth();
  const expiresAt = session?.impersonation?.expiresAt ?? null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (!session?.impersonation) return null;
  return {
    personName: session.user.displayName,
    groupName: session.activeGroup?.name ?? null,
    detail: `Started by ${session.impersonation.impersonatorName} · ends in ${minutesLeft(session.impersonation.expiresAt, now)} min · changes are recorded`,
  };
}

/** Group switcher data: member groups, plus every other group for a Super Admin (loaded when the menu opens). */
function useGroupSwitcher() {
  const { session, switchGroup } = useAuth();
  const [menuOpened, setMenuOpened] = useState(false);
  const isSuperAdmin = Boolean(session?.isSuperAdmin) && !session?.impersonation;
  const allGroupsQuery = useQuery({ queryKey: adminGroupsQueryKey, queryFn: listAdminGroups, enabled: isSuperAdmin && menuOpened });

  const memberGroups: ShellGroup[] = useMemo(
    () => (session?.groups ?? []).filter((group) => group.isMember).map((group) => ({ id: group.id, name: group.name, role: group.roleName ?? group.role })),
    [session],
  );
  const active = session?.activeGroup ?? null;
  // The active group may be one the Super Admin is not a member of: keep it findable for the trigger.
  const groups = active && !memberGroups.some((group) => group.id === active.id)
    ? [...memberGroups, { id: active.id, name: active.name, role: active.role ?? (session?.isSuperAdmin ? "Super Admin" : null) }]
    : memberGroups.map((group) => (group.id === active?.id && !group.role && session?.isSuperAdmin ? { ...group, role: "Super Admin" } : group));
  const otherGroups: ShellGroup[] | undefined = isSuperAdmin
    ? (allGroupsQuery.data ?? [])
        .filter((group) => !groups.some((member) => member.id === group.id))
        .map((group) => ({ id: group.id, name: group.name, detail: `${group.memberCount} ${group.memberCount === 1 ? "member" : "members"}` }))
    : undefined;

  return {
    groups: active ? groups : [],
    activeGroupId: active?.id ?? null,
    onSwitchGroup: (groupId: string) => void switchGroup(groupId),
    groupSwitcherProps: {
      otherGroups,
      otherGroupsLabel: "Other groups (Super Admin)",
      otherGroupsLoading: isSuperAdmin && allGroupsQuery.isPending && menuOpened,
      onOpen: () => setMenuOpened(true),
      groupsLabel: "Your groups",
    },
  };
}

/** Bottom offset for the assistant button while a sticky save bar is on screen. */
function useSaveBarOffset(): number {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const check = () => setVisible(document.querySelector('[role="region"][aria-label="Unsaved changes"]') !== null);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return visible ? 64 : 0;
}

function AuthenticatedShell() {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down("md"), { noSsr: true });
  const location = useLocation();
  const navigate = useNavigate();
  const outlet = useOutlet();
  const auth = useAuth();
  const permissions = usePermissions();
  const colorMode = useColorMode();
  const [collapsed, setCollapsed] = usePersistentSidebarCollapsed();
  const [exiting, setExiting] = useState(false);
  const navigation = useShellNavigation();
  const groupSwitcher = useGroupSwitcher();
  const impersonation = useImpersonation();
  const saveBarOffset = useSaveBarOffset();
  const canSearch = permissions.canView("JobApplication");
  const session = auth.session;
  const user = auth.user;

  // Toasts sit bottom-left, just right of the sidebar (bottom-right belongs to the assistant).
  useEffect(() => {
    const root = document.documentElement;
    if (narrow) {
      root.style.removeProperty("--fx-toast-left");
    } else {
      root.style.setProperty("--fx-toast-left", `${(collapsed ? layout.sidebarCollapsedWidth : layout.sidebarWidth) + 24}px`);
    }
    return () => {
      root.style.removeProperty("--fx-toast-left");
    };
  }, [narrow, collapsed]);

  const exitImpersonation = () => {
    setExiting(true);
    if (!readOriginalSession()) {
      setPendingSignInNotice("impersonation-ended");
    }
    void auth.exitImpersonation().catch(() => setExiting(false));
  };

  const actions: ShellMenuAction[] = [
    { id: "settings", label: "Settings", icon: Settings, onSelect: () => navigate(appPaths.settings) },
    { id: "help", label: "Help", icon: CircleHelp, onSelect: () => navigate(appPaths.help) },
    { id: "issues", label: "Issue log", icon: Bug, onSelect: openIssueLog },
    session?.impersonation
      ? { id: "exit-impersonation", label: "Exit impersonation", icon: UserRoundX, onSelect: exitImpersonation, tone: "danger", dividerBefore: true }
      : {
          id: "sign-out",
          label: "Sign out",
          icon: LogOut,
          tone: "danger",
          dividerBefore: true,
          onSelect: () => {
            setPendingSignInNotice("signed-out");
            auth.signOut();
          },
        },
  ];

  const roleLabel = session?.isSuperAdmin
    ? ["Super Admin", session.activeGroup?.name].filter(Boolean).join(" · ")
    : [session?.activeGroup?.roleName ?? session?.activeGroup?.role ?? "No group", session?.activeGroup?.name].filter(Boolean).join(" · ");

  const userMenu: UserMenuProps | undefined = user
    ? {
        user: { name: user.displayName || user.email, email: user.email, roleLabel, initials: userInitials(user) },
        actions,
        colorMode: colorMode.preference,
        onColorModeChange: colorMode.setPreference,
      }
    : undefined;

  return (
    <>
      <AppShell
        pathname={location.pathname}
        routeKey={location.pathname}
        contentKey={groupSwitcher.activeGroupId ?? ""}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        sidebar={{
          sections: navigation.sections,
          footerItems: navigation.footerItems,
          homePath: appPaths.dashboard,
          groups: groupSwitcher.groups,
          activeGroupId: groupSwitcher.activeGroupId,
          onSwitchGroup: groupSwitcher.onSwitchGroup,
          groupSwitcherProps: groupSwitcher.groupSwitcherProps,
          user: narrow ? undefined : userMenu,
          promo: <DesktopAppPromo />,
          promoRail: <DesktopAppPromo variant="rail" />,
        }}
        topBar={{
          breadcrumbs: breadcrumbsFor(location.pathname, location.search),
          onOpenSearch: canSearch ? () => openAssistant("search") : undefined,
          actions: (
            <>
              <IssueLogButton />
              <MailCheckAutoStatus />
              {permissions.canView("JobApplication") ? <GoogleSyncStatus /> : null}
              <Box sx={{ display: { xs: "none", sm: "flex" } }}>
                <TimeZoneClock />
              </Box>
            </>
          ),
          notifications: <NotificationBell />,
          user: narrow ? userMenu : undefined,
        }}
        impersonation={impersonation}
        onExitImpersonation={exitImpersonation}
        exitingImpersonation={exiting}
      >
        <ErrorBoundary compact resetKey={location.pathname}>
          <Suspense fallback={<PageSkeleton />}>{outlet}</Suspense>
        </ErrorBoundary>
      </AppShell>
      {canSearch ? <AssistantLauncher bottomOffset={saveBarOffset} /> : null}
    </>
  );
}

/** Shown while a page's code loads (pages are split per route). */
function PageSkeleton() {
  return (
    <Box aria-busy="true" aria-label="Loading page" sx={{ px: { xs: 2, md: 4 }, py: { xs: 2.5, md: 4 }, display: "grid", gap: 2.5 }}>
      <Bone width={220} height={28} radius={8} />
      <Bone width="min(520px, 80%)" height={14} />
      <CardSkeleton lines={4} />
    </Box>
  );
}
