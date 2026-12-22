import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useAuth } from "@/shared/auth/AuthProvider";
import { readOriginalSession } from "@/shared/auth/tokenStorage";
import { setUnauthorizedHandler } from "@/shared/auth/unauthorized";

export function SessionLifecycle() {
  const auth = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      // A 401 while viewing as someone else means the impersonation ended: go back to the own session.
      if (readOriginalSession()) {
        void auth.exitImpersonation();
        return;
      }

      auth.signOut();
      queryClient.clear();
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [auth.signOut, auth.exitImpersonation, queryClient]);

  return null;
}
