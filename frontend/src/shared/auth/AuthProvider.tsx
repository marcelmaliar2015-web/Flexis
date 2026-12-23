import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setAccessToken } from "@/shared/api/accessToken";
import { getActiveGroupId, setActiveGroupId } from "@/shared/api/activeGroup";
import {
  exitImpersonationOnServer,
  getSession,
  signIn as requestSignIn,
  switchActiveGroup,
} from "@/shared/api/auth";
import { isApiError } from "@/shared/api/errors";
import { startImpersonation as requestImpersonation } from "@/shared/api/groups";
import {
  clearOriginalSession,
  readOriginalSession,
  readStoredAccessToken,
  writeOriginalSession,
  writeStoredAccessToken,
} from "@/shared/auth/tokenStorage";
import type { SignInRequest } from "@/shared/types/auth";
import { minAccess, tabId, type AccessLevel, type PermissionArea, type SessionDto } from "@/shared/types/groups";
import type { UserDto } from "@/shared/types/user";
import { setIssueLogAvailable } from "@/shared/notifications/issueLogStore";
import { clearIssueNotices } from "@/shared/notifications/issueStore";

type AuthContextValue = {
  user: UserDto | null;
  /** Groups, active group with permissions and impersonation state (ADR 061). */
  session: SessionDto | null;
  isReady: boolean;
  signIn: (request: SignInRequest) => Promise<void>;
  signOut: () => void;
  replaceUser: (user: UserDto) => void;
  refreshSession: () => Promise<void>;
  switchGroup: (groupId: string) => Promise<void>;
  startImpersonation: (userId: string, groupId: string | null) => Promise<void>;
  exitImpersonation: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = {
  children: ReactNode;
};

/** Takes ?group=<id> from the URL (desktop app links open the right group), then removes it. */
function consumeGroupFromUrl(): void {
  const url = new URL(window.location.href);
  const group = url.searchParams.get("group");
  if (!group) {
    return;
  }

  setActiveGroupId(group);
  url.searchParams.delete("group");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

function reloadAt(path: string): void {
  window.location.assign(path);
}

async function loadSession(): Promise<SessionDto> {
  try {
    return await getSession();
  } catch (error) {
    // The remembered group is gone or no longer ours: fall back to the default group once.
    if (isApiError(error) && error.status === 403 && getActiveGroupId()) {
      setActiveGroupId(null);
      return getSession();
    }

    throw error;
  }
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<SessionDto | null>(null);
  useEffect(() => setIssueLogAvailable(session !== null), [session]);
  const [isReady, setIsReady] = useState(false);

  const applySession = useCallback((next: SessionDto | null) => {
    setSession(next);
    if (next?.activeGroup) {
      setActiveGroupId(next.activeGroup.id);
    }
  }, []);

  const clearAll = useCallback(() => {
    // The technical error log belongs to the person signing out: never leave it for the next one on this device.
    clearIssueNotices();
    setIssueLogAvailable(false);
    setAccessToken(null);
    writeStoredAccessToken(null);
    clearOriginalSession();
    setActiveGroupId(null);
    setSession(null);
  }, []);

  useEffect(() => {
    consumeGroupFromUrl();
    const stored = readStoredAccessToken();
    if (!stored) {
      clearIssueNotices();
      setIsReady(true);
      return;
    }

    setAccessToken(stored);
    void loadSession()
      .then((current) => {
        applySession(current);
      })
      .catch(() => {
        // An expired impersonation token falls back to the Super Admin's own session.
        const original = readOriginalSession();
        if (original) {
          clearOriginalSession();
          setAccessToken(original.token);
          writeStoredAccessToken(original.token);
          setActiveGroupId(original.groupId);
          return loadSession()
            .then((current) => applySession(current))
            .catch(() => clearAll());
        }

        clearAll();
        return undefined;
      })
      .finally(() => {
        setIsReady(true);
      });
  }, [applySession, clearAll]);

  const signIn = useCallback(
    async (request: SignInRequest) => {
      const result = await requestSignIn(request);
      setAccessToken(result.accessToken);
      writeStoredAccessToken(result.accessToken);
      clearOriginalSession();
      try {
        applySession(await loadSession());
      } catch (error) {
        clearAll();
        throw error;
      }
    },
    [applySession, clearAll],
  );

  const signOut = useCallback(() => {
    clearAll();
  }, [clearAll]);

  const replaceUser = useCallback((nextUser: UserDto) => {
    setSession((current) => (current ? { ...current, user: nextUser } : current));
  }, []);

  const refreshSession = useCallback(async () => {
    applySession(await loadSession());
  }, [applySession]);

  const switchGroup = useCallback(async (groupId: string) => {
    await switchActiveGroup(groupId).catch(() => undefined);
    setActiveGroupId(groupId);
    // A full reload drops every cached query of the previous group.
    reloadAt(window.location.pathname);
  }, []);

  const startImpersonation = useCallback(async (userId: string, groupId: string | null) => {
    const result = await requestImpersonation(userId, groupId);
    const originalToken = readStoredAccessToken();
    if (originalToken && !readOriginalSession()) {
      writeOriginalSession({ token: originalToken, groupId: getActiveGroupId() });
    }

    setAccessToken(result.accessToken);
    writeStoredAccessToken(result.accessToken);
    setActiveGroupId(result.groupId);
    reloadAt("/dashboard");
  }, []);

  const exitImpersonation = useCallback(async () => {
    await exitImpersonationOnServer();
    const original = readOriginalSession();
    clearOriginalSession();
    if (!original) {
      clearAll();
      reloadAt("/");
      return;
    }

    setAccessToken(original.token);
    writeStoredAccessToken(original.token);
    setActiveGroupId(original.groupId);
    reloadAt("/settings?tab=administration");
  }, [clearAll]);

  // Leave impersonation when its one hour is up, without waiting for the next 401.
  const expiresAt = session?.impersonation?.expiresAt ?? null;
  useEffect(() => {
    if (!expiresAt) {
      return undefined;
    }

    const delay = Math.max(0, new Date(expiresAt).getTime() - Date.now());
    const timer = window.setTimeout(() => {
      void exitImpersonation();
    }, Math.min(delay, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [expiresAt, exitImpersonation]);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      session,
      isReady,
      signIn,
      signOut,
      replaceUser,
      refreshSession,
      switchGroup,
      startImpersonation,
      exitImpersonation,
    }),
    [
      session,
      isReady,
      signIn,
      signOut,
      replaceUser,
      refreshSession,
      switchGroup,
      startImpersonation,
      exitImpersonation,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider.");
  }

  return value;
}

export type PermissionsView = {
  level: (area: PermissionArea) => AccessLevel;
  canView: (area: PermissionArea) => boolean;
  canEdit: (area: PermissionArea) => boolean;
  /** Effective level of one tab of an area's page (ADR 066): never more than the area's. */
  tabLevel: (area: PermissionArea, tab: string) => AccessLevel;
  canViewTab: (area: PermissionArea, tab: string) => boolean;
  canEditTab: (area: PermissionArea, tab: string) => boolean;
  isGroupAdmin: boolean;
  isSuperAdmin: boolean;
  isImpersonating: boolean;
};

/** What the signed-in user may do in the active group. The server enforces the same rules. */
export function usePermissions(): PermissionsView {
  const { session } = useAuth();
  return useMemo(() => {
    const permissions = session?.activeGroup?.permissions;
    const tabs = session?.activeGroup?.tabPermissions;
    const level = (area: PermissionArea): AccessLevel => permissions?.[area] ?? "Hidden";
    const tabLevel = (area: PermissionArea, tab: string): AccessLevel => {
      const own = tabs?.[tabId(area, tab)];
      return own ? minAccess(level(area), own) : level(area);
    };
    return {
      level,
      canView: (area) => level(area) !== "Hidden",
      canEdit: (area) => level(area) === "Edit",
      tabLevel,
      canViewTab: (area, tab) => tabLevel(area, tab) !== "Hidden",
      canEditTab: (area, tab) => tabLevel(area, tab) === "Edit",
      isGroupAdmin: session?.activeGroup?.isGroupAdmin ?? false,
      isSuperAdmin: session?.isSuperAdmin ?? false,
      isImpersonating: Boolean(session?.impersonation),
    };
  }, [session]);
}
