import Alert from "@mui/material/Alert";
import { useMemo } from "react";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { AreaUnavailable } from "@/shared/auth/AreaGate";
import { permissionAreaLabels, type AccessLevel, type PermissionArea } from "@/shared/types/groups";

export type TabAccess<T extends string> = {
  /** Tabs the member may open, in the page's order. */
  allowed: T[];
  /** The tab to show: the requested one when allowed, else the first allowed tab (null when none). */
  resolve: (requested: T | null | undefined) => T | null;
  canView: (tab: T) => boolean;
  canEdit: (tab: T) => boolean;
  level: (tab: T) => AccessLevel;
};

/**
 * Tab permissions of one page (ADR 066): which of the page's tabs the member may open and change. The server
 * enforces the same levels on tab-specific endpoints.
 */
export function useTabAccess<T extends string>(area: PermissionArea, tabs: readonly T[]): TabAccess<T> {
  const permissions = usePermissions();
  const key = tabs.join("|");
  return useMemo(() => {
    // `key` stands for `tabs`, so callers may pass a new array on every render.
    const list = (key ? key.split("|") : []) as T[];
    const level = (tab: T) => permissions.tabLevel(area, tab);
    const allowed = list.filter((tab) => level(tab) !== "Hidden");
    return {
      allowed,
      resolve: (requested) => (requested && allowed.includes(requested) ? requested : (allowed[0] ?? null)),
      canView: (tab) => level(tab) !== "Hidden",
      canEdit: (tab) => level(tab) === "Edit",
      level,
    };
  }, [area, key, permissions]);
}

/** Shown when every tab of a page is hidden for the member. */
export function NoTabsAvailable({ area }: { area: PermissionArea }) {
  const label = permissionAreaLabels[area];
  return <AreaUnavailable label={label} detail={`You have access to ${label}, but none of its tabs are open to you.`} />;
}

/**
 * "View only" note for one tab whose page the member may edit (ADR 066). A page that is view-only as a whole already
 * shows the page-wide strip, so this renders nothing then.
 */
export function TabViewOnlyNote({ area, tab, label }: { area: PermissionArea; tab: string; label: string }) {
  const permissions = usePermissions();
  if (!permissions.canEdit(area) || permissions.canEditTab(area, tab) || !permissions.canViewTab(area, tab)) {
    return null;
  }

  return (
    <Alert severity="info" variant="outlined" data-testid="tab-view-only" sx={{ mb: 2, py: 0.25 }}>
      <strong>View only.</strong> You can look at {label} but not change it; actions that would change something are
      refused.
    </Alert>
  );
}
