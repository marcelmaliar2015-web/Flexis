import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { peekPendingSignInNotice } from "@/app/router/signInNotice";
import { useAuth } from "@/shared/auth/AuthProvider";
import { appPaths } from "@/shared/config/paths";

function AuthPending() {
  return (
    <Box sx={{ minHeight: "100dvh", display: "grid", placeItems: "center", bgcolor: "background.default" }}>
      <CircularProgress size={28} aria-label="Loading" />
    </Box>
  );
}

export function RequireAuth() {
  const auth = useAuth();
  const location = useLocation();

  if (!auth.isReady) {
    return <AuthPending />;
  }

  if (!auth.user) {
    const notice = peekPendingSignInNotice();
    return <Navigate to={appPaths.signIn} replace state={notice ? { from: location, notice } : { from: location }} />;
  }

  return <Outlet />;
}

type GuestHold = {
  /** Keep showing the guest page after sign-in succeeds (the page navigates itself). */
  hold: () => void;
  release: () => void;
};

const GuestHoldContext = createContext<GuestHold | null>(null);

/** Lets the sign-in page play its success check before the guard sends the user on. */
export function useGuestHold(): GuestHold | null {
  return useContext(GuestHoldContext);
}

export function RequireGuest() {
  const auth = useAuth();
  const location = useLocation();
  const [held, setHeld] = useState(false);
  const hold = useCallback(() => setHeld(true), []);
  const release = useCallback(() => setHeld(false), []);
  const holdValue = useMemo(() => ({ hold, release }), [hold, release]);

  if (!auth.isReady) {
    return <AuthPending />;
  }

  if (auth.user && !held) {
    return <Navigate to={signedInLandingPath(location.state)} replace />;
  }

  // Signed out by an expired session or an ended impersonation (full reload to "/"): show why on sign-in.
  if (!auth.user && location.pathname === appPaths.home) {
    const notice = peekPendingSignInNotice();
    if (notice) {
      return <Navigate to={appPaths.signIn} replace state={{ notice }} />;
    }
  }

  return (
    <GuestHoldContext.Provider value={holdValue}>
      <Outlet />
    </GuestHoldContext.Provider>
  );
}

export function signedInLandingPath(state: unknown): string {
  if (!state || typeof state !== "object" || !("from" in state)) {
    return appPaths.dashboard;
  }

  const from = state.from;
  if (!from || typeof from !== "object" || !("pathname" in from)) {
    return appPaths.dashboard;
  }

  const pathname = from.pathname;
  if (typeof pathname !== "string" || !pathname.startsWith("/") || pathname.startsWith("//")) {
    return appPaths.dashboard;
  }

  if (pathname === appPaths.home || pathname === appPaths.signIn || pathname === "/login") {
    return appPaths.dashboard;
  }

  // Keep the query (e.g. the pairing code on /devices/pair?code=…).
  const search = "search" in from ? from.search : "";
  return typeof search === "string" && search.startsWith("?") ? pathname + search : pathname;
}
