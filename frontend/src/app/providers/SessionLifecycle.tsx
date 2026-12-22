import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { setPendingSignInNotice } from "@/app/router/signInNotice";
import { useAuth } from "@/shared/auth/AuthProvider";
import { readOriginalSession } from "@/shared/auth/tokenStorage";
import { setUnauthorizedHandler } from "@/shared/auth/unauthorized";

export function SessionLifecycle() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const impersonationEndsAt = auth.session?.impersonation?.expiresAt ?? null;

  useEffect(() => {
    setUnauthorizedHandler(() => {
      // A 401 while viewing as someone else means the impersonation ended: go back to the own session.
      if (readOriginalSession()) {
        void auth.exitImpersonation();
        return;
      }

      // Only a session that existed can expire (a wrong password on sign-in also answers 401).
      if (auth.session) {
        setPendingSignInNotice(auth.session.impersonation ? "impersonation-ended" : "session-expired");
      }
      auth.signOut();
      queryClient.clear();
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [auth.signOut, auth.exitImpersonation, auth.session, queryClient]);

  // An impersonation without a stored own session ends on the sign-in page: explain why.
  useEffect(() => {
    if (!impersonationEndsAt || readOriginalSession()) {
      return undefined;
    }
    const delay = Math.max(0, new Date(impersonationEndsAt).getTime() - Date.now() - 1_500);
    const timer = window.setTimeout(() => setPendingSignInNotice("impersonation-ended"), Math.min(delay, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [impersonationEndsAt]);

  return null;
}
